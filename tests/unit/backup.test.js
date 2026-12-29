const checkBackup = require('../../scripts/validate-backup.cjs');
const example = require('../../examples/financial-import.json');
const app = require('../../src/js/app.js');
const parse = data => app.parseImportPayload(JSON.stringify(data), '');

test('the example passes validation and retains valuation details on import', () => {
  expect(checkBackup(example)).toBeNull();
  expect(parse(example).profiles[0].assets[0]).toMatchObject(example.profiles[0].assets[0]);
});

test.each([
  ['unsupported version', data => data.schemaVersion++],
  ['unsupported currency', data => { data.currency = 'USD'; }],
  ['missing active profile', data => { data.activeProfileId = 99; }],
  ['duplicate asset', data => data.profiles[0].assets.push(data.profiles[0].assets[0])],
  ['duplicate profile', data => data.profiles.push(data.profiles[0])],
  ['invalid date', data => { data.profiles[0].assets[0].valuationDate = '2026-02-30'; }],
])('rejects %s before import', (_, change) => {
  const data = JSON.parse(JSON.stringify(example));
  change(data);
  expect(checkBackup(data)).toBeTruthy();
  expect(() => parse(data)).toThrow();
});

test('legacy imports receive an identifier without inventing a valuation date', () => {
  const asset = parse({ assets: [{ name: 'Saver', value: 10 }] }).profiles[0].assets[0];
  expect(asset).toMatchObject({ assetKey: expect.any(String), dataSource: 'imported', valuationDate: null });
});

test('the schema checks financial amounts and contribution schedules', () => {
  const data = JSON.parse(JSON.stringify(example));
  data.profiles[0].expenses = [{ name: 'Example', amount: 'unknown' }];
  expect(checkBackup(data)).toContain('amount');
  data.profiles[0].expenses = [];
  data.profiles[0].assets[0].frequency = 'sometimes';
  expect(checkBackup(data)).toContain('frequency');
  data.profiles[0].assets[0].frequency = 'monthly';
  data.profiles[0].assets[0].depositLimit = -1;
  expect(checkBackup(data)).toContain('depositLimit');
});

test('stored profiles and backups resolve legacy fields and defaults consistently', () => {
  const legacy = {
    id: 7, name: 'Example', fireWithdrawalRate: -1, fireProjectionYears: 0,
    fireForecastInflation: 0, inflationRate: 0, scenarioEventsEnabled: false,
    passiveIncomeSelection: [17, 17, 23], currencyCode: 'GBP',
  };
  const stored = app.migrateStoredProfile({ ...legacy }, 0);
  expect(stored).toMatchObject({
    fireWithdrawalRate: 4, fireProjectionYears: 30, fireForecastInflation: 0,
    inflationRate: 0, scenarioEventsEnabled: false, passiveIncomeAssetSelection: [17, 23],
  });
  expect(stored).not.toHaveProperty('currencyCode');
  expect(stored).not.toHaveProperty('passiveIncomeSelection');
  expect(stored).toEqual(app.normalizeImportedProfile(legacy));
  const exported = app.serializeBackup([stored], 7, 'Open Sans', '');
  expect(app.parseImportPayload(exported, '').profiles[0]).toEqual(stored);
});

test('fresh profiles never share mutable collections', () => {
  const first = app.normalizeProfile({ name: 'First' });
  const second = app.normalizeProfile({ name: 'Second' });
  for (const key of ['assets', 'liabilities', 'incomes', 'expenses', 'snapshots', 'simEvents']) {
    expect(first[key]).not.toBe(second[key]);
  }
});

test('merge by key keeps names, schedules and missing assets unless explicitly changed', () => {
  const profile = parse(example).profiles[0];
  const asset = profile.assets[0];
  const local = { ...profile, assets: [{ ...asset, name: 'Renamed', value: 200,
    valuationDate: '2026-01-03', return: 4, originalDeposit: 50 }, { name: 'Other', value: 5 }] };
  const plan = app.importChanges(local, profile);
  expect(plan.absent).toEqual(['Other']);
  expect(plan.changes[0].detail).toContain('Older valuation');
  expect(app.applyImportChanges(local, plan.changes)).toEqual(local);
  plan.changes[0].selected = true;
  const merged = app.applyImportChanges(local, plan.changes);
  expect(merged.assets[0]).toMatchObject({ name: 'Renamed', value: 100, return: 4, originalDeposit: 50 });
  expect(local.assets[0].value).toBe(200);
  expect(merged.assets[1]).toEqual(local.assets[1]);
});

test('new IDs with matching names and conflicting snapshots never overwrite local records', () => {
  const profile = parse(example).profiles[0];
  const snapshot = { name: 'Saved', date: '2025-01-01', assets: [], value: 1 };
  const local = { ...profile, snapshots: [snapshot], assets: [{ ...profile.assets[0], assetKey: 'other' }] };
  const plan = app.importChanges(local, { ...profile, snapshots: [{ ...snapshot, value: 2 }] });
  expect(plan.changes[0].detail).toContain('Same name');
  expect(plan.changes[1].apply).toBeUndefined();
  expect(app.applyImportChanges(local, plan.changes)).toEqual(local);
  plan.changes[0].selected = true;
  const merged = app.applyImportChanges(local, plan.changes);
  expect(merged.assets).toHaveLength(2);
  expect(merged.assets[0].dateAdded).not.toBe(merged.assets[1].dateAdded);
});

test('same-date and undated balances require opt-in and contribution changes recalculate monthly amounts', () => {
  const profile = parse(example).profiles[0];
  const current = profile.assets[0];
  for (const valuationDate of [null, current.valuationDate]) {
    const asset = { ...current, valuationDate, value: 250, frequency: 'quarterly', originalDeposit: 120 };
    const plan = app.importChanges(profile, { ...profile, assets: [asset] });
    expect(plan.changes.map(change => change.selected)).toEqual([false, false]);
    plan.changes[1].selected = true;
    const result = app.applyImportChanges(profile, plan.changes);
    expect(result.assets[0]).toMatchObject({ value: 100, monthlyDeposit: 40, depositLimit: 12 });
  }
});
