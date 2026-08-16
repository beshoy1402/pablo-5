/* =========================================================
   Pablo Cafe & Restaurant — reservations module
   ========================================================= */
import { createDoc, updateDocById, serverTimestamp, listenCollection } from "./db.js";

let lastReservationId = null;
let occasionsCache = [];

export function initReservations() {
  const form = document.getElementById("reserveForm");
  if (form) form.addEventListener("submit", submitReservation);

  listenCollection("occasions", (rows) => {
    occasionsCache = rows;
    const sel = document.querySelector('#reserveForm select[name=occasion]');
    if (sel) sel.innerHTML = '<option value="">None / regular table</option>' + rows.map(o => `<option>${o.title}</option>`).join("");
  });
}

async function submitReservation(e) {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f).entries());
  const btn = f.querySelector('button[type=submit]');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Booking…'; }
  try {
    const id = await createDoc("reservations", {
      name: data.name, phone: data.phone, email: data.email || "",
      date: data.date, time: data.time, guests: data.guests,
      occasion: data.occasion || "", notes: data.notes || "",
      status: "pending", updatedAt: serverTimestamp()
    });
    lastReservationId = id;
    document.getElementById("resCode").textContent = "RSV-" + id.slice(-6).toUpperCase();
    document.getElementById("reserveForm").style.display = "none";
    document.getElementById("reserveConfirm").classList.add("show");

    const whatsapp = window.__pabloSettings?.whatsapp;
    if (whatsapp) {
      const msg = `Hi ${window.__pabloSettings?.name || "Pablo Cafe"}! I'd like to confirm my reservation RSV-${id.slice(-6).toUpperCase()} — ${data.name}, ${data.guests} guests, ${data.date} at ${data.time}.${data.occasion ? (" Occasion: " + data.occasion + ".") : ""}`;
      document.getElementById("waResBtn").href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}`;
    }
    window.__toast?.("Reservation received — we'll confirm shortly");
  } catch (err) {
    console.error("[submitReservation]", err);
    window.__toast?.("Couldn't submit your reservation — please try again");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Confirm Reservation"; }
  }
}

window.resetReserveForm = function () {
  document.getElementById("reserveForm").reset();
  document.getElementById("reserveForm").style.display = "block";
  document.getElementById("reserveConfirm").classList.remove("show");
  lastReservationId = null;
};

window.cancelLastReservation = async function () {
  if (!lastReservationId) return;
  try {
    await updateDocById("reservations", lastReservationId, { status: "cancelled" });
    window.__toast?.("Reservation cancelled");
    window.resetReserveForm();
  } catch (e) {
    console.error("[cancelLastReservation]", e);
    window.__toast?.("Couldn't cancel — please call us directly");
  }
};

window.planOccasion = function (title) {
  const sel = document.querySelector('#reserveForm select[name=occasion]');
  if (sel) sel.value = title;
  document.getElementById("reserve")?.scrollIntoView({ behavior: "smooth" });
  window.__toast?.(`Let's plan your ${title.toLowerCase()} — fill in the form below`);
};
