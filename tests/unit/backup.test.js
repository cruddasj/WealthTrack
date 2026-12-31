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

describe('profile import planning', () => {
  const backup = { activeProfileId: 1, versioned: true, font: 'Lato' };
  const local = parse(example).profiles[0];
  const other = { ...local, id: 2, name: 'Other' };

  test('add resolves collisions once and activates the reviewed copy', () => {
    const plan = app.planImport([local], [local], 'add', backup);
    const result = plan.result(1);
    expect(result.activeId).not.toBe(local.id);
    expect(result.profiles[1]).toMatchObject({ id: result.activeId, name: 'Example (2)' });
    expect(result.profiles[1]).toBe(plan.reviews[0].copy);
    expect(result.font).toBeUndefined();
  });

  test('replace reports lost snapshots and profiles and uses the backup font', () => {
    const original = { ...local, snapshots: [{ date: '2026-01-01' }] };
    const plan = app.planImport([original, other], [local], 'replace', backup);
    expect(plan.removed).toEqual([other]);
    expect(plan.reviews[0].lost).toBe(1);
    expect(plan.result(2)).toMatchObject({ activeId: 1, font: 'Lato', profiles: [local] });
  });

  test('merge only applies reviewed selections and retains the active profile', () => {
    const incoming = { ...local, assets: [{ ...local.assets[0], value: 200, valuationDate: '2026-02-01' }] };
    const plan = app.planImport([local, other], [incoming], 'merge', backup);
    expect(plan.selectionCount()).toBe(1);
    expect(plan.result(2).profiles[0].assets[0].value).toBe(200);
    plan.reviews[0].comparison.changes[0].selected = false;
    expect(plan.selectionCount()).toBe(0);
    expect(plan.result(2)).toEqual({ profiles: [local, other], activeId: 2 });
    expect(local.assets[0].value).toBe(100);
    expect(() => app.planImport([local], [incoming], 'merge', { versioned: false })).toThrow(/versioned/);
  });
});

describe('import recovery policy', () => {
  const previous = { activeId: 1, profiles: [{ id: 1 }] };
  const next = { activeId: 2, profiles: [{ id: 2 }] };
  const store = () => ({ getItem: jest.fn(() => 'prior'), setItem: jest.fn(), removeItem: jest.fn() });

  test.each(['merge', 'replace'])('%s requires recovery even with an empty summary', mode => {
    const storage = store();
    storage.setItem.mockImplementation(() => { throw new Error('full'); });
    const apply = jest.fn();
    expect(app.runImportTransaction(previous, next, mode, '', storage, apply)).toBe('no-space');
    expect(apply).not.toHaveBeenCalled();
  });

  test('failed activation restores both the outgoing profiles and earlier recovery point', () => {
    const storage = store();
    const apply = jest.fn().mockImplementationOnce(() => { throw new Error('failed'); });
    expect(app.runImportTransaction(previous, next, 'replace', 'test', storage, apply)).toBe('restored');
    expect(apply).toHaveBeenLastCalledWith(previous);
    expect(storage.setItem).toHaveBeenLastCalledWith('wealthtrack:importRecovery', 'prior');
  });

  test('adding a copy leaves the recovery point alone even with a summary', () => {
    const storage = store();
    expect(app.runImportTransaction(previous, next, 'add', '1 added', storage, jest.fn())).toBe('saved');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });
});

test('guarantees survive export and require explicit approval to remove on update', () => {
  const profile = parse(example).profiles[0];
  const term = { rate: 4.5, until: '2028-02-29', scheduled: true, cash: true };
  profile.assets[0].guarantee = term;
  const backup = app.serializeBackup([profile], profile.id, 'Open Sans', '');
  expect(checkBackup(JSON.parse(backup))).toBeNull();
  const local = app.parseImportPayload(backup, '').profiles[0];
  expect(local.assets[0].guarantee).toEqual(term);
  const incoming = parse(example).profiles[0];
  expect(app.importChanges(local, incoming).changes).toHaveLength(0);
  incoming.assets[0].guarantee = null;
  const { changes } = app.importChanges(local, incoming);
  expect(changes).toHaveLength(1);
  expect(changes[0].selected).toBe(false);
  changes[0].selected = true;
  expect(app.applyImportChanges(local, changes).assets[0].guarantee).toBeNull();
});

test.each([
  { rate: 5, until: '2027-05-01', scheduled: 'yes' },
  { rate: 5 }, { rate: -1, until: '2027-05-01' }, { rate: 0, until: '2027-02-29' },
])('invalid guaranteed terms fail schema validation and import: %j', guarantee => {
  const data = JSON.parse(JSON.stringify(example));
  data.profiles[0].assets[0].guarantee = guarantee;
  expect(checkBackup(data)).toBeTruthy();
  expect(() => parse(data)).toThrow(/guaranteed return/);
});

test('a maturity payment date survives backup and needs approval to change or clear', () => {
  const local = parse(example).profiles[0];
  const incoming = parse(example).profiles[0];
  const date = '2028-02-29';
  incoming.assets[0].payoutAtMaturity = date;
  const backup = app.serializeBackup([incoming], incoming.id, 'Open Sans', '');
  expect(checkBackup(JSON.parse(backup))).toBeNull();
  const restored = app.parseImportPayload(backup, '').profiles[0];
  expect(restored.assets[0].payoutAtMaturity).toBe(date);
  const { changes } = app.importChanges(local, restored);
  expect(changes).toHaveLength(1);
  expect(changes[0].selected).toBe(false);
  changes[0].selected = true;
  expect(app.applyImportChanges(local, changes).assets[0].payoutAtMaturity).toBe(date);
  expect(app.importChanges(restored, local).changes).toHaveLength(0);
  local.assets[0].payoutAtMaturity = null;
  const removal = app.importChanges(restored, local).changes;
  expect(removal[0].selected).toBe(false);
  removal[0].selected = true;
  expect(app.applyImportChanges(restored, removal).assets[0].payoutAtMaturity).toBeNull();
  const invalid = JSON.parse(backup);
  invalid.profiles[0].assets[0].payoutAtMaturity = '2028-02-30';
  expect(checkBackup(invalid)).toBeTruthy();
  expect(() => parse(invalid)).toThrow(/maturity payout date/);
});

test('an explicit null expiry survives backup and can replace a dated guarantee', () => {
  const profile = parse(example).profiles[0];
  const open = { rate: 4.5, until: null };
  profile.assets[0].guarantee = open;
  const backup = app.serializeBackup([profile], profile.id, 'Open Sans', '');
  expect(checkBackup(JSON.parse(backup))).toBeNull();
  const incoming = app.parseImportPayload(backup, '').profiles[0];
  expect(incoming.assets[0].guarantee).toEqual(open);
  profile.assets[0].guarantee = { rate: 4.5, until: '2030-01-01' };
  const { changes } = app.importChanges(profile, incoming);
  const change = changes.find(item => item.label.includes('Guaranteed return'));
  expect(change.detail).toContain('4.5% with no end date');
  change.selected = true;
  expect(app.applyImportChanges(profile, changes).assets[0].guarantee).toEqual(open);
});
