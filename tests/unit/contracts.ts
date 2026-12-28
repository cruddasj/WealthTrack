// Compile-only regression checks. Removing a constraint makes tsc reject
// the corresponding unused @ts-expect-error directive.
function checkContracts(snapshot: Snapshot, asset: Asset) {
  Forecast.monthlyRate(asset.return ?? 0);
  // @ts-expect-error Historical snapshots may have no debt-adjusted balance.
  const unsafeBalance: number = snapshot.netWorth;
  // @ts-expect-error Form strings must be converted before compounding.
  Forecast.monthlyRate("5");
  // @ts-expect-error A savings account is not a loan.
  Forecast.loanMonth(asset, 100, 1);
  return unsafeBalance;
}
