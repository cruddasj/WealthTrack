import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.describe('Calculators', () => {
  test.beforeEach(async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');
    // Navigate to Calculators section
    await page.locator('nav').locator('button', { hasText: 'Calculators' }).click({ force: true });
    await expect(page.locator('#calculators')).toHaveClass(/active/);
  });

  test('UK Take Home Pay calculator', async ({ page }) => {
    await expandCard(page, 'UK Take Home Pay');
    await page.fill('#take-home-income', '50000');
    await page.selectOption('#take-home-frequency', 'annual');
    await page.click('#takeHomePayForm button[type="submit"]');

    const result = page.locator('#takeHomeResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Estimated take home');
    await expect(result).toContainText('£39,520.12');
    await page.fill('#take-home-bonus', '5000');
    await page.click('#takeHomePayForm button[type="submit"]');
    await expect(result.locator('tr').filter({ hasText: 'Gross income' })).toContainText('£55,000.00');
    await expect(result).toContainText('Bonus month');
    await page.fill('#take-home-tax-code', 'S1257L');
    await page.click('#takeHomePayForm button[type="submit"]');
    await expect(result).toContainText('Unsupported tax code');
  });

  test('monthly and yearly gross pension contributions give the same payslip', async ({ page }) => {
    await expandCard(page, 'UK Take Home Pay');
    await page.fill('#take-home-bonus', '1000');
    const result = page.locator('#takeHomeResult');
    const calculate = async (unit: string, amount: string) => {
      await page.selectOption('#take-home-sacrifice-type', unit);
      await page.fill('#take-home-sacrifice', amount);
      await page.click('#takeHomePayForm button[type="submit"]');
      return result.textContent();
    };
    for (const method of ['sacrifice', 'relief']) {
      await page.selectOption('#take-home-pension-method', method);
      await page.selectOption('#take-home-frequency', 'annual');
      await page.fill('#take-home-income', '48000');
      const annual = await calculate('amount', '2400');
      expect(annual).toContain('£2,400.00');
      expect(await calculate('monthly', '200')).toEqual(annual);
      await page.selectOption('#take-home-frequency', 'monthly');
      await page.fill('#take-home-income', '4000');
      expect(await calculate('monthly', '200')).toEqual(annual);
      expect(await calculate('monthly', '4001')).toContain('cannot exceed regular gross pay');
    }
  });

  test('UK Tax Impact Estimator', async ({ page }) => {
    await expandCard(page, 'UK Tax Impact Estimator');
    await page.fill('#taxAssetValue', '10000');
    await page.fill('#taxAssetReturn', '5');
    await page.selectOption('#taxAssetTreatment', 'dividend');
    await page.click('#taxImpactForm button[type="submit"]');

    const result = page.locator('#taxCalculatorResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Estimated tax due: £0.00');
    await page.selectOption('#taxAssetTreatment', 'rental-profit');
    await page.click('#taxImpactForm button[type="submit"]');
    await expect(result).toContainText('Estimated tax due: £100.00');
  });

  test('Share Target Profit (%) calculator', async ({ page }) => {
    await expandCard(page, 'Share Target Profit (%)');
    await page.fill('#stock-price', '100');
    await page.fill('#target-return', '10');
    await page.click('#stockProfitForm button[type="submit"]');

    const result = page.locator('#stockProfitResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Required Sale Price: 110.55p');
  });

  test('Share Target Profit (£) calculator', async ({ page }) => {
    await expandCard(page, 'Share Target Profit (£)');
    await page.fill('#stock-price-profit', '100');
    await page.fill('#stock-shares-profit', '1000');
    await page.fill('#target-profit', '500');
    await page.click('#stockProfitAmountForm button[type="submit"]');

    const result = page.locator('#stockProfitAmountResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Required Sale Price: 150.50p');
    await page.fill('#stock-shares-profit', '0');
    await page.click('#stockProfitAmountForm button[type="submit"]');
    await expect(result).toContainText('positive price and share count');
  });

  test('Compound Interest calculator', async ({ page }) => {
    await expandCard(page, 'Compound Interest');
    await page.fill('#ci-principal', '1000');
    await page.fill('#ci-rate', '5');
    await page.fill('#ci-years', '10');
    await page.fill('#ci-contribution', '100');
    await page.click('#compoundForm button[type="submit"]');

    const result = page.locator('#compoundResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Future Value');

    // The interest interval must never change the number of monthly deposits.
    await page.fill('#ci-rate', '0');
    await page.fill('#ci-years', '1');
    await page.selectOption('#ci-frequency', 'daily');
    await page.click('#compoundForm button[type="submit"]');
    await expect(result).toContainText('£2,200');
  });

  test('Simple Interest calculator', async ({ page }) => {
    await expandCard(page, 'Simple Interest');
    await page.fill('#si-principal', '1000');
    await page.fill('#si-rate', '5');
    await page.fill('#si-years', '10');
    await page.click('#simpleInterestForm button[type="submit"]');

    const result = page.locator('#simpleInterestResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Future Value');
  });

  test('Passive Income Target calculator', async ({ page }) => {
    await expandCard(page, 'Passive Income Target');
    await page.fill('#passive-income-amount', '1000');
    await page.selectOption('#passive-income-frequency', 'monthly');
    await page.fill('#passive-income-return', '4');
    await page.click('#passiveIncomeTargetForm button[type="submit"]');

    const result = page.locator('#passiveIncomeTargetResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Investment needed');
  });

  test('Interest Rate Difference calculator', async ({ page }) => {
    await expandCard(page, 'Interest Rate Difference');
    await page.fill('#interest-difference-amount', '10000');
    await page.fill('#interest-rate-a', '3');
    await page.fill('#interest-rate-b', '4');
    await page.click('#interestRateDifferenceForm button[type="submit"]');

    const result = page.locator('#interestDifferenceResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Yearly interest comparison');
  });

  test('FIRE (Simple) calculator', async ({ page }) => {
    await expandCard(page, 'FIRE (Simple)');
    await page.fill('#fireLivingExpenses', '30000');
    await page.selectOption('#fireExpensesFrequency', 'annual');
    await page.fill('#fireWithdrawalRate', '4');
    await page.click('#fireForm button[type="submit"]');

    const result = page.locator('#fireResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('£750,000.00');
  });
});
