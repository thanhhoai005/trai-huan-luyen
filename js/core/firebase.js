/**
 * Lớp tích hợp Firebase Authentication (Google + Email/Mật khẩu) và Cloud Firestore
 * cho bảng xếp hạng chung và lịch sử ván chơi 60 giây.
 * Dùng Firebase Web Modular SDK qua CDN để chạy trực tiếp trên GitHub Pages (không cần build).
 */

import { firebaseConfig } from './firebase-config.js';

const FIREBASE_SDK_VERSION = '11.6.0';
const SDK_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

let sdk = null;
let app = null;
let auth = null;
let db = null;
let currentUser = null;
let initialized = false;
let initPromise = null;

const authListeners = new Set();

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig &&
      firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      !String(firebaseConfig.apiKey).includes('YOUR_')
  );
}

export function getCurrentUser() {
  return currentUser;
}

export function onAuthChange(listener) {
  authListeners.add(listener);
  listener(currentUser);
  return () => authListeners.delete(listener);
}

function notifyAuthListeners() {
  for (const fn of authListeners) {
    try {
      fn(currentUser);
    } catch {
      // Bỏ qua lỗi từ listener riêng lẻ
    }
  }
}

export function getUserDisplayName(user = currentUser) {
  if (!user) return 'Người chơi';
  const raw = (user.displayName || '').trim();
  if (raw) return raw.slice(0, 40);
  if (user.email) {
    return user.email.split('@')[0].slice(0, 40);
  }
  return 'Người chơi';
}

/**
 * Khởi tạo động Firebase SDK chỉ khi đã điền firebaseConfig.
 */
