/* =========================================================
   Pablo Cafe & Restaurant — waiter dashboard
   Gated by a passcode (NOT Firebase Auth) — see js/auth.js.
   ========================================================= */
import { checkPasscode, isUnlocked, lock } from "./auth.js";
import { listenCollection, updateDocById } from "./db.js";

let unsubs = [];
let tables = [], orders = [], reservations = [];

document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const pass = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");
  errEl.classList.remove("show");
  const ok = await checkPasscode("waiter", pass).catch(() => false);
  if (ok) showBoard();
  else { errEl.textContent = "Incorrect passcode."; errEl.classList.add("show"); }
});

if (isUnlocked("waiter")) showBoard(); else showLogin();

function showLogin() { document.getElementById("authGate")?.classList.remove("hidden"); document.getElementById("wdRoot")?.classList.add("hidden"); unsubs.forEach(u => u()); unsubs = []; }
function showBoard() {
  document.getElementById("authGate")?.classList.add("hidden");
  document.getElementById("wdRoot")?.classList.remove("hidden");
  unsubs.forEach(u => u()); unsubs = [];
  unsubs.push(listenCollection("tables", rows => { tables = rows.sort((a, b) => a.number - b.number); render(); }));
  unsubs.push(listenCollection("orders", rows => { orders = rows; render(); }));
  unsubs.push(listenCollection("reservations", rows => { reservations = rows; render(); }));
}
window.wdSignOut = () => { lock("waiter"); showLogin(); };

function render() {
  renderTables();
  renderDineInOrders();
  renderTodayReservations();
}

function activeOrderForTable(num) {
  return orders.find(o => o.tableNumber == num && !["completed", "cancelled"].includes(o.status));
}
function renderTables() {
  const el = document.getElementById("wdTables");
  if (!el) return;
  el.innerHTML = tables.map(t => {
    const active = activeOrderForTable(t.number);
    const cls = t.enabled === false ? "disabled" : (active ? "occupied" : "free");
    return `<div class="table-tile ${cls}" onclick="${active ? `window.focusOrder('${active.id}')` : ""}">
      <div class="tnum">T${t.number}</div>
      <div class="tstatus">${t.enabled === false ? "Disabled" : (active ? "Occupied · #" + active.orderNumber : "Free")}</div>
    </div>`;
  }).join("") || `<div class="admin-empty">No tables set up yet — add them from the admin dashboard.</div>`;
}
window.focusOrder = function (id) {
  const el = document.getElementById("order-row-" + id);
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
  el?.classList.add("skeleton");
  setTimeout(() => el?.classList.remove("skeleton"), 600);
};

function renderDineInOrders() {
  const el = document.getElementById("wdOrders");
  if (!el) return;
  const list = orders.filter(o => o.orderType === "dine-in" && !["completed", "cancelled"].includes(o.status))
    .sort((a, b) => (a.tableNumber || 0) - (b.tableNumber || 0));
  if (!list.length) { el.innerHTML = '<div class="admin-empty">No active dine-in orders.</div>'; return; }
  el.innerHTML = `<table class="dt"><thead><tr><th>Table</th><th>Order</th><th>Items</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(o => `<tr id="order-row-${o.id}">
      <td>T${o.tableNumber ?? "—"}</td>
      <td>#${o.orderNumber}</td>
      <td>${(o.items || []).map(i => `${i.qty}× ${i.name}`).join(", ")}</td>
      <td><span class="pill ${o.status}">${o.status.replace(/_/g, " ")}</span></td>
      <td>${o.status === "ready" ? `<button class="btn btn-gold btn-sm" onclick="window.serveOrder('${o.id}')">Mark Served</button>` : ""}</td>
    </tr>`).join("")}
  </tbody></table>`;
}
window.serveOrder = (id) => updateDocById("orders", id, { status: "completed" });

function renderTodayReservations() {
  const el = document.getElementById("wdReservations");
  if (!el) return;
  const today = new Date().toISOString().slice(0, 10);
  const list = reservations.filter(r => r.date === today && r.status !== "cancelled")
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  if (!list.length) { el.innerHTML = '<div class="admin-empty">No reservations for today.</div>'; return; }
  el.innerHTML = `<table class="dt"><thead><tr><th>Time</th><th>Guest</th><th>Guests</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr>
      <td>${r.time}</td><td>${r.name}<br><span style="opacity:.55; font-size:11.5px;">${r.phone}</span></td><td>${r.guests}</td>
      <td><span class="pill ${r.status}">${r.status}</span></td>
      <td style="display:flex; gap:6px;">
        ${r.status === "pending" ? `<button class="btn btn-gold btn-sm" onclick="window.wdSetRes('${r.id}','confirmed')">Confirm</button>` : ""}
        ${r.status !== "completed" ? `<button class="btn btn-ghost btn-sm" onclick="window.wdSetRes('${r.id}','completed')">Seated</button>` : ""}
        <button class="btn btn-ghost btn-sm" onclick="window.wdSetRes('${r.id}','no_show')">No-show</button>
      </td>
    </tr>`).join("")}
  </tbody></table>`;
}
window.wdSetRes = (id, status) => updateDocById("reservations", id, { status });
