// admin.js — Lógica del panel administrador
let currentAdmin=null;

let _suppressRender = false;
let _adminLastL = null, _adminLastS = null;
function initAdmin(){
  currentAdmin=requireRole("admin");
  if(!currentAdmin) return;
  renderAdmin();
  _adminLastL = JSON.stringify(getLists());
  _adminLastS = JSON.stringify(getStatus());
  document.getElementById("searchInput").addEventListener("input", handleSearch);
  // Sync cross-tab + same tab polling — respeta _suppressRender para no hacer salto
  window.addEventListener("storage", e=>{ if(e.key && e.key.startsWith("disco_") && !_suppressRender) renderAdmin(); });
  window.addEventListener("disco:update", ()=>{ if(!_suppressRender) renderAdmin(); });
  // polling for same-tab immediate update
  setInterval(()=>{
    if(_suppressRender) return;
    const curL=JSON.stringify(getLists()), curS=JSON.stringify(getStatus());
    if(curL!==_adminLastL || curS!==_adminLastS){ _adminLastL=curL; _adminLastS=curS; renderAdmin(); }
  }, 800);
  // vigilancia de sesión eliminada (no respeta suppress)
  setInterval(()=>{
    const users=getUsers()||[];
    if(currentAdmin && !users.find(u=>u.username===currentAdmin.username)){
      clearSession(); location.href="index.html";
    }
  }, 1000);
  // modals close on overlay click
  document.querySelectorAll(".modal-overlay").forEach(el=>{
    el.addEventListener("click", e=>{ if(e.target===el) el.classList.remove("show"); });
  });
}

function renderAdmin(){
  // Si mi usuario fue eliminado por otro admin, cerrar sesión
  const users=getUsers()||[];
  if(currentAdmin && !users.find(u=>u.username===currentAdmin.username)){
    showToast("Tu usuario fue eliminado");
    setTimeout(()=>{ clearSession(); location.href="index.html"; }, 900);
    return;
  }
  renderToggle();
  renderGrid();
  handleSearch();
}

function renderToggle(){
  const s=getStatus(); const btn=document.getElementById("toggleBtn");
  if(!btn) return;
  if(s.state==="start"){
    btn.className="btn btn-start";
    btn.innerHTML='<i class="fa-solid fa-play"></i> <span>START — LISTAS ABIERTAS</span>';
  } else {
    btn.className="btn btn-stop";
    btn.innerHTML='<i class="fa-solid fa-stop"></i> <span>STOP — LISTAS CERRADAS</span>';
  }
}
function toggleStatus(){
  const s=getStatus();
  const ns=s.state==="start" ? "stop" : "start";
  saveStatus({state:ns});
}

