"use strict";

const STORAGE_KEY = "orderflow.data.v1";
const pageContent = document.querySelector("#page-content");
const recordDialog = document.querySelector("#record-dialog");
const recordForm = document.querySelector("#record-form");
const dialogFields = document.querySelector("#dialog-fields");
const toastElement = document.querySelector("#toast");
const importInput = document.querySelector("#import-file");
const todayLabel = document.querySelector("#today-label");

const pageTitles = {
  dashboard: ["Business overview", "A clear view of how your business is doing."],
  sales: ["Sales", "Keep every order and sale in one place."],
  products: ["Inventory", "Stay on top of products and stock levels."],
  expenses: ["Expenses", "Track business spending as it happens."],
  suppliers: ["Suppliers", "Keep important supplier details close at hand."],
  reports: ["Reports", "A simple snapshot of your business performance."],
  settings: ["Settings & backup", "Manage your local data and keep a safe copy."],
  more: ["More", "Everything else you need to manage Na3eer.github.io."]
};

let toastTimer = 0;
let store = loadStore();
let activeView = "dashboard";
let productFilter = "";
let highlightRecordId = "";

function emptyStore() {
  return { version: 1, products: [], sales: [], expenses: [], suppliers: [] };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidStore(value) {
  if (!isRecord(value) || value.version !== 1 ||
      !["products", "sales", "expenses", "suppliers"].every((key) =>
        Array.isArray(value[key]) && value[key].every(isRecord))) return false;
  const text = (item) => typeof item === "string";
  const nonempty = (item) => text(item) && item.trim().length > 0;
  const finite = (item) => typeof item === "number" && Number.isFinite(item);
  const validMoney = (item) => finite(item) && Number.isSafeInteger(Math.round(item * 100));
  const ids = value.products.map((item) => item.id);
  const supplierIds = value.suppliers.map((item) => item.id);
  return value.products.every((item) => nonempty(item.id) && nonempty(item.name) &&
      text(item.sku) && Number.isSafeInteger(item.quantity) && item.quantity >= 0 &&
      Number.isSafeInteger(item.lowStock) && item.lowStock >= 0 && validMoney(item.price) &&
      item.price > 0 && validMoney(item.cost) && item.cost >= 0) &&
    value.sales.every((item) => nonempty(item.id) && nonempty(item.productId) &&
      ids.includes(item.productId) && nonempty(item.productName) &&
      Number.isSafeInteger(item.quantity) && item.quantity > 0 && validMoney(item.unitPrice) &&
      item.unitPrice > 0 && validMoney(item.total) &&
      item.total === roundMoney(item.quantity * item.unitPrice) && isValidDate(item.date)) &&
    value.expenses.every((item) => nonempty(item.id) && nonempty(item.title) &&
      nonempty(item.category) && validMoney(item.amount) && item.amount > 0 &&
      isValidDate(item.date) && text(item.supplierId) &&
      (!item.supplierId || supplierIds.includes(item.supplierId))) &&
    value.suppliers.every((item) => nonempty(item.id) && nonempty(item.name) &&
      text(item.email) && text(item.phone) && text(item.notes));
}

function loadStore() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return emptyStore();
    const parsed = JSON.parse(saved);
    if (!isValidStore(parsed)) throw new Error("The saved Na3eer.github.io data has an unsupported format.");
    return parsed;
  } catch (error) {
    showToast(error instanceof SyntaxError ? "Saved data could not be read. A new workspace was opened." : error.message, true);
    return emptyStore();
  }
}

