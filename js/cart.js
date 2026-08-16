/* =========================================================
   Pablo Cafe & Restaurant — cart module
   Lives entirely in memory on the client until checkout, at which
   point orders.js writes one order document to Firestore. Nothing
   here is persisted early, so a page refresh clears the cart —
   this matches the original prototype's behaviour and avoids
   storing customer data before they've actually placed an order.
   ========================================================= */
let lines = []; // { lineId, itemId, name, image, unitPrice, qty, modifiers:[{name,price}], notes }
let orderType = "delivery"; // 'delivery' | 'pickup' | 'dine-in'
let appliedDiscount = { code: "", type: null, value: 0, label: "" };
export let tableNumber = null;

export function setTableNumber(n) { tableNumber = n; if (n) setOrderType("dine-in"); }
export function getTableNumber() { return tableNumber; }

export function addToCart(line) {
  lines.push({ lineId: "l" + Date.now() + Math.random().toString(36).slice(2, 6), ...line });
  renderCart();
}
export function getCartLines() { return lines; }
export function clearCart() { lines = []; appliedDiscount = { code: "", type: null, value: 0, label: "" }; renderCart(); }
export function getOrderType() { return orderType; }

window.setOrderType = setOrderType;
function setOrderType(type) {
  orderType = type;
  document.querySelectorAll(".ot-chip").forEach(el => el.classList.toggle("active", el.dataset.type === type));
  const tableRow = document.getElementById("dineTableRow");
  if (tableRow) tableRow.style.display = type === "dine-in" ? "flex" : "none";
  renderCart();
}

window.changeLineQty = function (id, d) {
  const l = lines.find(x => x.lineId === id); if (!l) return;
  l.qty = Math.max(1, l.qty + d); renderCart();
};
window.removeLine = function (id) { lines = lines.filter(x => x.lineId !== id); renderCart(); };
window.updateLineNote = function (id, val) { const l = lines.find(x => x.lineId === id); if (l) l.notes = val; };

function lineTotal(l) {
  const modTotal = (l.modifiers || []).reduce((s, m) => s + (m.price || 0), 0);
  return (l.unitPrice + modTotal) * l.qty;
}
export function subtotal() { return lines.reduce((s, l) => s + lineTotal(l), 0); }
export function discountAmount() {
  const sub = subtotal();
  if (!appliedDiscount.type) return 0;
  if (appliedDiscount.type === "percentage") return Math.round(sub * (appliedDiscount.value / 100));
  if (appliedDiscount.type === "fixed") return Math.min(sub, appliedDiscount.value);
  return 0;
}
export function total() { return Math.max(0, subtotal() - discountAmount()); }
export function getAppliedDiscount() { return appliedDiscount; }
export function applyDiscount(discount) { appliedDiscount = discount; renderCart(); }
export function clearDiscount() { appliedDiscount = { code: "", type: null, value: 0, label: "" }; renderCart(); }

window.openCart = function () {
  document.getElementById("cartDrawer")?.classList.add("open");
  document.getElementById("cartBackdrop")?.classList.add("open");
  document.body.style.overflow = "hidden";
};
window.closeCart = function () {
  document.getElementById("cartDrawer")?.classList.remove("open");
  document.getElementById("cartBackdrop")?.classList.remove("open");
  document.body.style.overflow = "";
};

export function renderCart() {
  const wrap = document.getElementById("cartItems");
  if (!wrap) return;
  const money = window.__money || ((n) => `EGP ${n}`);
  if (!lines.length) {
    wrap.innerHTML = `<div class="empty-state"><div class="em">🛒</div><p>Your cart is empty. Add something delicious from the menu.</p></div>`;
  } else {
    wrap.innerHTML = lines.map(l => {
      const modText = (l.modifiers || []).map(m => m.name).join(" • ");
      return `<div class="cart-line">
        <img src="${cartImageUrl(l.image)}" alt="${l.name}" onerror="this.onerror=null;this.src='data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Crect width='100%' height='100%' fill='%232b2118'/%3E%3Ctext x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' fill='%23c9a24b' font-family='Georgia,serif' font-size='18'%3EPablo%3C/text%3E%3C/svg%3E'">
        <div class="cl-info">
          <h5>${l.name}</h5>
          <div class="cl-meta">${modText || "&nbsp;"}</div>
          <div class="cl-bottom">
            <div class="cl-qty"><button onclick="changeLineQty('${l.lineId}',-1)">−</button><span>${l.qty}</span><button onclick="changeLineQty('${l.lineId}',1)">+</button></div>
            <span style="font-family:'Space Grotesk'; font-weight:600; font-size:13.5px;">${money(lineTotal(l))}</span>
          </div>
          <input class="cl-note" placeholder="Note for the kitchen (optional)" value="${l.notes || ""}" oninput="updateLineNote('${l.lineId}', this.value)">
          <button class="cl-remove" style="margin-top:6px;" onclick="removeLine('${l.lineId}')">Remove</button>
        </div>
      </div>`;
    }).join("");
  }
  const sub = subtotal(), disc = discountAmount(), tot = total();
  document.getElementById("cartSubtotal").textContent = money(sub);
  const discRow = document.getElementById("cartDiscountRow");
  if (discRow) discRow.style.display = disc > 0 ? "flex" : "none";
  document.getElementById("cartDiscountAmt") && (document.getElementById("cartDiscountAmt").textContent = "-" + money(disc));
  document.getElementById("cartTotal").textContent = money(tot);
  document.getElementById("cartBadge").textContent = lines.reduce((s, l) => s + l.qty, 0);
}
window.__renderCart = renderCart;