function renderGrid(){
  const lists=getLists()||{};
  const lastMod=getLastModified()||{};
  const users=getUsers().filter(u=>u.role==="rrpp").sort((a,b)=> (lastMod[b.username]||0) - (lastMod[a.username]||0) || a.username.localeCompare(b.username));
  const grid=document.getElementById("adminGrid");
  if(!grid) return;
  if(users.length===0){
    grid.innerHTML='<div class="empty">No hay RRPPs aún. Crea uno con "CREAR USUARIO".</div>';
    return;
  }
  // Guarda scroll de cada tarjeta para no perder posición al marcar último
  const scrollMap=new Map();
  grid.querySelectorAll(".rrpp-card").forEach(card=>{
    const name=card.querySelector(".rrpp-name")?.textContent?.trim();
    const body=card.querySelector(".rrpp-body");
    if(name && body) scrollMap.set(name, body.scrollTop);
  });
  grid.innerHTML=users.map(u=>{
    const arr=lists[u.username]||[];
    const visible = arr.slice(0,3);
    const hasMore = arr.length>3;
    const body = arr.length===0
      ? '<div class="empty">Sin invitados aún</div>'
      : visible.map((g,idx)=>{
          const isIngreso=g.status==="ingreso", isSalio=g.status==="salio";
          const escRRPP=escapeHtml(u.username);
          return `<div class="guest-row" style="gap:6px">
            <div class="guest-num">${idx+1}</div>
            <div class="guest-name" style="min-width:0">${escapeHtml(formatDisplayName(g.name))}</div>
            <div style="display:flex;gap:4px;flex-shrink:0">
              <button class="check ${isIngreso?'active-ingreso':''}" data-id="${g.id}" data-rrpp="${escRRPP}" data-action="ingreso" style="height:28px;padding:0 8px;font-size:11px;border-radius:8px;transition:all 0.18s ease" onclick="setGuestStatus('${escRRPP}','${g.id}','ingreso', this)" title="Marcar ingresó"><i class="fa-solid fa-check"></i></button>
              <button class="check ${isSalio?'active-salio':''}" data-id="${g.id}" data-rrpp="${escRRPP}" data-action="salio" style="height:28px;padding:0 8px;font-size:11px;border-radius:8px;transition:all 0.18s ease" onclick="setGuestStatus('${escRRPP}','${g.id}','salio', this)" title="Marcar salió"><i class="fa-solid fa-xmark"></i></button>
            </div>
          </div>`;
        }).join("") + (hasMore ? `<button onclick="openSheet('${escapeHtml(u.username)}')" aria-label="Ver lista completa" style="display:flex;align-items:center;gap:8px;margin:10px auto 4px;padding:6px 14px;border-radius:999px;background:rgba(16,26,18,0.95);border:1px solid rgba(204,255,0,0.18);color:var(--primary);font-size:11px;font-weight:700;letter-spacing:0.06em;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,0.2)"><span>más</span> <span style="width:18px;height:18px;border-radius:50%;background:rgba(204,255,0,0.16);display:flex;align-items:center;justify-content:center;border:1px solid rgba(204,255,0,0.24);box-shadow:0 0 10px rgba(204,255,0,0.35),0 0 18px rgba(204,255,0,0.18)"><i class="fa-solid fa-chevron-down" style="font-size:8px"></i></span></button>` : "");
    const ingresados = arr.filter(g=>g.status==="ingreso").length;
    return `<div class="rrpp-card" data-rrpp="${escapeHtml(u.username)}">
      <div class="rrpp-card-head" onclick="openSheet('${escapeHtml(u.username)}')" style="cursor:pointer" title="Ver lista completa">
        <div class="avatar" onclick="event.stopPropagation(); openAvatarView('${escapeHtml(u.username)}')" title="Ver foto">${avatarHTML(u)}</div>
        <div class="rrpp-info"><div class="rrpp-name">${escapeHtml(formatDisplayName(u.username))}</div><div class="rrpp-count">Lista</div></div>
        <div style="display:flex;gap:6px;align-items:center">
          <div class="badge">${arr.length} personas</div>
          <div class="badge" data-ingreso="${escapeHtml(u.username)}" style="background:${ingresados>0?'rgba(204,255,0,0.12)':'rgba(255,255,255,0.04)'};border-color:${ingresados>0?'rgba(204,255,0,0.32)':'#1e2e1e'};color:${ingresados>0?'#CCFF00':'var(--muted)'}"><i class="fa-solid fa-check" style="font-size:10px"></i> ${ingresados}</div>
        </div>
      </div>
      <div class="rrpp-body">${body}</div>
    </div>`;
  }).join("");
  // Restaura scroll exactamente donde estaba
  grid.querySelectorAll(".rrpp-card").forEach(card=>{
    const name=card.querySelector(".rrpp-name")?.textContent?.trim();
    const body=card.querySelector(".rrpp-body");
    if(name && body && scrollMap.has(name)){
      body.scrollTop = scrollMap.get(name);
    }
  });
}

