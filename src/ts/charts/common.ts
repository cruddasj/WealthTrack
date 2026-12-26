// Charts: helpers
const growthColours = ["#9ba9bc", portfolioColour(0), portfolioColour(2)];
function growthIcon(index: number) {
  const icon = ["arrow-trend-down", "chart-line", "arrow-trend-up"][index];
  return `<i aria-hidden="true" class="metric-icon fa-solid fa-${icon}" style="--tone:${growthColours[index]}"></i>`;
}

const compactPounds = new Intl.NumberFormat("en-GB", {
  style: "currency", currency: "GBP", notation: "compact", maximumSignificantDigits: 4,
});
const shortMoney = value => compactPounds.format(value).toLowerCase();

type IconCategory = "asset" | "income" | "expense" | "liability";
type EntryIcon = [label: string, icon: string, match?: RegExp];
const autoIcon: EntryIcon = ["Auto", "wand-magic-sparkles"];
const pensionIcon: EntryIcon = ["Pension", "umbrella", /\b(pension|sipp|retirement|annuity)\b/i];
const rentIcon: EntryIcon = ["Rent", "key", /\b(rent|rental|lodger)\b/i];
const mortgageIcon: EntryIcon = ["Mortgage", "house", /\bmortgage\b/i];

// First matching rule wins. The last choice is the category's fallback.
const entryIcons: Record<IconCategory, EntryIcon[]> = {
  asset: [
    autoIcon,
    pensionIcon,
    ["Investing", "chart-line", /\b(stocks?|shares?|invest(?:ing|ments?)?|etfs?|(?<!emergency )funds?)\b/i],
    ["Bonds", "ticket", /\b(bonds?|gilts?|ns&i)\b/i],
    ["Property", "house", /\b(property|house|flat|home|apartment|land)\b/i],
    ["Savings", "piggy-bank", /\b(savings?|saver|isa|lisa|deposit|emergency fund)\b/i],
    ["Cash", "wallet", /\b(cash|current account|wallet)\b/i],
    ["Valuables", "gem", /\b(gold|silver|jewellery|art|collectibles?)\b/i],
    ["Crypto", "bitcoin-sign", /\b(crypto|bitcoin|btc|ethereum|eth)\b/i],
    ["Bank", "building-columns"],
  ],
  income: [
    autoIcon,
    ["Bonus", "trophy", /\b(bonus|commission|overtime)\b/i],
    ["Salary", "briefcase", /\b(salary|wages?|payroll|paycheque|pay)\b/i],
    ["Freelance", "laptop-file", /\b(freelance|contracting|consulting|side hustle|self[ -]employed)\b/i],
    pensionIcon,
    rentIcon,
    ["Interest", "percent", /\binterest\b/i],
    ["Dividends", "coins", /\bdividends?\b/i],
    ["Benefits", "hand-holding-heart", /\b(benefits?|universal credit|allowance)\b/i],
    ["Gifts", "gift", /\b(gifts?|inheritance)\b/i],
    ["Other", "money-bill-wave"],
  ],
  expense: [
    autoIcon,
    rentIcon,
    mortgageIcon,
    ["Insurance", "shield-heart", /\binsurance\b/i],
    ["Debt", "credit-card", /\b(loans?|debt|credit card|repayment)\b/i],
    ["Food", "basket-shopping", /\b(food|groceries|grocery|supermarket|dining|restaurants?|takeaway)\b/i],
    ["Shopping", "cart-shopping", /\b(shopping|clothes|clothing)\b/i],
    ["Transport", "bus", /\b(transport|car|fuel|petrol|diesel|train|bus|commute|parking)\b/i],
    ["Health", "heart-pulse", /\b(health|medical|dentist|prescriptions?|pharmacy)\b/i],
    ["Childcare", "baby", /\b(childcare|nursery|childminder)\b/i],
    ["Leisure", "film", /\b(leisure|entertainment|cinema|holiday|gym|streaming)\b/i],
    ["Bills", "receipt"],
  ],
  liability: [
    autoIcon,
    mortgageIcon,
    ["Credit card", "credit-card", /\b(credit card|amex|visa|mastercard)\b/i],
    ["Student loan", "graduation-cap", /\b(student|tuition|postgraduate)\b/i],
    ["Overdraft", "circle-minus", /\boverdraft\b/i],
    ["Tax", "file-invoice", /\b(tax|hmrc|vat)\b/i],
    ["Loan", "handshake"],
  ],
};

