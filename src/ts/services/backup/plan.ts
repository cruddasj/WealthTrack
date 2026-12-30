type ImportMode = "add" | "replace" | "merge";

// Compute the preview and the eventual commit from the same selection.
// No profile writes or DOM access until the caller confirms the result.
function planImport(existing: Profile[], incoming: Profile[], mode: ImportMode,
  backup: Pick<ReturnType<typeof parseImportPayload>, "versioned" | "activeProfileId" | "font">) {
  const merge = mode === "merge";
  const replace = mode === "replace";
  if (merge && !backup.versioned)
    throw new BackupFormatError("Updating requires a versioned WealthTrack backup with profile and asset IDs. Add older files as copies instead.");

  const next = replace ? [] : [...existing];
  const selectedIds = new Set(incoming.map(p => String(p.id)));
  const removed = replace ? existing.filter(p => !selectedIds.has(String(p.id))) : [];
  const plans = new Map<Profile, ImportChange[]>();
  const reviews = incoming.map(profile => {
    const local = existing.find(p => String(p.id) === String(profile.id));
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
    const comparison = local && backup.versioned ? importChanges(local, profile) : null;
    if (comparison && merge) plans.set(local, comparison.changes);
    const dates = new Set(profile.snapshots.map(s => s.date));
    const lost = replace && local ? local.snapshots.filter(s => !dates.has(s.date)).length : 0;
    return { profile, local, copy, comparison, lost };
  });

  const selected = reviews.find(row => row.profile.id == backup.activeProfileId) ?? reviews[0];
  function selectionCount() {
    let count = 0;
    for (const changes of plans.values()) {
      for (const change of changes) if (change.selected) count++;
    }
    return count;
  }
  function result(activeId: Profile["id"]): ImportState {
    if (!merge) return { profiles: next, activeId: selected.copy.id, font: replace ? backup.font : undefined };
    return {
      profiles: existing.map(p => plans.has(p) ? applyImportChanges(p, plans.get(p)) : p),
      activeId,
    };
  }
  return { reviews, removed, selectionCount, result };
}
