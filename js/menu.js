/* =========================================================
   Pablo Cafe & Restaurant — menu module
   Sources categories / menu_items / modifiers from Firestore in
   real time. Admin changes appear on the customer site without a
   page reload because we use onSnapshot listeners, not one-time
   fetches. Search runs against the already-loaded cache (Firestore
   has no native full-text search) so it costs zero extra reads —
   the debounce below just avoids re-rendering on every keystroke.
   ========================================================= */
import { listenCollection, debounce } from "./db.js";
import { addToCart } from "./cart.js";

// In-memory caches, kept in sync by the listeners below.
export const menuCache = { categories: [], items: [], modifiers: [] };
let activeCategory = "all";
let unsubs = [];

export function initMenu() {
  unsubs.push(listenCollection("categories", (rows) => {
    menuCache.categories = rows.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    renderCatRail();
    renderMenu();
    populateOccasionAwareBits();
  }));
  unsubs.push(listenCollection("menu_items", (rows) => {
    menuCache.items = rows.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    renderFeatured();
    renderMenu();
  }));
  unsubs.push(listenCollection("modifiers", (rows) => {
    menuCache.modifiers = rows;
  }));

  const searchInput = document.getElementById("menuSearch");
  if (searchInput) searchInput.addEventListener("input", debounce(renderMenu, 220));
}

export function stopMenuListeners() { unsubs.forEach(u => u()); unsubs = []; }

function money(n) {
  const currency = window.__pabloSettings?.currency || "EGP";
  return `${currency} ${Number(n || 0).toLocaleString()}`;
}
window.__money = money;

