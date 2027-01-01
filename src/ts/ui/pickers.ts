function isFirstTimeContentHidden(profile = activeProfile) {
  if (
    profile &&
    Object.prototype.hasOwnProperty.call(profile, "firstTimeContentHidden")
  ) {
    return !!profile.firstTimeContentHidden;
  }
  return getStoredFirstTimeHidden();
}

function updateFirstTimeContentVisibility(hidden) {
  const welcomeBtn = document.querySelector(
    'nav button[data-target="welcome"]',
  );
  if (welcomeBtn) welcomeBtn.classList.toggle("hidden", hidden);
  document
    .querySelectorAll("[data-first-time]")
    .forEach((el) => el.classList.toggle("hidden", hidden));
  const welcomeToggle = $("welcomeToggle");
  if (welcomeToggle && welcomeToggle.checked === hidden) {
    welcomeToggle.checked = !hidden;
  }
}

function applyFirstTimeContentHidden(hidden, { persistProfile = true } = {}) {
  const normalized = !!hidden;
  setStoredFirstTimeHidden(normalized);
  if (activeProfile) {
    activeProfile.firstTimeContentHidden = normalized;
    if (persistProfile) persist();
  }
  updateFirstTimeContentVisibility(normalized);
  renderSetupSteps();
  return normalized;
}

function normalizeCardHeadings(root = document) {
  root.querySelectorAll(".card > h3, .card > h4").forEach((heading) => {
    if (heading && heading.childElementCount === 0) {
      heading.textContent = heading.textContent.trim();
    }
  });
}

const IMPORT_PROFILE_DEFAULT_HINT =
  "Profiles from the selected file will appear here once the password (if any) is provided.";

function setImportProfileHint(message) {
  document
    .querySelectorAll('[id="importProfileHint"]')
    .forEach((el) => (el.textContent = message));
}

function closeProfilePicker(key) {
  const picker = profilePickers[key];
  if (!picker) return;
  picker.menu.classList.add("hidden");
  picker.toggle.setAttribute("aria-expanded", "false");
}

function closeAllProfilePickers() {
  Object.keys(profilePickers).forEach((key) => closeProfilePicker(key));
}

function updateProfilePickerSummary(key) {
  const picker = profilePickers[key];
  if (!picker) return;
  const total = picker.optionIds.size;
  if (total === 0) {
    picker.summary.textContent = picker.emptySummary;
    return;
  }
  const selected = Array.from(picker.selected);
  if (selected.length === 0) {
    picker.summary.textContent = "No profiles selected";
  } else if (selected.length === total) {
    picker.summary.textContent = "All profiles selected";
  } else if (selected.length === 1) {
    picker.summary.textContent =
      picker.names.get(selected[0]) || "1 profile selected";
  } else {
    picker.summary.textContent = `${selected.length} of ${total} profiles`;
  }
}

function populateProfilePickerOptions(key, profilesList) {
  const picker = profilePickers[key];
  if (!picker) return;
  const prevSelected = new Set(picker.selected);
  const prevOptionIds = new Set(picker.optionIds);
  picker.options.innerHTML = "";
  picker.selected = new Set();
  picker.optionIds = new Set();
  picker.names = new Map();
  profilesList.forEach((profile, index) => {
    const id = String(profile?.id ?? Date.now() + index);
    picker.optionIds.add(id);
    const label = profile?.name || `Profile ${index + 1}`;
    picker.names.set(id, label);
    const isNew = !prevOptionIds.has(id);
    const shouldSelect =
      (prevOptionIds.size === 0 && prevSelected.size === 0) ||
      prevSelected.has(id) ||
      isNew;
    if (shouldSelect) picker.selected.add(id);
    const optionLabel = document.createElement("label");
    optionLabel.className =
      "flex items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = id;
    checkbox.checked = shouldSelect;
    checkbox.className =
      "mr-2 h-4 w-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500";
    optionLabel.appendChild(checkbox);
    const span = document.createElement("span");
    span.textContent = label;
    optionLabel.appendChild(span);
    picker.options.appendChild(optionLabel);
  });
  picker.disabled = profilesList.length === 0;
  picker.toggle.disabled = picker.disabled;
  picker.toggle.setAttribute("aria-expanded", "false");
  picker.menu.classList.add("hidden");
  if (picker.disabled) {
    picker.summary.textContent = picker.emptySummary;
  } else {
    updateProfilePickerSummary(key);
  }
  if (key === "import") {
    if (profilesList.length === 0) {
      setImportProfileHint("No profiles were found in the selected file.");
    } else {
      setImportProfileHint(
        "All profiles are selected by default. Deselect any you don't want to import.",
      );
    }
  }
}

