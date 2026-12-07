
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Firebase configuration for eKasi Connect
const firebaseConfig = {
  apiKey: "AIzaSyCu3Rqj8HvY7SWOdfqMvEQrUAa7wf4XE_4",
  authDomain: "ekasi-connect-83403.firebaseapp.com",
  projectId: "ekasi-connect-83403",
  storageBucket: "ekasi-connect-83403.firebasestorage.app",
  messagingSenderId: "631012940810",
  appId: "1:631012940810:web:806eb79016eb1ea36e93f3"
};

// Initialise Firebase
const app = initializeApp(firebaseConfig);

// Initialise Firebase Authentication
export const auth = getAuth(app);

// Initialise Cloud Firestore database
export const db = getFirestore(app);

export default app;
