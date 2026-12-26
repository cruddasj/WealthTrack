// Enhance the existing rows so totals, sorted order and action indices stay
// with their original renderers. Two-column tables already fit as pairs.
function prepareMobileTable(table: HTMLTableElement) {
  const headers = Array.from(table.tHead?.rows[0]?.cells ?? []);
  if (headers.length <= 2) return;
  const labels = headers.map(cell => cell.textContent.replace(/[▲▼]/g, "").trim());
  const primary = Number(table.dataset.summaryColumn ?? 1);
  table.classList.add("row-table");
  headers[primary].classList.add("summary-heading");
  const sortable = headers.filter(cell => cell.dataset.sort);
  if (sortable.length) {
    const caption = table.caption || table.createCaption();
    caption.className = "row-sort";
    if (!caption.children.length) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Sort by");
      for (const cell of sortable) {
        select.add(new Option(labels[cell.cellIndex], cell.dataset.sort));
      }
      const direction = document.createElement("button");
      direction.type = "button";
      const sort = () => table.tHead.querySelector<HTMLElement>(`th[data-sort="${select.value}"]`)?.click();
      select.onchange = sort;
      direction.onclick = sort;
      caption.append("Sort by", select, direction);
    }
    const state = table.tHead.id === "assetTableHeader" ? assetSort : stressSort;
    caption.querySelector("select").value = state.key;
    const button = caption.querySelector("button");
    button.textContent = state.dir === "asc" ? "↑" : "↓";
    button.setAttribute("aria-label", state.dir === "asc" ? "Sort descending" : "Sort ascending");
  }
  for (const row of Array.from(table.tBodies[0]?.rows ?? [])) {
    if (row.cells.length !== headers.length || row.classList.contains("fold-row")) continue;
    row.classList.add("fold-row");
    const name = row.cells[0];
    const value = row.cells[primary];
    name.classList.add("row-name");
    value.classList.add("row-amount");
    const toggle = document.createElement("button");
    toggle.className = "row-toggle";
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", `Details for ${name.textContent.trim()}`);
    toggle.innerHTML = '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';
    value.append(toggle);
    for (const cell of Array.from(row.cells)) {
      if (cell === name || cell === value) continue;
      const actions = cell.querySelectorAll<HTMLButtonElement>("button[data-action]");
      if (actions.length) {
        cell.classList.add("row-actions");
        for (const action of actions) {
          const label = document.createElement("span");
          label.className = "row-action-label";
          label.textContent = action.dataset.action.startsWith("delete-") ? "Delete" : "Edit";
          action.append(label);
        }
      } else {
        cell.dataset.field = labels[cell.cellIndex];
      }
    }
    row.onclick = event => {
      if (window.innerWidth >= 768 || (event.target as Element).closest("[data-action],a,input,select")) return;
      const expanded = row.classList.toggle("row-open");
      toggle.setAttribute("aria-expanded", String(expanded));
    };
  }
}

function setupMobileTables() {
  const mobile = window.matchMedia("(max-width: 767px)");
  // Rows are replaced on sort, profile changes and calculator submissions.
  const observer = new MutationObserver(records => {
    const tables = new Set<HTMLTableElement>();
    for (const record of records) {
      for (const node of Array.from(record.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches("tr,thead,tbody,table")) {
          const table = node.closest("table");
          if (table) tables.add(table);
        } else if (node.childElementCount) {
          node.querySelectorAll("table").forEach(table => tables.add(table));
        }
      }
    }
    tables.forEach(prepareMobileTable);
  });
  const sync = () => {
    observer.disconnect();
    if (!mobile.matches) return;
    document.querySelectorAll("table").forEach(prepareMobileTable);
    observer.observe(document.body, { childList: true, subtree: true });
  };
  mobile.addEventListener("change", sync);
  sync();
}
