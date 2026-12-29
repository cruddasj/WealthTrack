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

function reviewImport(incoming: Profile[], backup: ReturnType<typeof parseImportPayload>) {
  const mode = $("importMode").value;
  const replace = mode === "replace";
  const merge = mode === "merge";
  if (merge && !backup.versioned)
    return showAlert("Updating requires a versioned WealthTrack backup with profile and asset IDs. Add older files as copies instead.");

  const stored = localStorage.getItem(LS.profiles);
  const review = document.importNode($("tpl-confirm").content, true);
  const message = review.querySelector("[data-text]");
  message.className = "import-review";
  const confirm = review.querySelector("[data-confirm]");
  confirm.className = replace ? "btn btn-red" : "btn btn-green";
  confirm.textContent = replace ? "Replace all" : merge ? "Apply selected changes" : "Add profiles";
  review.querySelector("[data-cancel]").onclick = closeModal;
  function append(parent: HTMLElement, tag: string, text: string) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  append(message, "strong", replace ? "Replace all local profiles?" : merge ? "Update existing profiles?" : "Add profiles from backup?");
  append(message, "small", backup.versioned
    ? new Date(backup.exportedAt).toLocaleString("en-GB") + " · WealthTrack " + backup.appVersion
    : "Legacy backup · Export date and version unknown");
  const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
  if (replace) {
    const removed = profiles.filter(p => !incoming.some(i => String(i.id) === String(p.id)));
    append(message, "p", "This replaces " + count(profiles.length, "local profile") + " and all local snapshots with the selection." +
      (removed.length ? " Removed profiles: " + removed.map(p => p.name).join(", ") : ""));
  } else if (merge) {
    append(message, "p", "Match by ID. Select balances, growth, contributions or new snapshots. Local names, missing assets, existing snapshots, income, expenses, debts and other settings stay in place.");
  } else append(message, "p", "Your existing profiles stay in place. Matching names are numbered.");
  if (merge || replace) append(message, "small", "An unencrypted recovery point on this device will replace any previous one. Undo discards later edits.");

  const list = append(message, "ul", "");
  const plans = new Map<Profile, ImportChange[]>();
  const refresh = () => {
    const selected = [...plans.values()].flat().filter(row => row.selected).length;
    if (merge) {
      confirm.disabled = !selected;
      confirm.textContent = "Apply " + count(selected, "change");
    }
    return selected;
  };
  const next: Profile[] = replace ? [] : [...profiles];
  const copies = incoming.map(profile => {
    const local = profiles.find(p => String(p.id) === String(profile.id));
    const item = append(list, "li", "");
    let copy = profile;
    if (!merge) {
      let id = profile.id;
      if (next.some(p => p.id == id)) {
        id = Date.now();
        while (next.some(p => p.id == id)) id++;
      }
      copy = { ...profile, id, name: uniqueProfileName(profile.name, next) };
      next.push(copy);
    }
    append(item, "b", copy.name);
    append(item, "small", [count(profile.assets.length, "asset"), count(profile.liabilities.length, "debt"),
      count(profile.incomes.length, "income source"), count(profile.expenses.length, "expense"), count(profile.snapshots.length, "snapshot")].join(" · "));
    append(item, "small", "Net worth today · " + (local ? local.name + " " + fmtCurrency(profileWorth(local)) + " · " : "") +
      "Backup " + fmtCurrency(profileWorth(profile)));
    if (merge && !local) {
      append(item, "small", "No matching profile ID. Skipped. Add as a copy instead.");
      return copy;
    }
    if (!local || !backup.versioned) {
      append(item, "small", local ? "Legacy file · Asset IDs cannot be compared reliably." : "New profile");
      return copy;
    }
    const { changes, added, modified, unchanged, absent } = importChanges(local, profile);
    plans.set(local, changes);
    append(item, "small", "Assets compared · " + added + " new · " + modified + " changed · " + unchanged + " unchanged · " + absent.length + " local only");
    if (absent.length) append(item, "small", (replace ? "Removed: " : "Local only: ") + absent.join(", "));
    if (replace) {
      const lost = local.snapshots.filter(s => !profile.snapshots.some(other => other.date === s.date));
      if (lost.length) append(item, "small", count(lost.length, "local snapshot") + " missing from backup will be removed.");
    }
    const projected = append(item, "b", "");
    const update = () => {
      if (merge) projected.textContent = "After selection " + fmtCurrency(profileWorth(applyImportChanges(local, changes)));
      refresh();
    };
    for (const change of changes) {
      const row = append(item, "label", "");
      if (merge && change.apply) {
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = change.selected;
        box.onchange = () => { change.selected = box.checked; update(); };
        row.append(box);
      }
      const text = append(row, "span", change.label);
      append(text, "small", !change.apply && !merge
        ? (replace ? "Snapshot with this date will be overwritten." : "Same date as a different local snapshot.")
        : change.detail);
    }
    update();
    return copy;
  });
  refresh();
  confirm.onclick = () => {
    if (localStorage.getItem(LS.profiles) !== stored)
      return showAlert("Local profiles have changed. Reload and review the import again.");
    const selected = copies[incoming.findIndex(p => p.id == backup.activeProfileId)] ?? copies[0];
    const updated = merge ? profiles.map(p => plans.has(p) ? applyImportChanges(p, plans.get(p)) : p) : next;
    const summary = merge ? count(refresh(), "change") + " applied" : replace ? count(copies.length, "profile") + " restored" : "";
    if (!commitImport({
      profiles: updated,
      activeId: merge ? activeProfile.id : selected.id,
      font: replace ? backup.font : undefined,
    }, summary)) return;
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
