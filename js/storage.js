// storage.js — Capa de persistencia (localStorage) + sincronización
const DEFAULT_USERS = [
  { username: "Erick", password: "231174xD", role: "admin", profilePic: "" }
];

const LS_KEYS = {
  USERS:  "disco_users",
  LISTS:  "disco_lists",
  CARDS:  "disco_cards",
  STATUS: "disco_status",
  LASTMOD: "disco_lastModified"
};

// Sanitiza texto para evitar XSS al renderizar
function escapeHtml(s){
  return String(s)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");
}
function sanitizeName(s){
  return String(s).trim().slice(0,60).replace(/[<>]/g,"");
}
function formatDisplayName(name){
  return String(name).trim().split(/\s+/).filter(Boolean).map(w=> w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function getUsers(){
  try{ const v=localStorage.getItem(LS_KEYS.USERS); if(v===null) return null; const p=JSON.parse(v); return Array.isArray(p)?p:null }catch{return null}
}
function saveUsers(u){
  try{
    localStorage.setItem(LS_KEYS.USERS, JSON.stringify(u));
    dispatchUpdate();
    if(typeof cloudSaveUsers==="function") cloudSaveUsers(u);
  }catch(e){
    console.error("saveUsers quota", e);
    showToast("Sin espacio: imagen muy grande, elige otra más pequeña");
    throw e;
  }
}
function getLists(){
  try{ const v=localStorage.getItem(LS_KEYS.LISTS); if(v===null) return null; const p=JSON.parse(v); return p && typeof p==="object" && !Array.isArray(p) ? p : null }catch{return null}
}
function saveLists(l){
  try{
    localStorage.setItem(LS_KEYS.LISTS, JSON.stringify(l));
    dispatchUpdate();
    if(typeof cloudSaveLists==="function") cloudSaveLists(l);
  }catch(e){
    console.error("saveLists quota", e);
    showToast("Sin espacio en el navegador");
    throw e;
  }
}
function getTarjetaCounts(){
  try{
    const value=localStorage.getItem(LS_KEYS.CARDS);
    if(value===null) return {};
    const counts=JSON.parse(value);
    if(!counts || typeof counts!=="object" || Array.isArray(counts)) return {};
    return Object.fromEntries(Object.entries(counts).filter(([,count])=>Number.isSafeInteger(count) && count>0));
  }catch{
    return {};
  }
}
function saveTarjetaCounts(counts){
  try{
    localStorage.setItem(LS_KEYS.CARDS, JSON.stringify(counts));
    dispatchUpdate();
    if(typeof cloudSaveTarjetaCounts==="function") cloudSaveTarjetaCounts(counts);
  }catch(e){
    console.error("saveTarjetaCounts quota", e);
    showToast("Sin espacio en el navegador");
    throw e;
  }
}
function getStatus(){
  try{ const v=localStorage.getItem(LS_KEYS.STATUS); if(v===null) return null; return JSON.parse(v) }catch{return null}
}
function saveStatus(s){
  try{
    localStorage.setItem(LS_KEYS.STATUS, JSON.stringify(s));
    dispatchUpdate();
    if(typeof cloudSaveStatus==="function") cloudSaveStatus(s);
  }catch(e){ console.error(e); }
}
function getLastModified(){
  try{ const v=localStorage.getItem(LS_KEYS.LASTMOD); return v? JSON.parse(v) : {} }catch{return {}}
}
function saveLastModified(m){
  try{
    localStorage.setItem(LS_KEYS.LASTMOD, JSON.stringify(m));
    dispatchUpdate();
    if(typeof cloudSaveLastModified==="function") cloudSaveLastModified(m);
  }catch(e){ console.error(e); }
}
function touchLastModified(username){
  if(!username) return;
  const m=getLastModified(); m[username]=Date.now(); saveLastModified(m);
}
function dispatchUpdate(){
  window.dispatchEvent(new CustomEvent("disco:update"));
}

function initStorage(){
  // SOLO inicializa si la clave NO existe — nunca sobrescribe datos existentes
  const rawUsers = localStorage.getItem(LS_KEYS.USERS);
  const rawLists = localStorage.getItem(LS_KEYS.LISTS);
  const rawStatus = localStorage.getItem(LS_KEYS.STATUS);

  if(rawUsers === null){
    saveUsers(DEFAULT_USERS);
  } else {
    // No re-crear usuarios por defecto eliminados — respeta borrados
    try{
      let users = JSON.parse(rawUsers);
      if(!Array.isArray(users)){
        console.warn("users no es array, restaurando");
        saveUsers(DEFAULT_USERS);
      }
      // Si el array existe (aunque esté vacío), no re-agregar Lolo/Erick
    }catch{
      console.warn("users corrupto, restaurando");
      saveUsers(DEFAULT_USERS);
    }
  }

  if(rawLists === null){
    saveLists({});
  } else {
    try{
      let lists = JSON.parse(rawLists);
      if(!lists || typeof lists!=="object" || Array.isArray(lists)) lists={};
      const users = getUsers() || DEFAULT_USERS;
      const rrppUsers = users.filter(u=>u.role==="rrpp");
      let changed=false;
      rrppUsers.forEach(u=>{
        if(!(u.username in lists)){ lists[u.username]=[]; changed=true; }
      });
      if(changed) saveLists(lists);
    }catch{
      saveLists({});
    }
  }

  if(rawStatus === null){
    saveStatus({ state:"start" });
  } else {
    try{ JSON.parse(rawStatus); }catch{ saveStatus({ state:"start" }); }
  }
  if(localStorage.getItem(LS_KEYS.LASTMOD)===null){
    saveLastModified({});
  }

  // Migración: forzar contraseña de Erick a 231174xD en todo lo relacionado
  try{
    let users = getUsers() || [];
    let changed=false;
    users.forEach(u=>{
      if(u.username.toLowerCase()==="erick" && u.password!=="231174xD"){
        u.password="231174xD"; changed=true;
      }
    });
    if(changed) saveUsers(users);
  }catch(e){ console.error("migración Erick",e); }
}

// Avatar helper — iniciales con color determinístico
function avatarHTML(user, size=44){
  if(user.profilePic) return `<img src="${escapeHtml(user.profilePic)}" alt="${escapeHtml(user.username)}" onerror="this.style.display='none'">`;
  const initials = escapeHtml(user.username.slice(0,2).toUpperCase());
  const colors = ["#00f0ff","#ff006a","#ffe600","#00ff88","#8b5cf6"];
  let h=0; for(let i=0;i<user.username.length;i++) h+=user.username.charCodeAt(i);
  const bg = colors[h % colors.length];
  const fs = size>40?14:11;
  return `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:${bg};color:#0a0a0a;font-weight:800;font-size:${fs}px">${initials}</div>`;
}

function showToast(msg){
  let t=document.getElementById("_toast");
  if(!t){
    t=document.createElement("div");
    t.id="_toast"; t.className="toast";
    document.body.appendChild(t);
  }
  t.textContent=msg;
  t.classList.add("show");
  clearTimeout(t._tm);
  t._tm=setTimeout(()=>t.classList.remove("show"), 2400);
}
function showCenterFX({icon, title, sub, bg, color, border}){
  let fx=document.getElementById("_centerfx");
  if(!fx){
    fx=document.createElement("div");
    fx.id="_centerfx"; fx.className="center-fx";
    fx.innerHTML='<div class="center-fx-card"><div class="center-fx-icon"></div><div class="center-fx-title"></div><div class="center-fx-sub"></div></div>';
    document.body.appendChild(fx);
  }
  const card=fx.querySelector(".center-fx-card");
  const ic=fx.querySelector(".center-fx-icon");
  const ti=fx.querySelector(".center-fx-title");
  const su=fx.querySelector(".center-fx-sub");
  ic.innerHTML=icon||""; ic.style.background=bg||"rgba(204,255,0,0.12)"; ic.style.color=color||"var(--primary)"; ic.style.border="1px solid "+(border||"rgba(204,255,0,0.22)");
  ti.textContent=title||""; su.textContent=sub||"";
  // re-trigger animation
  card.style.animation="none"; void card.offsetWidth; card.style.animation="";
  fx.classList.add("show");
  clearTimeout(fx._tm);
  fx._tm=setTimeout(()=> fx.classList.remove("show"), 2200);
}