function handleSearch(){
  const q=(document.getElementById("searchInput")?.value||"").trim().toLowerCase();
  const wrap=document.getElementById("searchResults");
  const list=document.getElementById("searchList");
  if(!wrap || !list) return;
  if(!q){ wrap.classList.remove("show"); return; }
  const lists=getLists()||{};
  let results=[];
  Object.entries(lists).forEach(([rrpp, arr])=>{
    arr.forEach(g=>{
      if(g.name.toLowerCase().includes(q)) results.push({rrpp, g});
    });
  });
  if(results.length===0){
    list.innerHTML=`<div style="color:var(--muted);font-size:13px;padding:8px">No se encontraron resultados para "${escapeHtml(q)}"</div>`;
    wrap.classList.add("show"); return;
  }
  list.innerHTML=results.map(r=>{
    const isIngreso=r.g.status==="ingreso", isSalio=r.g.status==="salio";
    const escRRPP=escapeHtml(r.rrpp);
    const displayRRPP=escapeHtml(formatDisplayName(r.rrpp));
    return `<div class="result-item">
      <div class="result-left"><div class="result-name">${escapeHtml(formatDisplayName(r.g.name))}</div><div class="result-meta">Lista de <b style="color:white">${displayRRPP}</b> • ${escapeHtml(r.g.timestamp||"")}</div></div>
      <div class="result-actions">
        <button class="check ${isIngreso?'active-ingreso':''}" data-id="${r.g.id}" data-action="ingreso" style="transition:all 0.18s ease" onclick="setGuestStatus('${escRRPP}','${r.g.id}','ingreso', this)"><i class="fa-solid fa-check"></i> INGRESÓ</button>
        <button class="check ${isSalio?'active-salio':''}" data-id="${r.g.id}" data-action="salio" style="transition:all 0.18s ease" onclick="setGuestStatus('${escRRPP}','${r.g.id}','salio', this)"><i class="fa-solid fa-xmark"></i> SALIÓ</button>
      </div>
    </div>`;
  }).join("");
  wrap.classList.add("show");
}
function setGuestStatus(rrpp, id, status, btnEl){
  const lists=getLists(); const arr=lists[rrpp]||[];
  const idx=arr.findIndex(g=> String(g.id)===String(id));
  if(idx===-1) return;
  const newStatus = (arr[idx].status===status) ? "none" : status;
  arr[idx].status = newStatus;

  // — Actualización fluida sin re-render completo —
  _suppressRender = true;
  // Actualiza TODOS los botones de ese invitado (lista + buscador) con animación
  document.querySelectorAll(`button[data-id="${id}"]`).forEach(b=>{
    const act=b.dataset.action;
    b.style.transform="scale(0.92)";
    setTimeout(()=> b.style.transform="scale(1)", 140);
    if(act==="ingreso"){
      b.classList.toggle("active-ingreso", newStatus==="ingreso");
    } else if(act==="salio"){
      b.classList.toggle("active-salio", newStatus==="salio");
    }
  });
  if(btnEl){
    btnEl.style.transform="scale(0.88)";
    setTimeout(()=> btnEl.style.transform="scale(1)", 160);
  }
  // Actualiza contador "X ingresaron" de la tarjeta sin reconstruir
  const card=document.querySelector(`.rrpp-card[data-rrpp="${CSS.escape(rrpp)}"]`);
  if(card){
    const badge=card.querySelector(`[data-ingreso="${CSS.escape(rrpp)}"]`);
    if(badge){
      const newIngresados=lists[rrpp].filter(g=>g.status==="ingreso").length;
      badge.innerHTML=`<i class="fa-solid fa-check" style="font-size:10px"></i> ${newIngresados}`;
      badge.style.background=newIngresados>0?'rgba(204,255,0,0.12)':'rgba(255,255,255,0.04)';
      badge.style.borderColor=newIngresados>0?'rgba(204,255,0,0.32)':'#1e2e1e';
      badge.style.color=newIngresados>0?'#CCFF00':'var(--muted)';
    }
  }

  try{
    const json=JSON.stringify(lists);
    localStorage.setItem(LS_KEYS.LISTS, json);
    _adminLastL = json;
    if(typeof cloudSaveLists==="function") cloudSaveLists(lists);
  }catch(e){ console.error(e); }

  // Libera el render después de la animación para que la próxima sincronización sea normal
  setTimeout(()=>{
    _suppressRender = false;
    handleSearch();
  }, 220);
}

