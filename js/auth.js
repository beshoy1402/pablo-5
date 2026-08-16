/* =========================================================
   Pablo Cafe & Restaurant — access gate (NO Firebase Authentication)
   ---------------------------------------------------------
   By explicit request this project does not use Firebase Auth.
   Instead, each dashboard checks a passcode stored in plain text
   at restaurant_settings/main (adminPasscode / kitchenPasscode /
   waiterPasscode) and, if it matches, unlocks the UI for the
   browser tab (kept in sessionStorage so a reload doesn't force
   re-entry, cleared when the tab closes).

   IMPORTANT — read this before relying on it:
   This is a UI-level gate only. Firestore Security Rules cannot
   verify a passcode typed into a web page — rules only ever see
   "is there a signed-in Firebase Auth user," and without Auth
   there is none. That means firestore.rules for this project
   allow the same writes to everyone, whether or not they ever
   saw this login screen. Someone who opens browser dev tools (or
   just reads this file) can write to Firestore directly, bypassing
   this screen entirely. It stops casual visitors, not a motivated
   person. If that's a problem later, re-introducing Firebase Auth
   is the real fix.
   ========================================================= */
import { getOneDoc } from "./db.js";

const SESSION_KEYS = {
  admin: "pablo_admin_unlocked",
  kitchen: "pablo_kitchen_unlocked",
  waiter: "pablo_waiter_unlocked"
};
const DEFAULT_PASSCODES = {
  admin: "admin123",
  kitchen: "kitchen123",
  waiter: "waiter123"
};

let settingsCache = null;
async function getSettings() {
  if (!settingsCache) settingsCache = (await getOneDoc("restaurant_settings", "main")) || {};
  return settingsCache;
}
export function invalidateSettingsCache() { settingsCache = null; }

/** Checks the entered passcode against restaurant_settings/main.{role}Passcode, falling back to a built-in default if the restaurant hasn't set one yet. */
export async function checkPasscode(role, entered) {
  const settings = await getSettings();
  const key = role + "Passcode";
  const expected = settings[key] || DEFAULT_PASSCODES[role];
  const ok = !!entered && entered === expected;
  if (ok) sessionStorage.setItem(SESSION_KEYS[role], "1");
  return ok;
}

export function isUnlocked(role) {
  return sessionStorage.getItem(SESSION_KEYS[role]) === "1";
}

export function lock(role) {
  sessionStorage.removeItem(SESSION_KEYS[role]);
}
