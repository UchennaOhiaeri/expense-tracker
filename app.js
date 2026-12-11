"use strict";

// ---------- Config ----------
const STORAGE_KEY = "ledger.transactions";
const CATEGORIES = {
  income: ["Salary", "Allowance", "Freelance", "Gift", "Other income"],
  expense: ["Food", "Transport", "Bills", "Shopping", "Education", "Health", "Entertainment", "Other expense"],
};

// ---------- DOM references ----------
const form = document.getElementById("transaction-form");
const descInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const categorySelect = document.getElementById("category");
const dateInput = document.getElementById("date");
const errorEl = document.getElementById("form-error");
const filterSelect = document.getElementById("filter");
const listEl = document.getElementById("transaction-list");
const emptyEl = document.getElementById("empty-state");

// ---------- State ----------
let transactions = loadTransactions();

// Reads saved transactions from localStorage. Returns [] if nothing is saved
// or the saved data is corrupted, so the app never crashes on bad storage.
function loadTransactions() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data.filter(isValidTransaction) : [];
  } catch {
    return [];
  }
}

// Writes the current transactions to localStorage. Returns false on failure
// (e.g. storage full or disabled) so the caller can tell the user.
function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    return true;
  } catch {
    showError("Couldn't save. Your browser storage may be full or disabled.");
    return false;
  }
}

// Guards against malformed objects coming out of storage.
function isValidTransaction(t) {
  return t && typeof t.id === "string" && typeof t.description === "string" &&
    Number.isFinite(t.amount) && t.amount > 0 && (t.type === "income" || t.type === "expense");
}

// Formats a number as Nigerian Naira, e.g. 2500 -> "₦2,500.00".
function formatCurrency(value) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(value);
}

// Fills the category <select> with options for the chosen type.
function populateCategories(type) {
  categorySelect.innerHTML = "";
  CATEGORIES[type].forEach((cat) => categorySelect.add(new Option(cat, cat)));
}

// Fills the filter <select> with "All" plus every category.
function populateFilter() {
  filterSelect.add(new Option("All categories", "all"));
  [...CATEGORIES.income, ...CATEGORIES.expense].forEach((cat) => filterSelect.add(new Option(cat, cat)));
}

// Checks form values and returns an error message, or "" if everything is valid.
function validate({ description, amount, date }) {
  if (!description) return "Enter a description.";
  if (!Number.isFinite(amount) || amount <= 0) return "Enter an amount greater than zero.";
  if (amount > 1e12) return "That amount is too large.";
  if (!date) return "Choose a date.";
  return "";
}

function showError(message) {
  errorEl.textContent = message;
}

// Handles form submission: reads inputs, validates, adds the transaction, saves, re-renders.
function handleSubmit(event) {
  event.preventDefault();
  const entry = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    type: form.elements.type.value,
    description: descInput.value.trim(),
    amount: Math.round(parseFloat(amountInput.value) * 100) / 100,
    category: categorySelect.value,
    date: dateInput.value,
  };

  const error = validate(entry);
  descInput.classList.toggle("invalid", error.includes("description"));
  amountInput.classList.toggle("invalid", error.includes("amount"));
  if (error) return showError(error);

  transactions.unshift(entry);
  if (!saveTransactions()) { transactions.shift(); return; } // roll back if save failed

  showError("");
  form.reset();
  dateInput.value = today();
  populateCategories("expense");
  render();
  descInput.focus();
}

// Removes a transaction by id, saves, and re-renders.
function deleteTransaction(id) {
  const previous = transactions;
  transactions = transactions.filter((t) => t.id !== id);
  if (!saveTransactions()) transactions = previous;
  render();
}

// Sums income and expenses and derives the balance.
function calculateTotals(list) {
  return list.reduce(
    (acc, t) => {
      acc[t.type] += t.amount;
      acc.balance = acc.income - acc.expense;
      return acc;
    },
    { income: 0, expense: 0, balance: 0 }
  );
}

// Updates the balance panel and the income/expense ratio bar.
function renderSummary() {
  const { income, expense, balance } = calculateTotals(transactions);
  const balanceEl = document.getElementById("balance");
  balanceEl.textContent = formatCurrency(balance);
  balanceEl.classList.toggle("negative", balance < 0);
  document.getElementById("total-income").textContent = formatCurrency(income);
  document.getElementById("total-expense").textContent = formatCurrency(expense);
  const total = income + expense;
  document.getElementById("ratio-bar").style.width = total ? `${(income / total) * 100}%` : "50%";
}

// Builds one <li> for a transaction. Uses textContent (not innerHTML) so
// user input can never inject HTML or scripts.
function createItem(t) {
  const li = document.createElement("li");
  li.className = "item";

  const info = document.createElement("div");
  const title = document.createElement("p");
  title.className = "item-title";
  title.textContent = t.description;
  const meta = document.createElement("p");
  meta.className = "item-meta";
  meta.textContent = `${t.category}, ${new Date(t.date + "T00:00").toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`;
  info.append(title, meta);

  const amount = document.createElement("span");
  amount.className = `item-amount ${t.type}`;
  amount.textContent = `${t.type === "income" ? "+" : "−"}${formatCurrency(t.amount)}`;

  const del = document.createElement("button");
  del.className = "delete-btn";
  del.textContent = "Delete";
  del.dataset.id = t.id;
  del.setAttribute("aria-label", `Delete ${t.description}`);

  li.append(info, amount, del);
  return li;
}

// Renders the list, applying the category filter and sorting newest first.
function renderList() {
  const filter = filterSelect.value;
  const visible = transactions
    .filter((t) => filter === "all" || t.category === filter)
    .sort((a, b) => b.date.localeCompare(a.date));

  listEl.replaceChildren(...visible.map(createItem));
  emptyEl.hidden = visible.length > 0;
  emptyEl.textContent = transactions.length
    ? "No transactions in this category."
    : "No transactions yet. Add your first one to see it here.";
}

function render() {
  renderSummary();
  renderList();
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

// ---------- Event listeners ----------
form.addEventListener("submit", handleSubmit);
form.addEventListener("change", (e) => {
  if (e.target.name === "type") populateCategories(e.target.value);
});
filterSelect.addEventListener("change", renderList);

// Event delegation: one listener on the list handles every delete button.
listEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".delete-btn");
  if (btn && confirm("Delete this transaction?")) deleteTransaction(btn.dataset.id);
});

// ---------- Init ----------
populateCategories("expense");
populateFilter();
dateInput.value = today();
render();