function resetProfilePicker(key: string, summaryMessage?: string, { hint }: { hint?: string } = {}) {
  const picker = profilePickers[key];
  if (!picker) return;
  picker.options.innerHTML = "";
  picker.selected = new Set();
  picker.optionIds = new Set();
  picker.names = new Map();
  picker.disabled = true;
  picker.toggle.disabled = true;
  picker.summary.textContent = summaryMessage || picker.emptySummary;
  picker.menu.classList.add("hidden");
  picker.toggle.setAttribute("aria-expanded", "false");
  if (key === "import") {
    setImportProfileHint(hint || IMPORT_PROFILE_DEFAULT_HINT);
  }
}

function getProfilePickerSelection(key) {
  const picker = profilePickers[key];
  if (!picker) return [];
  return Array.from(picker.selected);
}

const getPassiveEligibleAssets = () =>
  [...assets]
    .filter((asset) => asset && asset.includeInPassive !== false)
    .sort((a, b) =>
      (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
      }),
    );

function closePassiveAssetPicker() {
  if (!passiveAssetPicker) return;
  passiveAssetPicker.menu.classList.add("hidden");
  passiveAssetPicker.toggle.setAttribute("aria-expanded", "false");
}

function updatePassiveAssetSummary() {
  if (!passiveAssetPicker) return;
  const total = Array.isArray(passiveAssetPicker.ids)
    ? passiveAssetPicker.ids.length
    : 0;
  const summary = passiveAssetPicker.summary;
  if (!summary) return;
  if (total === 0) {
    summary.textContent = "No passive income assets";
    return;
  }
  if (passiveAssetSelection === null) {
    summary.textContent = total === 1 ? passiveAssetPicker.names.get(passiveAssetPicker.ids[0]) : "All passive assets selected";
    return;
  }
  let selectedCount = 0;
  let singleName = null;
  passiveAssetSelection.forEach((id) => {
    if (passiveAssetPicker.names?.has(id)) {
      selectedCount += 1;
      if (!singleName) singleName = passiveAssetPicker.names.get(id);
    }
  });
  if (selectedCount === 0) {
    summary.textContent = "No assets selected";
  } else if (selectedCount === 1 && singleName) {
    summary.textContent = singleName;
  } else if (selectedCount === total) {
    summary.textContent = "All passive assets selected";
  } else {
    summary.textContent = `${selectedCount} of ${total} assets`;
  }
}

function syncPassiveAssetCheckboxes() {
  if (!passiveAssetPicker) return;
  const checkboxes = passiveAssetPicker.options?.querySelectorAll(
    'input[type="checkbox"]',
  );
  if (!checkboxes) return;
  const selectedIds =
    passiveAssetSelection === null
      ? new Set(passiveAssetPicker.ids || [])
      : passiveAssetSelection;
  checkboxes.forEach((input) => {
    const id = Number(input.value);
    if (!Number.isFinite(id)) return;
    input.checked = selectedIds.has(id);
  });
}

function renderPassiveAssetPickerOptions() {
  if (!passiveAssetPicker) return;
  const eligible = getPassiveEligibleAssets();
  passiveAssetPicker.ids = eligible.map((asset) => asset.dateAdded);
  const validIds = new Set(passiveAssetPicker.ids);
  if (passiveAssetSelection instanceof Set) {
    const filtered = new Set();
    passiveAssetSelection.forEach((id) => {
      if (validIds.has(id)) filtered.add(id);
    });
    if (filtered.size === validIds.size && validIds.size > 0) {
      passiveAssetSelection = null;
    } else {
      passiveAssetSelection = filtered;
    }
  }
  passiveAssetPicker.names = new Map();
  if (eligible.length === 0) {
    passiveAssetPicker.options.innerHTML =
      '<p class="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">Mark assets as passive income in Assets &amp; Goals.</p>';
    passiveAssetPicker.toggle.disabled = true;
    if (passiveAssetPicker.selectAll)
      passiveAssetPicker.selectAll.disabled = true;
    if (passiveAssetPicker.clear) passiveAssetPicker.clear.disabled = true;
    updatePassiveAssetSummary();
    closePassiveAssetPicker();
    return;
  }
  const selectedIds =
    passiveAssetSelection === null ? validIds : passiveAssetSelection;
  const markup = eligible
    .map((asset) => {
      const id = asset.dateAdded;
      const name = asset.name || "Unnamed asset";
      passiveAssetPicker.names.set(id, name);
      const checked = selectedIds.has(id) ? "checked" : "";
      return `<label class="flex items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"><input type="checkbox" value="${id}" class="mr-2 h-4 w-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500" ${checked}/><span>${name}</span></label>`;
    })
    .join("");
  passiveAssetPicker.options.innerHTML = markup;
  passiveAssetPicker.toggle.disabled = false;
  if (passiveAssetPicker.selectAll)
    passiveAssetPicker.selectAll.disabled = false;
  if (passiveAssetPicker.clear) passiveAssetPicker.clear.disabled = false;
  updatePassiveAssetSummary();
}

