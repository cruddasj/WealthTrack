const fmtDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
}).format;

function attemptImportPreview() {
  if (!importFileContent) {
    resetProfilePicker("import");
    return;
  }
  const passwordInput = getLatestById("importPassword");
  const password = passwordInput ? passwordInput.value : "";
  try {
    const parsed = parseImportPayload(importFileContent, password);
    // Legacy files have no stable IDs. Select by file position across parses.
    populateProfilePickerOptions("import", parsed.profiles.map((p, id) => ({ id, name: p.name })));
  } catch (error) {
    if (error instanceof BackupFormatError) {
      resetProfilePicker("import", "Cannot import backup", { hint: error.message });
      return;
    }
    if (password) {
      resetProfilePicker(
        "import",
        "Enter the correct password to preview profiles",
        {
          hint: "Unable to decrypt with the current password. Adjust the password to preview profiles.",
        },
      );
    } else {
      resetProfilePicker("import", "Select a file to choose profiles", {
        hint: "Provide the file password if it was encrypted to preview its profiles.",
      });
    }
  }
}

function reviewImport(incoming: Profile[], activeId: string | number, font?: string) {
  const replace = $("importMode").value === "replace";
  const next = replace ? [] : [...profiles];
  const copies = incoming.map(profile => {
    let id = profile.id;
    if (next.some(p => p.id == id)) {
      id = Date.now();
      while (next.some(p => p.id == id)) id++;
    }
    const copy = { ...profile, id, name: uniqueProfileName(profile.name, next) };
    next.push(copy);
    return copy;
  });
  const selected = copies[incoming.findIndex(p => p.id == activeId)] ?? copies[0];
  const review = document.importNode($("tpl-confirm").content, true);
  const message = review.querySelector("[data-text]");
  message.className = "import-review";
  const title = document.createElement("strong");
  title.textContent = replace ? "Replace all local profiles?" : "Add profiles from backup?";
  const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
  const note = document.createElement("p");
  note.textContent = replace
    ? "This removes " + count(profiles.length, "local profile") + " and all saved snapshots. Export a backup first if you need them."
    : "Your existing profiles stay in place. Matching names are numbered.";
  message.append(title, note);
  const list = document.createElement("ul");
  for (const p of copies) {
    const item = document.createElement("li");
    const counts = document.createElement("small");
    counts.textContent = [count(p.assets.length, "asset"), count(p.liabilities.length, "debt"),
      count(p.incomes.length, "income source"), count(p.expenses.length, "expense"), count(p.snapshots.length, "snapshot")].join(" · ");
    item.append(p.name, counts);
    list.append(item);
  }
  message.append(list);
  const confirm = review.querySelector("[data-confirm]");
  confirm.className = replace ? "btn btn-red" : "btn btn-green";
  confirm.textContent = replace ? "Replace all" : "Add profiles";
  review.querySelector("[data-cancel]").onclick = closeModal;
  confirm.onclick = () => {
    const previous = profiles;
    const previousId = activeProfile?.id;
    try {
      profiles = next;
      switchProfile(selected.id);
    } catch (error) {
      // Switching renders and persists the profile. Restore the previous
      // collection if a malformed record fails during that process.
      profiles = previous;
      activeProfile = null;
      if (previousId != null) switchProfile(previousId);
      else persist();
      console.error(error);
      showAlert("Could not import these profiles. Check the file and available browser storage.");
      return;
    }
    if (replace && fontSelect && font) {
      fontSelect.value = font;
      fontSelect.dispatchEvent(new Event("change"));
    }
    $("importMode").value = "add";
    $("importFile").value = "";
    $("importPassword").value = "";
    document.querySelectorAll("[data-import-filename]").forEach(el => el.textContent = "No file chosen");
    resetProfilePicker("import");
    importFileContent = null;
    importFileToken = null;
    closeAllProfilePickers();
    showAlert("Data imported successfully", () => navigateTo("data-entry"));
  };
  openModalNode(review);
}
