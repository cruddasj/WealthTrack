function setupRowGestures() {
  let longPressTimer = null;
  let longPressTarget = null;

  const clearLongPress = () => {
    if (longPressTimer) clearTimeout(longPressTimer);
    longPressTimer = null;
    longPressTarget = null;
  };

  const triggerRowLongPressEdit = (eventTarget) => {
    const row = eventTarget?.closest?.("tr[data-long-press-action][data-index]");
    if (!row) return;
    const interactive = eventTarget?.closest?.(
      "button, a, input, select, textarea, label, [role='button'], [data-action]",
    );
    if (interactive) return;

    const { longPressAction, index } = row.dataset;
    longPressTarget = row;
    longPressTimer = setTimeout(() => {
      if (longPressTarget !== row) return;
      showFinancialRowEditor(longPressAction, index);
      clearLongPress();
    }, TABLE_ROW_LONG_PRESS_MS);
  };

  on(document, "pointerdown", (e) => {
    if (!e.isPrimary || e.pointerType !== "touch") return;
    clearLongPress();
    triggerRowLongPressEdit(e.target);
  });

  on(document, "pointerup", clearLongPress);
  on(document, "pointercancel", clearLongPress);
  on(document, "pointerleave", clearLongPress);

  on(document, "contextmenu", (e) => {
    if (!e.target?.closest?.("tr[data-long-press-action][data-index]")) return;
    e.preventDefault();
  });

  on(document, "selectstart", (e) => {
    if (!e.target?.closest?.("tr[data-long-press-action][data-index]")) return;
    e.preventDefault();
  });
}

function handleSortClick(target: Element) {
  // Sortable asset table headers
  const sortTh = target.closest<HTMLElement>("#assetTableHeader th[data-sort]");
  if (sortTh) {
    const key = sortTh.dataset.sort;
    if (assetSort.key === key)
      assetSort.dir = assetSort.dir === "asc" ? "desc" : "asc";
    else {
      assetSort.key = key;
      assetSort.dir = "asc";
    }
    buildAssetHeader();
    renderAssets();
    return true;
  }
  const stressTh = target.closest<HTMLElement>("#stressEventsTableHeader th[data-sort]");
  if (stressTh) {
    const key = stressTh.dataset.sort;
    if (stressSort.key === key)
      stressSort.dir = stressSort.dir === "asc" ? "desc" : "asc";
    else {
      stressSort.key = key;
      stressSort.dir = "asc";
    }
    buildStressHeader();
    renderStressEvents();
    return true;
  }
  return false;
}
