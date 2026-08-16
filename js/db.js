/* =========================================================
   Pablo Cafe & Restaurant — thin Firestore helper layer
   Every other module talks to Firestore through these functions
   so the data-access pattern stays consistent and easy to audit.
   ========================================================= */
import { db } from "./firebase.js";
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit as fsLimit, serverTimestamp,
  runTransaction, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export { serverTimestamp, where, orderBy, fsLimit };

/** Debounce helper — used by search inputs so we don't re-query/re-render on every keystroke. */
export function debounce(fn, delay = 250) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

/** One-time fetch of a whole collection, optionally ordered. */
export async function listCollection(name, { order } = {}) {
  const col = collection(db, name);
  const q = order ? query(col, orderBy(order)) : col;
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Real-time listener on a whole collection. Returns the unsubscribe function. */
export function listenCollection(name, cb, { order, wheres } = {}) {
  const col = collection(db, name);
  let q = col;
  if (wheres) wheres.forEach(w => { q = query(q, where(...w)); });
  if (order) q = query(q, orderBy(order));
  return onSnapshot(q, snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))), err => {
    console.error(`[listenCollection:${name}]`, err);
  });
}

export async function getOneDoc(name, id) {
  const snap = await getDoc(doc(db, name, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function createDoc(name, data) {
  const ref = await addDoc(collection(db, name), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function setDocById(name, id, data, merge = true) {
  await setDoc(doc(db, name, id), data, { merge });
}

export async function updateDocById(name, id, data) {
  await updateDoc(doc(db, name, id), { ...data, updatedAt: serverTimestamp() });
}

export async function deleteDocById(name, id) {
  await deleteDoc(doc(db, name, id));
}

export { runTransaction, writeBatch, doc, collection };
