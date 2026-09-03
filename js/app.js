// app.js — Inicialización común
document.addEventListener("DOMContentLoaded", ()=>{
  initStorage();
  if(typeof initFirebaseSync==="function") initFirebaseSync();
});