function updatePassiveAssetSelectionMessage(totalEligible, selectedCount) {
  const message = $("passiveAssetSelectionMessage");
  if (!message) return;
  if (totalEligible === 0) {
    message.textContent =
      "Mark assets as providing passive income in Financial Inputs to include them here.";
    message.classList.remove("hidden");
  } else if (selectedCount === 0) {
    message.textContent =
      "Select at least one asset to see a passive income estimate.";
    message.classList.remove("hidden");
  } else {
    message.classList.add("hidden");
  }
}

function setupPassiveIncomeAssetPicker() {
  const toggle = $("passiveAssetToggle");
  const menu = $("passiveAssetMenu");
  const summary = $("passiveAssetSummary");
  const options = $("passiveAssetOptions");
  if (!toggle || !menu || !summary || !options) {
    passiveAssetPicker = null;
    return;
  }
  passiveAssetPicker = {
    toggle,
    menu,
    summary,
    options,
    selectAll: $("passiveAssetSelectAll"),
    clear: $("passiveAssetClear"),
    names: new Map(),
    ids: [],
  };
  toggle.disabled = true;
  summary.textContent = "All passive assets selected";
  on(toggle, "click", () => {
    if (toggle.disabled) return;
    const willOpen = menu.classList.contains("hidden");
    closePassiveAssetPicker();
    if (willOpen) {
      menu.classList.remove("hidden");
      toggle.setAttribute("aria-expanded", "true");
    }
  });
  on(options, "change", (event) => {
    const input = event.target;
    if (!input || input.type !== "checkbox") return;
    const id = Number(input.value);
    if (!Number.isFinite(id)) return;
    const validIds = new Set(passiveAssetPicker.ids || []);
    if (passiveAssetSelection === null) {
      passiveAssetSelection = new Set(validIds);
    }
    if (input.checked) passiveAssetSelection.add(id);
    else passiveAssetSelection.delete(id);
    if (passiveAssetSelection.size === validIds.size) {
      passiveAssetSelection = null;
    }
    updatePassiveAssetSummary();
    persist();
    updatePassiveIncome();
  });
  if (passiveAssetPicker.selectAll)
    on(passiveAssetPicker.selectAll, "click", () => {
      if (toggle.disabled) return;
      passiveAssetSelection = null;
      syncPassiveAssetCheckboxes();
      updatePassiveAssetSummary();
      persist();
      updatePassiveIncome();
    });
  if (passiveAssetPicker.clear)
    on(passiveAssetPicker.clear, "click", () => {
      if (toggle.disabled) return;
      passiveAssetSelection = new Set();
      syncPassiveAssetCheckboxes();
      updatePassiveAssetSummary();
      persist();
      updatePassiveIncome();
    });
  document.addEventListener("click", (event) => {
    if (!passiveAssetPicker) return;
    if (passiveAssetPicker.menu.classList.contains("hidden")) return;
    if (
      passiveAssetPicker.menu.contains(event.target) ||
      passiveAssetPicker.toggle.contains(event.target)
    )
      return;
    closePassiveAssetPicker();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePassiveAssetPicker();
  });
  renderPassiveAssetPickerOptions();
}

function setupProfilePickers() {
  const createPicker = (prefix, emptySummary) => {
    const toggle = getLatestById(`${prefix}ProfileToggle`);
    const menu = getLatestById(`${prefix}ProfileMenu`);
    const summary = getLatestById(`${prefix}ProfileSummary`);
    const options = getLatestById(`${prefix}ProfileOptions`);
    if (!toggle || !menu || !summary || !options) {
      profilePickers[prefix] = null;
      return null;
    }
    const picker = {
      toggle,
      menu,
      summary,
      options,
      selected: new Set(),
      optionIds: new Set(),
      names: new Map(),
      emptySummary,
      disabled: true,
    };
    profilePickers[prefix] = picker;
    on(toggle, "click", () => {
      if (picker.disabled) return;
      const willOpen = menu.classList.contains("hidden");
      closeAllProfilePickers();
      if (willOpen) {
        menu.classList.remove("hidden");
        toggle.setAttribute("aria-expanded", "true");
      } else {
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    on(options, "change", (event) => {
      const input = event.target;
      if (!input || input.type !== "checkbox") return;
      const id = input.value;
      if (input.checked) picker.selected.add(id);
      else picker.selected.delete(id);
      updateProfilePickerSummary(prefix);
    });
    toggle.disabled = true;
    summary.textContent = emptySummary;
    return picker;
  };

  createPicker("export", "No profiles available");
  createPicker("import", "Select a file to choose profiles");

  document.addEventListener("click", (event) => {
    Object.entries(profilePickers).forEach(([key, picker]) => {
      if (!picker || picker.menu.classList.contains("hidden")) return;
      if (
        picker.toggle.contains(event.target) ||
        picker.menu.contains(event.target)
      )
        return;
      closeProfilePicker(key);
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAllProfilePickers();
  });

  resetProfilePicker("export");
  resetProfilePicker("import");
}

// Restore the device preference before the first charts are created.
