/* =========================================================
   Pablo Cafe & Restaurant — receipt rendering
   QR codes are generated via the free api.qrserver.com image
   endpoint (no library/build step, no Firebase Storage needed —
   important since this project stays on the Firebase free plan).
   It requires the browser to have internet access at render time;
   if that endpoint is ever unreachable the QR image simply won't
   load — everything else on the receipt still renders normally.
   ========================================================= */
export function qrImg(data, size = 130) {
  const encoded = encodeURIComponent(data);
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encoded}`;
}

export function renderReceiptHTML(order, settings) {
  const rs = settings.receipt || {};
  const currency = settings.currency || "EGP";
  const money = (n) => `${currency} ${Number(n || 0).toLocaleString()}`;
  const itemsHtml = (order.items || []).map(i => {
    const modLines = (i.modifiers || []).map(m => `<div class="rp-row" style="opacity:.7; font-size:11px;"><span>&nbsp;&nbsp;${m.name}</span><span>${m.price ? "+" + money(m.price) : ""}</span></div>`).join("");
    return `<div class="rp-row"><span>${i.qty}× ${i.name}</span><span>${money((i.unitPrice + (i.modifiers || []).reduce((s, m) => s + (m.price || 0), 0)) * i.qty)}</span></div>${modLines}${i.notes ? `<div style="font-size:11px; opacity:.6;">&nbsp;&nbsp;Note: ${i.notes}</div>` : ""}`;
  }).join("");

  return `
    <div style="text-align:center; margin-bottom:10px;">
      ${rs.logoUrl ? `<img src="${rs.logoUrl}" style="max-width:80px; margin:0 auto 8px;">` : ""}
      <div style="font-weight:700; font-size:15px;">${rs.restaurantName || settings.name || "Pablo Cafe & Restaurant"}</div>
      <div style="font-size:11px; opacity:.7;">${rs.address || settings.address || ""}</div>
      <div style="font-size:11px; opacity:.7;">${rs.phone || settings.phone || ""}</div>
      ${rs.header ? `<div style="font-size:11px; margin-top:6px;">${rs.header}</div>` : ""}
    </div>
    <hr>
    <div class="rp-row"><span>Order</span><span>#${order.orderNumber ?? ""}</span></div>
    <div class="rp-row"><span>Type</span><span>${(order.orderType || "").replace(/-/g, " ")}</span></div>
    ${order.tableNumber ? `<div class="rp-row"><span>Table</span><span>${order.tableNumber}</span></div>` : ""}
    <div class="rp-row"><span>Date</span><span>${new Date().toLocaleString()}</span></div>
    <hr>
    ${itemsHtml}
    <hr>
    <div class="rp-row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
    ${order.discount?.amount ? `<div class="rp-row"><span>Discount ${order.discount.label ? "(" + order.discount.label + ")" : ""}</span><span>-${money(order.discount.amount)}</span></div>` : ""}
    ${settings.tax ? `<div class="rp-row"><span>${rs.taxLabel || "Tax"}</span><span>${money((order.subtotal || 0) * (Number(settings.tax) / 100))}</span></div>` : ""}
    <div class="rp-row" style="font-weight:700; font-size:14px;"><span>Total</span><span>${money(order.total)}</span></div>
    <hr>
    <div style="text-align:center; font-size:11px; margin-top:8px;">${rs.thankYou || "Thank you for dining with Pablo!"}</div>
    ${rs.footer ? `<div style="text-align:center; font-size:10px; opacity:.6; margin-top:4px;">${rs.footer}</div>` : ""}
    <div style="display:flex; justify-content:center; gap:16px; margin-top:12px;">
      ${rs.showQr !== false ? `<div style="text-align:center;"><img src="${qrImg("Order #" + (order.orderNumber ?? ""))}" style="width:80px;height:80px;"><div style="font-size:9px;">Order Ref</div></div>` : ""}
      ${rs.showGoogleReviewQr && settings.googleReviewUrl ? `<div style="text-align:center;"><img src="${qrImg(settings.googleReviewUrl)}" style="width:80px;height:80px;"><div style="font-size:9px;">Leave a Review</div></div>` : ""}
    </div>`;
}
