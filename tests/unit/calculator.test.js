const { calculateFutureValueFreq } = require('../../src/js/forecast.js');
const app = require('../../src/js/utilities.js');

describe('Calculator Functions', () => {
  test('calculatePersonalAllowance', () => {
    // Basic allowance
    expect(app.calculatePersonalAllowance('1257L', 50000)).toBe(12570);
    // Over 100k taper start
    expect(app.calculatePersonalAllowance('1257L', 110000)).toBe(12570 - (10000 / 2));
    expect(app.calculatePersonalAllowance('1257L', 150000)).toBe(0);
  });

  test('calculateUkIncomeTax', () => {
    // From earlier: taxable basic band 37700, higher 125140
    const pa = 12570;
    expect(app.calculateUkIncomeTax(10000, pa)).toBe(0);
    expect(app.calculateUkIncomeTax(30000, pa)).toBeCloseTo(3486, 2);
    expect(app.calculateUkIncomeTax(60000, pa)).toBeCloseTo(11432, 2);

    // Test with custom thresholds
    const customThresholds = { basicLimit: 20000, higherLimit: 50000 };
    expect(app.calculateUkIncomeTax(60000, 10000, customThresholds)).toBeGreaterThan(0);

    // Test with missing cfg properties (though it defaults)
    expect(app.calculateUkIncomeTax(60000, 10000, {})).toBeGreaterThan(0);
  });

  test('calculateUkNi', () => {
    expect(app.calculateUkNi(10000)).toBe(0);
    expect(app.calculateUkNi(30000)).toBeCloseTo(1394.4, 2);
    expect(app.calculateUkNi(60000)).toBeCloseTo(3210.6, 2);

    // Test with custom thresholds
    const customThresholds = { primaryNiThreshold: 5000, upperNiThreshold: 20000 };
    expect(app.calculateUkNi(30000, customThresholds)).toBeGreaterThan(0);
  });

  test('calculateStudentLoanRepayment', () => {
    expect(app.calculateStudentLoanRepayment(50000, 'none')).toBe(0);
    expect(app.calculateStudentLoanRepayment(2750, 'plan1')).toBe(45);
    expect(app.calculateStudentLoanRepayment(2000, 'plan1')).toBe(0);

    // Cover missing planKey
    expect(app.calculateStudentLoanRepayment(50000, 'unknown')).toBe(0);
  });

  test('calculateFutureValueFreq', () => {
    // P, monthlyContribution, nominalRate, years, periodsPerYear
    // $1000, 0 cont, 5% rate, 1 year, 1 period/yr
    const fv = calculateFutureValueFreq(1000, 0, 5, 1, 1);
    expect(fv).toBeCloseTo(1050, 2);

    // With regular contributions: $1000, $100/mo, 5% annual, 1 year, 12 periods/yr
    const fvWithPmts = calculateFutureValueFreq(1000, 100, 5, 1, 12);
    expect(fvWithPmts).toBeGreaterThan(1050 + 1200); // Actually with interest it will be a bit more

    // With 0 rate
    expect(calculateFutureValueFreq(1000, 100, 0, 1, 12)).toBe(1000 + 100 * 12);
  });

  test('calculateStudentLoanRepayment includes all supported plans', () => {
    expect(app.calculateStudentLoanRepayment(3000, 'plan4')).toBe(16);
    expect(app.calculateStudentLoanRepayment(3000, 'plan5')).toBe(82);
    expect(app.calculateStudentLoanRepayment(3000, 'postgrad')).toBe(75);
  });

  test('calculateUkIncomeTax and calculateUkNi respect fallback thresholds', () => {
    const tax = app.calculateUkIncomeTax(70000, 12570, { basicLimit: 37700, higherLimit: 80000 });
    const ni = app.calculateUkNi(70000, { primaryNiThreshold: 10000, upperNiThreshold: 50000 });
    expect(tax).toBeGreaterThan(0);
    expect(ni).toBeGreaterThan(0);
  });

  test('calculateUkNi falls back to default threshold values when config keys are missing', () => {
    const withEmptyConfig = app.calculateUkNi(20000, {});
    const withDefaultConfig = app.calculateUkNi(20000);
    expect(withEmptyConfig).toBeCloseTo(withDefaultConfig, 2);

    const withOnlyPrimaryThreshold = app.calculateUkNi(60000, { primaryNiThreshold: 10000 });
    expect(withOnlyPrimaryThreshold).toBeGreaterThan(withDefaultConfig);
  });

  test('calculateFutureValueFreq uses monthly defaults when periods are omitted or zero', () => {
    expect(calculateFutureValueFreq(1000, 100, 0, 1)).toBe(2200);
    expect(calculateFutureValueFreq(1000, 100, 0, 1, 0)).toBe(2200);
  });
});