function persistMutation(mutation) {
  const next = JSON.parse(JSON.stringify(store));
  try {
    mutation(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    showToast(`Could not save your changes: ${error.message}`, true);
    return false;
  }
  store = next;
  render();
  return true;
}

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromIso(value) {
  return new Date(`${value}T12:00:00`);
}

function formatDate(value, options = { month: "short", day: "numeric", year: "numeric" }) {
  if (!isValidDate(value)) return "—";
  return new Intl.DateTimeFormat(undefined, options).format(dateFromIso(value));
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return localDate(dateFromIso(value)) === value;
}

function money(value) {
  const amount = Number(value);
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" })
    .format(Number.isFinite(amount) ? amount : 0);
}

function number(value) {
  const amount = Number(value);
  return new Intl.NumberFormat().format(Number.isFinite(amount) ? amount : 0);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function createId() {
  return globalThis.crypto?.randomUUID?.() ??
    `of-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function showToast(message, isError = false) {
  toastElement.textContent = message;
  toastElement.classList.toggle("is-error", isError);
  toastElement.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastElement.classList.remove("is-visible"), 3200);
}

function setActiveView(view) {
  activeView = view;
  document.querySelectorAll("[data-view]").forEach((button) => {
    const selected = button.dataset.view === view ||
      (button.dataset.view === "more" && ["suppliers", "reports", "settings"].includes(view));
    button.classList.toggle("is-active", selected);
    if (selected && button.dataset.view !== "more") button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function heading(title, subtitle, action = "") {
  return `<div class="page-heading"><div><p class="eyebrow">NA3EER.GITHUB.IO WORKSPACE</p><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>${action ? `<div class="heading-actions">${action}</div>` : ""}</div>`;
}

function actionButton(action, label, primary = true) {
  return `<button class="button ${primary ? "button-primary" : "button-secondary"}" type="button" data-action="${escapeHtml(action)}">${escapeHtml(label)}</button>`;
}

function emptyState(icon, title, message, action, label) {
  return `<div class="empty-state"><span class="empty-icon" aria-hidden="true">${icon}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p>${action ? actionButton(action, label) : ""}</div>`;
}

function getProduct(id) {
  return store.products.find((product) => product.id === id);
}

function shiftMonth(date, offset) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

function monthPeriod(date, throughDay = date.getDate()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth(), throughDay);
  return { from: localDate(start), to: localDate(end) };
}

function inPeriod(date, period) {
  return date >= period.from && date <= period.to;
}

function sumBy(items, valueFor) {
  return items.reduce((total, item) => total + (Number(valueFor(item)) || 0), 0);
}

function trendMarkup(current, previous, invert = false) {
  if (previous === 0 && current === 0) return `<span class="trend neutral">No change</span>`;
  if (previous === 0) return `<span class="trend ${invert ? "negative" : "positive"}">New this month</span>`;
  const change = ((current - previous) / previous) * 100;
  const sign = change > 0 ? "+" : "";
  const favorable = invert ? change <= 0 : change >= 0;
  return `<span class="trend ${favorable ? "positive" : "negative"}">${sign}${Math.round(change)}%</span>`;
}

function statCard(label, value, icon, helper, trend = "", action = "", countTarget = 0, format = "number") {
  return `<article class="stat-card"><div class="stat-top"><span>${escapeHtml(label)}</span><span class="stat-icon" aria-hidden="true">${icon}</span></div><p class="stat-value" data-count="${countTarget}" data-format="${format}">${value}</p><p class="stat-helper">${trend ? `${trend} · ` : ""}${escapeHtml(helper)}${action ? ` <button class="stat-action" type="button" data-action="${escapeHtml(action)}">View low stock</button>` : ""}</p></article>`;
}

function lastSevenDays() {
  const today = new Date();
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index);
    const iso = localDate(date);
    return {
      iso,
      label: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date),
      total: sumBy(store.sales.filter((sale) => sale.date === iso), (sale) => sale.total),
      today: index === 6
    };
  });
}

function chartMarkup(days) {
  const width = 580;
  const height = 218;
  const plotTop = 24;
  const plotBottom = 176;
  const plotLeft = 54;
  const plotRight = 575;
  const plotHeight = plotBottom - plotTop;
  const max = Math.max(...days.map((day) => day.total), 1);
  const slot = (plotRight - plotLeft) / days.length;
  const barWidth = Math.min(34, slot * .52);
  const grid = [0, 1, 2, 3].map((line) => {
    const y = plotTop + (plotHeight / 3) * line;
    const tick = max * (1 - line / 3);
    const tickLabel = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(tick);
    return `<g><line class="chart-gridline" x1="${plotLeft}" x2="${plotRight}" y1="${y}" y2="${y}"/><text class="chart-axis" text-anchor="end" x="${plotLeft - 8}" y="${y + 3}">${escapeHtml(tickLabel)}</text></g>`;
  }).join("");
  const bars = days.map((day, index) => {
    const barHeight = day.total > 0 ? Math.max(3, (day.total / max) * plotHeight) : 2;
    const x = plotLeft + index * slot + (slot - barWidth) / 2;
    const y = plotBottom - barHeight;
    const labelX = plotLeft + index * slot + slot / 2;
    const title = `${formatDate(day.iso, { weekday: "long", month: "long", day: "numeric" })}: ${money(day.total)}`;
    return `<g><title>${escapeHtml(title)}</title><rect class="chart-bar${day.today ? " today" : ""}" x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="5"/><text class="chart-value" text-anchor="middle" x="${labelX}" y="${Math.max(15, y - 7)}">${day.total > 0 ? escapeHtml(money(day.total)) : ""}</text><text class="chart-label" text-anchor="middle" x="${labelX}" y="${height - 10}">${escapeHtml(day.label)}${day.today ? " ·" : ""}</text></g>`;
  }).join("");
  return `<svg class="sales-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Daily sales revenue in US dollars for the last seven days, including today">${grid}${bars}</svg>`;
}

function renderDashboard() {
  const now = new Date();
  const currentPeriod = monthPeriod(now);
  const previousDate = shiftMonth(now, -1);
  const previousPeriod = monthPeriod(previousDate, Math.min(now.getDate(), new Date(previousDate.getFullYear(), previousDate.getMonth() + 1, 0).getDate()));
  const currentSales = store.sales.filter((sale) => inPeriod(sale.date, currentPeriod));
  const previousSales = store.sales.filter((sale) => inPeriod(sale.date, previousPeriod));
  const currentExpenses = store.expenses.filter((expense) => inPeriod(expense.date, currentPeriod));
  const previousExpenses = store.expenses.filter((expense) => inPeriod(expense.date, previousPeriod));
  const revenue = sumBy(currentSales, (sale) => sale.total);
  const priorRevenue = sumBy(previousSales, (sale) => sale.total);
  const expenses = sumBy(currentExpenses, (expense) => expense.amount);
  const priorExpenses = sumBy(previousExpenses, (expense) => expense.amount);
  const lowStock = store.products.filter((product) => Number(product.quantity) <= Number(product.lowStock));
  const days = lastSevenDays();
  const lowStockContent = lowStock.length
    ? `<div class="low-stock-list">${lowStock.slice(0, 5).map((product) => `<div class="list-row"><div><div class="item-name">${escapeHtml(product.name)}</div><div class="item-detail">${number(product.quantity)} ${Number(product.quantity) === 1 ? "unit" : "units"} left</div></div><span class="badge ${Number(product.quantity) === 0 ? "badge-danger" : "badge-warning"}">${Number(product.quantity) === 0 ? "Out of stock" : "Low stock"}</span></div>`).join("")}</div>`
    : emptyState("✓", "Stock looks good", "Products at or below their alert level will appear here.", "go-products", "View inventory");

  return `${heading("Business overview", "Here's what's happening in your business today.", actionButton("new-sale", "＋ New sale"))}
    <section class="stats-grid" aria-label="Business performance">
      ${statCard("Revenue this month", money(revenue), "$", "Compared with last month", trendMarkup(revenue, priorRevenue), "", revenue, "currency")}
      ${statCard("Sales this month", number(currentSales.length), "↗", "Compared with last month", trendMarkup(currentSales.length, previousSales.length), "", currentSales.length)}
      ${statCard("Expenses this month", money(expenses), "−", "Compared with last month", trendMarkup(expenses, priorExpenses, true), "", expenses, "currency")}
      ${statCard("Low stock items", number(lowStock.length), "▦", `${number(store.products.length)} products tracked`, "", "low-stock", lowStock.length)}
    </section>
    <section class="content-grid">
      <article class="panel"><div class="panel-heading"><div><h2>Sales activity</h2><p>Revenue (USD) · last 7 days, including today</p></div><button class="text-link" type="button" data-view="sales">All sales</button></div>
        ${days.some((day) => day.total > 0) ? `<div class="chart-wrap">${chartMarkup(days)}</div>` : `<div class="chart-empty">Your sales for the last 7 days will show here.</div>${chartMarkup(days)}`}
      </article>
      <article class="panel"><div class="panel-heading"><div><h2>Stock watch</h2><p>Products that may need a restock</p></div><button class="text-link" type="button" data-view="products">Inventory</button></div>${lowStockContent}</article>
    </section>
    <section class="panel panel-spaced"><div class="panel-heading"><div><h2>Recent sales</h2><p>Your latest recorded orders</p></div><button class="text-link" type="button" data-view="sales">View all</button></div>${recentSalesMarkup()}</section>`;
}

function recentSalesMarkup() {
  const sales = [...store.sales].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 4);
  if (!sales.length) return emptyState("↗", "No sales yet", "Record your first sale to start tracking business revenue.", "new-sale", "Add your first sale");
  return `<div class="table-wrap" role="region" aria-label="Recent sales table" tabindex="0"><table class="data-table"><thead><tr><th>Product</th><th>Date</th><th>Quantity</th><th>Total</th></tr></thead><tbody>${sales.map((sale) => `<tr data-record-id="${escapeHtml(sale.id)}"><td><strong>${escapeHtml(sale.productName)}</strong></td><td>${formatDate(sale.date)}</td><td>${number(sale.quantity)}</td><td class="numeric">${money(sale.total)}</td></tr>`).join("")}</tbody></table></div>`;
}

function tableShell(headers, rows, empty) {
  if (!rows.length) return empty;
  return `<div class="table-wrap" role="region" aria-label="Scrollable records table" tabindex="0"><table class="data-table"><thead><tr>${headers.map((header) => `<th>${header}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function searchToolbar(placeholder, action, label) {
  return `<div class="toolbar"><label class="search-field"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input type="search" data-search placeholder="${escapeHtml(placeholder)}" aria-label="${escapeHtml(placeholder)}"></label>${actionButton(action, `＋ ${label}`)}</div>`;
}

function rowActions(type, id, name = "record") {
  return `<div class="table-actions"><button class="icon-button" type="button" data-action="edit-${type}" data-id="${escapeHtml(id)}" aria-label="Edit ${escapeHtml(type)} ${escapeHtml(name)}"><svg viewBox="0 0 24 24" fill="none"><path d="m15 5 4 4M4 20l4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="icon-button danger" type="button" data-action="delete-${type}" data-id="${escapeHtml(id)}" aria-label="Delete ${escapeHtml(type)} ${escapeHtml(name)}"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>`;
}

function renderProducts() {
  const products = store.products
    .filter((product) => !productFilter || Number(product.quantity) <= Number(product.lowStock))
    .sort((a, b) => a.name.localeCompare(b.name));
  const rows = products.map((product) => {
    const state = Number(product.quantity) === 0
      ? `<span class="badge badge-danger">Out of stock</span>`
      : Number(product.quantity) <= Number(product.lowStock)
        ? `<span class="badge badge-warning">Low stock</span>`
        : `<span class="badge badge-success">In stock</span>`;
    return `<tr data-record-id="${escapeHtml(product.id)}" data-search-row="${escapeHtml(`${product.name} ${product.sku || ""}`.toLowerCase())}"><td><strong>${escapeHtml(product.name)}</strong>${product.sku ? `<div class="item-detail">${escapeHtml(product.sku)}</div>` : ""}</td><td class="numeric">${number(product.quantity)}</td><td class="numeric">${money(product.price)}</td><td>${state}</td><td>${rowActions("product", product.id, product.name)}</td></tr>`;
  });
  const empty = emptyState("▦", productFilter ? "No low stock items" : "No products yet",
    productFilter ? "All your products are above their low-stock alert level." : "Add products to track stock and record sales.",
    productFilter ? "clear-product-filter" : "new-product", productFilter ? "View all products" : "Add your first product");
  return `${heading("Inventory", "Know what's in stock and what needs replenishing.", actionButton("new-product", "＋ Add product"))}
    ${productFilter ? `<div class="filter-notice">Showing low stock items <button class="text-link" type="button" data-action="clear-product-filter">Clear filter</button></div>` : ""}
    ${searchToolbar("Search products…", "new-product", "Add product")}
    ${tableShell(["Product", "In stock", "Selling price", "Status", "Actions"], rows, empty)}`;
}

function renderSales() {
  const sales = [...store.sales].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const rows = sales.map((sale) => `<tr data-record-id="${escapeHtml(sale.id)}" data-search-row="${escapeHtml(`${sale.productName} ${sale.date}`.toLowerCase())}"><td><strong>${escapeHtml(sale.productName)}</strong></td><td>${formatDate(sale.date)}</td><td class="numeric">${number(sale.quantity)}</td><td class="numeric">${money(sale.unitPrice)}</td><td class="numeric"><strong>${money(sale.total)}</strong></td><td>${rowActions("sale", sale.id, sale.productName)}</td></tr>`);
  const total = sumBy(store.sales, (sale) => sale.total);
  return `${heading("Sales", "Keep every order and sale in one place.", actionButton("new-sale", "＋ New sale"))}
    <div class="summary-grid"><div class="summary-card"><span>All-time revenue</span><strong>${money(total)}</strong></div><div class="summary-card"><span>Recorded sales</span><strong>${number(store.sales.length)}</strong></div></div>
    ${searchToolbar("Search sales…", "new-sale", "New sale")}
    ${tableShell(["Product", "Date", "Quantity", "Unit price", "Total", "Actions"], rows, emptyState("↗", "No sales yet", "Add a sale to start tracking orders and revenue.", "new-sale", "Add your first sale"))}`;
}

function renderExpenses() {
  const expenses = [...store.expenses].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const rows = expenses.map((expense) => {
    const supplier = store.suppliers.find((item) => item.id === expense.supplierId);
    return `<tr data-record-id="${escapeHtml(expense.id)}" data-search-row="${escapeHtml(`${expense.title} ${expense.category} ${supplier?.name || ""} ${expense.date}`.toLowerCase())}"><td><strong>${escapeHtml(expense.title)}</strong><div class="item-detail">${escapeHtml(expense.category)}</div></td><td>${formatDate(expense.date)}</td><td>${supplier ? escapeHtml(supplier.name) : "—"}</td><td class="numeric"><strong>${money(expense.amount)}</strong></td><td>${rowActions("expense", expense.id, expense.title)}</td></tr>`;
  });
  return `${heading("Expenses", "Track business spending as it happens.", actionButton("new-expense", "＋ Add expense"))}
    <div class="summary-grid"><div class="summary-card"><span>All-time expenses</span><strong>${money(sumBy(store.expenses, (expense) => expense.amount))}</strong></div><div class="summary-card"><span>Recorded expenses</span><strong>${number(store.expenses.length)}</strong></div></div>
    ${searchToolbar("Search expenses…", "new-expense", "Add expense")}
    ${tableShell(["Expense", "Date", "Supplier", "Amount", "Actions"], rows, emptyState("−", "No expenses yet", "Record business costs to understand where your money goes.", "new-expense", "Add your first expense"))}`;
}

function renderSuppliers() {
  const rows = [...store.suppliers].sort((a, b) => a.name.localeCompare(b.name)).map((supplier) => {
    const contact = [supplier.email, supplier.phone].filter(Boolean).map(escapeHtml).join("<br>");
    return `<tr data-record-id="${escapeHtml(supplier.id)}" data-search-row="${escapeHtml(`${supplier.name} ${supplier.email || ""} ${supplier.phone || ""}`.toLowerCase())}"><td><strong>${escapeHtml(supplier.name)}</strong>${supplier.notes ? `<div class="item-detail">${escapeHtml(supplier.notes)}</div>` : ""}</td><td>${contact || "—"}</td><td>${rowActions("supplier", supplier.id, supplier.name)}</td></tr>`;
  });
  return `${heading("Suppliers", "Keep important supplier details close at hand.", actionButton("new-supplier", "＋ Add supplier"))}
    ${searchToolbar("Search suppliers…", "new-supplier", "Add supplier")}
    ${tableShell(["Supplier", "Contact details", "Actions"], rows, emptyState("♧", "No suppliers yet", "Add supplier contact details for your business records.", "new-supplier", "Add your first supplier"))}`;
}

function renderReports() {
  const now = new Date();
  const thisPeriod = monthPeriod(now);
  const previousMonth = shiftMonth(now, -1);
  const lastPeriod = monthPeriod(previousMonth, Math.min(now.getDate(), new Date(previousMonth.getFullYear(), previousMonth.getMonth() + 1, 0).getDate()));
  const monthSales = store.sales.filter((sale) => inPeriod(sale.date, thisPeriod));
  const monthExpenses = store.expenses.filter((expense) => inPeriod(expense.date, thisPeriod));
  const lastMonthSales = store.sales.filter((sale) => inPeriod(sale.date, lastPeriod));
  const lastMonthExpenses = store.expenses.filter((expense) => inPeriod(expense.date, lastPeriod));
  const revenue = sumBy(monthSales, (sale) => sale.total);
  const costs = sumBy(monthExpenses, (expense) => expense.amount);
  const expenseCategories = [...new Set(monthExpenses.map((expense) => expense.category))].sort();
  const categoryRows = expenseCategories.map((category) => {
    const amount = sumBy(monthExpenses.filter((expense) => expense.category === category), (expense) => expense.amount);
    return `<div class="list-row"><div class="item-name">${escapeHtml(category)}</div><strong class="numeric">${money(amount)}</strong></div>`;
  });
  const periodTitle = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(now);
  return `${heading("Reports", "A simple snapshot of your business performance.", actionButton("export-data", "↓ Export backup"))}
    <h2 class="eyebrow">${escapeHtml(periodTitle.toUpperCase())} · MONTH TO DATE</h2>
    <section class="summary-grid"><div class="summary-card"><span>Revenue</span><strong>${money(revenue)}</strong></div><div class="summary-card"><span>Expenses</span><strong>${money(costs)}</strong></div><div class="summary-card"><span>Net after expenses</span><strong>${money(revenue - costs)}</strong></div><div class="summary-card"><span>Sales</span><strong>${number(monthSales.length)}</strong></div></section>
    <section class="content-grid"><article class="panel"><div class="panel-heading"><div><h2>Recent sales activity</h2><p>Daily revenue · last 7 days, including today</p></div></div>${chartMarkup(lastSevenDays())}</article>
      <article class="panel"><div class="panel-heading"><div><h2>Expense breakdown</h2><p>Month-to-date by category</p></div></div>${categoryRows.length ? `<div class="simple-list">${categoryRows.join("")}</div>` : emptyState("−", "No expenses yet", "Add an expense to see a breakdown here.", "new-expense", "Add expense")}</article></section>
    <section class="panel panel-spaced"><div class="panel-heading"><div><h2>Compared with last month</h2><p>Matching calendar days</p></div></div><div class="simple-list"><div class="list-row"><span>Revenue</span><strong>${trendMarkup(revenue, sumBy(lastMonthSales, (sale) => sale.total))}</strong></div><div class="list-row"><span>Expenses</span><strong>${trendMarkup(costs, sumBy(lastMonthExpenses, (expense) => expense.amount), true)}</strong></div></div></section>`;
}

function renderSettings() {
  return `${heading("Settings & backup", "Your business data is stored only in this browser on this device.")}
    <div class="notice" role="note">Na3eer.github.io does not send your information to a server. Export a backup regularly, and keep it somewhere safe if you clear browser data or change devices.</div>
    <section class="panel backup-card panel-spaced"><div><h2>Export your data</h2><p>Download a JSON backup containing all your products, sales, expenses, and supplier records.</p></div>${actionButton("export-data", "↓ Download backup", false)}</section>
    <section class="panel backup-card"><div><h2>Restore a backup</h2><p>Replace this browser's Na3eer.github.io data with a previously exported JSON file. The current records will be overwritten.</p></div>${actionButton("import-data", "↑ Import backup", false)}</section>
    <section class="panel panel-spaced"><div class="panel-heading"><div><h2>Workspace summary</h2><p>Records stored in this browser</p></div></div><div class="simple-list"><div class="list-row"><span>Products</span><strong>${number(store.products.length)}</strong></div><div class="list-row"><span>Sales</span><strong>${number(store.sales.length)}</strong></div><div class="list-row"><span>Expenses</span><strong>${number(store.expenses.length)}</strong></div><div class="list-row"><span>Suppliers</span><strong>${number(store.suppliers.length)}</strong></div></div></section>`;
}

function renderMore() {
  const links = [
    ["suppliers", "♧", "Suppliers", "Manage your supplier contacts"],
    ["reports", "▤", "Reports", "Review revenue and expenses"],
    ["settings", "⚙", "Settings & backup", "Export or restore your data"]
  ];
  return `${heading("More", "Everything else you need to manage Na3eer.github.io.")}<section class="panel">${links.map(([view, icon, title, description]) => `<button class="list-row more-link" type="button" data-view="${view}"><span class="stat-icon" aria-hidden="true">${icon}</span><span class="more-link-copy"><span class="item-name">${title}</span><span class="item-detail">${description}</span></span><span aria-hidden="true">›</span></button>`).join("")}</section>`;
}

function render() {
  todayLabel.textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date());
  const [title, subtitle] = pageTitles[activeView] || pageTitles.dashboard;
  document.title = `Na3eer.github.io — ${title}`;
  const views = {
    dashboard: renderDashboard,
    products: renderProducts,
    sales: renderSales,
    expenses: renderExpenses,
    suppliers: renderSuppliers,
    reports: renderReports,
    settings: renderSettings,
    more: renderMore
  };
  pageContent.innerHTML = views[activeView]?.() ?? heading(title, subtitle);
  animateStatNumbers();
  if (highlightRecordId) {
    const row = pageContent.querySelector(`[data-record-id="${CSS.escape(highlightRecordId)}"]`);
    if (row) {
      row.classList.add("new-record");
      window.setTimeout(() => row.classList.remove("new-record"), 1400);
    }
    highlightRecordId = "";
  }
}

function animateStatNumbers() {
  const stats = pageContent.querySelectorAll("[data-count]");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  stats.forEach((element) => {
    const target = Number(element.dataset.count) || 0;
    const format = element.dataset.format;
    const display = (value) => {
      element.textContent = format === "currency" ? money(roundMoney(value)) : number(Math.round(value));
    };
    if (reducedMotion) {
      display(target);
      return;
    }
    const start = performance.now();
    const frame = (now) => {
      const progress = Math.min((now - start) / 600, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      display(target * eased);
      if (progress < 1) window.requestAnimationFrame(frame);
    };
    window.requestAnimationFrame(frame);
  });
}

function fieldMarkup(name, label, type, value, options = {}) {
  const id = `field-${name}`;
  const required = options.required ? " required" : "";
  const hint = options.hint ? `<span class="field-hint">${escapeHtml(options.hint)}</span>` : "";
  const control = type === "select"
    ? `<select id="${id}" name="${name}"${required}>${options.options.map((option) => `<option value="${escapeHtml(option.value)}"${option.value === value ? " selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}</select>`
    : type === "textarea"
      ? `<textarea id="${id}" name="${name}"${required}>${escapeHtml(value)}</textarea>`
      : `<input id="${id}" name="${name}" type="${type}" value="${escapeHtml(value)}"${required}${options.min !== undefined ? ` min="${options.min}"` : ""}${options.step ? ` step="${options.step}"` : ""}${options.maxLength ? ` maxlength="${options.maxLength}"` : ""}${options.inputmode ? ` inputmode="${options.inputmode}"` : ""}${options.autocomplete ? ` autocomplete="${options.autocomplete}"` : ""}>`;
  return `<div class="field"><label for="${id}">${escapeHtml(label)}${options.required ? " *" : ""}</label>${control}<span class="field-error" id="error-${name}" data-error-for="${name}" hidden></span>${hint}</div>`;
}

function openRecordForm(kind, id = null) {
  const record = id ? store[`${kind}s`]?.find((item) => item.id === id) : null;
  if (id && !record) return showToast("That record could not be found.", true);
  recordForm.dataset.kind = kind;
  recordForm.dataset.id = id || "";
  const isEdit = Boolean(record);
  const titles = {
    product: isEdit ? "Edit product" : "Add product",
    sale: isEdit ? "Edit sale" : "Record a sale",
    expense: isEdit ? "Edit expense" : "Add expense",
    supplier: isEdit ? "Edit supplier" : "Add supplier"
  };
  document.querySelector("#dialog-title").textContent = titles[kind];
  document.querySelector("#form-submit").textContent = isEdit ? "Save changes" : "Save record";
  dialogFields.innerHTML = formFields(kind, record);
  recordDialog.showModal();
  window.setTimeout(() => dialogFields.querySelector("input, select, textarea")?.focus(), 0);
  updateSaleTotal();
}

function formFields(kind, record) {
  if (kind === "product") {
    return fieldMarkup("name", "Product name", "text", record?.name || "", { required: true, maxLength: 80 }) +
      fieldMarkup("sku", "SKU or product code", "text", record?.sku || "", { maxLength: 40 }) +
      fieldMarkup("quantity", "Quantity in stock", "number", record?.quantity ?? 1, { required: true, min: 0, step: "1", inputmode: "numeric" }) +
      fieldMarkup("lowStock", "Low stock alert at", "number", record?.lowStock ?? 5, { required: true, min: 0, step: "1", inputmode: "numeric" }) +
      fieldMarkup("price", "Selling price (USD)", "number", record?.price ?? "", { required: true, min: .01, step: ".01", inputmode: "decimal" }) +
      fieldMarkup("cost", "Unit cost (USD)", "number", record?.cost ?? "", { min: 0, step: ".01", inputmode: "decimal" });
  }
  if (kind === "sale") {
    const existing = record;
    const productOptions = store.products.map((product) => {
      const available = Number(product.quantity) + (existing?.productId === product.id ? Number(existing.quantity) : 0);
      return { value: product.id, label: `${product.name} · ${number(available)} in stock`, price: product.price };
    });
    const selected = existing?.productId || productOptions[0]?.value || "";
    const price = existing?.unitPrice ?? productOptions.find((item) => item.value === selected)?.price ?? "";
    return fieldMarkup("productId", "Product", "select", selected, {
      required: true,
      hint: productOptions.length ? "This sale will update your inventory." : "Add a product in Inventory before recording a sale.",
      options: productOptions.length ? productOptions : [{ value: "", label: "Add a product before recording a sale" }]
    }) +
      fieldMarkup("quantity", "Quantity", "number", existing?.quantity ?? 1, { required: true, min: 1, step: "1", inputmode: "numeric" }) +
      fieldMarkup("unitPrice", "Unit price (USD)", "number", price, { required: true, min: .01, step: ".01", inputmode: "decimal" }) +
      fieldMarkup("date", "Sale date", "date", existing?.date || localDate(), { required: true }) +
      `<div class="calculated-total"><span>Sale total</span><strong id="calculated-total">${money(Number(price) || 0)}</strong></div>`;
  }
  if (kind === "expense") {
    const supplierOptions = [{ value: "", label: "No supplier" }, ...store.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))];
    const categoryOptions = ["Supplies", "Rent", "Utilities", "Payroll", "Travel", "Marketing", "Other"].map((category) => ({ value: category, label: category }));
    return fieldMarkup("title", "Expense name", "text", record?.title || "", { required: true, maxLength: 80 }) +
      fieldMarkup("category", "Category", "select", record?.category || "Supplies", { required: true, options: categoryOptions }) +
      fieldMarkup("amount", "Amount (USD)", "number", record?.amount ?? "", { required: true, min: .01, step: ".01", inputmode: "decimal" }) +
      fieldMarkup("date", "Expense date", "date", record?.date || localDate(), { required: true }) +
      fieldMarkup("supplierId", "Supplier", "select", record?.supplierId || "", { options: supplierOptions });
  }
  return fieldMarkup("name", "Supplier name", "text", record?.name || "", { required: true, maxLength: 80 }) +
    fieldMarkup("email", "Email address", "email", record?.email || "", { maxLength: 120, autocomplete: "email" }) +
    fieldMarkup("phone", "Phone number", "tel", record?.phone || "", { maxLength: 40, autocomplete: "tel" }) +
    fieldMarkup("notes", "Notes", "textarea", record?.notes || "", { maxLength: 300 });
}

function getFormValue(name) {
  return recordForm.elements.namedItem(name)?.value?.trim() ?? "";
}

function setFieldError(name, message) {
  const control = recordForm.elements.namedItem(name);
  const error = dialogFields.querySelector(`[data-error-for="${name}"]`);
  if (control) {
    if (message) {
      control.setAttribute("aria-invalid", "true");
      control.setAttribute("aria-describedby", `error-${name}`);
    } else {
      control.removeAttribute("aria-invalid");
      control.removeAttribute("aria-describedby");
    }
  }
  if (error) {
    error.textContent = message;
    error.hidden = !message;
  }
}

function validateField(name) {
  const value = getFormValue(name);
  const kind = recordForm.dataset.kind;
  let message = "";
  if (name === "name" || name === "title") {
    if (!value) message = "Enter a name.";
  } else if (name === "price" || name === "unitPrice" || name === "amount") {
    if (!value || !Number.isFinite(Number(value)) || Number(value) <= 0 ||
        !Number.isSafeInteger(Math.round(Number(value) * 100))) message = "Enter a valid amount greater than 0.";
  } else if (name === "cost") {
    if (value && (!Number.isFinite(Number(value)) || Number(value) < 0 ||
        !Number.isSafeInteger(Math.round(Number(value) * 100)))) message = "Enter 0 or a valid positive amount.";
  } else if (name === "quantity") {
    const quantity = Number(value);
    if (!value || !Number.isSafeInteger(quantity) || quantity < (kind === "product" ? 0 : 1)) {
      message = kind === "product" ? "Enter a whole number of 0 or more." : "Enter a whole number of at least 1.";
    }
  } else if (name === "lowStock") {
    if (!value || !Number.isSafeInteger(Number(value)) || Number(value) < 0) message = "Enter a whole number of 0 or more.";
  } else if (name === "date" && !isValidDate(value)) {
    message = "Choose a valid date.";
  } else if (name === "productId" && !getProduct(value)) {
    message = "Choose a product.";
  } else if (name === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    message = "Enter a valid email address.";
  }
  setFieldError(name, message);
  return !message;
}

function validateForm() {
  const kind = recordForm.dataset.kind;
  const names = {
    product: ["name", "quantity", "lowStock", "price", "cost"],
    sale: ["productId", "quantity", "unitPrice", "date"],
    expense: ["title", "amount", "date"],
    supplier: ["name", "email"]
  }[kind];
  const valid = names.map(validateField).every(Boolean);
  if (!valid) return false;
  if (kind === "sale") {
    const selectedProduct = getProduct(getFormValue("productId"));
    const oldSale = recordForm.dataset.id ? store.sales.find((sale) => sale.id === recordForm.dataset.id) : null;
    const available = Number(selectedProduct?.quantity || 0) +
      (oldSale?.productId === selectedProduct?.id ? Number(oldSale.quantity) : 0);
    if (Number(getFormValue("quantity")) > available) {
      setFieldError("quantity", `Only ${number(available)} ${available === 1 ? "unit is" : "units are"} available.`);
      return false;
    }
    if (!Number.isSafeInteger(Math.round(Number(getFormValue("quantity")) * Number(getFormValue("unitPrice")) * 100))) {
      setFieldError("unitPrice", "This sale total is too large to record accurately.");
      return false;
    }
  }
  return true;
}

function saveForm(event) {
  event.preventDefault();
  if (!validateForm()) {
    dialogFields.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }
  const kind = recordForm.dataset.kind;
  const id = recordForm.dataset.id || createId();
  const now = new Date().toISOString();
  highlightRecordId = id;
  const saved = persistMutation((next) => {
    if (kind === "product") {
      const product = {
        id, name: getFormValue("name"), sku: getFormValue("sku"),
        quantity: Number(getFormValue("quantity")), lowStock: Number(getFormValue("lowStock")),
        price: roundMoney(Number(getFormValue("price"))), cost: roundMoney(Number(getFormValue("cost") || 0)),
        createdAt: next.products.find((item) => item.id === id)?.createdAt || now
      };
      upsert(next.products, product);
    } else if (kind === "sale") {
      const oldSale = next.sales.find((sale) => sale.id === id);
      const oldProduct = oldSale && next.products.find((product) => product.id === oldSale.productId);
      if (oldProduct) oldProduct.quantity = Number(oldProduct.quantity) + Number(oldSale.quantity);
      const product = next.products.find((item) => item.id === getFormValue("productId"));
      const quantity = Number(getFormValue("quantity"));
      if (!product || product.quantity < quantity) throw new Error("There is not enough stock to complete this sale.");
      product.quantity -= quantity;
      const unitPrice = roundMoney(Number(getFormValue("unitPrice")));
      upsert(next.sales, {
        id, productId: product.id, productName: product.name, quantity, unitPrice,
        total: roundMoney(quantity * unitPrice), date: getFormValue("date"),
        createdAt: oldSale?.createdAt || now
      });
    } else if (kind === "expense") {
      upsert(next.expenses, {
        id, title: getFormValue("title"), category: getFormValue("category"),
        amount: roundMoney(Number(getFormValue("amount"))), date: getFormValue("date"),
        supplierId: getFormValue("supplierId"), createdAt: next.expenses.find((item) => item.id === id)?.createdAt || now
      });
    } else {
      upsert(next.suppliers, {
        id, name: getFormValue("name"), email: getFormValue("email"),
        phone: getFormValue("phone"), notes: getFormValue("notes"),
        createdAt: next.suppliers.find((item) => item.id === id)?.createdAt || now
      });
    }
  });
  if (saved) {
    recordDialog.close();
    showToast(`${kind === "sale" ? "Sale" : kind[0].toUpperCase() + kind.slice(1)} ${recordForm.dataset.id ? "updated" : "saved"}.`);
  } else highlightRecordId = "";
}

function upsert(items, item) {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index === -1) items.push(item);
  else items[index] = item;
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function closeDialog() {
  if (recordDialog.open) recordDialog.close();
}

function deleteRecord(kind, id) {
  const listKey = `${kind}s`;
  const record = store[listKey]?.find((item) => item.id === id);
  if (!record) return showToast("That record could not be found.", true);
  if (kind === "product" && store.sales.some((sale) => sale.productId === id)) {
    return showToast("This product has sales records and cannot be deleted.", true);
  }
  const label = kind === "sale" ? `the sale of ${record.productName}` :
    kind === "expense" ? `the expense “${record.title}”` :
      kind === "supplier" ? `the supplier “${record.name}”` : `the product “${record.name}”`;
  if (!window.confirm(`Are you sure you want to delete ${label}?`)) return;
  const deleted = persistMutation((next) => {
    if (kind === "sale") {
      const product = next.products.find((item) => item.id === record.productId);
      if (product) product.quantity = Number(product.quantity) + Number(record.quantity);
    }
    if (kind === "supplier") {
      next.expenses.forEach((expense) => {
        if (expense.supplierId === id) expense.supplierId = "";
      });
    }
    next[listKey] = next[listKey].filter((item) => item.id !== id);
  });
  if (deleted) showToast(`${kind[0].toUpperCase() + kind.slice(1)} deleted.`);
}

function updateSaleTotal() {
  const quantity = Number(getFormValue("quantity")) || 0;
  const price = Number(getFormValue("unitPrice")) || 0;
  const total = document.querySelector("#calculated-total");
  if (total) total.textContent = money(roundMoney(quantity * price));
}

function exportData() {
  try {
    const blob = new Blob([JSON.stringify({ ...store, exportedAt: new Date().toISOString() }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `na3eer-github-io-backup-${localDate()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Your Na3eer.github.io backup is ready.");
  } catch (error) {
    showToast(`Could not export your backup: ${error.message}`, true);
  }
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!isValidStore(parsed)) throw new Error("This file is not a valid Na3eer.github.io backup.");
      if (!window.confirm("Importing this backup will replace all Na3eer.github.io records in this browser. Continue?")) return;
      const imported = { version: 1, products: parsed.products, sales: parsed.sales, expenses: parsed.expenses, suppliers: parsed.suppliers };
      const saved = persistMutation((next) => Object.assign(next, imported));
      if (saved) showToast("Backup restored successfully.");
    } catch (error) {
      showToast(`Could not import backup: ${error.message}`, true);
    } finally {
      importInput.value = "";
    }
  });
  reader.addEventListener("error", () => {
    showToast("Could not read that backup file.", true);
    importInput.value = "";
  });
  reader.readAsText(file);
}

function handleAction(action, id) {
  const [verb, kind] = action.split("-");
  if (action === "new-sale") return openRecordForm("sale");
  if (action === "new-product") return openRecordForm("product");
  if (action === "new-expense") return openRecordForm("expense");
  if (action === "new-supplier") return openRecordForm("supplier");
  if (action === "close-dialog") return closeDialog();
  if (action === "export-data") return exportData();
  if (action === "import-data") return importInput.click();
  if (action === "go-products") return setActiveView("products");
  if (action === "low-stock") {
    productFilter = "low-stock";
    return setActiveView("products");
  }
  if (action === "clear-product-filter") {
    productFilter = "";
    return render();
  }
  if (verb === "edit") return openRecordForm(kind, id);
  if (verb === "delete") return deleteRecord(kind, id);
}

function init() {
  render();
}

document.addEventListener("click", (event) => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    setActiveView(viewButton.dataset.view);
    return;
  }
  const actionButtonElement = event.target.closest("[data-action]");
  if (actionButtonElement) handleAction(actionButtonElement.dataset.action, actionButtonElement.dataset.id);
});

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-search]")) {
    const query = event.target.value.trim().toLowerCase();
    pageContent.querySelectorAll("[data-search-row]").forEach((row) => {
      row.hidden = !row.dataset.searchRow.includes(query);
    });
  }
  if (event.target.form === recordForm) {
    if (event.target.name === "quantity" || event.target.name === "unitPrice") updateSaleTotal();
    if (event.target.name) validateField(event.target.name);
  }
});

document.addEventListener("change", (event) => {
  if (event.target === importInput) importData(importInput.files?.[0]);
  if (event.target.form === recordForm && event.target.name === "productId") {
    const product = getProduct(event.target.value);
    const price = recordForm.elements.namedItem("unitPrice");
    if (product && price) price.value = product.price;
    updateSaleTotal();
    validateField("productId");
  }
});

document.addEventListener("focusout", (event) => {
  if (event.target.form === recordForm && event.target.name) validateField(event.target.name);
});

recordForm.addEventListener("submit", saveForm);
recordDialog.addEventListener("click", (event) => {
  if (event.target === recordDialog) closeDialog();
});
recordDialog.addEventListener("close", () => {
  recordForm.reset();
});

init();
