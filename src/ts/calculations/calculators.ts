function simpleInterestBreakdown(principal: number, rate: number, years: number) {
  const annual = principal * (rate / 100);
  const totalInterest = annual * years;
  return {
    annual, totalInterest, total: principal + totalInterest,
    daily: annual / 365.25, weekly: annual / 52, monthly: annual / 12,
  };
}

// Share prices are in pence. Target profit is in pounds.
function salePriceForReturn(price: number, tax: number, target: number) {
  return price * (1 + tax / 100) * (1 + target / 100);
}

function salePriceForProfit(price: number, tax: number, shares: number, profit: number) {
  const costPerShare = (price / 100) * (1 + tax / 100);
  const totalCost = costPerShare * shares;
  return {
    salePrice: ((totalCost + profit) / shares) * 100,
    returnPct: (profit / totalCost) * 100,
  };
}