function resolvePortfolioIcon(name: string, choice?: string, category: IconCategory = "asset") {
  const icons = entryIcons[category];
  // Imported or older choices outside this category behave like Auto.
  const manual = choice !== "Auto" && icons.find(([label]) => choice === label);
  return manual || icons.find(([, , match]) => match?.test(name)) || icons.at(-1);
}

function setupIconPicker(category: IconCategory, field, input, selected = "Auto") {
  if (!field || !input) return;
  const icons = entryIcons[category];
  const choice = icons.some(([label]) => label === selected) ? selected : "Auto";
  const group = field.querySelector(".icon-choices");
  group.innerHTML = icons.map(([label, icon]) => `
    <label><input type="radio" class="sr-only" name="portfolioIcon" value="${label}" ${label === choice ? "checked" : ""}>
      <span><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${label}</span>
    </label>`).join("");
  const preview = () => {
    const pick = group.querySelector(":checked").value;
    const [label, icon] = resolvePortfolioIcon(input.value, pick, category);
    field.querySelector(".icon-preview").innerHTML = `<i class="fa-solid fa-${icon}" aria-hidden="true"></i>
      ${pick === "Auto" ? "Automatic icon" : "Selected icon"} · ${label}`;
  };
  on(group, "change", preview);
  on(input, "input", preview);
  on(field.closest("form"), "reset", () => queueMicrotask(preview));
  preview();
}

// Colour by current allocation rank, independently of table sort, projected
// growth or the order of the bars in snapshot history.
function allocationRanks() {
  const ranked = assets.map(asset => ({ asset, value: calculateCurrentValue(asset) }))
    .sort((a, b) => b.value - a.value);
  return new Map(ranked.map(({ asset }, index) => [asset, index]));
}

type LegendRow = { name: string; value: number; icon: string; colour: string };

function renderBalanceLegend(container, rows: LegendRow[], getChart, caption = "") {
  if (!container) return;
  container.replaceChildren();
  if (caption) {
    const note = document.createElement("p");
    note.className = "text-sm mb-3";
    note.textContent = caption;
    container.append(note);
  }
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  rows.forEach((row, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.style.setProperty("--slice", row.colour);
    button.innerHTML = `<i class="fa-solid fa-${row.icon}" aria-hidden="true"></i>
      <span></span><strong>${fmtCurrency(row.value)}
      <small>${total ? +(100 * row.value / total).toFixed(2) : 0}%</small></strong>`;
    button.querySelector("span").textContent = row.name;
    const highlight = (active: boolean) => {
      const chart = getChart();
      if (window.innerWidth < 768 || !chart) return;
      const visible = active && button.getAttribute("aria-pressed") === "true";
      const points = chart.config.type === "bar"
        ? chart.data.labels.map((_, index) => ({ datasetIndex: i, index }))
        : [{ datasetIndex: 0, index: i }];
      chart.setActiveElements(visible ? points : []);
      chart.draw();
    };
    button.onmouseenter = button.onfocus = () => highlight(true);
    button.onmouseleave = button.onblur = () => highlight(false);
    button.onclick = () => {
      const chart = getChart();
      highlight(false);
      if (chart.config.type === "bar") chart.setDatasetVisibility(i, !chart.isDatasetVisible(i));
      else chart.toggleDataVisibility(i);
      chart.update();
    };
    container.append(button);
  });
}

// Keep keyboard focus on the same button when toggling visibility.
const HtmlLegend = {
  id: "htmlLegend",
  afterUpdate(chart, _args, options) {
    if (!options.containerID) return;
    const centre = options.containerID === "assetBreakdownLegend" ? $("allocationCentre")
      : options.containerID === "futurePortfolioLegend" ? $("futureCentre") : null;
    const allocation = !!centre;
    const values = chart.data.datasets[0]?.data || [];
    const visibleValues = allocation ? values.filter((_, i) => chart.getDataVisibility(i)) : [];
    const total = visibleValues.reduce((sum, value) => sum + value, 0);
    if (centre) {
      const count = visibleValues.length;
      const selected = count === values.length ? count : `${count}/${values.length}`;
      centre.innerHTML = `Total<strong>${fmtCurrency(total)}</strong>${selected} ${values.length === 1 ? "asset" : "assets"}`;
    }
    $(options.containerID)?.querySelectorAll("button").forEach((button, i) => {
      if (allocation) button.querySelector("small").textContent = !chart.getDataVisibility(i)
        ? "Hidden" : (total ? +(100 * values[i] / total).toFixed(2) : 0) + "%";
      const visible = chart.config.type === "bar" ? chart.isDatasetVisible(i) : chart.getDataVisibility(i);
      button.setAttribute("aria-pressed", String(visible));
    });
  },
};

