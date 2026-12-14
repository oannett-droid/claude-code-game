// בדיקות לכללי האבטחה של Firestore (רצות מול האמולטור המקומי).
// הרצה: npm install && npm run test:rules
import { readFileSync } from 'node:fs';
import { test, before, after, beforeEach } from 'node:test';
import {
  initializeTestEnvironment, assertSucceeds, assertFails,
} from '@firebase/rules-unit-testing';
import {
  collection, addDoc, getDocs, doc, setDoc, updateDoc, deleteDoc, serverTimestamp,
  query, orderBy, limit,
} from 'firebase/firestore';

let env;
const valid = (uid, extra = {}) => ({
  uid, name: 'שחקנית', score: 1234, level: 3, createdAt: serverTimestamp(), ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-breakout-rules',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

test('כולם יכולים לקרוא את טבלת השיאים', async () => {
  await assertSucceeds(getDocs(query(collection(db(null), 'scores'), orderBy('score', 'desc'), limit(10))));
});

test('משתמש מחובר יכול להוסיף תוצאה תקינה של עצמו', async () => {
  await assertSucceeds(addDoc(collection(db('alice'), 'scores'), valid('alice')));
});

test('משתמש לא מחובר לא יכול להוסיף', async () => {
  await assertFails(addDoc(collection(db(null), 'scores'), valid('alice')));
});

test('אי אפשר להוסיף תוצאה בשם של מישהו אחר', async () => {
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('bob')));
});

test('כינוי קצר או ארוך מדי נדחה', async () => {
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { name: 'א' })));
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { name: 'א'.repeat(16) })));
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { name: 42 })));
});

test('ניקוד לא סביר נדחה', async () => {
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { score: -5 })));
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { score: 999999 })));
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { score: 10.5 })));
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { score: '100' })));
});

test('שלב לא תקין נדחה', async () => {
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { level: 0 })));
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { level: 7 })));
});

test('שדות נוספים (למשל מידע אישי) נדחים', async () => {
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { email: 'a@b.c' })));
});

test('זמן יצירה חייב להיות זמן השרת', async () => {
  await assertFails(addDoc(collection(db('alice'), 'scores'), valid('alice', { createdAt: new Date(0) })));
});

test('אין עריכה ואין מחיקה', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'scores/s1'), { uid: 'alice', name: 'שחקנית', score: 10, level: 1, createdAt: new Date() });
  });
  await assertFails(updateDoc(doc(db('alice'), 'scores/s1'), { score: 99999 }));
  await assertFails(deleteDoc(doc(db('alice'), 'scores/s1')));
});

test('אוספים אחרים חסומים', async () => {
  await assertFails(getDocs(collection(db('alice'), 'secrets')));
  await assertFails(setDoc(doc(db('alice'), 'users/alice'), { a: 1 }));
});
