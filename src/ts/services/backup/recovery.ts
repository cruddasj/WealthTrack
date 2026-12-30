const recoveryKey = storageKey("importRecovery");

function currentImportState() {
  return { profiles, activeId: activeProfile.id, font: fontSelect?.value };
}

interface ImportState {
  profiles: Profile[];
  activeId: Profile["id"];
  font?: string;
}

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

// Recovery policy depends on the operation, never on the wording of its summary.
function runImportTransaction(previous: ImportState, next: ImportState, mode: ImportMode | "undo",
  summary: string, storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  apply: (state: ImportState) => void) {
  const protect = mode === "merge" || mode === "replace";
  let priorPoint: string | null = null;
  if (protect) {
    try {
      priorPoint = storage.getItem(recoveryKey);
      storage.setItem(recoveryKey, JSON.stringify({ ...previous, date: new Date().toISOString(), summary }));
    } catch {
      return "no-space";
    }
  }
  try {
    apply(next);
    if (mode === "undo") storage.removeItem(recoveryKey);
    return "saved";
  } catch {
    try {
      if (protect) storage.removeItem(recoveryKey);
      apply(previous);
      if (priorPoint !== null) storage.setItem(recoveryKey, priorPoint);
      return "restored";
    } catch {
      return "recovery-failed";
    }
  }
}

function commitImport(next: ImportState, mode: ImportMode | "undo", summary = "") {
  const status = runImportTransaction(currentImportState(), next, mode, summary, localStorage, displayImportState);
  if (status === "saved") {
    renderImportRecovery();
    return true;
  }
  const messages = {
    "no-space": "There isn’t enough local storage for a recovery point. No changes made. Export a backup and free up space before trying again.",
    "restored": "Could not save the import. Your previous profiles have been restored.",
    "recovery-failed": "Could not restore all local data. Check browser storage before continuing.",
  };
  showAlert(messages[status]);
  return false;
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
    if (commitImport(point, "undo")) location.reload();
  });
  $("removeRecovery").onclick = () => showConfirm("Remove the recovery point? Your current profiles will stay unchanged.", () => {
    if (localStorage.getItem(recoveryKey) === raw) localStorage.removeItem(recoveryKey);
    renderImportRecovery();
  });
}