describe('Monthly employment estimates', () => {
  test.each([
    [12570, 0], [50270, 7540], [100000, 27432],
    [110000, 33432], [125140, 42516], [135140, 47016],
  ])('standard allowance and taxable bands on £%i', (salary, tax) => {
    expect(app.calculateTakeHome({ salary }).yearly.incomeTax).toBeCloseTo(tax, 2);
  });

  test.each([['BR', 12000], ['D0', 24000], ['D1', 27000], ['NT', 0], ['0T', 16460]])(
    '%s does not grant a personal allowance', (code, tax) => {
      expect(app.calculateTakeHome({ salary: 60000, code }).yearly.incomeTax).toBe(tax);
    });

  test('relief at source restores the allowance and extends the basic band without reducing NI', () => {
    const salary = 110000;
    const pay = app.calculateTakeHome({ salary, pension: 10000, method: 'relief' }).yearly;
    expect(pay.taxable).toBe(97430);
    expect(pay.incomeTax).toBe(47700 * 0.2 + 49730 * 0.4);
    expect(pay.ni).toBe(app.calculateTakeHome({ salary }).yearly.ni);
    expect(pay.topUp).toBe(2000);
    expect(pay.net).toBeCloseTo(salary - 8000 - pay.incomeTax - pay.ni, 2);
  });

  test('salary sacrifice reduces pay before all deductions', () => {
    const sacrificed = app.calculateTakeHome({ salary: 60000, pension: 10000, plan: 'plan2' });
    const equivalent = app.calculateTakeHome({ salary: 50000, plan: 'plan2' });
    expect(sacrificed.yearly.net).toBe(equivalent.yearly.net);
  });

  test('year includes the bonus once, with NI and loan assessed per pay period', () => {
    const { yearly, monthly, withBonus } = app.calculateTakeHome({ salary: 24000, bonus: 5000, plan: 'plan2' });
    expect(yearly.gross).toBe(29000);
    expect(monthly.loan).toBe(0);
    expect(withBonus.loan).toBe(409);
    expect(yearly.loan).toBe(409);
    expect(monthly.ni).toBeCloseTo(76.16, 2);
    expect(withBonus.ni).toBeCloseTo(307.5, 2);
    expect(yearly.net).toBeCloseTo(29000 - 3286 - 11 * 76.16 - 307.5 - 409, 2);
    expect(yearly.net).toBeCloseTo(11 * monthly.net + withBonus.net, 8);
  });

  test.each([
    ['plan1', 74, 68], ['plan2', 56, 49], ['plan4', 24, 16],
    ['plan5', 0, 82], ['postgrad', 75, 75],
  ])('loan thresholds for %s at £3,000 monthly', (plan, previous, current) => {
    expect(app.calculateStudentLoanRepayment(3000, plan, app.getTaxYearConfig(2025))).toBe(previous);
    expect(app.calculateStudentLoanRepayment(3000, plan, app.getTaxYearConfig(2026))).toBe(current);
  });
});

describe('Calculator functions without form inputs', () => {
  const app = require('../../src/js/app.js');

  test('simple interest uses the original balance each year', () => {
    expect(app.simpleInterestBreakdown(1200, 5, 2)).toMatchObject({
      annual: 60, monthly: 5, totalInterest: 120, total: 1320,
    });
  });

  test('share targets include purchase tax and convert pounds to pence', () => {
    expect(app.salePriceForReturn(200, 0.5, 10)).toBeCloseTo(221.1);
    const result = app.salePriceForProfit(200, 0.5, 100, 20.1);
    expect(result.salePrice).toBeCloseTo(221.1);
    expect(result.returnPct).toBeCloseTo(10);
  });
});
