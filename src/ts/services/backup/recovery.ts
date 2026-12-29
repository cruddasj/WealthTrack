const recoveryKey = storageKey("importRecovery");

function currentImportState() {
  return { profiles, activeId: activeProfile.id, font: fontSelect?.value };
}

type ImportState = ReturnType<typeof currentImportState>;

function displayImportState(state: ImportState) {
  profiles = state.profiles;
  activeProfile = null; // switchProfile must not write the outgoing profile into this collection.
  switchProfile(state.activeId);
  if (!activeProfile) throw new Error("Missing active profile");
  if (fontSelect && state.font && state.font !== fontSelect.value) {
    localStorage.setItem(fontKey, state.font);
    fontSelect.value = state.font;
    fontSelect.dispatchEvent(new Event("change"));
  }
}

// Refuse the change if a recovery point will not fit. Keep the previous point on failure.
function commitImport(next: ImportState, summary: string, undo = false) {
  const previous = currentImportState();
  const priorPoint = localStorage.getItem(recoveryKey);
  if (summary) {
    try {
      save(recoveryKey, { ...previous, date: new Date().toISOString(), summary });
    } catch {
      showAlert("There isn’t enough local storage for a recovery point. No changes made. Export a backup and free up space before trying again.");
      return false;
    }
  }
  try {
    displayImportState(next);
    if (undo) localStorage.removeItem(recoveryKey);
  } catch {
    try {
      if (summary) localStorage.removeItem(recoveryKey);
      displayImportState(previous);
      if (summary && priorPoint) localStorage.setItem(recoveryKey, priorPoint);
      showAlert("Could not save the import. Your previous profiles have been restored.");
    } catch {
      showAlert("Could not restore all local data. Check browser storage before continuing.");
    }
    return false;
  }
  renderImportRecovery();
  return true;
}

function renderImportRecovery() {
  const panel = $("importRecovery");
  if (!panel) return;
  const raw = localStorage.getItem(recoveryKey);
  panel.hidden = !raw;
  if (!raw) return;
  let point;
  try { point = JSON.parse(raw); } catch { point = null; }
  const valid = Array.isArray(point?.profiles) && point.profiles.some(p => p?.id === point.activeId);
  $("importRecoverySummary").textContent = valid
    ? new Date(point.date).toLocaleString("en-GB") + " · " + point.summary
    : "This recovery point cannot be read.";
  const undo = $("undoImport") as HTMLButtonElement;
  undo.disabled = !valid;
  undo.onclick = () => showConfirm("Restore all profiles, snapshots and the font from before this import? Later changes, including added profiles, will be lost.", () => {
    if (localStorage.getItem(recoveryKey) !== raw) return renderImportRecovery();
    if (commitImport(point, "", true)) location.reload();
  });
  $("removeRecovery").onclick = () => showConfirm("Remove the recovery point? Your current profiles will stay unchanged.", () => {
    if (localStorage.getItem(recoveryKey) === raw) localStorage.removeItem(recoveryKey);
    renderImportRecovery();
  });
}
