# Pablo Cafe & Restaurant — Production Build (Firebase: pablo-eab47)

Built directly on top of the original prototype's design system (same
colors, type, layout, cart, reservation UI, admin visual language) with a
real Firestore backend underneath, and a simple passcode gate — **not**
Firebase Authentication — protecting the admin/kitchen/waiter dashboards.

## ⚠️ Read this first

**No live testing was possible from where this was built.** The environment
I write code in has no network access, so I could not sign in to
`pablo-eab47`, write a document, or watch a listener fire. What I actually
did: verified every file parses with no syntax errors, verified every
`import` matches a real `export` across all 12 JS modules (script-checked,
not by eye), and verified every inline `onclick`/`onchange`/`onsubmit`
handler — including ones generated dynamically inside admin table rows —
resolves to a real function. That's real signal that the code is internally
consistent; it is not the same as confirming Firestore actually behaves as
designed. Section 7's checklist is how you confirm that.

**⚠️ This project has no real access control.** This is the direct,
unavoidable consequence of the "no Firebase Authentication" requirement —
explained in full in section 3, but the short version: the admin/kitchen/
waiter passcode screens only run in the visitor's own browser. Firestore
Security Rules have no way to verify a passcode typed into a web page — they
can only check "is there a signed-in Firebase Auth user," and there isn't
one. So **every collection in this database is currently writable by anyone
who has your Firebase config** (which is unavoidably public — it's embedded
in the page for any Firebase web app, auth or not). The passcode screens stop
a casual visitor from finding the dashboard link and poking around; they do
not stop someone who opens dev tools. If that's a real concern for you (vs.
acceptable for a small single-location restaurant), the fix is re-adding
Firebase Authentication — just ask, it layers cleanly onto this same schema.

---

## 1. Project files & folder structure

```
pablo-cafe/
├── index.html          customer website
├── admin.html           owner/admin dashboard (all management panels)
├── kitchen.html          kitchen order queue (tablet-friendly)
├── waiter.html           floor/waiter dashboard (tables, dine-in, reservations)
├── firebase.json          Firebase Hosting + Firestore config
├── .firebaserc            points the Firebase CLI at pablo-eab47
├── firestore.rules        Firestore Security Rules (deploy this — see warning above)
├── css/
│   ├── styles.css          shared site design system (tokens, nav, hero, menu, cart…)
│   └── admin.css           admin/kitchen/waiter dashboard styles (loads after styles.css)
└── js/
    ├── firebase.js         Firebase app/Firestore init — the ONLY file with the config
    ├── db.js                thin Firestore helper layer (get/set/listen/transaction)
    ├── auth.js               passcode gate — NOT Firebase Authentication, see file header
    ├── menu.js                categories/menu_items/modifiers, search, item modal
    ├── cart.js                 cart state, order type, discount, totals
    ├── orders.js                checkout → Firestore orders, atomic order numbers
    ├── reservations.js           reservation create/cancel
    ├── loyalty.js                 points ledger + reward lookups
    ├── receipt.js                  shared receipt renderer + QR codes
    ├── app.js                      customer site bootstrap (nav, settings, offers, table param…)
    ├── admin.js                     full admin dashboard (all 16 panels)
    ├── kitchen.js                    kitchen queue logic
    └── waiter.js                      waiter dashboard logic
```

All pages load Firebase via ES modules (`<script type="module">`), which
means **they must be served over http(s), not opened via `file://`** — see
Deployment (section 5).

---

## 2. Firebase project setup

