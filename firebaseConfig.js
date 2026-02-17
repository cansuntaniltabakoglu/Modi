// --- 1. GEREKLİ KÜTÜPHANELERİ ÇAĞIRMA (IMPORT) ---
import AsyncStorage from '@react-native-async-storage/async-storage'; // BU EKSİKTİ, EKLENDİ
import { initializeApp } from "firebase/app";
import { getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getFirestore } from "firebase/firestore";

// --- 2. SENİN FIREBASE BİLGİLERİN (Modi App) ---
const firebaseConfig = {
  apiKey: "AIzaSyCHjEik81LPh2QM9r42PbtYCd7kkMhYFXo",
  authDomain: "modi-76f7c.firebaseapp.com",
  projectId: "modi-76f7c",
  storageBucket: "modi-76f7c.firebasestorage.app",
  messagingSenderId: "299362890587",
  appId: "1:299362890587:web:08565f308a15258426207e"
};

// --- 3. UYGULAMAYI BAŞLATMA ---
const app = initializeApp(firebaseConfig);

// --- 4. GÜVENLİ AUTH BAŞLATMA (Already Initialized Hatasını Çözer) ---
let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
} catch (error) {
  auth = getAuth(app);
}

// Veritabanını Başlat
const db = getFirestore(app);

// --- 5. DIŞARIYA AKTARMA ---
export { auth, db };
