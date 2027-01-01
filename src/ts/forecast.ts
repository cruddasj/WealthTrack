// Pure calculations shared by the browser and Jest. Percentages enter as 5 for 5%.
const Forecast = (() => {
  function monthlyRate(annualReturn: number) {
    // Twelve monthly factors must multiply to the quoted annual growth factor.
    return Math.expm1(Math.log1p(Math.max(-1, annualReturn / 100)) / 12);
  }

  function calculateFutureValueFreq(principal: number, monthlyPayment: number, nominalRate: number, years: number, periodsPerYear = 12) {
    // Interest crediting can vary independently of the monthly savings schedule.
    const m = periodsPerYear || 12;
    const logMonthly = Math.log1p(nominalRate / 100 / m) * m / 12;
    const months = Math.round(years * 12);
    if (!months) return principal;
    if (!logMonthly) return principal + monthlyPayment * months;
    const growth = Math.expm1(logMonthly * months);
    return principal * (1 + growth) + monthlyPayment * growth / Math.expm1(logMonthly);
  }

  // annualReturn is already net of the opening fee. For capped accounts
  // restore the pre-fee rate and compare two equivalent monthly charges.
  // With annual growth r, a fixed month-end charge c reduces the year-end
  // balance by c * r / monthlyRate. Set that reduction to the cash cap.
  function growthStep(annualReturn: number, fee?: Fee | null, months = 1): (balance: number) => number {
    if (!(fee && fee.annualFeeCap > 0 && fee.annualFeeRate > 0)) {
      const factor = (1 + monthlyRate(annualReturn)) ** months;
      return balance => balance * factor;
    }
    const beforeFee = annualReturn + fee.annualFeeEffectiveRate;
    const r = Math.max(-1, beforeFee / 100);
    const fraction = months / 12;
    const growth = Math.expm1(Math.log1p(r) * fraction);
    const charge = fee.annualFeeCap * (r === 0 ? fraction : growth / r);
    const proportional = Math.max(0, 1 + r - fee.annualFeeRate / 100) ** fraction;
    return balance => balance <= 0 ? balance * (1 + growth)
      : Math.max(balance * proportional, balance * (1 + growth) - charge);
  }

  // Share the same split-month compounding with snapshot growth calculations.
  function periodGrowth(rate: number, fee?: Fee, fixed?: Projection["fixed"]) {
    const normal = growthStep(rate, fee);
    const guaranteed = fixed && growthStep(fixed.rate, fixed.fee);
    return (balance: number, from: number, to: number) => {
      if (!fixed || !guaranteed || from >= fixed.end) return normal(balance);
      if (to <= fixed.end) return guaranteed(balance);
      const fraction = (fixed.end - from) / (to - from);
      const atExpiry = growthStep(fixed.rate, fixed.fee, fraction)(balance);
      return growthStep(rate, fee, 1 - fraction)(atExpiry);
    };
  }

  function projectAsset({ opening, annualReturn, fee, fixed, start, times, deposits, events, transferAtMaturity, cashFrom = Infinity }: Projection) {
    const applyGrowth = periodGrowth(annualReturn, fee, fixed);
    let balance = opening;
    let next = 0;
    return times.map((time, i) => {
      if (time < start) return 0;
      if (i > 0 && times[i - 1] >= start && i <= cashFrom) {
        balance = applyGrowth(balance, times[i - 1], time);
      }
      balance += deposits[i];
      while (next < events.length && events[next].date <= time) {
        const event = events[next++];
        if (event.date < start) continue;
        balance = event.isPercent ? balance * (1 + event.amount / 100) : balance + event.amount;
      }
      if (transferAtMaturity && i === cashFrom) {
        transferAtMaturity(balance);
        balance = 0;
      }
      return balance;
    });
  }

  // Loan rates are nominal, charged monthly. Repayments follow their own cadence.
  const loanInterval = (loan: Liability) => loan.frequency === "quarterly" ? 3 : loan.frequency === "yearly" ? 12 : 1;

  function loanMonth(loan: Liability, balance: number, month: number) {
    const interval = loanInterval(loan);
    const scheduled = loan.frequency === "none"
      ? loan.monthlyPayment || 0
      : loan.originalPayment || (loan.monthlyPayment || 0) * interval;
    const due = Math.max(0, balance * (1 + (loan.interest || 0) / 1200));
    const payment = month % interval === 0 ? Math.min(due, scheduled) : 0;
    return { balance: due - payment, payment };
  }

  // Average the next scheduled payment over its normal frequency. Use
  // the same interest and final-payment cap as the balance projection.
  function averageRepayment(loan: Liability, balance: number, elapsed: number) {
    const interval = loanInterval(loan);
    const due = elapsed + interval - elapsed % interval;
    for (let month = elapsed + 1; month < due; month++) {
      balance = loanMonth(loan, balance, month).balance;
    }
    return loanMonth(loan, balance, due).payment / interval;
  }

  function elapsedMonths(start: number, end: number) {
    const a = new Date(start);
    const b = new Date(end);
    const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    const lastDay = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
    return Math.max(0, months - (b.getDate() < Math.min(a.getDate(), lastDay) ? 1 : 0));
  }

  // Count calendar days so a clock change cannot distort the fraction.
  function dayNumber(date: Date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  }

  function snapshotAt(snapshot: Snapshot, now: Date): { date: Date; value: number; expired?: boolean; legacy?: boolean } | null {
    const series = snapshot.forecast || snapshot.expectedForecast || [];
    const points = series
      .filter(point => point?.date != null && point.value != null)
      .map(point => ({
        date: new Date(point.date), value: Number(point.value), growth: point.growth,
      }))
      .filter(point => Number.isFinite(+point.date) && Number.isFinite(point.value))
      .sort((a, b) => +a.date - +b.date);
    if (!points.length) return null;
    const day = dayNumber(now);
    const captured = new Date(snapshot.date);
    const start = dayNumber(captured);
    const last = points[points.length - 1];
    if (day < start) return null;
    if (day > dayNumber(last.date)) return { ...last, expired: true };

    const index = points.findLastIndex(point => dayNumber(point.date) <= day);
    if (index < 0) return null;
    const previous = points[index];
    const opening = dayNumber(previous.date) <= start;
    const date = opening ? captured : previous.date;
    const value = opening && snapshot.netWorth != null && Number.isFinite(snapshot.netWorth) ? snapshot.netWorth : previous.value;
    if (day === dayNumber(date)) return { date, value };

    const next = points[index + 1];
    // Old snapshots cannot distinguish a deposit from an investment return.
    if (next?.growth == null || !Number.isFinite(next.growth)) return { date, value, legacy: true };
    const fraction = (day - dayNumber(date)) / (dayNumber(next.date) - dayNumber(date));
    return { date: now, value: value + fraction * next.growth };
  }

  return { snapshotAt, monthlyRate, growthStep, periodGrowth, calculateFutureValueFreq, projectAsset, loanMonth, averageRepayment, elapsedMonths };
})();

if (typeof module !== "undefined") module.exports = Forecast;
