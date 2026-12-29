async function renderChangelogCard() {
  const card = document.getElementById("changelogCard");
  if (!card) return;
  const list = card.querySelector("[data-changelog-list]");
  if (!list) return;
  const emptyState = card.querySelector("[data-changelog-empty]");
  const errorState = card.querySelector("[data-changelog-error]");
  list.innerHTML = "";
  if (emptyState) emptyState.classList.add("hidden");
  if (errorState) errorState.classList.add("hidden");
  try {
    const entries = await fetchChangelogEntries();
    if (!entries.length) {
      if (emptyState) emptyState.classList.remove("hidden");
      return;
    }
    const recentEntries = entries
      .slice()
      .sort((a, b) => compareAppVersions(b.version, a.version))
      .slice(0, 5);
    recentEntries.forEach((entry) => {
      const section = document.createElement("div");
      section.className = "space-y-2";
      const heading = document.createElement("p");
      heading.className = "font-semibold text-gray-900 dark:text-gray-100";
      const formattedDate = formatChangelogDate(entry.date);
      heading.textContent = formattedDate
        ? `Version ${entry.version}: ${formattedDate}`
        : `Version ${entry.version}`;
      section.appendChild(heading);
      const listEl = document.createElement("ul");
      listEl.className =
        "list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300";
      entry.changes.forEach((change) => {
        const item = document.createElement("li");
        item.textContent = change;
        listEl.appendChild(item);
      });
      section.appendChild(listEl);
      list.appendChild(section);
    });
  } catch (_) {
    if (errorState) errorState.classList.remove("hidden");
  }
}

async function handleAppUpdateRequest(button) {
  if (!button) return;
  const originalLabel =
    button.getAttribute("data-default-label") || button.textContent.trim();
  button.setAttribute("data-default-label", originalLabel);
  const renderBusyContent = (label) =>
    `<span class="flex items-center justify-center gap-2">
      <span
        class="inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
        aria-hidden="true"
      ></span>
      <span>${label}</span>
    </span>`;
  const setBusyState = (label) => {
    button.innerHTML = renderBusyContent(label);
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  };
  const resetButtonState = () => {
    button.textContent = originalLabel;
    button.disabled = false;
    button.removeAttribute("aria-busy");
  };
  const buildUpdateSummaryContent = (summary, changesByVersion) => {
    const wrapper = document.createElement("div");
    wrapper.className = "space-y-4 text-left";
    const summaryParagraph = document.createElement("p");
    summaryParagraph.className = "text-base text-gray-700 dark:text-gray-200";
    summaryParagraph.textContent = summary;
    wrapper.appendChild(summaryParagraph);
    changesByVersion.forEach((entry) => {
      const section = document.createElement("div");
      section.className = "space-y-2";
      const heading = document.createElement("p");
      heading.className = "font-semibold text-gray-900 dark:text-gray-100";
      const formattedDate = formatChangelogDate(entry.date);
      heading.textContent = formattedDate
        ? `Version ${entry.version}: ${formattedDate}`
        : `Version ${entry.version}`;
      section.appendChild(heading);
      const list = document.createElement("ul");
      list.className =
        "list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300";
      entry.changes.forEach((change) => {
        const item = document.createElement("li");
        item.textContent = change;
        list.appendChild(item);
      });
      section.appendChild(list);
      wrapper.appendChild(section);
    });
    const reloadNote = document.createElement("p");
    reloadNote.className = "text-xs text-gray-500 dark:text-gray-400";
    reloadNote.textContent =
      "WealthTrack will reload to finish applying the update.";
    wrapper.appendChild(reloadNote);
    return wrapper;
  };
  if (!navigator.onLine) {
    showAlert("You’re offline. Connect to the internet to check for updates.");
    return;
  }
  if (!("serviceWorker" in navigator)) {
    showAlert("Automatic updates aren't supported in this browser. Please refresh manually.");
    return;
  }

  setBusyState("Checking…");
  const abort = new AbortController();
  let timeout: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      abort.abort();
      reject(new Error("Update check timed out"));
    }, 30000);
  });
  try {
    const installed = await Promise.race([checkRelease(setBusyState, abort.signal), deadline]);
    if (!installed) {
      showAlert("We couldn’t verify the latest version. A release may still be publishing. Please try again shortly.");
    } else if (installed === RUNNING_VERSION) {
      showAlert(`You're already using the latest version of WealthTrack (version ${installed}).`);
    } else {
      const summary = `Version ${installed} is installed. Reload WealthTrack to switch from version ${RUNNING_VERSION}.`;
      const entries = await fetchChangelogEntries(AbortSignal.timeout(3000)).catch(() => []);
      const changes = filterChangelogForUpdate(entries, RUNNING_VERSION, installed);
      showAlert(changes.length ? buildUpdateSummaryContent(summary, changes) : summary,
        () => window.location.reload());
    }
  } catch {
    showAlert(navigator.onLine
      ? "We couldn’t check for updates. Please try again later."
      : "You’re offline. Connect to the internet to check for updates.");
  } finally {
    clearTimeout(timeout);
    resetButtonState();
  }
}