// — Gestionar usuarios (crear + eliminar) —
function openCreateUser(){
  document.getElementById("newUser").value="";
  document.getElementById("newPass").value="";
  const e=document.getElementById("createError"); e.textContent=""; e.classList.remove("show"); e.style.display="none";
  renderUserListManage();
  document.getElementById("modalCreate").classList.add("show");
}
function closeModal(id){ document.getElementById(id).classList.remove("show"); }
function openUsersSheet(){
  renderUserListManage();
  document.getElementById("sheetUsers").classList.add("show");
}
function closeUsersSheet(){ document.getElementById("sheetUsers").classList.remove("show"); }
function renderUserListManage(){
  const cont=document.getElementById("userListManage");
  const countEl=document.getElementById("userCount");
  const countBtn=document.getElementById("userCountBtn");
  if(!cont) return;
  const users=getUsers()||[];
  const countText=document.getElementById("userCountText");
  if(countText) countText.textContent=`${users.length} usuarios`;
  else if(countEl) countEl.textContent=`${users.length} usuarios`;
  if(countBtn) countBtn.textContent=`${users.length}`;
  if(users.length===0){
    cont.innerHTML='<div style="color:var(--muted);font-size:13px;padding:10px;text-align:center">No hay usuarios</div>';
    return;
  }
  cont.innerHTML=users.map(u=>{
    const isSelf = currentAdmin && u.username===currentAdmin.username;
    const roleBadge = u.role==="admin"
      ? '<span style="background:rgba(255,230,0,0.12);border:1px solid rgba(255,230,0,0.25);color:var(--yellow);padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:0.06em">ADMIN</span>'
      : '<span style="background:rgba(0,240,255,0.1);border:1px solid rgba(0,240,255,0.2);color:var(--cyan);padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:0.06em">RRPP</span>';
    const selfLabel = isSelf ? '<span style="font-size:10px;color:var(--muted);margin-left:6px">(tú)</span>' : '';
    const delBtn = isSelf
      ? '<button class="btn" style="height:28px;padding:0 10px;opacity:0.4;cursor:not-allowed" disabled title="No puedes eliminarte"><i class="fa-solid fa-ban"></i></button>'
      : `<button class="btn btn-reset" style="height:28px;padding:0 10px" onclick="confirmDeleteUser('${escapeHtml(u.username)}')" title="Eliminar ${escapeHtml(u.username)}"><i class="fa-solid fa-trash"></i></button>`;
    return `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--card2);border:1px solid var(--border);border-radius:12px">
      <div class="avatar" style="width:36px;height:36px;font-size:11px">${avatarHTML(u)}</div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(formatDisplayName(u.username))}${selfLabel}</div>
        <div style="margin-top:2px">${roleBadge}</div>
      </div>
      ${delBtn}
    </div>`;
  }).join("");
}
function confirmDeleteUser(username){
  const users=getUsers()||[];
  const target=users.find(u=>u.username===username);
  if(!target) return;
  if(target.username===currentAdmin.username){
    showToast("No puedes eliminarte a ti mismo");
    return;
  }
  const admins=users.filter(u=>u.role==="admin").length;
  if(target.role==="admin" && admins<=1){
    showToast("No puedes eliminar al último administrador");
    return;
  }
  document.getElementById("confirmTitle").textContent=`¿Eliminar a ${username}?`;
  const isRRPP = target.role==="rrpp";
  document.getElementById("confirmDesc").textContent= isRRPP
    ? `Se eliminará el usuario RRPP "${username}", su lista del panel Admin y su chat. Esta acción no se puede deshacer.`
    : `Se eliminará el administrador "${username}". Esta acción no se puede deshacer.`;
  const btn=document.getElementById("confirmBtn");
  btn.textContent="Eliminar";
  btn.style.background="var(--red)"; btn.style.borderColor="var(--red)"; btn.style.color="white";
  btn.onclick=()=>{
    deleteUser(username);
    closeModal("modalConfirm");
  };
  document.getElementById("modalConfirm").classList.add("show");
}
function openAvatarView(username){
  const users=getUsers()||[];
  const u=users.find(x=>x.username===username);
  if(!u) return;
  document.getElementById("avatarViewName").textContent=formatDisplayName(u.username);
  const preview=document.getElementById("avatarViewPreview");
  if(preview){
    preview.innerHTML=avatarHTML(u, 168);
    const img=preview.querySelector("img");
    if(img){
      img.style.width="100%"; img.style.height="100%"; img.style.objectFit="cover"; img.style.objectPosition="center";
      img.style.background="transparent"; img.style.display="block";
      preview.style.padding="0"; preview.style.background="#0a1410";
    }
  }
  document.getElementById("modalAvatarView").classList.add("show");
}
function openSheet(username){
  const lists=getLists()||{};
  const users=getUsers()||[];
  const u=users.find(x=>x.username===username);
  const arr=lists[username]||[];
  const ingresados=arr.filter(g=>g.status==="ingreso").length;
  // Header idéntico a la tarjeta: foto, nombre, contadores
  const head=document.getElementById("sheetHead");
  if(head && u){
    head.innerHTML=`
      <div style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">
        <div class="avatar" onclick="openAvatarView('${escapeHtml(username)}')" title="Ver foto" style="cursor:zoom-in">${avatarHTML(u)}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(formatDisplayName(username))}</div>
          <div style="font-size:11px;color:var(--muted);letter-spacing:0.06em">Lista • ${arr.length} personas</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-shrink:0">
          <div class="badge">${arr.length} personas</div>
          <div class="badge" style="background:${ingresados>0?'rgba(204,255,0,0.12)':'rgba(255,255,255,0.04)'};border-color:${ingresados>0?'rgba(204,255,0,0.32)':'#1e2e1e'};color:${ingresados>0?'#CCFF00':'var(--muted)'}"><i class="fa-solid fa-check" style="font-size:10px"></i> ${ingresados}</div>
          <button class="btn" onclick="closeSheet()" style="height:32px;padding:0 10px;background:transparent;flex-shrink:0"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>`;
  }
  const body=document.getElementById("sheetBody");
  if(!body) return;
  if(arr.length===0){
    body.innerHTML='<div class="empty">Sin invitados aún</div>';
  } else {
    body.innerHTML=arr.map((g,idx)=>{
      const isIngreso=g.status==="ingreso", isSalio=g.status==="salio";
      const escRRPP=escapeHtml(username);
      return `<div class="guest-row">
        <div class="guest-num">${idx+1}</div>
        <div class="guest-name">${escapeHtml(formatDisplayName(g.name))}</div>
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button class="check ${isIngreso?'active-ingreso':''}" data-id="${g.id}" data-rrpp="${escRRPP}" data-action="ingreso" onclick="setGuestStatus('${escRRPP}','${g.id}','ingreso', this)"><i class="fa-solid fa-check"></i></button>
          <button class="check ${isSalio?'active-salio':''}" data-id="${g.id}" data-rrpp="${escRRPP}" data-action="salio" onclick="setGuestStatus('${escRRPP}','${g.id}','salio', this)"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>`;
    }).join("");
  }
  document.getElementById("sheetList").classList.add("show");
}
function closeSheet(){ document.getElementById("sheetList").classList.remove("show"); }
// Sheets — scroll interno NO cierra, handle SÍ cierra
(function(){
  function attachHandleClose(sheetId, closeFn){
    const overlay=document.getElementById(sheetId);
    if(!overlay) return;
    const sheet=overlay.querySelector(".sheet");
    const handle=sheet ? sheet.querySelector(".sheet-handle") : null;
    if(!overlay || !sheet || !handle) return;
    let startY=0, curY=0, dragging=false;
    const start=(y)=>{ startY=y; curY=0; dragging=true; sheet.style.transition="none"; };
    const move=(y)=>{
      if(!dragging) return;
      curY=y-startY;
      if(curY<0) curY=0;
      sheet.style.transform=`translateY(${curY}px)`;
      overlay.style.background=`rgba(0,0,0,${0.64*(1-Math.min(curY,300)/300)})`;
    };
    const end=()=>{
      if(!dragging) return;
      dragging=false;
      sheet.style.transition="";
      sheet.style.transform="";
      overlay.style.background="";
      if(curY>70) closeFn();
      curY=0;
    };
    handle.addEventListener("touchstart", e=> start(e.touches[0].clientY), {passive:true});
    handle.addEventListener("touchmove", e=>{ move(e.touches[0].clientY); e.preventDefault(); }, {passive:false});
    handle.addEventListener("touchend", end, {passive:true});
    handle.addEventListener("mousedown", e=>{
      start(e.clientY);
      const mm=ev=> move(ev.clientY);
      const mu=()=>{ end(); window.removeEventListener("mousemove",mm); window.removeEventListener("mouseup",mu); };
      window.addEventListener("mousemove",mm);
      window.addEventListener("mouseup",mu);
    });
  }
  document.addEventListener("DOMContentLoaded", ()=>{
    attachHandleClose("sheetList", ()=> document.getElementById("sheetList").classList.remove("show"));
    attachHandleClose("sheetUsers", ()=> document.getElementById("sheetUsers").classList.remove("show"));
  });
})();
function   deleteUser(username){
  let users=getUsers()||[];
  const target=users.find(u=>u.username===username);
  if(!target) return;
  users=users.filter(u=>u.username!==username);
  saveUsers(users);
  if(target.role==="rrpp"){
    const lists=getLists()||{};
    if(username in lists){
      delete lists[username];
      saveLists(lists);
      _adminLastL = JSON.stringify(lists);
    }
    const m=getLastModified(); if(m[username]){ delete m[username]; saveLastModified(m); }
  }
  renderUserListManage();
  renderGrid();
  handleSearch();
  showCenterFX({icon:'<i class="fa-solid fa-user-xmark"></i>', title:'Usuario eliminado', sub:`${username} — borrado`, bg:'rgba(255,43,58,0.12)', color:'#ff8a8a', border:'rgba(255,43,58,0.28)'});
  // Si el usuario eliminado estaba logueado como RRPP en otra pestaña, esa pestaña quedará sin sesión en su próximo refresh (requireRole lo redirige)
}
function createUser(e){
  e.preventDefault();
  const username=sanitizeName(document.getElementById("newUser").value);
  const password=document.getElementById("newPass").value.trim();
  const role=document.getElementById("newRole").value;
  const err=document.getElementById("createError");
  if(!username || !password){ err.textContent="Completa todos los campos"; err.classList.add("show"); err.style.display="block"; return; }
  if(username.length<2){ err.textContent="Usuario muy corto"; err.classList.add("show"); err.style.display="block"; return; }
  let users=getUsers();
  if(users.find(u=>u.username.toLowerCase()===username.toLowerCase())){ err.textContent="El usuario ya existe"; err.classList.add("show"); err.style.display="block"; return; }
  users.push({username, password, role, profilePic:""});
  saveUsers(users);
  if(role==="rrpp"){
    const lists=getLists(); lists[username]=[]; saveLists(lists);
    _adminLastL = JSON.stringify(lists);
    touchLastModified(username);
  }
  document.getElementById("newUser").value="";
  document.getElementById("newPass").value="";
  renderUserListManage();
  renderGrid();
  showCenterFX({icon:'<i class="fa-solid fa-user-plus"></i>', title:'Usuario creado', sub:`${username} — ${role.toUpperCase()}`, bg:'rgba(204,255,0,0.14)', color:'var(--primary)', border:'rgba(204,255,0,0.28)'});
}

function confirmReset(){
  document.getElementById("confirmTitle").textContent="¿Resetear todas las listas?";
  document.getElementById("confirmDesc").textContent="Se eliminarán TODOS los nombres y se vaciarán todos los chats. Los usuarios y fotos se conservarán. Esta acción no se puede deshacer.";
  const btn=document.getElementById("confirmBtn");
  btn.textContent="Confirmar";
  btn.style.background="var(--red)"; btn.style.borderColor="var(--red)"; btn.style.color="white";
  btn.onclick=()=>{
    const lists=getLists(); Object.keys(lists).forEach(k=> lists[k]=[]); saveLists(lists);
    _adminLastL = JSON.stringify(getLists());
    closeModal("modalConfirm"); showToast("Listas reseteadas correctamente");
  };
  document.getElementById("modalConfirm").classList.add("show");
}
