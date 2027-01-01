const app = require('../../src/js/app.js');

describe('Financial review', () => {
  const day = (month, date = 1) => +new Date(2027, month, date);
  const dates = [0, 1, 2, 3, 4].map(m => day(m));
  const key = '11111111-1111-4111-8111-111111111111';
  const target = { assetKey: key, dateAdded: day(-2), name: 'Cash ISA', value: 100, return: 0 };
  const saver = {
    assetKey: '22222222-2222-4222-8222-222222222222',
    dateAdded: day(0), value: 1000, name: 'Saver', frequency: 'monthly', originalDeposit: 20,
    depositLimit: 2, guarantee: { rate: 0, until: '2027-02-28', cash: true, balanceTo: key, depositTo: key },
  };
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(day(0));
    app.invalidateTaxCache();
  });
  afterEach(() => jest.useRealTimers());

  test.each([false, true])('transfers once without creating money or using income twice, reverse=%s', reverse => {
    const holdings = reverse ? [saver, target] : [target, saver];
    app.setAssets(holdings);
    const result = app.projectPortfolio(holdings, dates, [], ['low', 'base', 'high'], true);
    expect(result.transfers).toEqual([0, 20, 20, 20, 20]);
    for (const scenario of ['low', 'base', 'high']) {
      expect(result.totals[scenario]).toEqual([1100, 1120, 1140, 1160, 1180]);
      expect(result.details.find(d => d.name === 'Saver')[scenario]).toEqual([1000, 1020, 0, 0, 0]);
      expect(result.details.find(d => d.name === 'Cash ISA')[scenario]).toEqual([100, 100, 1140, 1160, 1180]);
    }
    expect(target.value).toBe(100);
  });

  test('destination earns its own rate after the forecast transfer', () => {
    const holdings = [{ ...target, return: 12, taxTreatment: 'none' }, saver];
    app.setAssets(holdings);
    const { totals } = app.projectPortfolio(holdings, dates, [], ['base']);
    expect(totals.base[3]).toBeCloseTo(totals.base[2] * (1.12 ** (1 / 12)) + 20);
  });

  test('passive estimates include the transfer once and exclude scheduled deposits', () => {
    const holdings = [saver, { ...target, return: 6 }];
    app.setAssets(holdings);
    const events = new Map();
    app.addPassiveTransfers(holdings, events, day(2));
    const result = app.passiveIncomeBreakdown(holdings, app.passivePeriod(day(2), null), events, true);
    const opening = 100 * (1.06 ** (2 / 12));
    expect(result.projected).toBeCloseTo((opening + 1000) * 0.06);
    expect(result.guaranteed).toBe(0);
  });

  test('stop honours the inclusive end date even with unlimited contributions', () => {
    const term = { ...saver, depositLimit: null, guarantee: { ...saver.guarantee, depositTo: 'stop' } };
    expect(app.maturityDeposits(term, dates, day(0), false).own).toEqual([0, 20, 20, 0, 0]);
    term.guarantee.until = '2027-02-27';
    expect(app.maturityDeposits(term, dates, day(0), false).own).toEqual([0, 20, 0, 0, 0]);
  });

  test('events include today, combine same-day maturity, and exclude open and disabled terms', () => {
    const profile = {
      assets: [{ ...saver, payoutAtMaturity: '2027-02-28' }, { ...target, guarantee: { rate: 3, until: null } }],
      liabilities: [{ name: 'Mortgage', rateEnd: '2027-01-01' }],
      simEvents: [{ name: 'Gift', date: day(0, 31), amount: 500 }], scenarioEventsEnabled: false,
    };
    expect(app.upcomingEvents(profile, day(0), 30).map(r => r.days)).toEqual([0]);
    profile.scenarioEventsEnabled = true;
    const events = app.upcomingEvents(profile, day(0), 60);
    expect(events.map(r => r.days)).toEqual([0, 30, 58]);
    expect(events[2].description).toContain('Return due');
    expect(events[2].description).toContain('Cash ISA');
    expect(app.upcomingEvents(profile, day(2), 90)).toHaveLength(0);
  });

  test('income history uses integer pennies and survives backup and merge', () => {
    const statement = {
      month: '2027-01', estimates: [{ key, name: target.name, pence: 1500 }],
      payments: [
        { key, kind: 'Interest', pence: 999, date: '2027-01-01' },
        { key, kind: 'Dividend', pence: 530, date: '2027-01-01' },
      ],
    };
    expect(app.incomeTotals(statement)).toEqual({ estimated: 1500, received: 1529, difference: 29 });
    const profile = app.normalizeProfile({ id: 1, name: 'Test', incomeMonths: [statement],
      assets: [target, saver].map(asset => ({ ...asset, valuationDate: null, dataSource: 'manual' })) });
    const saved = app.serializeBackup([profile], 1, '', '');
    expect(require('../../scripts/validate-backup.cjs')(JSON.parse(saved))).toBeNull();
    const restored = app.parseImportPayload(saved, '').profiles[0];
    const orphan = JSON.parse(saved);
    orphan.profiles[0].assets.shift();
    expect(() => app.parseImportPayload(JSON.stringify(orphan), '')).toThrow('destination');
    expect(restored.incomeMonths).toEqual([statement]);
    expect(restored.assets[1].guarantee).toEqual(saver.guarantee);
    const local = { ...restored, incomeMonths: [] };
    const changes = app.importChanges(local, restored).changes;
    changes.forEach(change => { change.selected = true; });
    expect(app.applyImportChanges(local, changes).incomeMonths).toEqual([statement]);
    expect(local.incomeMonths).toEqual([]);
    expect(() => app.validateIncomeMonths([statement, statement])).toThrow();
    expect(() => app.parseImportPayload(saved.replaceAll('2027-01-01', '2027-02-01'), '')).toThrow();
  });
});
