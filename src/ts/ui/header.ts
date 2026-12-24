function updateMobileHeaderOffset() {
  const body = document.body;
  if (!body) return;
  const header = document.getElementById("mobileHeader");
  const rect = header ? header.getBoundingClientRect() : null;
  const height = Math.max(0, rect?.height || header?.offsetHeight || 0);
  // The measured header already includes its safe-area padding.
  body.style.setProperty("--mobile-header-height", `${height}px`);
  const offset = isMobileNavSticky ? height : 0;
  body.style.setProperty("--mobile-header-offset", `${offset}px`);
}

function setupMobileHeaderOffsetWatcher() {
  updateMobileHeaderOffset();
  const header = document.getElementById("mobileHeader");
  if (!header || typeof ResizeObserver !== "function") return;
  try {
    if (mobileHeaderResizeObserver) mobileHeaderResizeObserver.disconnect();
    mobileHeaderResizeObserver = new ResizeObserver(() => {
      updateMobileHeaderOffset();
    });
    mobileHeaderResizeObserver.observe(header);
  } catch (_) {}
}
