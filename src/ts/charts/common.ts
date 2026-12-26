// Charts: helpers
const growthColours = ["#9ba9bc", "#41e2ac", "#62c6ff"];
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
    ["Vehicle", "car", /\b(car|vehicle|van|motorbike)\b/i],
    ["Business", "store", /\b(business|company)\b/i],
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
    ["Sales", "tags", /\bsales?\b/i],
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
    ["Car finance", "car", /\b(car|vehicle|van|pcp|hire purchase)\b/i],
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

const getOrCreateLegendList = (chart, id) => {
  const legendContainer = document.getElementById(id);
  if (!legendContainer) return null;

  let listContainer = legendContainer.querySelector("ul");
  if (!listContainer) {
    listContainer = document.createElement("ul");
    listContainer.className = "chart-html-legend-list";
    legendContainer.appendChild(listContainer);
  }

  return listContainer;
};

const HtmlLegend = {
  id: "htmlLegend",
  afterUpdate(chart, _args, options) {
    if (options.containerID === "assetBreakdownLegend") {
      document.querySelectorAll("#assetBreakdownLegend button").forEach((button, i) => {
        button.setAttribute("aria-pressed", String(chart.getDataVisibility(i)));
      });
      return;
    }
    const listContainer = getOrCreateLegendList(chart, options.containerID);
    if (!listContainer) return;
    while (listContainer.firstChild) {
      listContainer.firstChild.remove();
    }

    const items = chart.options.plugins.legend.labels.generateLabels(chart);
    items.forEach((item) => {
      const listItem = document.createElement("li");
      listItem.className = "chart-html-legend-item";
      listItem.onclick = () => {
        if (chart.config.type === "pie" || chart.config.type === "doughnut") {
          chart.toggleDataVisibility(item.index);
        } else {
          chart.setDatasetVisibility(
            item.datasetIndex,
            !chart.isDatasetVisible(item.datasetIndex),
          );
        }
        chart.update();
      };

      const colorBox = document.createElement("span");
      colorBox.className = "chart-html-legend-swatch";
      colorBox.style.background = item.fillStyle;
      colorBox.style.borderColor = item.strokeStyle;
      colorBox.style.borderWidth = `${item.lineWidth}px`;

      const textContainer = document.createElement("span");
      textContainer.className = "chart-html-legend-label";
      if (item.hidden) textContainer.classList.add("is-hidden");
      textContainer.appendChild(document.createTextNode(item.text));

      listItem.appendChild(colorBox);
      listItem.appendChild(textContainer);
      listContainer.appendChild(listItem);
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
  const total = context.chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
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
