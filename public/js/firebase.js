// חיבור ל-Firebase: התחברות אנונימית, שמירת תוצאה וטעינת טבלת השיאים.
// ה-SDK נטען מה-CDN רק כשצריך. אם Firebase לא זמין, המשחק ממשיך לעבוד בלי שיאים.
import { firebaseConfig } from './firebase-config.js';

const SDK_VERSION = '13.4.0';
const SDK = (name) => `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-${name}.js`;

export const isConfigured = Boolean(
  firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith('PASTE')
);

let ready = null;
let auth, db, authM, fsM;

function init() {
  if (!isConfigured) return Promise.reject(new Error('firebase-not-configured'));
  if (!ready) {
    ready = (async () => {
      const [appM, a, f] = await Promise.all([import(SDK('app')), import(SDK('auth')), import(SDK('firestore'))]);
      const app = appM.initializeApp(firebaseConfig);
      authM = a; fsM = f;
      auth = authM.getAuth(app);
      db = fsM.getFirestore(app);
    })();
    ready.catch(() => { ready = null; }); // לאפשר ניסיון חוזר
  }
  return ready;
}

// התחברות אנונימית: Firebase נותן מזהה אקראי (uid) בלי שום פרט אישי
export async function signIn() {
  await init();
  if (auth.currentUser) return auth.currentUser;
  const cred = await authM.signInAnonymously(auth);
  return cred.user;
}

export async function saveScore({ name, score, level }) {
  const user = await signIn();
  const ref = await fsM.addDoc(fsM.collection(db, 'scores'), {
    uid: user.uid,
    name,
    score: Math.max(0, Math.min(200000, Math.floor(score))),
    level: Math.max(1, Math.min(6, Math.floor(level))),
    createdAt: fsM.serverTimestamp(),
  });
  return ref.id;
}

export async function getTopScores(n = 10) {
  await init();
  const q = fsM.query(fsM.collection(db, 'scores'), fsM.orderBy('score', 'desc'), fsM.limit(n));
  const snap = await fsM.getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
