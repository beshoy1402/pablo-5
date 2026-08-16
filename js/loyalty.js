/* =========================================================
   Pablo Cafe & Restaurant — loyalty module
   Simple points-per-order program. No "free meal" reward — the
   owner defines rewards (percentage off, fixed discount, free
   drink/dessert/appetizer, or a custom reward) in loyalty_rewards.
   customers/{phone}  -> basic profile
   loyalty/{phone}    -> points ledger for that customer
   loyalty_rewards/{id} -> reward catalog, admin managed
   ========================================================= */
import { db } from "./firebase.js";
import { runTransaction, setDocById, listCollection, serverTimestamp, doc as fdoc } from "./db.js";

export async function awardLoyaltyPoints(phone, name) {
  const settings = window.__pabloSettings || {};
  if (!settings.loyalty?.enabled) return;
  const perOrder = Number(settings.loyalty?.pointsPerOrder) || 1;
  const phoneKey = (phone || "").replace(/\s+/g, "");
  if (!phoneKey) return;

  await setDocById("customers", phoneKey, { name, phone: phoneKey, updatedAt: serverTimestamp() }, true);

  const ledgerRef = fdoc(db, "loyalty", phoneKey);
  const newPoints = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ledgerRef);
    const current = snap.exists() ? (snap.data().points || 0) : 0;
    const next = current + perOrder;
    tx.set(ledgerRef, { phone: phoneKey, points: next, updatedAt: serverTimestamp() }, { merge: true });
    return next;
  });

  const rewards = (await listCollection("loyalty_rewards")).filter(r => r.enabled !== false);
  const earned = rewards.filter(r => newPoints >= (r.pointsRequired || 0));
  if (earned.length) {
    window.__toast?.(`You now have ${newPoints} loyalty points — ${earned[0].name} is ready to redeem next visit!`);
  }
  return newPoints;
}

export async function getCustomerPoints(phone) {
  const { getOneDoc } = await import("./db.js");
  const phoneKey = (phone || "").replace(/\s+/g, "");
  const doc = await getOneDoc("loyalty", phoneKey);
  return doc?.points || 0;
}