export async function initFirebase() {
  if (!isFirebaseConfigured()) {
    return false;
  }
  if (initialized) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${SDK_BASE}/firebase-app.js`),
        import(`${SDK_BASE}/firebase-auth.js`),
        import(`${SDK_BASE}/firebase-firestore.js`),
      ]);

      sdk = { ...appMod, ...authMod, ...fsMod };
      app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      auth = authMod.getAuth(app);
      db = fsMod.getFirestore(app);
      initialized = true;

      authMod.onAuthStateChanged(auth, (user) => {
        currentUser = user || null;
        notifyAuthListeners();
      });

      return true;
    } catch (err) {
      console.warn('Không thể tải Firebase SDK:', err);
      initialized = false;
      initPromise = null;
      return false;
    }
  })();

  return initPromise;
}

export function mapAuthErrorToVietnamese(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đang chặn cửa sổ bật lên (popup). Hãy cho phép popup rồi thử lại.';
    case 'auth/unauthorized-domain':
      return 'Tên miền này chưa được thêm vào Authorized Domains trong Firebase Console (Authentication > Settings).';
    case 'auth/invalid-email':
      return 'Địa chỉ email không đúng định dạng.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu chưa chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký. Hãy chuyển sang mục Đăng nhập.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu (cần ít nhất 6 ký tự).';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng đợi một lát rồi thử lại.';
    case 'auth/network-request-failed':
      return 'Không có kết nối mạng để liên hệ máy chủ đăng nhập.';
    default:
      return error?.message || 'Đăng nhập chưa thành công. Vui lòng thử lại.';
  }
}

export async function signInWithGoogle() {
  const ok = await initFirebase();
  if (!ok || !auth || !sdk) {
    throw new Error('Chưa cấu hình Firebase.');
  }
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await sdk.signInWithPopup(auth, provider);
  return cred.user;
}

export async function signInWithEmail(email, password) {
  const ok = await initFirebase();
  if (!ok || !auth || !sdk) {
    throw new Error('Chưa cấu hình Firebase.');
  }
  const cred = await sdk.signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerWithEmail(displayName, email, password) {
  const ok = await initFirebase();
  if (!ok || !auth || !sdk) {
    throw new Error('Chưa cấu hình Firebase.');
  }
  const cleanName = String(displayName || '').trim().slice(0, 40);
  if (!cleanName) {
    throw new Error('Vui lòng nhập tên hiển thị của bạn.');
  }
  const cred = await sdk.createUserWithEmailAndPassword(auth, email.trim(), password);
  await sdk.updateProfile(cred.user, { displayName: cleanName });
  currentUser = auth.currentUser;
  notifyAuthListeners();
  return cred.user;
}

export async function signOutUser() {
  if (!auth || !sdk) return;
  await sdk.signOut(auth);
}

/**
 * Lưu kết quả một ván 60 giây lên Cloud Firestore:
 * 1. Thêm bản ghi vào `game_history`
 * 2. Cập nhật `leaderboard_${mode}/{uid}` nếu điểm mới cao hơn kỷ lục cũ của người chơi
 */
export async function recordOnlineGameRun({ mode, score, maxCombo, correctCount, wrongCount }) {
  const ok = await initFirebase();
  if (!ok || !db || !sdk || !currentUser) return { saved: false, isNewRecord: false };

  const safeMode = mode === 'audio' ? 'audio' : 'visual';
  const safeScore = Math.max(0, Math.min(5000, Math.round(Number(score) || 0)));
  const safeCombo = Math.max(0, Math.min(200, Math.round(Number(maxCombo) || 0)));
  const safeCorrect = Math.max(0, Math.min(200, Math.round(Number(correctCount) || 0)));
  const safeWrong = Math.max(0, Math.min(200, Math.round(Number(wrongCount) || 0)));
  const displayName = getUserDisplayName(currentUser);

  // 1. Lưu vào lịch sử ván đấu
  await sdk.addDoc(sdk.collection(db, 'game_history'), {
    uid: currentUser.uid,
    displayName,
    mode: safeMode,
    score: safeScore,
    maxCombo: safeCombo,
    correctCount: safeCorrect,
    wrongCount: safeWrong,
    playedAt: sdk.serverTimestamp(),
  });

  // 2. Cập nhật bảng xếp hạng nếu đạt điểm cao hơn kỷ lục cá nhân trên hệ thống
  const lbCol = safeMode === 'audio' ? 'leaderboard_audio' : 'leaderboard_visual';
  const lbRef = sdk.doc(db, lbCol, currentUser.uid);
  const existingSnap = await sdk.getDoc(lbRef);
  const prevScore = existingSnap.exists() ? Number(existingSnap.data()?.score) || 0 : -1;

  let isNewRecord = false;
  if (safeScore > prevScore) {
    isNewRecord = prevScore >= 0 ? safeScore > prevScore : safeScore > 0;
    await sdk.setDoc(lbRef, {
      uid: currentUser.uid,
      displayName,
      score: safeScore,
      maxCombo: safeCombo,
      correctCount: safeCorrect,
      wrongCount: safeWrong,
      updatedAt: sdk.serverTimestamp(),
    });
  }

  return { saved: true, isNewRecord };
}

export async function fetchOnlineLeaderboard(mode, maxItems = 20) {
  const ok = await initFirebase();
  if (!ok || !db || !sdk) return [];

  const lbCol = mode === 'audio' ? 'leaderboard_audio' : 'leaderboard_visual';
  const q = sdk.query(
    sdk.collection(db, lbCol),
    sdk.orderBy('score', 'desc'),
    sdk.limit(maxItems)
  );
  const snap = await sdk.getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      uid: data.uid || d.id,
      displayName: data.displayName || 'Người chơi',
      score: Number(data.score) || 0,
      maxCombo: Number(data.maxCombo) || 0,
      correctCount: Number(data.correctCount) || 0,
      wrongCount: Number(data.wrongCount) || 0,
      updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
    };
  });
}

export async function fetchOnlineGameHistory(maxItems = 30) {
  const ok = await initFirebase();
  if (!ok || !db || !sdk) return [];

  const q = sdk.query(
    sdk.collection(db, 'game_history'),
    sdk.orderBy('playedAt', 'desc'),
    sdk.limit(maxItems)
  );
  const snap = await sdk.getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      uid: data.uid || '',
      displayName: data.displayName || 'Người chơi',
      mode: data.mode === 'audio' ? 'audio' : 'visual',
      score: Number(data.score) || 0,
      maxCombo: Number(data.maxCombo) || 0,
      correctCount: Number(data.correctCount) || 0,
      wrongCount: Number(data.wrongCount) || 0,
      playedAt: data.playedAt?.toMillis ? data.playedAt.toMillis() : Date.now(),
    };
  });
}

export async function deleteOnlineHistoryEntry(docId) {
  const ok = await initFirebase();
  if (!ok || !db || !sdk || !currentUser || !docId) return false;
  await sdk.deleteDoc(sdk.doc(db, 'game_history', docId));
  return true;
}

export async function clearMyOnlineGameHistory() {
  const ok = await initFirebase();
  if (!ok || !db || !sdk || !currentUser) return 0;

  const q = sdk.query(
    sdk.collection(db, 'game_history'),
    sdk.where('uid', '==', currentUser.uid)
  );
  const snap = await sdk.getDocs(q);
  await Promise.all(snap.docs.map((d) => sdk.deleteDoc(d.ref)));
  return snap.size;
}
