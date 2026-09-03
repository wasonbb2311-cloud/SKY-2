// firebase-config.js — Pega aquí tu config de Firebase
// 1. Ve a https://console.firebase.google.com → Crear proyecto "disco-club"
// 2. Project Settings → General → Your apps → Web (</>) → Copia el config
// 3. Pega abajo y guarda. Luego Firestore se activará solo.

const firebaseConfig = {
  apiKey: "AIzaSyA341S6nikdmY9ANvshjJTUxVHIGrIbDSo",
  authDomain: "disco-club-aad4c.firebaseapp.com",
  projectId: "disco-club-aad4c",
  storageBucket: "disco-club-aad4c.firebasestorage.app",
  messagingSenderId: "871369304822",
  appId: "1:871369304822:web:5110b8e43af8ae2c151ad7",
  measurementId: "G-4FHMCJ4Q5J"
};

// No editar abajo
const isFirebaseConfigured = firebaseConfig.apiKey !== "TU_API_KEY" && firebaseConfig.projectId !== "TU_PROJECT_ID";
