function visibleGoal(chart) {
  const index = chart.data.datasets.findIndex(dataset => dataset.label === "Wealth Goal");
  return index >= 0 && chart.isDatasetVisible(index) ? chart.data.datasets[index].data[0].y : null;
}

function forecastTick(value) {
  const target = visibleGoal(this.chart);
  // Keep the goal badge clear of nearby tick labels, even between ticks.
  if (target != null && Math.abs(value - target) * this.height < 20 * (this.max - this.min)) return "";
  return shortMoney(value);
}

const GoalMarkers = {
  id: "goalMarkers",
  beforeTooltipDraw(_chart, { tooltip }) {
    if (sheetPoint) return false;
    // Keep ordinary desktop tooltips and mobile goal/baseline labels.
    if (window.innerWidth < 768 && tooltip.dataPoints?.[0]?.datasetIndex < 3) return false;
  },
  afterLayout(chart) {
    const label = $("forecastGoalLabel");
    const target = visibleGoal(chart);
    label.hidden = target == null;
    if (!label.hidden) {
      label.textContent = shortMoney(target) + " goal";
    }
  },
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: area } = chart;
    // Chart.js paints its tooltip after datasets. Keep the badge on the
    // same canvas so only the part under the tooltip is covered.
    const target = visibleGoal(chart);
    if (target != null) {
      const y = chart.scales.y.getPixelForValue(target);
      // Keep the full goal description for screen readers at every width.
      const text = window.innerWidth < 768 ? shortMoney(target) : $("forecastGoalLabel").textContent;
      ctx.save();
      ctx.font = "700 12px " + Chart.defaults.font.family;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.beginPath();
      ctx.roundRect(0.5, y - 12.5, ctx.measureText(text).width + 17, 25, 7);
      ctx.fillStyle = "#302517";
      ctx.fill();
      ctx.strokeStyle = "#73532b";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#f3c670";
      ctx.fillText(text, 9, y);
      ctx.restore();
    }
    // A deposit may jump past the goal. Start each guide on the real
    // monthly point so its balance, date and tooltip all agree.
    chart.data.datasets.slice(0, 3).forEach((dataset, i) => {
      if (!(dataset.goalIndex >= 0) || !chart.isDatasetVisible(i)) return;
      const point = chart.getDatasetMeta(i).data[dataset.goalIndex];
      if (!point || point.x < area.left || point.x > area.right) return;
      ctx.save();
      ctx.strokeStyle = dataset.borderColor;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(point.x, area.bottom);
      ctx.stroke();
      ctx.restore();
    });
    // Touch browsers clear hover on release. Keep only the tapped point lit
    // until the sheet closes, without adding persistent goal markers.
    if (sheetPoint && $("forecastSheet")?.open) {
      const { datasetIndex, index } = sheetPoint;
      const point = chart.getDatasetMeta(datasetIndex).data[index];
      if (!point) return;
      ctx.save();
      ctx.fillStyle = chart.data.datasets[datasetIndex].borderColor;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 10, 0, 2 * Math.PI);
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  },
};
