function updateControllerAppVersionCache(value) {
  const normalized = normalizeAppVersion(value);
  if (!normalized) return null;
  controllerAppVersionCache = normalized;
  return controllerAppVersionCache;
}

async function requestControllerAppVersion(timeoutMs = 3000) {
  if (!("serviceWorker" in navigator)) return null;
  const controller = navigator.serviceWorker.controller;
  if (!controller) return null;
  try {
    return await new Promise((resolve) => {
      const channel = new MessageChannel();
      let settled = false;
      const finalize = (value) => {
        if (settled) return;
        settled = true;
        try {
          channel.port1.onmessage = null;
        } catch (_) {
          /* ignore */
        }
        try {
          channel.port1.close();
        } catch (_) {
          /* ignore */
        }
        try {
          channel.port2.close();
        } catch (_) {
          /* ignore */
        }
        const cached = updateControllerAppVersionCache(value);
        resolve(cached || null);
      };
      const timeoutId = setTimeout(
        () => finalize(null),
        Math.max(0, timeoutMs || 0),
      );
      channel.port1.onmessage = (event) => {
        clearTimeout(timeoutId);
        const { data } = event || {};
        if (
          data &&
          data.type === "VERSION" &&
          typeof data.version === "string"
        ) {
          finalize(data.version);
        } else {
          finalize(null);
        }
      };
      try {
        if (typeof channel.port1.start === "function") {
          channel.port1.start();
        }
      } catch (_) {
        /* ignore */
      }
      try {
        controller.postMessage({ type: "GET_VERSION" }, [channel.port2]);
      } catch (_) {
        clearTimeout(timeoutId);
        finalize(null);
      }
    });
  } catch (_) {
    return null;
  }
}

function getControllerVersionFromServiceWorker({ refresh = false } = {}) {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  if (!refresh) {
    if (controllerAppVersionCache)
      return Promise.resolve(controllerAppVersionCache);
    if (controllerAppVersionRequest) return controllerAppVersionRequest;
  }
  controllerAppVersionRequest = requestControllerAppVersion().then(
    (version) => {
      controllerAppVersionRequest = null;
      return version ?? controllerAppVersionCache;
    },
  );
  return controllerAppVersionRequest;
}

if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  try {
    navigator.serviceWorker.addEventListener("message", (event) => {
      const { data } = event || {};
      if (data && data.type === "VERSION" && typeof data.version === "string") {
        updateControllerAppVersionCache(data.version);
      }
    });
  } catch (_) {
    /* ignore */
  }
}

async function fetchChangelogEntries() {
  let response;
  try {
    response = await fetch("assets/changelog.json", {
      cache: "no-store",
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
