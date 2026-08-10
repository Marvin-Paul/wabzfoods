import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// ════════════════════════════════════════════════════════════════════
// FIREBASE WEB APP CONFIG — from Firebase Console →
// Project settings → General → Your apps → SDK setup.
// ════════════════════════════════════════════════════════════════════
const firebaseConfig = {
  apiKey: "AIzaSyAACjUq-LwVfC9jpPrV0AJHEHih_4PIqDo",
  authDomain: "wabzfoods.firebaseapp.com",
  projectId: "wabzfoods",
  storageBucket: "wabzfoods.firebasestorage.app",
  messagingSenderId: "512910717261",
  appId: "1:512910717261:web:9721013262e90ef8f88704",
  measurementId: "G-8D867NF514",
};

if (!getApps().length) {
  initializeApp(firebaseConfig);
}

export const auth = getAuth();
export const googleProvider = new GoogleAuthProvider();
