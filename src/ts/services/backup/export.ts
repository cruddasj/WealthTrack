function serializeBackup(selected: Profile[], currentId: Profile["id"], font: string, password: string) {
  const activeId =
    selected.find((p) => p.id == currentId)?.id ?? selected[0].id;
  const exportProfiles = selected.map(profile => ({
    ...profile,
    ...normalizeBackupProfile(profile),
  }));
  const dataToExport = {
    schemaVersion: BACKUP_VERSION,
    appVersion: RUNNING_VERSION,
    exportedAt: new Date().toISOString(),
    currency: "GBP",
    profiles: exportProfiles,
    font,
    activeProfileId: activeId,
  };
  let payload = JSON.stringify(dataToExport);
  if (password)
    payload = CryptoJS.AES.encrypt(payload, password).toString();
  return payload;
}