// A restored canvas can lose its transform while retaining its full pixel
// dimensions. Chart.js then skips rescaling because the size hasn't changed.
const ChartPixelScale = {
  id: "chartPixelScale",
  beforeDraw(chart) {
    const ratio = chart.currentDevicePixelRatio;
    chart.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  },
};

// Plugin to add extra spacing beneath the legend (push chart down)
const LegendPad = {
  id: "legendPad",
  beforeInit(chart, _args, opts) {
    const lg = chart?.legend;
    if (!lg || !lg.fit) return;
    const extra = opts && typeof opts.extra === "number" ? opts.extra : 24;
    const originalFit = lg.fit;
    lg.fit = function fit() {
      originalFit.bind(lg)();
      this.height += extra;
    };
  },
};

const baseLineOpts = {
  responsive: true,
  maintainAspectRatio: false,
  layout: { padding: { bottom: 24 } },
  scales: {
    y: { ticks: { callback: (v) => fmtCurrency(v) } },
    x: {
      type: "time",
      time: { unit: "year", tooltipFormat: "MMM yyyy" },
    },
  },
  elements: { point: { radius: 1, hoverRadius: 5, hitRadius: 6 } },
  plugins: {
    legend: {
      padding: 40,
      labels: { padding: 20 },
      onHover: (e) => {
        try {
          if (e?.native?.target) e.native.target.style.cursor = "pointer";
        } catch (_) {}
      },
      onLeave: (e) => {
        try {
          if (e?.native?.target) e.native.target.style.cursor = "default";
        } catch (_) {}
      },
    },
    legendPad: { extra: 28 },
    zoom: {
      pan: { enabled: true, mode: "x" },
      zoom: {
        wheel: { enabled: true },
        pinch: { enabled: true },
        mode: "x",
      },
    },
    tooltip: {
      bodyFont: { size: 11 },
      titleFont: { size: 12 },
      callbacks: {
        label: (c) => `${c.dataset.label}: ${fmtCurrency(c.raw.y)}`,
      },
    },
  },
};

const getActiveTooltipElements = (chart) => {
  if (!chart?.tooltip) return [];
  if (typeof chart.tooltip.getActiveElements === "function") {
    return chart.tooltip.getActiveElements();
  }
  return chart.tooltip._active || [];
};

const clearChartTooltip = (chart) => {
  if (!chart?.tooltip) return;
  try {
    if (typeof chart.tooltip.setActiveElements === "function") {
      chart.tooltip.setActiveElements([], { x: 0, y: 0 });
    } else {
      chart.tooltip._active = [];
    }
    chart.update();
  } catch (_) {}
};

const attachMobileTooltipDismiss = (chart, canvas) => {
  if (!chart || !canvas) return;

  if (canvas._wtTooltipDismiss) {
    canvas.removeEventListener("pointerdown", canvas._wtTooltipDismiss);
  }
  if (canvas._wtTooltipLeave) {
    canvas.removeEventListener("pointerleave", canvas._wtTooltipLeave);
  }

  const handler = (event) => {
    const active = getActiveTooltipElements(chart);
    if (!active.length) return;
    const elements = chart.getElementsAtEventForMode(
      event,
      "nearest",
      { intersect: true },
      true,
    );
    const samePoint =
      active.length === 1 &&
      elements.length === 1 &&
      active[0].datasetIndex === elements[0].datasetIndex &&
      active[0].index === elements[0].index;
    if (samePoint || elements.length === 0) {
      clearChartTooltip(chart);
    }
  };

  const leaveHandler = () => {
    if (!getActiveTooltipElements(chart).length) return;
    clearChartTooltip(chart);
  };

  canvas.addEventListener("pointerdown", handler, { passive: true });
  canvas.addEventListener("pointerleave", leaveHandler);
  canvas._wtTooltipDismiss = handler;
  canvas._wtTooltipLeave = leaveHandler;
};

