function setupMenu() {
  // Mobile menu
  const sidebar = $("sidebar"),
    overlay = $("overlay");
  const scheduleBrandLogoResize = () => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => requestAnimationFrame(sizeBrandLogo));
    } else {
      setTimeout(sizeBrandLogo, 50);
    }
  };
  const setMenuState = (open) => {
    if (!sidebar || !overlay) return;
    $("menu-toggle")?.setAttribute("aria-expanded", String(open));
    const hideSidebar = !open;
    sidebar.classList.toggle("-translate-x-full", hideSidebar);
    const hideOverlay = hideSidebar || window.innerWidth >= 768;
    overlay.classList.toggle("hidden", hideOverlay);
    const body = document.body;
    const lockScroll = open && window.innerWidth < 768;
    if (body) {
      body.classList.toggle("mobile-nav-open", lockScroll);
      if (lockScroll) {
        body.style.overflow = "hidden";
        body.style.touchAction = "none";
      } else {
        body.style.overflow = "";
        body.style.touchAction = "";
      }
    }
    if (!hideSidebar || window.innerWidth >= 768) {
      scheduleBrandLogoResize();
    }
  };
  const toggleMenu = () => {
    if (!sidebar) return;
    const isHidden = sidebar.classList.contains("-translate-x-full");
    setMenuState(isHidden);
  };
  on($("menu-toggle"), "click", toggleMenu);
  on($("mobileDock"), "click", event => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    navigateTo(button.dataset.view);
    document.querySelector("main").scrollTop = 0;
    window.scrollTo(0, 0);
  });
  on(overlay, "click", () => setMenuState(false));

  on(window, "resize", () => {
    if (window.innerWidth >= 768) setMenuState(false);
    updateMobileHeaderOffset();
    updateChartContainers();
  });
  const brandHome = $("brandHome");
  if (brandHome)
    on(brandHome, "click", () => {
      if (window.innerWidth >= 768) {
        $("sidebarToggle").click();
        return;
      }
      const seen = localStorage.getItem(LS.welcome) === "1";
      const disabled = isFirstTimeContentHidden();
      if (!seen && !disabled) {
        navigateTo("welcome");
        try {
          localStorage.setItem(LS.welcome, "1");
        } catch (_) {}
      } else {
        navigateTo(homeView());
      }
      toggleMenu();
    });
  return toggleMenu;
}

function restoreInitialView() {
  // First-run welcome routing
  const seen = localStorage.getItem(LS.welcome) === "1";
  const storedViewId = (() => {
    try {
      return localStorage.getItem(LS.view);
    } catch (_) {
      return null;
    }
  })();
  const storedSection = storedViewId
    ? document.getElementById(storedViewId)
    : null;
  const hasStoredSection =
    storedSection && storedSection.classList.contains("content-section");
  if (!seen && !isFirstTimeContentHidden()) {
    navigateTo("welcome");
    localStorage.setItem(LS.welcome, "1");
  } else if (hasStoredSection && (performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming)?.type === "reload") {
    navigateTo(storedViewId);
  } else {
    navigateTo(homeView());
  }
}

function handleNavigationClick(target: Element, toggleMenu: () => void) {
  const navBtn = target.closest<HTMLElement>("nav button[data-target]");
  if (navBtn) {
    navigateTo(navBtn.dataset.target);
    if (window.innerWidth < 768) toggleMenu();
    else window.scrollTo(0, 0);
  }

  const tabBtn = target.closest<HTMLElement>(".tab-btn[data-tab-target]");
  if (tabBtn) {
    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("tab-btn-active"));
    document
      .querySelectorAll(".tab-content")
      .forEach((c) => c.classList.add("hidden"));
    tabBtn.classList.add("tab-btn-active");
    $(tabBtn.dataset.tabTarget).classList.remove("hidden");
  }
}