function imageUrl(src) {
  const value = String(src || '').trim();
  if (!value) return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450"><rect width="100%" height="100%" fill="#2b2118"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#c9a24b" font-family="Georgia,serif" font-size="34">Pablo</text></svg>');
  if (value.startsWith('data:') || value.includes('images.weserv.nl') || value.includes('wsrv.nl')) return value;
  // Pablo's WordPress image host may reject hotlinking from GitHub Pages.
  // Serve those images through a public image proxy so the customer menu can display them.
  if (/^https?:\/\/(?:www\.)?pablocafe\.net\//i.test(value)) {
    return 'https://images.weserv.nl/?url=' + encodeURIComponent(value);
  }
  return value;
}
function imageAttrs(src, alt='') {
  const fallback = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450"><rect width="100%" height="100%" fill="#2b2118"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#c9a24b" font-family="Georgia,serif" font-size="34">Pablo</text></svg>');
  const safeAlt = String(alt || '').replace(/"/g, '&quot;');
  return `src="${imageUrl(src)}" alt="${safeAlt}" onerror="this.onerror=null;this.src='${fallback}'"`;
}

/* ---------------- Featured ---------------- */
function renderFeatured() {
  const grid = document.getElementById("featuredGrid");
  if (!grid) return;
  const items = menuCache.items.filter(i => i.available !== false && i.featured).slice(0, 4);
  if (!items.length) {
    grid.innerHTML = `<p style="opacity:.6">Featured dishes will appear here once the admin marks items as featured.</p>`;
    return;
  }
  grid.innerHTML = items.map(dishCardHTML).join("");
  window.__observeReveals?.();
}
function dishCardHTML(i) {
  const badge = i.bestSeller ? "Best Seller" : (i.popular ? "Popular" : (i.isNew ? "New" : ""));
  return `<div class="dish-card">
    <div class="dish-img">${badge ? `<span class="dish-tag">${badge}</span>` : ""}<img ${imageAttrs(i.image, i.name)} loading="lazy"></div>
    <div class="dish-body">
      <div class="row"><h4>${i.name}</h4><span class="dish-price">${money(i.price)}</span></div>
      <p class="dish-desc">${i.desc || ""}</p>
      <button class="btn btn-dark" onclick="openItemModal('${i.id}')">Add to Order</button>
    </div>
  </div>`;
}

/* ---------------- Category rail ---------------- */
function renderCatRail() {
  const rail = document.getElementById("catRail");
  if (!rail) return;
  const cats = menuCache.categories.filter(c => c.enabled !== false);
  rail.innerHTML = `<button class="cat-chip ${activeCategory === "all" ? "active" : ""}" onclick="setCategory('all')">All</button>` +
    cats.map(c => `<button class="cat-chip ${activeCategory === c.id ? "active" : ""}" onclick="setCategory('${c.id}')">${c.name}</button>`).join("");
}
window.setCategory = function (id) { activeCategory = id; renderCatRail(); renderMenu(); };

/* ---------------- Menu grid + search ---------------- */
function renderMenu() {
  const grid = document.getElementById("menuGrid");
  if (!grid) return;
  const q = (document.getElementById("menuSearch")?.value || "").trim().toLowerCase();
  const catMap = Object.fromEntries(menuCache.categories.map(c => [c.id, c.name]));
  let items = menuCache.items.filter(i => i.available !== false);
  if (activeCategory !== "all") items = items.filter(i => i.category === activeCategory);
  if (q) {
    items = items.filter(i => (
      (i.name || "") + " " + (i.nameAr || "") + " " + (i.desc || "") + " " +
      (catMap[i.category] || "") + " " + ((i.tags || []).join(" "))
    ).toLowerCase().includes(q));
  }
  if (!items.length) {
    grid.innerHTML = `<div class="empty-state"><div class="em">🍽️</div><p>No dishes match your search. Try a different word or browse another category.</p></div>`;
    return;
  }
  grid.innerHTML = items.map(i => `
    <div class="menu-item">
      <div class="thumb"><img ${imageAttrs(i.image, i.name)} loading="lazy"></div>
      <div class="mi-info">
        <div class="mi-badges">${i.bestSeller ? '<span class="mi-badge best">Best Seller</span>' : ""}${i.popular ? '<span class="mi-badge popular">Popular</span>' : ""}${i.isNew ? '<span class="mi-badge new">New</span>' : ""}</div>
        <div class="mi-top"><h4>${i.name}</h4><span class="mi-price">${money(i.price)}</span></div>
        <p>${i.desc || ""}</p>
      </div>
      <button class="mi-add" onclick="openItemModal('${i.id}')" aria-label="Add ${i.name}">+</button>
    </div>`).join("");
  window.__observeReveals?.();
}
window.__renderMenu = renderMenu;

function populateOccasionAwareBits() { /* hook kept for future use; categories don't drive occasions */ }

/* ---------------- Item modal ---------------- */
let modalItem = null, modalQty = 1, modalSelections = {}; // { [modifierGroupId]: string[] of selected option names }

window.openItemModal = function (id) {
  modalItem = menuCache.items.find(i => i.id === id);
  if (!modalItem) return;
  modalQty = 1; modalSelections = {};
  document.getElementById("modalImg").src = imageUrl(modalItem.image);
  document.getElementById("modalImg").alt = modalItem.name;
  document.getElementById("modalName").textContent = modalItem.name;
  document.getElementById("modalDesc").textContent = modalItem.desc || "";
  document.getElementById("modalPrice").textContent = money(modalItem.price);
  document.getElementById("modalQty").textContent = 1;

  const groups = (modalItem.modifierIds || []).map(mid => menuCache.modifiers.find(m => m.id === mid)).filter(Boolean);
  let html = "";
  groups.forEach(g => {
    modalSelections[g.id] = g.type === "single" && g.options?.length ? [g.options[0].name] : [];
    html += `<div class="opt-group"><div class="og-title">${g.name}${g.required ? " (required)" : ""}</div>` +
      g.options.map(opt => {
        const selected = modalSelections[g.id].includes(opt.name);
        return `<div class="opt-choice ${selected ? "selected" : ""}" onclick="toggleModifierOption('${g.id}','${opt.name.replace(/'/g, "\\'")}','${g.type}')">
          <span>${opt.name}</span><span>${opt.price ? ("+" + money(opt.price)) : "Included"}</span>
        </div>`;
      }).join("") + `</div>`;
  });
  document.getElementById("modalOptions").innerHTML = html;

  document.getElementById("itemNotes") && (document.getElementById("itemNotes").value = "");
  updateModalAddButton();
  document.getElementById("itemModalOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
};
window.closeItemModal = function () {
  document.getElementById("itemModalOverlay").classList.remove("open");
  document.body.style.overflow = "";
};
window.toggleModifierOption = function (groupId, optionName, type) {
  const cur = modalSelections[groupId] || [];
  if (type === "single") {
    modalSelections[groupId] = [optionName];
  } else {
    modalSelections[groupId] = cur.includes(optionName) ? cur.filter(n => n !== optionName) : [...cur, optionName];
  }
  // re-render just this modal's options to reflect selection state
  window.openItemModal(modalItem.id); // cheap: re-open recomputes; qty/notes reset acceptable trade-off for a small menu
};
window.changeModalQty = function (d) {
  modalQty = Math.max(1, modalQty + d);
  document.getElementById("modalQty").textContent = modalQty;
  updateModalAddButton();
};
function modalUnitPrice() {
  let p = modalItem.price || 0;
  Object.entries(modalSelections).forEach(([groupId, names]) => {
    const g = menuCache.modifiers.find(m => m.id === groupId);
    if (!g) return;
    names.forEach(n => { const opt = g.options.find(o => o.name === n); if (opt) p += (opt.price || 0); });
  });
  return p;
}
function updateModalAddButton() {
  document.getElementById("modalAddBtn").textContent = `Add to Cart — ${money(modalUnitPrice() * modalQty)}`;
}
window.addModalToCart = function () {
  const chosenModifiers = [];
  Object.entries(modalSelections).forEach(([groupId, names]) => {
    const g = menuCache.modifiers.find(m => m.id === groupId);
    if (!g) return;
    names.forEach(n => { const opt = g.options.find(o => o.name === n); if (opt) chosenModifiers.push({ name: `${g.name}: ${n}`, price: opt.price || 0 }); });
  });
  const notes = document.getElementById("itemNotes")?.value?.trim() || "";
  addToCart({
    itemId: modalItem.id, name: modalItem.name, image: modalItem.image,
    unitPrice: modalUnitPrice(), qty: modalQty, modifiers: chosenModifiers, notes
  });
  window.closeItemModal();
  window.__toast?.(`Added ${modalItem.name} to your order`);
  window.openCart?.();
};
