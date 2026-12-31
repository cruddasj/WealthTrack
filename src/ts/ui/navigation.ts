function navigateTo(viewId, options: { expandCards?: boolean } = {}) {
  const { expandCards = false } = options;
  if (
    viewId === "forecasts" &&
    assets.length === 0 &&
    liabilities.length === 0 && incomes.length === 0
  ) {
    showAlert(
      "Add an asset, liability or income to unlock Forecasts. Set a wealth goal to enable goal-specific insights.",
    );
    viewId = "data-entry";
  }
  if (viewId === "portfolio-analysis" && !hasEntries()) {
    showAlert("Add a financial entry to view Portfolio Insights.");
    viewId = "data-entry";
  }
  document
    .querySelectorAll("nav button")
    .forEach((b) => {
      b.classList.remove("active-nav-button");
      b.removeAttribute("aria-current");
    });
  const navButton = document.querySelector(
    `nav button[data-target="${viewId}"]`,
  );
  if (navButton) navButton.classList.add("active-nav-button");
  navButton?.setAttribute("aria-current", "page");
  const jump = $("cardJump");
  if (jump) {
    jump.open = false;
    jump.hidden = viewId === "welcome" || viewId === "overview";
  }
  document
    .querySelectorAll(".content-section")
    .forEach((s) => s.classList.remove("active"));
  const section = $(viewId);
  if (!section) return;
  section.classList.add("active");
  const dock = $("mobileDock");
  if (dock) {
    const active = dock.querySelector(`[data-view="${viewId}"]`) || $("menu-toggle");
    dock.querySelectorAll("button").forEach(button => {
      if (button === active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }
  try {
    localStorage.setItem(LS.view, viewId);
  } catch (_) {}
  if (expandCards) {
    expandSectionCards(section);
  }
  if (viewId === "portfolio-analysis") {
    renderAssetBreakdownChart();
  }
  if (viewId === "snapshots") {
    updateSnapshotChart();
  }

  if (viewId === "overview") renderOverview();
  if (viewId === "data-entry") {
    updateEmptyStates();
  } else if (viewId === "forecasts") {
    updateEmptyStates();
    // A chart created while this section was hidden can still have a zero-sized canvas.
    if (wealthChart?.width === 0) wealthChart.resize();
    try {
      const seen = localStorage.getItem(LS.forecastTip) === "1";
      if (!seen && !isFirstTimeContentHidden()) {
        const tpl = document.importNode(
          $("tpl-onboard-forecast").content,
          true,
        );
        openModalNode(tpl);
        localStorage.setItem(LS.forecastTip, "1");
      } else if (!seen) {
        localStorage.setItem(LS.forecastTip, "1");
      }
    } catch (_) {}
  }

  if (viewId === "settings") {
    const sel = document.getElementById("themeSelect") as HTMLSelectElement;
    if (sel) sel.value = currentThemeChoice;
  }

  // Ensure Inflation Impact card only shows on Portfolio Insights
  const inflCard = $("inflationImpactCard");
  if (inflCard)
    inflCard.style.display = viewId === "portfolio-analysis" ? "" : "none";
}

// Collapse/expand cards by clicking their headers
function setupCardCollapsing() {
  const sanitize = (s) =>
    (s || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  document
    .querySelectorAll<CollapsibleCard>(
      "#data-entry .card, #forecasts .card, #portfolio-analysis .card, #snapshots .card, #calculators .card, #settings .card",
    )
    .forEach((card, idx) => {
      card.classList.add("is-collapsible");
      const header = card.querySelector<HTMLElement>("h3, h4");
      if (!header) return;
      if (card.dataset.collapseInit === "1") return;
      card.dataset.collapseInit = "1";

      // Wrap body content to enable height animation
      let body: CardBody = card.querySelector<CardBody>(".card-body");
      if (!body) {
        body = document.createElement("div");
        body.className = "card-body";
        const frag = document.createDocumentFragment();
        let node = header.nextSibling;
        while (node) {
          const next = node.nextSibling;
          frag.appendChild(node);
          node = next;
        }
        body.appendChild(frag);
        card.appendChild(body);
      }

      // Ensure a stable id to persist collapse state
      const title = header.textContent || `card-${idx + 1}`;
      const baseId = card.id ? `id:${card.id}` : `title:${sanitize(title)}`;
      const key = storageKey(`cardCollapsed:${baseId}`);
      card.dataset.collapseKey = key;

      // Inject chevron if not present
      if (!header.querySelector(".chev")) {
        const chev = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "svg",
        );
        chev.setAttribute("viewBox", "0 0 24 24");
        chev.setAttribute("width", "20");
        chev.setAttribute("height", "20");
        chev.classList.add("chev");
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        path.setAttribute("d", "M8 10l4 4 4-4");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "currentColor");
        path.setAttribute("stroke-width", "2");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        chev.appendChild(path);
        header.appendChild(chev);
      }

      header.setAttribute("role", "button");
      header.setAttribute("tabindex", "0");

      const goalLayout = card.classList.contains("input-goal") ? matchMedia("(max-width: 767px)") : null;
      const setInitialState = () => {
        let storedState = null;
        try {
          storedState = localStorage.getItem(key);
        } catch (_) {}
        const hasStoredPreference = storedState === "0" || storedState === "1";
        const collapsed = goalLayout?.matches ? goalValue > 0 : hasStoredPreference
          ? storedState === "1"
          : COLLAPSE_CARDS_BY_DEFAULT;
        header.setAttribute("aria-expanded", collapsed ? "false" : "true");
        body.setAttribute("aria-hidden", collapsed ? "true" : "false");
        if (collapsed) {
          card.classList.add("collapsed");
          body.style.height = "0px";
          body.style.opacity = "0";
          body.style.display = "none";
        } else {
          card.classList.remove("collapsed");
          body.style.display = "block";
          body.style.height = "auto";
          body.style.opacity = "1";
        }
      };
      if (goalLayout) {
        // Move the same form so the tab order matches the layout and drafts survive resizing.
        const placeGoal = () => {
          if (goalLayout.matches) $("inputTabs").before(card);
          else $("data-entry").append(card);
          header.querySelector("span").textContent = goalLayout.matches ? "Wealth goal" : "Goal";
          setInitialState();
        };
        goalLayout.addEventListener("change", placeGoal);
        card._wtRefreshGoal = () => {
          if (goalLayout.matches) setInitialState();
        };
        placeGoal();
      } else {
        setInitialState();
      }

      const expand = (animate = true) => {
        if (body._wtCollapseListener) {
          body.removeEventListener("transitionend", body._wtCollapseListener);
          body._wtCollapseListener = null;
        }
        if (body._wtCollapseTimer) {
          clearTimeout(body._wtCollapseTimer);
          body._wtCollapseTimer = null;
        }
        card.classList.remove("collapsed");
        body.style.display = "block";
        body.setAttribute("aria-hidden", "false");
        // measure target height
        body.style.height = "auto";
        // Hidden sections cannot be measured. Jump links also need the final
        // layout immediately so the target is in view after focus.
        if (!animate || !body.getClientRects().length) {
          body.style.opacity = "1";
          return;
        }
        const target = body.scrollHeight;
        body.style.height = "0px";
        body.style.opacity = "0";
        // reflow
        void body.offsetHeight;
        body.style.height = `${target}px`;
        body.style.opacity = "1";
        const onEnd = (e) => {
          if (e.propertyName === "height") {
            body.style.height = "auto";
            body.removeEventListener("transitionend", onEnd);
          }
        };
        body.addEventListener("transitionend", onEnd);
      };
      const collapse = () => {
        if (body._wtCollapseListener) {
          body.removeEventListener("transitionend", body._wtCollapseListener);
          body._wtCollapseListener = null;
        }
        if (body._wtCollapseTimer) {
          clearTimeout(body._wtCollapseTimer);
          body._wtCollapseTimer = null;
        }
        body.style.display = "block";
        if (
          getComputedStyle(body).height === "auto" ||
          body.style.height === "" ||
          body.style.height === "auto"
        ) {
          body.style.height = `${body.scrollHeight}px`;
          void body.offsetHeight;
        }
        body.style.height = "0px";
        body.style.opacity = "0";
        body.setAttribute("aria-hidden", "true");
        const finish = (e) => {
          if (e.propertyName === "height") {
            body.style.display = "none";
            body.removeEventListener("transitionend", finish);
            body._wtCollapseListener = null;
            if (body._wtCollapseTimer) {
              clearTimeout(body._wtCollapseTimer);
              body._wtCollapseTimer = null;
            }
          }
        };
        body._wtCollapseListener = finish;
        body.addEventListener("transitionend", finish);
        body._wtCollapseTimer = setTimeout(() => {
          body.style.display = "none";
          if (body._wtCollapseListener) {
            body.removeEventListener("transitionend", body._wtCollapseListener);
            body._wtCollapseListener = null;
          }
          body._wtCollapseTimer = null;
        }, 350);
        card.classList.add("collapsed");
      };
      const toggle = () => {
        const nowCollapsed = !card.classList.contains("collapsed");
        if (nowCollapsed) {
          collapse();
          if (!goalLayout?.matches) localStorage.setItem(key, "1");
          header.setAttribute("aria-expanded", "false");
        } else {
          expand();
          if (!goalLayout?.matches) localStorage.setItem(key, "0");
          header.setAttribute("aria-expanded", "true");
        }
      };

      card._wtExpandWithoutPersist = () => {
        if (!card.classList.contains("collapsed")) return;
        expand(false);
        header.setAttribute("aria-expanded", "true");
      };

      header.addEventListener("click", toggle);
      header.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
    });
}

function expandSectionCards(section) {
  if (!section) return;
  section.querySelectorAll(".card.is-collapsible").forEach((card) => {
    if (!card.classList.contains("collapsed")) return;
    if (card.classList.contains("input-goal") && window.innerWidth < 768) return;
    const key = card.dataset.collapseKey;
    let hasStoredPreference = false;
    if (key) {
      try {
        const stored = localStorage.getItem(key);
        hasStoredPreference = stored === "0" || stored === "1";
      } catch (_) {}
    }
    if (hasStoredPreference) return;
    if (typeof card._wtExpandWithoutPersist === "function") {
      card._wtExpandWithoutPersist();
      return;
    }
    const header = card.querySelector("h3, h4");
    if (header) {
      header.dispatchEvent(new Event("click", { bubbles: true }));
    }
  });
}

// Match the title width in the mobile drawer. Desktop uses a fixed square SVG.
function sizeBrandLogo() {
  if (window.innerWidth >= 768) return;
  const logo = $("brandLogo");
  const title = $("brandTitle");
  if (!logo || !title) return;
  try {
    const rect = title.getBoundingClientRect();
    const measuredWidth = rect && Number.isFinite(rect.width) ? rect.width : 0;
    const w =
      measuredWidth ||
      title.offsetWidth ||
      title.scrollWidth ||
      logo.offsetWidth ||
      0;
    logo.style.height = "auto";
    if (w > 0) {
      logo.style.width = w + "px";
    } else {
      logo.style.removeProperty("width");
    }
    logo.style.marginBottom = "4px";
  } catch (_) {}
}

function setupSidebarToggle() {
  const sidebar = $("sidebar");
  const toggle = $("sidebarToggle");
  const key = storageKey("sidebarCollapsed");
  const desktop = matchMedia("(min-width: 768px)");
  let collapsed = getLocalStorageItem(key) === "1";
  function render() {
    const compact = desktop.matches && collapsed;
    sidebar.classList.toggle("is-compact", compact);
    toggle.setAttribute("aria-expanded", String(!compact));
    toggle.title = compact ? "Expand sidebar" : "Collapse sidebar";
    toggle.setAttribute("aria-label", toggle.title);
    const brand = $("brandHome");
    brand.setAttribute("aria-label", desktop.matches ? "WealthTrack, " + toggle.title : "WealthTrack");
    if (desktop.matches) {
      brand.setAttribute("aria-controls", "sidebarNav");
      brand.setAttribute("aria-expanded", String(!compact));
    } else {
      brand.removeAttribute("aria-controls");
      brand.removeAttribute("aria-expanded");
    }
    sidebar.querySelectorAll(".nav-btn").forEach(button => {
      if (compact) button.title = button.textContent.trim();
      else button.removeAttribute("title");
    });
  }
  on(toggle, "click", () => {
    collapsed = !collapsed;
    render();
    try {
      localStorage.setItem(key, collapsed ? "1" : "0");
    } catch (_) {
      // Keep the current selection when browser storage is unavailable.
    }
  });
  desktop.addEventListener("change", render);
  render();
}

// Expand without changing saved layout preferences. The card's scroll margin
// leaves space above the heading, which is also the keyboard landing point.
function jumpToCard(card: CollapsibleCard) {
  card._wtExpandWithoutPersist?.();
  card.querySelector<HTMLElement>("h3, h4")?.focus({ preventScroll: true });
  const smooth = matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)").matches;
  card.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
}

function setupDesktopNavigation() {
  setupSidebarToggle();
  const jump = $("cardJump");
  const list = jump.querySelector("div");
  const search = $("calculatorSearch");
  const status = $("calculatorTools").querySelector("[role=status]");
  const title = (card: Element) => card.querySelector("h3, h4")?.textContent.trim() || "";
  const refreshLinks = () => {
    if (!jump.open) return;
    list.replaceChildren();
    document.querySelectorAll<CollapsibleCard>(".content-section.active .card.is-collapsible").forEach(card => {
      if (!card.getClientRects().length || !title(card)) return;
      const link = document.createElement("button");
      link.type = "button";
      link.textContent = title(card);
      link.onclick = () => {
        jump.open = false;
        jumpToCard(card);
      };
      list.append(link);
    });
    if (!list.childElementCount) list.textContent = "No visible cards.";
  };
  on(jump, "toggle", refreshLinks);
  on(jump, "keydown", event => {
    if (event.key === "Escape") {
      jump.open = false;
      jump.querySelector("summary").focus();
    }
  });
  on(search, "input", () => {
    const words = search.value.toLowerCase().match(/[a-z0-9]+/g) || [];
    let count = 0;
    document.querySelectorAll("#calculators > .card").forEach(card => {
      const name = title(card).toLowerCase();
      const matches = words.every(word => name.includes(word));
      card.classList.toggle("calculator-filtered", !matches);
      if (matches) count++;
    });
    document.querySelectorAll("#calculators .calc-group").forEach(group => {
      let card = group.nextElementSibling;
      while (card?.classList.contains("calculator-filtered")) card = card.nextElementSibling;
      group.classList.toggle("calculator-filtered", !card?.classList.contains("card"));
    });
    status.textContent = !words.length ? "" : count ? count + " found" : "No matching calculators.";
    refreshLinks();
  });
}
