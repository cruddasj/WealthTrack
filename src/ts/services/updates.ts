// Injected into the app bundle from the same release file as the worker.
declare const RUNNING_VERSION: string;

function readWorkerVersion(controller: ServiceWorker): Promise<string | null> {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = (version: string | null) => {
      clearTimeout(timer);
      channel.port1.close();
      channel.port2.close();
      resolve(version);
    };
    const timer = setTimeout(() => finish(null), 2000);
    channel.port1.onmessage = ({ data }) => {
      finish(data?.type === "VERSION" ? normalizeAppVersion(data.version) : null);
    };
    try {
      controller.postMessage({ type: "GET_VERSION" }, [channel.port2]);
    } catch {
      finish(null);
    }
  });
}

async function publishedVersion() {
  const response = await fetch(`assets/version.json?check=${Date.now()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Version request failed");
  const version = normalizeAppVersion((await response.json())?.version);
  if (!version || !/^\d+\.\d+\.\d+(?:-dev)?$/.test(version)) {
    throw new Error("Invalid release version");
  }
  return version;
}

const updateDelay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

async function checkRelease(setStatus: (status: string) => void, signal: AbortSignal) {
  const service = navigator.serviceWorker;
  let newest = RUNNING_VERSION;
  const delays = [0, 1000, 2500];
  for (const [attempt, delay] of delays.entries()) {
    signal.throwIfAborted();
    if (delay) {
      setStatus("Retrying…");
      await updateDelay(delay);
    }
    signal.throwIfAborted();
    try {
      const latest = await publishedVersion();
      // A stale response on a retry cannot invalidate a newer release already seen.
      if (compareAppVersions(latest, newest) < 0) continue;
      newest = latest;
      const registration = await service.getRegistration();
      if (!registration) continue;
      signal.throwIfAborted();
      if (!registration.installing && !registration.waiting) await registration.update();
      // The worker can activate automatically before update() resolves. Check
      // the current controller rather than relying on a single updatefound event.
      for (let poll = 0; poll < 20; poll++) {
        signal.throwIfAborted();
        const pending = registration.waiting || registration.installing;
        if (pending) {
          setStatus("Installing update…");
          if (pending.state === "installed") pending.postMessage({ type: "SKIP_WAITING" });
        } else {
          const controller = service.controller;
          if (controller && controller.state === "activated" && controller === registration.active) {
            const installed = await readWorkerVersion(controller);
            if (controller !== service.controller || registration.installing || registration.waiting) continue;
            if (installed === latest) return installed;
            if (installed && compareAppVersions(installed, newest) > 0) newest = installed;
            break;
          }
        }
        await updateDelay(200);
      }
    } catch (error) {
      if (signal.aborted || !navigator.onLine || attempt === delays.length - 1) throw error;
      console.warn("Could not verify the published release", error);
    }
  }
  return null;
}

async function fetchChangelogEntries(signal?: AbortSignal) {
  let response;
  try {
    response = await fetch("assets/changelog.json", {
      cache: "no-store",
      signal,
    });
  } catch (error) {
    console.error("Failed to request changelog entries", error);
    throw error;
  }
  if (!response || !response.ok) {
    throw new Error(
      `Unexpected changelog response status: ${response ? response.status : "no-response"}`,
    );
  }
  const contentType = (
    response.headers?.get("content-type") || ""
  ).toLowerCase();
  if (!contentType.includes("json")) {
    throw new Error(
      `Changelog response was not JSON (content-type: ${contentType || "unknown"})`,
    );
  }
  let data;
  try {
    data = await response.json();
  } catch (error) {
    console.error("Failed to parse changelog entries", error);
    throw error;
  }
  if (!Array.isArray(data)) return [];
  return data
    .map((entry) => {
      if (!entry || typeof entry.version !== "string") return null;
      const version = normalizeAppVersion(entry.version);
      if (!version) return null;
      const changes = Array.isArray(entry.changes)
        ? entry.changes
            .map((item) => (typeof item === "string" ? item.trim() : ""))
            .filter(Boolean)
        : [];
      if (!changes.length) return null;
      const date =
        typeof entry.date === "string" && entry.date.trim().length
          ? entry.date.trim()
          : null;
      return { version, changes, date };
    })
    .filter(Boolean);
}

function filterChangelogForUpdate(entries, previousVersion, latestVersion) {
  if (!Array.isArray(entries) || !latestVersion) return [];
  return entries
    .filter((entry) => {
      if (!entry || !entry.version) return false;
      if (compareAppVersions(entry.version, latestVersion) === 1) return false;
      if (
        previousVersion &&
        compareAppVersions(entry.version, previousVersion) <= 0
      )
        return false;
      return Array.isArray(entry.changes) && entry.changes.length > 0;
    })
    .sort((a, b) => compareAppVersions(b.version, a.version));
}
