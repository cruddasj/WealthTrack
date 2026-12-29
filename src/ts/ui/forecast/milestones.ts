function updateForecastRecommendationsCard(
  labels = null,
  lowSeries = null,
  baseSeries = null,
  highSeries = null,
  currentNetWorth = calculateNetWorth(),
) {
  const container = $("forecastRecommendationsBody");
  if (!container) return;
  const arraysValid =
    Array.isArray(labels) &&
    Array.isArray(lowSeries) &&
    Array.isArray(baseSeries) &&
    Array.isArray(highSeries) &&
    labels.length > 0 &&
    labels.length === lowSeries.length &&
    labels.length === baseSeries.length &&
    labels.length === highSeries.length;

  if (!arraysValid) {
    container.innerHTML =
      '<p class="text-sm text-gray-600 dark:text-gray-300">Update your assets and rerun the forecast to see suggested milestones.</p>';
    return;
  }

  const horizons = [
    { years: 1, label: "In 1 year" },
    { years: 3, label: "In 3 years" },
    { years: 5, label: "In 5 years" },
  ];

  const segments = horizons
    .map((horizon) => {
      // Each series starts at month zero, regardless of today's day of month.
      const index = horizon.years * 12;
      const targetDate = labels[index];
      if (!targetDate) return null;
      const valueAt = series => series[index]?.y ?? series[index];
      const lowValue = valueAt(lowSeries);
      const baseValue = valueAt(baseSeries);
      const highValue = valueAt(highSeries);
      const milestone = calculateMilestone(lowValue, baseValue, highValue);
      if (!milestone) return null;
      const { average, milestoneTarget, milestoneSource, optimistic } = milestone;

      const scenarioBreakdown = [];
      if (Number.isFinite(lowValue))
        scenarioBreakdown.push({ label: "Low", value: lowValue });
      if (Number.isFinite(baseValue))
        scenarioBreakdown.push({ label: "Expected", value: baseValue });
      if (Number.isFinite(highValue))
        scenarioBreakdown.push({ label: "High", value: highValue });
      const scenarioSummary = scenarioBreakdown.length
        ? `
            <div class="space-y-0.5">
              <p class="text-xs font-medium text-gray-600 dark:text-gray-300">Scenario range:</p>
              ${scenarioBreakdown
                .map(
                  ({ label, value }) => `
                    <p class="text-xs text-gray-500 dark:text-gray-400 flex justify-between">
                      <span>${label}</span>
                      <span class="font-medium">${fmtCurrency(value)}</span>
                    </p>
                  `,
                )
                .join("")}
            </div>
          `.trim()
        : '<p class="text-xs text-gray-500 dark:text-gray-400">Scenario forecasts unavailable for this horizon.</p>';

      const averageSummary = `Average across scenarios: ${fmtCurrency(
        average,
      )}.`;

      const outlookLabel = optimistic
        ? "Optimistic stretch goal"
        : "Conservative baseline target";
      const outlookToneClass = optimistic
        ? "text-blue-700 dark:text-blue-200"
        : "text-slate-700 dark:text-slate-200";
      const outlookSummary = `Milestone outlook: <span class="font-semibold ${outlookToneClass}">${outlookLabel}</span>.`;

      let roundingSummary;
      if (milestoneSource === "stretch") {
        const highContext = Number.isFinite(highValue)
          ? ` Your high growth scenario reaches about ${fmtCurrency(
              highValue,
            )}, so this stretch remains plausible.`
          : "";
        roundingSummary = `Rounded up to the next £100,000 from ${fmtCurrency(
          average,
        )} to stay within reach of that stretch.${highContext}`;
      } else if (optimistic) {
        roundingSummary = `Rounded to the nearest £10,000 from ${fmtCurrency(
          average,
        )}, nudging the target slightly above the overall forecast average.`;
      } else {
        roundingSummary = `Rounded to the nearest £10,000 from ${fmtCurrency(
          average,
        )} to keep the target grounded.`;
      }

      const gap = milestoneTarget - currentNetWorth;
      const gapAmount = fmtCurrency(Math.abs(gap));
      const currentNetWorthFormatted = fmtCurrency(currentNetWorth);
      const statusClass =
        gap > 0
          ? "text-slate-700 dark:text-slate-200"
          : gap < 0
            ? "text-emerald-600 dark:text-emerald-300"
            : "text-blue-600 dark:text-blue-300";
      const statusText =
        gap > 0
          ? `${gapAmount} of additional growth beyond today's ${currentNetWorthFormatted} net worth keeps you aligned to this projection.`
          : gap < 0
            ? `You're about ${gapAmount} ahead of this projection with today's ${currentNetWorthFormatted} net worth.`
            : `You're right on pace at ${currentNetWorthFormatted} compared with this projection.`;

      const targetDateLabel = targetDate.toLocaleString("default", {
        month: "short",
        year: "numeric",
      });

      const badgeClass = optimistic
        ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200"
        : "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200";
      const badgeLabel = optimistic ? "Optimistic stretch" : "Conservative";
      const optimisticBadge = `<span class="ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${badgeClass}">${badgeLabel}</span>`;

      return `
        <div class="p-4 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 stat-box text-left space-y-2">
          <div class="metric-heading">
            <i class="fa-solid fa-flag-checkered metric-icon" aria-hidden="true"></i>
            <h4 class="font-semibold">${horizon.label}</h4>
            ${optimisticBadge}
          </div>
          <p class="text-xs text-gray-600 dark:text-gray-300">${targetDateLabel}</p>
          <p class="text-2xl font-bold">${fmtCurrency(milestoneTarget)}</p>
          <details><summary>How this is calculated</summary>
          <p class="text-xs text-gray-600 dark:text-gray-300">${averageSummary}</p>
          ${scenarioSummary}
          <p class="text-xs text-gray-500 dark:text-gray-400">${outlookSummary}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400">${roundingSummary}</p>
          <p class="text-sm font-medium ${statusClass}">${statusText}</p>
          </details>
        </div>
      `;
    })
    .filter(Boolean);

  if (segments.length === 0) {
    container.innerHTML =
      '<p class="text-sm text-gray-600 dark:text-gray-300">Extend your forecast horizon to cover the next few years and unlock suggested milestones.</p>';
    return;
  }

  container.innerHTML = segments.join("");
}
