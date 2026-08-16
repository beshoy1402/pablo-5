/* =========================================================
   Pablo Cafe & Restaurant — kitchen dashboard
   Real-time queue (Firestore onSnapshot) filtered to active
   order statuses. Gated by a passcode (NOT Firebase Auth) —
   see js/auth.js for what that means for Firestore security.
   ========================================================= */
import { checkPasscode, isUnlocked, lock } from "./auth.js";
import { listenCollection, updateDocById } from "./db.js";

let unsub = null;
let orders = [];

document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const pass = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");
  errEl.classList.remove("show");
  const ok = await checkPasscode("kitchen", pass).catch(() => false);
  if (ok) showBoard();
  else { errEl.textContent = "Incorrect passcode."; errEl.classList.add("show"); }
});

if (isUnlocked("kitchen")) showBoard(); else showLogin();

function showLogin() { document.getElementById("authGate")?.classList.remove("hidden"); document.getElementById("kdsRoot")?.classList.add("hidden"); if (unsub) unsub(); }
function showBoard() {
  document.getElementById("authGate")?.classList.add("hidden");
  document.getElementById("kdsRoot")?.classList.remove("hidden");
  if (unsub) unsub();
  unsub = listenCollection("orders", rows => {
    orders = rows.filter(o => ["new", "accepted", "preparing", "ready"].includes(o.status))
      .sort((a, b) => (a.orderNumber || 0) - (b.orderNumber || 0));
    render();
  });
}
window.kdsSignOut = () => { lock("kitchen"); showLogin(); };

const NEXT_STATUS = { new: "accepted", accepted: "preparing", preparing: "ready", ready: "completed" };
const ACTION_LABEL = { new: "Accept", accepted: "Start Preparing", preparing: "Ready", ready: "Complete" };

function render() {
  const board = document.getElementById("kdsBoard");
  if (!board) return;
  document.getElementById("kdsCount").textContent = orders.length;
  if (!orders.length) { board.innerHTML = `<div class="admin-empty" style="grid-column:1/-1;">No active orders right now — new orders will appear here instantly.</div>`; return; }
  board.innerHTML = orders.map(o => {
    const age = o.createdAt?.toDate ? timeAgo(o.createdAt.toDate()) : "just now";
    const itemsHtml = (o.items || []).map(i => `<li>${i.qty}× ${i.name}${(i.modifiers || []).map(m => `<span class="kmod">${m.name}</span>`).join("")}${i.notes ? `<span class="kmod">Note: ${i.notes}</span>` : ""}</li>`).join("");
    const next = NEXT_STATUS[o.status];
    return `<div class="kds-card ${o.status}">
      <div class="kds-head"><b>#${o.orderNumber}</b><span class="age">${age}</span></div>
      <div style="font-size:12.5px; margin-bottom:8px;"><span class="pill ${o.status}">${o.status}</span> · ${(o.orderType || "").replace(/-/g, " ")}${o.tableNumber ? " · Table " + o.tableNumber : ""}</div>
      <ul class="kds-items">${itemsHtml}</ul>
      <div class="kds-actions">
        ${next ? `<button class="btn btn-gold btn-sm" onclick="window.advanceOrder('${o.id}','${next}')">${ACTION_LABEL[o.status]}</button>` : ""}
        <button class="btn btn-ghost btn-sm" onclick="window.advanceOrder('${o.id}','cancelled')">Cancel</button>
      </div>
    </div>`;
  }).join("");
}
window.advanceOrder = (id, status) => updateDocById("orders", id, { status });

function timeAgo(date) {
  const mins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return mins + "m ago";
  return Math.floor(mins / 60) + "h ago";
}

// light auto-refresh of the "time ago" labels without re-querying Firestore
setInterval(() => { if (orders.length) render(); }, 30000);
