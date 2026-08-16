/* =========================================================
   Pablo Cafe & Restaurant — orders module
   Every completed checkout writes exactly one document to the
   `orders` collection. Order numbers are assigned atomically via
   a Firestore transaction on restaurant_settings/counters so two
   simultaneous checkouts never collide.
   ========================================================= */
import { db } from "./firebase.js";
import { doc as fdoc, runTransaction, createDoc, serverTimestamp } from "./db.js";
import { onSnapshot, doc as docRef } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getCartLines, subtotal, discountAmount, total, getOrderType, getTableNumber, clearCart, getAppliedDiscount, applyDiscount, clearDiscount } from "./cart.js";
import { awardLoyaltyPoints } from "./loyalty.js";
import { renderReceiptHTML } from "./receipt.js";

let liveOrderUnsub = null;

async function nextOrderNumber() {
  const counterRef = fdoc(db, "restaurant_settings", "counters");
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const next = (snap.exists() ? (snap.data().lastOrderNumber || 0) : 0) + 1;
    tx.set(counterRef, { lastOrderNumber: next }, { merge: true });
    return next;
  });
}

window.applyPromoCode = async function () {
  const codeInput = document.getElementById("promoCode");
  const code = (codeInput?.value || "").trim().toUpperCase();
  if (!code) return;
  const { listCollection } = await import("./db.js");
  const offers = await listCollection("offers");
  const now = new Date();
  const match = offers.find(o => (o.code || "").toUpperCase() === code && o.enabled !== false &&
    (!o.start || new Date(o.start) <= now) && (!o.end || new Date(o.end) >= now));
  if (!match || !match.discountType) { window.__toast?.("That code isn't valid or has expired"); return; }
  applyDiscount({ code, type: match.discountType, value: Number(match.discountValue) || 0, label: match.title });
  window.__toast?.(`Applied: ${match.title}`);
};

window.confirmOrder = async function () {
  const lines = getCartLines();
  if (!lines.length) { window.__toast?.("Your cart is empty"); return; }
  const name = document.getElementById("coName")?.value?.trim();
  const phone = document.getElementById("coPhone")?.value?.trim();
  if (!name || !phone) { window.__toast?.("Please add your name and phone number to check out"); document.getElementById("checkoutFields")?.scrollIntoView({ behavior: "smooth" }); return; }
  const email = document.getElementById("coEmail")?.value?.trim() || "";
  const address = document.getElementById("coAddress")?.value?.trim() || "";
  const orderType = getOrderType();
  const tableNumber = getTableNumber();

  const btn = document.getElementById("confirmOrderBtn");
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Placing order…'; }

  try {
    const orderNumber = await nextOrderNumber();
    const items = lines.map(l => ({
      itemId: l.itemId, name: l.name, qty: l.qty, unitPrice: l.unitPrice,
      modifiers: l.modifiers || [], notes: l.notes || ""
    }));
    const disc = getAppliedDiscount();
    const orderData = {
      orderNumber,
      customer: { name, phone, email },
      items,
      orderType,
      tableNumber: tableNumber || null,
      address: orderType === "delivery" ? address : "",
      subtotal: subtotal(),
      discount: { code: disc.code || "", label: disc.label || "", amount: discountAmount() },
      total: total(),
      status: "new",
      updatedAt: serverTimestamp()
    };
    const id = await createDoc("orders", orderData);
    clearCart(); clearDiscount();
    document.getElementById("cartDrawer")?.classList.remove("open");
    document.getElementById("cartBackdrop")?.classList.remove("open");

    await awardLoyaltyPoints(phone, name).catch(e => console.warn("[loyalty] award skipped:", e.message));

    showOrderConfirmation(id, { ...orderData, id });
  } catch (e) {
    console.error("[confirmOrder]", e);
    window.__toast?.("Couldn't place your order — check your connection and try again");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Confirm Order"; }
  }
};

function showOrderConfirmation(id, order) {
  const modal = document.getElementById("orderConfirmOverlay");
  if (!modal) { window.__toast?.(`Order #${order.orderNumber} placed!`); return; }
  document.getElementById("ocNumber").textContent = "#" + order.orderNumber;
  document.getElementById("ocStatus").textContent = "New";
  document.getElementById("ocStatus").className = "pill new";
  document.getElementById("ocReceipt").innerHTML = renderReceiptHTML(order, window.__pabloSettings || {});
  modal.classList.add("open");
  document.body.style.overflow = "hidden";

  if (liveOrderUnsub) liveOrderUnsub();
  liveOrderUnsub = onSnapshot(docRef(db, "orders", id), (snap) => {
    if (!snap.exists()) return;
    const st = snap.data().status;
    const el = document.getElementById("ocStatus");
    if (el) { el.textContent = st.replace(/_/g, " "); el.className = "pill " + st; }
  });

  const reviewUrl = window.__pabloSettings?.googleReviewUrl;
  const reviewBox = document.getElementById("ocReviewPrompt");
  if (reviewBox) reviewBox.style.display = reviewUrl ? "block" : "none";
  if (reviewUrl) document.getElementById("ocReviewLink").href = reviewUrl;
}

window.closeOrderConfirm = function () {
  document.getElementById("orderConfirmOverlay")?.classList.remove("open");
  document.body.style.overflow = "";
  if (liveOrderUnsub) { liveOrderUnsub(); liveOrderUnsub = null; }
};

window.printReceipt = function () { window.print(); };