const updateChartContainers = () => {
  const containers = document.querySelectorAll<HTMLElement>(".chart-container");
  if (!containers.length) return;
  const targetHeight = Math.min(600, Math.max(300, window.innerHeight * 0.65));
  const padding = window.innerWidth < 640 ? "8px 0" : "12px 0";
  containers.forEach((container) => {
    if (container.matches(".allocation-ring, .forecast-plot")) return;
    container.style.height = `${targetHeight}px`;
    container.style.padding = padding;
  });
};

const ensureChart = (ref, ctx, cfg) => {
  if (ref?.ctx?.canvas === ctx.canvas) {
    ref.config.data = cfg.data;
    ref.config.options = cfg.options;
    ref.update();
    return ref;
  }
  ref?.destroy();
  return new Chart(ctx, cfg);
};
// A required sale price must meet the target even at the displayed 0.01p tick.
function minimumSalePrice(pence) {
  const ticks = pence * 100;
  return (Math.ceil(ticks - 4 * Number.EPSILON * ticks) / 100).toFixed(2);
}

const pieTooltip = (context) => {
  const total = context.chart.data.datasets[0].data.reduce((sum, value, i) => sum + (context.chart.getDataVisibility(i) ? value : 0), 0);
  const pct = (total ? (context.raw / total) * 100 : 0).toFixed(2);
  return `${context.label}: ${fmtCurrency(context.raw)} (${pct}%)`;
};

function onForecastGesture({ chart }) {
  document.querySelector('.forecast-ranges [aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  adaptChartToZoom(chart);
}

function adaptChartToZoom(chart) {
  // Derive range from current x-scale; prefer options min/max which the
  // zoom plugin updates, then fall back to computed scale bounds.
  const sx = chart.scales.x;
  let min = chart.options?.scales?.x?.min ?? sx.min;
  let max = chart.options?.scales?.x?.max ?? sx.max;
  const range = max - min;
  const twoYears = 2 * 365.25 * 24 * 60 * 60 * 1000,
    fiveYears = 5 * 365.25 * 24 * 60 * 60 * 1000;

  chart.options.scales.x.time.unit =
    range <= twoYears ? "month" : range <= fiveYears ? "quarter" : "year";
  // Leave the paths clean when zoomed out, but keep every point tappable.
  chart.data.datasets.slice(0, 3).forEach(dataset => {
    // Keep the guide endpoint visible at the normal monthly dot size.
    dataset.pointRadius = range <= twoYears ? 2 :
      ({ dataIndex }) => dataIndex === dataset.goalIndex ? 2 : 0;
  });
  // Schedule a microtask update so we run outside the current plugin tick
  // and ensure the new point sizes render immediately without animation.
  (typeof requestAnimationFrame === "function"
    ? requestAnimationFrame
    : (fn) => setTimeout(fn, 0))(() => {
    try {
      chart.update("none");
    } catch (_) {}
  });
}

function updateChartTheme() {
  const isDark = document.documentElement.classList.contains("dark");
  const grid = isDark ? "#374151" : "#e5e7eb";
  const tick = isDark ? "#ffffff" : "#374151";
  const isMobile = window.innerWidth < 768;
  // Set global default text colour for tooltips/labels
  if (typeof Chart !== "undefined") {
    Chart.defaults.color = tick;
  }
  [
    wealthChart,
    snapshotChart,
    assetBreakdownChart,
    futurePortfolioChart,
  ].forEach((c) => {
    if (!c) return;
    const { scales, plugins } = c.options;
    if (scales?.x) {
      scales.x.grid.color = grid;
      scales.x.ticks.color = tick;
    }
    if (scales?.y) {
      scales.y.grid.color = grid;
      scales.y.ticks.color = tick;
    }
    if (plugins?.legend) {
      plugins.legend.padding = isMobile ? 8 : (plugins.legend.padding ?? 40);
      if (plugins.legend.labels) {
        plugins.legend.labels.color = tick;
        plugins.legend.labels.padding = isMobile
          ? 6
          : (plugins.legend.labels.padding ?? 30);
      }
    }
    if (c !== wealthChart && c !== assetBreakdownChart && c.options?.layout?.padding) {
      c.options.layout.padding.top = isMobile
        ? 16
        : (c.options.layout.padding.top ?? 56);
    }
    // Ensure point outlines match series colour in both themes
    if (c.data?.datasets) {
      c.data.datasets.forEach((d) => {
        if (!d?.label) return;
        if (d.label.includes("Goal") || d.label.includes("Baseline")) return;
        if (d.borderColor) d.pointBorderColor = d.borderColor;
        d.pointBorderWidth = 2;
      });
    }
    c.update();
  });
}
