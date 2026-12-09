// app.js — Inicialización común
document.addEventListener("DOMContentLoaded", ()=>{
  initStorage();
  if(typeof initFirebaseSync==="function") initFirebaseSync();
  if(document.querySelector(".home") && new URLSearchParams(location.search).get("choose")!=="1" && typeof getSession==="function"){
    const session=getSession();
    if(session) location.replace(session.role==="admin" ? "admin.html" : "rrpp.html");
  }
});
