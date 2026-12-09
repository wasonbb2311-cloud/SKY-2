// firebase-sync.js — Sincronización multi-dispositivo (híbrido)
// Si firebase está configurado → Firestore manda y localStorage es cache
// Si NO está configurado → funciona 100% offline con localStorage (como ahora)

let db = null;
let firestoreEnabled = false;

function initFirebaseSync(){
  if(typeof isFirebaseConfigured === "undefined" || !isFirebaseConfigured){
    console.log("[Firebase] No configurado — modo offline localStorage");
    return;
  }
  if(typeof firebase === "undefined"){
    console.warn("[Firebase] SDK no cargado");
    return;
  }
  try{
    if(!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    firestoreEnabled = true;
    console.log("[Firebase] Conectado → Firestore tiempo real activo");
    setupRealtimeListeners();
    // Push inicial si Firestore está vacío y local tiene datos
    pushLocalToCloudIfNeeded();
  }catch(e){
    console.error("[Firebase] Error init", e);
  }
}

function setupRealtimeListeners(){
  // USERS
  db.doc("disco/users").onSnapshot(snap=>{
    if(!snap.exists) return;
    const data=snap.data();
    if(data && Array.isArray(data.users)){
      const local=localStorage.getItem(LS_KEYS.USERS);
      const remote=JSON.stringify(data.users);
      if(local!==remote){
        localStorage.setItem(LS_KEYS.USERS, remote);
        console.log("[Firebase] users sincronizados ↓");
        window.dispatchEvent(new CustomEvent("disco:update"));
        // si estamos en admin, refresca lista de usuarios
        if(typeof renderUserListManage==="function" && document.getElementById("userListManage")) renderUserListManage();
      }
    }
  }, err=> console.error("users snapshot", err));

  // LISTS
  db.doc("disco/lists").onSnapshot(snap=>{
    if(!snap.exists) return;
    const data=snap.data();
    if(data && data.lists && typeof data.lists==="object"){
      const remote=JSON.stringify(data.lists);
      const local=localStorage.getItem(LS_KEYS.LISTS);
      if(local!==remote){
        localStorage.setItem(LS_KEYS.LISTS, remote);
        console.log("[Firebase] lists sincronizadas ↓", Object.keys(data.lists).length+" RRPPs");
        window.dispatchEvent(new CustomEvent("disco:update"));
      }
    }
  });

  // TARJETA COUNTS
  db.doc("disco/cards").onSnapshot(snap=>{
    if(!snap.exists) return;
    const data=snap.data();
    if(data && data.counts && typeof data.counts==="object"){
      const remote=JSON.stringify(data.counts);
      const local=localStorage.getItem(LS_KEYS.CARDS);
      if(local!==remote){
        localStorage.setItem(LS_KEYS.CARDS, remote);
        window.dispatchEvent(new CustomEvent("disco:update"));
      }
    }
  });

  // STATUS
  db.doc("disco/status").onSnapshot(snap=>{
    if(!snap.exists) return;
    const data=snap.data();
    if(data && (data.state==="start"||data.state==="stop")){
      const remote=JSON.stringify(data);
      const local=localStorage.getItem(LS_KEYS.STATUS);
      if(local!==remote){
        localStorage.setItem(LS_KEYS.STATUS, remote);
        console.log("[Firebase] status", data.state);
        window.dispatchEvent(new CustomEvent("disco:update"));
      }
    }
  });

  // LASTMOD
  db.doc("disco/lastModified").onSnapshot(snap=>{
    if(!snap.exists) return;
    const data=snap.data();
    if(data && typeof data==="object"){
      const remote=JSON.stringify(data);
      const local=localStorage.getItem(LS_KEYS.LASTMOD);
      if(local!==remote){
        localStorage.setItem(LS_KEYS.LASTMOD, remote);
        window.dispatchEvent(new CustomEvent("disco:update"));
      }
    }
  });
}

function pushLocalToCloudIfNeeded(){
  setTimeout(async()=>{
    try{
      const [uSnap,lSnap,cSnap,sSnap,mSnap]=await Promise.all([
        db.doc("disco/users").get(),
        db.doc("disco/lists").get(),
        db.doc("disco/cards").get(),
        db.doc("disco/status").get(),
        db.doc("disco/lastModified").get()
      ]);
      const localUsers=localStorage.getItem(LS_KEYS.USERS);
      const localLists=localStorage.getItem(LS_KEYS.LISTS);
      const localCards=localStorage.getItem(LS_KEYS.CARDS);
      const localStatus=localStorage.getItem(LS_KEYS.STATUS);
      const localMod=localStorage.getItem(LS_KEYS.LASTMOD);
      if(!uSnap.exists && localUsers) await db.doc("disco/users").set({users: JSON.parse(localUsers)});
      if(!lSnap.exists && localLists) await db.doc("disco/lists").set({lists: JSON.parse(localLists)});
      if(!cSnap.exists && localCards) await db.doc("disco/cards").set({counts: JSON.parse(localCards)});
      if(!sSnap.exists && localStatus) await db.doc("disco/status").set(JSON.parse(localStatus));
      if(!mSnap.exists && localMod) await db.doc("disco/lastModified").set(JSON.parse(localMod));
      console.log("[Firebase] Push inicial completado");
    }catch(e){ console.warn("pushLocal", e); }
  }, 1200);
}

// Llamadas desde storage.js cuando hay cambios locales → subir a la nube
function cloudSaveUsers(users){
  if(!firestoreEnabled || !db) return;
  db.doc("disco/users").set({users}).catch(e=>console.error("cloud users", e));
}
function cloudSaveLists(lists){
  if(!firestoreEnabled || !db) return;
  db.doc("disco/lists").set({lists}).catch(e=>console.error("cloud lists", e));
}
function cloudSaveTarjetaCounts(counts){
  if(!firestoreEnabled || !db) return;
  db.doc("disco/cards").set({counts}).catch(e=>console.error("cloud cards", e));
}
function cloudSaveStatus(status){
  if(!firestoreEnabled || !db) return;
  db.doc("disco/status").set(status).catch(e=>console.error("cloud status", e));
}
function cloudSaveLastModified(m){
  if(!firestoreEnabled || !db) return;
  db.doc("disco/lastModified").set(m).catch(e=>console.error("cloud lastMod", e));
}