1. In the [Firebase Console](https://console.firebase.google.com/), open
   **pablo-eab47**.
2. **Build → Firestore Database → Create database** — any mode is fine since
   `firestore.rules` will be deployed on top of it; pick a region close to
   Egypt (e.g. `europe-west1`).
3. That's it — there is no Authentication step. Passcodes live in Firestore
   itself (`restaurant_settings/main`) and are editable from the admin
   dashboard once you're in with the default one.

**Default passcodes** (change these immediately after first login —
Admin Dashboard → Settings → Access Codes):
| Dashboard | URL | Default passcode |
|---|---|---|
| Admin | `admin.html` | `admin123` |
| Kitchen | `kitchen.html` | `kitchen123` |
| Waiter | `waiter.html` | `waiter123` |

A passcode is checked against `restaurant_settings/main.{role}Passcode`; if
that field is empty (brand new project), it falls back to the default above.
Once you save a passcode from the dashboard, the default for that role stops
working.

---

## 3. Why there's no Firebase Authentication, in detail

This was a deliberate, explicit request, and it's worth understanding the
actual mechanism so it doesn't come as a surprise later:

- Firestore Security Rules are evaluated **on Firebase's servers**, and the
  only thing they can inspect about the request is `request.auth` — set only
  when the request carries a valid Firebase Auth token.
- A passcode typed into an HTML `<input>` and checked in `js/auth.js` never
  reaches Firebase at all — it's pure client-side JavaScript, checked against
  a value read from a public Firestore document. Rules cannot see it, cannot
  verify it, and cannot condition anything on it.
- Consequently, `firestore.rules` in this project does not (cannot) restrict
  writes based on "did they enter the right passcode" — it allows the same
  operations to everyone. See the rules file itself for the exact (open)
  permissions per collection.
- What the passcode screens **do** provide: they keep the dashboard UI itself
  out of casual visitors' hands (someone would need to specifically go find
  `admin.html`, guess or find the passcode, etc. — much higher friction than
  a homepage link), and they give you a natural place to plug in real
  Firebase Authentication later without changing the dashboards' structure.

---

## 4. Firestore collections & schema

| Collection | Document shape |
|---|---|
| `restaurant_settings` | single doc `main`: `{ name, branch, address, phone, whatsapp, email, openingHours, mapsUrl, googleReviewUrl, logoUrl, currency, tax, deliveryFee, instagramUrl, facebookUrl, adminPasscode, kitchenPasscode, waiterPasscode, loyalty:{enabled,pointsPerOrder}, receipt:{...} }` |
| `restaurant_settings/counters` | sibling doc: `{ lastOrderNumber }` — used in a transaction to hand out sequential order numbers |
| `categories` | `{ name, enabled, order }` — seeded doc IDs are slugs (e.g. `breakfast`) so menu items can reference them directly |
| `menu_items` | `{ name, nameAr, desc, price, category, image, available, popular, isNew, bestSeller, featured, order, tags:[], modifierIds:[] }` |
| `modifiers` | `{ name, type:'single'\|'multiple', required, options:[{name, price}] }` — reusable groups referenced by `menu_items.modifierIds` |
| `offers` | `{ title, desc, image, enabled, code, discountType:'percentage'\|'fixed'\|null, discountValue, start, end }` |
| `occasions` | `{ title, desc, image }` |
| `customers` | doc id = phone number: `{ name, phone, updatedAt }` |
| `loyalty` | doc id = phone number: `{ phone, points, updatedAt }` — the points ledger |
| `loyalty_rewards` | `{ name, type, desc, pointsRequired, value, usageLimit, expiration, enabled }` |
| `orders` | `{ orderNumber, customer:{name,phone,email}, items:[{itemId,name,qty,unitPrice,modifiers:[{name,price}],notes}], orderType:'delivery'\|'pickup'\|'dine-in', tableNumber, address, subtotal, discount:{code,label,amount}, total, status, createdAt, updatedAt }` |
| `reservations` | `{ name, phone, email, date, time, guests, occasion, notes, status, createdAt, updatedAt }` |
| `reviews` | `{ customerName, rating, text, source, approved }` |
| `tables` | `{ number, enabled }` — the QR link is derived client-side as `…/index.html?table=N`, not stored |
| `landing_page` | single doc `main`: `{ heroTitle, heroSubtitle, backgroundImage }` |
| `tutorial_videos` | two docs, `order` and `reservation`: `{ mode:'video'\|'template', videoUrl, template }` |

Order statuses: `new → accepted → preparing → ready → (out_for_delivery for
delivery orders) → completed`, or `cancelled` at any point.
Reservation statuses: `pending → confirmed → completed`, or `cancelled` /
`no_show`.

**No hard-coded menu.** `index.html` never falls back to a baked-in item
list — if `menu_items` is empty, the menu section shows the normal "no
results" empty state. The only seed data anywhere is the **Seed Starter
Data** button on the admin Dashboard panel (~28 menu items across all 15
categories, 8 tables, 2 offers, default settings) — an explicit,
admin-triggered action that only writes to collections it finds completely
empty. It will never overwrite anything you've already entered.

---

## 5. Deployment

### Local testing (required before you can even open the site)
ES module `<script type="module">` tags don't load over `file://` — serve
locally instead:
```bash
npx serve .
# or
python3 -m http.server 8080
```
Then visit `http://localhost:8080`.

