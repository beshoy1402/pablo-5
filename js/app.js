/* =========================================================
   Pablo Cafe & Restaurant — customer site bootstrap
   ========================================================= */
import { listenCollection, getOneDoc } from "./db.js";
import { initMenu } from "./menu.js";
import { initReservations } from "./reservations.js";
import { setTableNumber } from "./cart.js";
import "./orders.js"; // registers window.confirmOrder etc.

document.getElementById("yr") && (document.getElementById("yr").textContent = new Date().getFullYear());

/* ---------- Toast ---------- */
let toastTimer;
window.__toast = function (msg) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.innerHTML = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
};

/* ---------- Nav / mobile menu ---------- */
window.addEventListener("scroll", () => {
  document.getElementById("nav")?.classList.toggle("scrolled", window.scrollY > 40);
});
window.toggleMobileMenu = function (open) {
  document.getElementById("mobilemenu")?.classList.toggle("open", open);
};

/* ---------- Reveal on scroll ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
}, { threshold: 0.12 });
window.__observeReveals = function () {
  document.querySelectorAll(".reveal:not(.in)").forEach(el => io.observe(el));
};

/* ---------- ?table= detection for QR table ordering ---------- */
(function detectTable() {
  const params = new URLSearchParams(window.location.search);
  const t = params.get("table");
  if (t) {
    setTableNumber(t);
    const flagHtml = `<div class="table-flag">🍽️ Ordering for Table ${t}</div>`;
    const heroEyebrow = document.querySelector(".hero-eyebrow");
    if (heroEyebrow) heroEyebrow.insertAdjacentHTML("afterend", flagHtml);
  }
})();

/* ---------- restaurant_settings (footer, contact, hero fallback, currency) ---------- */
listenCollection("restaurant_settings", (rows) => {
  const s = rows.find(r => r.id === "main") || rows[0];
  if (!s) return;
  window.__pabloSettings = s;
  applySettingsToDom(s);
});

function applySettingsToDom(s) {
  const setText = (id, val) => { const el = document.getElementById(id); if (el && val) el.textContent = val; };
  const setHref = (id, val) => { const el = document.getElementById(id); if (el && val) el.href = val; };

  document.title = `${s.name || "Pablo Cafe & Restaurant"} — ${s.branch || "Obour City"}`;
  document.querySelectorAll(".dyn-biz-name").forEach(el => el.textContent = s.name || "Pablo Cafe & Restaurant");
  document.querySelectorAll(".dyn-address").forEach(el => el.textContent = s.address || "");
  document.querySelectorAll(".dyn-hours").forEach(el => el.textContent = s.openingHours || "");

  setHref("phoneLink", s.phone ? `tel:${s.phone.replace(/\s+/g, "")}` : null);
  document.querySelectorAll(".dyn-phone").forEach(el => el.textContent = s.phone || "");
  if (document.getElementById("phoneLink")) document.getElementById("phoneLink").textContent = s.phone || "";

  if (s.whatsapp) {
    document.querySelectorAll(".dyn-whatsapp-link").forEach(el => el.href = `https://wa.me/${s.whatsapp}`);
  }
  setHref("emailLink", s.email ? `mailto:${s.email}` : null);
  if (document.getElementById("emailLink")) document.getElementById("emailLink").textContent = s.email || "";

  if (s.mapsUrl) {
    document.querySelectorAll(".dyn-maps-link").forEach(el => el.href = s.mapsUrl);
    const iframe = document.querySelector(".loc-map iframe");
    if (iframe && s.address) iframe.src = `https://www.google.com/maps?q=${encodeURIComponent(s.address)}&output=embed`;
  }
  if (s.instagramUrl) document.querySelectorAll(".dyn-instagram").forEach(el => el.href = s.instagramUrl);
  if (s.facebookUrl) document.querySelectorAll(".dyn-facebook").forEach(el => el.href = s.facebookUrl);

  const reviewBtn = document.getElementById("googleReviewBtn");
  if (reviewBtn && s.googleReviewUrl) reviewBtn.href = s.googleReviewUrl;
}

