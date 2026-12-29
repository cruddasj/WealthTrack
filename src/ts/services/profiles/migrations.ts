function loadLegacyProfile(): Profile {
  return normalizeProfile({
    id: Date.now(),
    name: "Default",
    assets: load(LS.assets, []),
    liabilities: load(LS.liabs, []),
    snapshots: load(LS.snaps, []),
    simEvents: load(LS.events, []),
    goalValue: +localStorage.getItem(LS.goal),
    goalTargetDate: +localStorage.getItem(LS.goalDate),
    themeChoice: currentThemeChoice,
    darkMode: isDarkMode,
  });
}

function migrateStoredProfile(profile: Profile, index: number): Profile {
  // Only local records inherit this device's theme. Keep additional stored fields.
  const normalized = normalizeProfile({
    ...profile,
    themeChoice: profile.themeChoice || currentThemeChoice,
    darkMode: profile.darkMode ?? isDarkMode,
  }, index);
  delete profile.currencyCode;
  delete profile.currency;
  delete profile.passiveIncomeSelection;
  return Object.assign(profile, normalized);
}
