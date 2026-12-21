// Pure calculations shared by the browser and Jest. Percentages enter as 5 for 5%.
const Forecast = (() => {
  function monthlyRate(annualReturn) {
    // Twelve monthly factors must multiply to the quoted annual growth factor.
    return Math.expm1(Math.log1p(Math.max(-1, annualReturn / 100)) / 12);
  }

  function calculateFutureValueFreq(principal, monthlyPayment, nominalRate, years, periodsPerYear = 12) {
    // Interest crediting can vary independently of the monthly savings schedule.
    const m = periodsPerYear || 12;
    const logMonthly = Math.log1p(nominalRate / 100 / m) * m / 12;
    const months = Math.round(years * 12);
    if (!months) return principal;
    if (!logMonthly) return principal + monthlyPayment * months;
    const growth = Math.expm1(logMonthly * months);
    return principal * (1 + growth) + monthlyPayment * growth / Math.expm1(logMonthly);
  }

  function projectAsset({ opening, annualReturn, start, times, deposits, events }) {
    const factor = 1 + monthlyRate(annualReturn);
    let balance = opening;
    let next = 0;
    return times.map((time, i) => {
      if (time < start) return 0;
      if (i > 0 && times[i - 1] >= start) balance *= factor;
      balance += deposits[i];
      while (next < events.length && events[next].date <= time) {
        const event = events[next++];
        if (event.date < start) continue;
        balance = event.isPercent ? balance * (1 + event.amount / 100) : balance + event.amount;
      }
      return balance;
    });
  }

  // Loan rates are nominal, charged monthly. Repayments follow their own cadence.
  function loanMonth(loan, balance, month) {
    const interval = { quarterly: 3, yearly: 12 }[loan.frequency] || 1;
    const scheduled = loan.frequency === "none"
      ? loan.monthlyPayment || 0
      : loan.originalPayment || (loan.monthlyPayment || 0) * interval;
    const due = Math.max(0, balance * (1 + (loan.interest || 0) / 1200));
    const payment = month % interval === 0 ? Math.min(due, scheduled) : 0;
    return { balance: due - payment, payment };
  }

  function elapsedMonths(start, end) {
    const a = new Date(start);
    const b = new Date(end);
    const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    const lastDay = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
    return Math.max(0, months - (b.getDate() < Math.min(a.getDate(), lastDay) ? 1 : 0));
  }

  return { monthlyRate, calculateFutureValueFreq, projectAsset, loanMonth, elapsedMonths };
})();

if (typeof module !== "undefined") module.exports = Forecast;