### Firebase Hosting (recommended)
```bash
firebase login
firebase use pablo-eab47
firebase deploy --only hosting,firestore:rules
```
Live at `https://pablo-eab47.web.app`.

### Any other static host (Netlify, Vercel, cPanel, etc.)
Upload the folder as-is — no build step.

---

## 6. What's real vs. documented limitations

**Fully real and backend-driven:** menu, categories, modifiers, offers,
occasions, tables, reviews, loyalty rewards, landing page copy, tutorial
video/template choice, restaurant settings, receipt design — all Firestore,
all live-updating on the customer site via `onSnapshot` (no reload needed).
Orders and reservations write straight to Firestore with atomic sequential
order numbers. QR table ordering, kitchen queue with real-time listeners,
waiter table/dine-in/reservation view, Receipt Designer with live preview,
print, and two QR codes (order ref + Google Review) via the free
`api.qrserver.com` image API.

**Deliberate simplifications:**
- **No real access control** — see the warning at the top and section 3.
- **No Firebase Storage / uploads** — every image is a URL field, since this
  stays on the free Spark plan.
- **No payment processor / Apple Pay**, as instructed — checkout hands the
  order to your kitchen/floor via Firestore; you take payment in person.
- **`customers`/`loyalty` are open by the same "no auth" logic** as
  everything else — there's no way to prove a browser owns a phone number.
- **QR codes depend on a third-party image API** at render time. If it's ever
  down, the rest of the receipt still renders — only the QR image fails.
- **Search is client-side** over the already-loaded menu cache — Firestore
  has no native full-text search, and for a restaurant-sized menu this is
  faster than a server round-trip anyway.

---

## 7. Testing checklist — please run this against the live project

**Customer — ordering**
- [ ] Menu search filters as you type; category chips filter; empty search
      shows the empty state
- [ ] Item modal: quantity, modifiers, notes all affect the total correctly
- [ ] Cart: quantity, remove, notes, order type (delivery/pickup/dine-in)
- [ ] Promo code applies a matching active `offers.code` discount
- [ ] Confirm Order writes a document to `orders` — watch it appear in the
      Firebase console while you do it
- [ ] Confirmation screen shows the receipt, a live status pill, review
      prompt (if a Google Review URL is set)
- [ ] `index.html?table=3` shows the table flag, forces dine-in, and the
      resulting order has `tableNumber: 3`

**Customer — reservations**
- [ ] Book, get a confirmation code, see it in Firestore as `pending`
- [ ] Cancel This Reservation flips it to `cancelled`

**Admin dashboard**
- [ ] `admin.html` blocks the dashboard until the correct passcode is entered
- [ ] Wrong passcode shows an error and stays locked
- [ ] Menu/Categories/Modifiers: add/edit/disable/reorder, confirm the live
      site updates without a refresh
- [ ] A customer order appears in Orders + Dashboard stats within seconds
- [ ] Changing an order's status updates the customer's open confirmation
      screen live
- [ ] Reservations, Offers, Occasions, Rewards, Reviews, Tables: full CRUD
- [ ] Tables: generate/copy a QR link, confirm it opens with the right
      `?table=`
- [ ] Receipt Designer: Save, Preview, Print Test
- [ ] Landing Page / Tutorial Videos: save, confirm they appear live
- [ ] Settings → Access Codes: change a passcode, confirm the old default
      stops working and the new one works
- [ ] Seed Starter Data on an empty project fills categories/items/tables/
      offers/settings, and does nothing if run again afterward

**Kitchen dashboard**
- [ ] `kitchen.html` passcode gate works independently of the admin one
- [ ] New orders appear in real time; Accept → Start Preparing → Ready →
      Complete moves them through statuses and off the board

**Waiter dashboard**
- [ ] `waiter.html` passcode gate works independently
- [ ] Table tiles show Free vs. Occupied from live dine-in orders
- [ ] Today's reservations: confirm/seat/no-show update Firestore correctly

---

## 8. Things that still need your configuration

- [ ] Change all three default passcodes before sharing any dashboard link
- [ ] Deploy `firestore.rules` (and read the warning about what it does and
      doesn't protect against)
- [ ] Real Instagram/Facebook URLs, Google Review URL — set in Restaurant
      Settings
- [ ] Real photography — swap the placeholder image URLs via the admin
      dashboard once you have real photos hosted somewhere
- [ ] Decide on tax/delivery fee if you charge either
- [ ] Click **Seed Starter Data** once (Dashboard panel) if this is a brand
      new, empty project — or add your own menu manually if you'd rather
      start from a blank slate
