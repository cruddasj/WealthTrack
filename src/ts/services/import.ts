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
  const mode = $("importMode").value as ImportMode;
  const replace = mode === "replace";
  const merge = mode === "merge";
  const plan = planImport(profiles, incoming, mode, backup);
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
    const { removed } = plan;
    append(message, "p", "This replaces " + count(profiles.length, "local profile") + " and all local snapshots with the selection." +
      (removed.length ? " Removed profiles: " + removed.map(p => p.name).join(", ") : ""));
  } else if (merge) {
    append(message, "p", "Match by ID. Select balances, growth, maturity instructions, contributions, new income months or snapshots. Local names, missing assets, existing snapshots, income, expenses, debts and other settings stay in place.");
  } else append(message, "p", "Your existing profiles stay in place. Matching names are numbered.");
  if (merge || replace) append(message, "small", "An unencrypted recovery point on this device will replace any previous one. Undo discards later edits.");

  const list = append(message, "ul", "");
  const refresh = () => {
    const selected = plan.selectionCount();
    if (merge) {
      confirm.disabled = !selected;
      confirm.textContent = "Apply " + count(selected, "change");
    }
    return selected;
  };
  for (const { profile, local, copy, comparison, lost } of plan.reviews) {
    const item = append(list, "li", "");
    append(item, "b", copy.name);
    append(item, "small", [count(profile.assets.length, "asset"), count(profile.liabilities.length, "debt"),
      count(profile.incomes.length, "income source"), count(profile.expenses.length, "expense"), count(profile.snapshots.length, "snapshot"),
      count(profile.incomeMonths?.length || 0, "income month")].join(" · "));
    append(item, "small", "Net worth today · " + (local ? local.name + " " + fmtCurrency(profileWorth(local)) + " · " : "") +
      "Backup " + fmtCurrency(profileWorth(profile)));
    if (lost) append(item, "small", count(lost, "local snapshot") + " missing from backup will be removed.");
    if (!comparison) {
      const unmatched = merge ? "No matching profile ID. Skipped. Add as a copy instead." : "New profile";
      append(item, "small", local ? "Legacy file · Asset IDs cannot be compared reliably." : unmatched);
      continue;
    }
    const { changes, added, modified, unchanged, absent } = comparison;
    append(item, "small", "Assets compared · " + added + " new · " + modified + " changed · " + unchanged + " unchanged · " + absent.length + " local only");
    if (absent.length) append(item, "small", (replace ? "Removed: " : "Local only: ") + absent.join(", "));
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
        ? change.incomeMonth ? (replace ? "This month’s payments will be replaced." : "This month has different local payments.")
        : (replace ? "Snapshot with this date will be overwritten." : "Same date as a different local snapshot.")
        : change.detail);
    }
    update();
  }
  refresh();
  confirm.onclick = () => {
    if (localStorage.getItem(LS.profiles) !== stored)
      return showAlert("Local profiles have changed. Reload and review the import again.");
    const summary = merge ? count(refresh(), "change") + " applied" : replace ? count(incoming.length, "profile") + " restored" : "";
    try {
      const next = plan.result(activeProfile.id);
      if (merge) next.profiles.forEach(profile => validateMaturityInstructions(profile.assets));
      if (!commitImport(next, mode, summary)) return;
    } catch (error) {
      if (!(error instanceof BackupFormatError)) throw error;
      return showAlert(error.message);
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