/* ---------- landing_page (hero content + tutorials) ---------- */
getOneDoc("landing_page", "main").then((lp) => {
  if (!lp) return;
  if (lp.heroTitle) document.querySelector(".hero-title") && (document.querySelector(".hero-title").innerHTML = lp.heroTitle);
  if (lp.heroSubtitle) document.querySelector(".hero-sub") && (document.querySelector(".hero-sub").textContent = lp.heroSubtitle);
  if (lp.backgroundImage) document.querySelector(".hero-visual img") && (document.querySelector(".hero-visual img").src = lp.backgroundImage);
}).catch(() => {});

listenCollection("tutorial_videos", (rows) => {
  const order = rows.find(r => r.id === "order");
  const reservation = rows.find(r => r.id === "reservation");
  renderTutorial("orderTutorialSlot", order);
  renderTutorial("reservationTutorialSlot", reservation);
});
function renderTutorial(slotId, t) {
  const slot = document.getElementById(slotId);
  if (!slot || !t) return;
  if (t.mode === "video" && t.videoUrl) {
    slot.innerHTML = `<div style="aspect-ratio:16/9; border-radius:14px; overflow:hidden;"><iframe src="${toEmbedUrl(t.videoUrl)}" style="width:100%;height:100%;border:0;" allowfullscreen loading="lazy"></iframe></div>`;
  } else if (t.mode === "template") {
    slot.innerHTML = `<div class="notice" style="background:rgba(201,162,75,.12);">${t.template === "steps-order" ? "Browse → Add to cart → Choose order type → Confirm on WhatsApp." : "Pick a date → Choose a time → Tell us the occasion → Get your confirmation code."}</div>`;
  }
}
function toEmbedUrl(url) {
  if (url.includes("youtube.com/watch?v=")) return url.replace("watch?v=", "embed/");
  if (url.includes("youtu.be/")) return url.replace("youtu.be/", "www.youtube.com/embed/");
  if (url.includes("vimeo.com/") && !url.includes("player.vimeo")) return url.replace("vimeo.com/", "player.vimeo.com/video/");
  return url;
}

/* ---------- Offers ---------- */
listenCollection("offers", (rows) => {
  const grid = document.getElementById("offersGrid");
  if (!grid) return;
  const now = new Date();
  const active = rows.filter(o => o.enabled !== false && (!o.start || new Date(o.start) <= now) && (!o.end || new Date(o.end) >= now));
  grid.innerHTML = active.map(o => `
    <div class="offer-card"><img src="${o.image || ""}" alt="${o.title}">
      <div class="offer-content"><span class="eyebrow">Limited Time</span><h4>${o.title}</h4><p>${o.desc || ""}</p>
      <a href="#menu" class="btn btn-gold btn-sm">Order Now</a></div>
    </div>`).join("") || `<p style="opacity:.6">No active offers right now — check back soon.</p>`;
});

/* ---------- Occasions ---------- */
listenCollection("occasions", (rows) => {
  const grid = document.getElementById("occGrid");
  if (!grid) return;
  grid.innerHTML = rows.map(o => `
    <div class="occ-card"><div class="occ-img"><img src="${o.image || ""}" alt="${o.title}"></div>
      <div class="occ-body"><h4>${o.title}</h4><p>${o.desc || ""}</p>
      <button class="btn btn-ghost btn-sm" onclick="planOccasion('${(o.title || "").replace(/'/g, "\\'")}')">Plan Your Occasion</button></div>
    </div>`).join("");
});

/* ---------- Reviews (approved only) ---------- */
listenCollection("reviews", (rows) => {
  const grid = document.getElementById("revGrid");
  if (!grid) return;
  const approved = rows.filter(r => r.approved !== false).slice(0, 6);
  if (!approved.length) return; // keep static sample markup if none yet
  grid.innerHTML = approved.map(r => `
    <div class="rev-card">
      <div class="rev-stars">${"★".repeat(r.rating || 5)}${"☆".repeat(5 - (r.rating || 5))}</div>
      <p>"${r.text}"</p>
      <div class="rev-who"><div class="rev-avatar">${(r.customerName || "?")[0]}</div><div><b>${r.customerName || "Guest"}</b><span>${r.source === "google" ? "Google Review" : "Guest Review"}</span></div></div>
    </div>`).join("");
});

/* ---------- Init ---------- */
initMenu();
initReservations();
window.__observeReveals();
