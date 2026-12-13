// admin.js — Lógica del panel administrador
let currentAdmin=null;

let _suppressRender = false;
let _adminLastL = null, _adminLastS = null, _adminLastCards = null, _adminLastM = null;
let _tarjetaSortTimer = null;
const _tarjetaRowRemovalTimers = new WeakMap();
function initAdmin(){
  currentAdmin=requireRole("admin");
  if(!currentAdmin) return;
  renderAdmin();
  _adminLastL = JSON.stringify(getLists());
  _adminLastS = JSON.stringify(getStatus());
  _adminLastCards = JSON.stringify(getTarjetaCounts());
  _adminLastM = JSON.stringify(getLastModified());
  document.getElementById("searchInput").addEventListener("input", handleSearch);
  // Sync cross-tab + same tab polling — respeta _suppressRender para no hacer salto
  window.addEventListener("storage", e=>{ if(e.key && e.key.startsWith("disco_") && !_suppressRender) renderAdmin(); });
  window.addEventListener("disco:update", ()=>{ if(!_suppressRender) renderAdmin(); });
  // polling for same-tab immediate update
  setInterval(()=>{
    if(_suppressRender) return;
    const curL=JSON.stringify(getLists()), curS=JSON.stringify(getStatus()), curCards=JSON.stringify(getTarjetaCounts()), curM=JSON.stringify(getLastModified());
    if(curL!==_adminLastL || curS!==_adminLastS || curCards!==_adminLastCards || curM!==_adminLastM){
      _adminLastL=curL; _adminLastS=curS; _adminLastCards=curCards; _adminLastM=curM; renderAdmin();
    }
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
  const sheet=document.getElementById("sheetList");
  if(sheet?.classList.contains("show") && sheet.dataset.rrpp) openSheet(sheet.dataset.rrpp);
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

function orderGuestsByLatestStatus(guests){
  return [...guests].sort((a,b)=>(Number(b.statusUpdatedAt)||0)-(Number(a.statusUpdatedAt)||0));
}

function renderGuestPreview(username, guests, tarjetas){
  if(guests.length===0 && tarjetas===0) return '<div class="empty">Sin invitados aún</div>';
  const visible=orderGuestsByLatestStatus(guests).slice(0,4);
  const escRRPP=escapeHtml(username);
  const guestRows=visible.map((g,idx)=>{
    const isIngreso=g.status==="ingreso", isSalio=g.status==="salio";
    return `<div class="guest-row" style="gap:6px">
      <div class="guest-num">${idx+1}</div>
      <div class="guest-name" style="min-width:0">${escapeHtml(formatDisplayName(g.name))}</div>
      <div style="display:flex;gap:4px;flex-shrink:0">
        <button class="check ${isIngreso?'active-ingreso':''}" data-id="${g.id}" data-rrpp="${escRRPP}" data-action="ingreso" style="height:28px;padding:0 8px;font-size:11px;border-radius:8px;transition:all 0.18s ease" onclick="setGuestStatus('${escRRPP}','${g.id}','ingreso', this)" title="Marcar ingresó"><i class="fa-solid fa-check"></i></button>
        <button class="check ${isSalio?'active-salio':''}" data-id="${g.id}" data-rrpp="${escRRPP}" data-action="salio" style="height:28px;padding:0 8px;font-size:11px;border-radius:8px;transition:all 0.18s ease" onclick="setGuestStatus('${escRRPP}','${g.id}','salio', this)" title="Marcar salió"><i class="fa-solid fa-xmark"></i></button>
      </div>
    </div>`;
  }).join("");
  const moreButton=guests.length>4
    ? `<button class="btn-ver-mas" onclick="openSheet('${escRRPP}')" aria-label="Ver lista completa"><span>Ver más</span><span><i class="fa-solid fa-chevron-down"></i></span></button>`
    : "";
  return guestRows+renderTarjetaRow(username,tarjetas)+moreButton;
}

function renderGrid(){
  const lists=getLists()||{};
  const tarjetaCounts=getTarjetaCounts();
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
    const tarjetas=tarjetaCounts[u.username]||0;
    const body=renderGuestPreview(u.username,arr,tarjetas);
    const ingresados = arr.filter(g=>g.status==="ingreso").length;
        const totalPersonas = ingresados + tarjetas;
    return `<div class="rrpp-card" data-rrpp="${escapeHtml(u.username)}">
      <div class="rrpp-card-head" onclick="openSheet('${escapeHtml(u.username)}')" style="cursor:pointer" title="Ver lista completa">
        <div class="avatar" onclick="event.stopPropagation(); openAvatarView('${escapeHtml(u.username)}')" title="Ver foto">${avatarHTML(u)}</div>
        <div class="rrpp-info"><div class="rrpp-name">${escapeHtml(formatDisplayName(u.username))}</div><div class="rrpp-count">Lista</div></div>
        <div class="rrpp-card-controls">
          <button type="button" class="btn-tarj tarjeta-action" data-action="add-tarjeta" data-rrpp="${escapeHtml(u.username)}" title="Agregar una tarjeta" aria-label="Agregar una tarjeta"><i class="fa-solid fa-ticket"></i><span>Tarj</span></button>
          <div class="rrpp-card-counts">
            <div class="badge badge-ingresos-state ${totalPersonas>0?'has-ingresos':''}" data-total-personas="${escapeHtml(u.username)}" title="Total de personas" aria-label="Total de personas"><i class="fa-solid fa-users"></i><span class="admin-total-label">TOTAL</span><span class="total-personas-value">${totalPersonas}</span></div>
            <div class="badge" data-ingreso="${escapeHtml(u.username)}"><i class="fa-solid fa-check" style="font-size:10px"></i> ${ingresados}</div>
          </div>
        </div>
      </div>
      <div class="rrpp-body">${body}</div>
    </div>`;
  }).join("");
  bindTarjetaControls(grid);
  // Restaura scroll exactamente donde estaba
  grid.querySelectorAll(".rrpp-card").forEach(card=>{
    const name=card.querySelector(".rrpp-name")?.textContent?.trim();
    const body=card.querySelector(".rrpp-body");
    if(name && body && scrollMap.has(name)){
      body.scrollTop = scrollMap.get(name);
    }
  });
}

function renderTarjetaRow(username, count){
  if(count===0) return "";
  return `<div class="guest-row tarjeta-row">
    <div class="guest-name">TARJETAS</div>
    <div class="badge tarjeta-count">${count}</div>
    <button type="button" class="tarjeta-delete tarjeta-action" data-action="remove-tarjeta" data-rrpp="${escapeHtml(username)}" aria-label="Eliminar una tarjeta" title="Eliminar una tarjeta"><i class="fa-solid fa-trash"></i></button>
  </div>`;
}
function bindTarjetaControls(container){
  container.querySelectorAll(".tarjeta-action").forEach(button=>{
    const showFeedback=()=>{
      button.classList.remove("tarjeta-action-feedback");
      void button.offsetWidth;
      button.classList.add("tarjeta-action-feedback");
    };
    const activate=()=>{
      showFeedback();
      updateTarjetaCount(button.dataset.rrpp, button.dataset.action==="add-tarjeta" ? 1 : -1);
    };
    button.addEventListener("click", event=>{
      event.stopPropagation();
      activate();
    });
  });
}
function updateTarjetaCount(username, amount){
  const counts=getTarjetaCounts();
  const next=Math.max(0,(counts[username]||0)+amount);
  if(next>0) counts[username]=next;
  else delete counts[username];
  const wasSuppressRender=_suppressRender;
  _suppressRender=true;
  try{
    saveTarjetaCounts(counts);
    touchLastModified(username);
  }finally{
    _suppressRender=wasSuppressRender;
  }
  _adminLastCards=JSON.stringify(counts);
  const arr=(getLists()||{})[username]||[];
  const ingresados=arr.filter(g=>g.status==="ingreso").length;
  const totalValue=ingresados+next;
  const escapedUsername=CSS.escape(username);
  const card=document.querySelector(`.rrpp-card[data-rrpp="${escapedUsername}"]`);
  if(card){
    const total=card.querySelector(".total-personas-value");
    if(total) total.textContent=totalValue;
    card.querySelector("[data-total-personas]")?.classList.toggle("has-ingresos",totalValue>0);
    updateTarjetaRow(card.querySelector(".rrpp-body"),username,next,arr.length>0);
  }

  const sheet=document.getElementById("sheetList");
  if(sheet?.classList.contains("show")){
    const total=sheet.querySelector(`[data-total-personas="${escapedUsername}"]`);
    if(total){
      const value=total.querySelector(".total-personas-value");
      if(value) value.textContent=totalValue;
      total.classList.toggle("has-ingresos",totalValue>0);
      updateTarjetaRow(document.getElementById("sheetBody"),username,next,arr.length>0);
    }
  }
  scheduleTarjetaCardSort();
  resetAdminSearch();
}
function updateTarjetaRow(container,username,count,hasGuests){
  if(!container) return;
  let row=container.querySelector(".tarjeta-row");
  if(count>0){
    if(row){
      clearTimeout(_tarjetaRowRemovalTimers.get(row));
      _tarjetaRowRemovalTimers.delete(row);
      const deleteButton=row.querySelector(".tarjeta-delete");
      if(deleteButton) deleteButton.disabled=false;
      const value=row.querySelector(".tarjeta-count");
      if(value) value.textContent=count;
    }else{
      container.querySelector(".empty")?.remove();
      const html=renderTarjetaRow(username,count);
      const more=container.querySelector(".btn-ver-mas");
      if(more) more.insertAdjacentHTML("beforebegin",html);
      else container.insertAdjacentHTML("beforeend",html);
      row=container.querySelector(".tarjeta-row");
      if(row) bindTarjetaControls(row);
    }
  }else if(row){
    const deleteButton=row.querySelector(".tarjeta-delete");
    const removeRow=()=>{
      _tarjetaRowRemovalTimers.delete(row);
      if(!row.isConnected || (getTarjetaCounts()[username]||0)>0) return;
      row.remove();
      if(!hasGuests) container.innerHTML='<div class="empty">Sin invitados aún</div>';
    };
    if(deleteButton?.classList.contains("tarjeta-action-feedback")){
      deleteButton.disabled=true;
      _tarjetaRowRemovalTimers.set(row,setTimeout(removeRow,180));
    }else{
      removeRow();
    }
  }
}
function scheduleTarjetaCardSort(){
  clearTimeout(_tarjetaSortTimer);
  _tarjetaSortTimer=setTimeout(()=>{
    const grid=document.getElementById("adminGrid");
    if(!grid) return;
    const lastMod=getLastModified()||{};
    [...grid.querySelectorAll(".rrpp-card")]
      .sort((a,b)=>(lastMod[b.dataset.rrpp]||0)-(lastMod[a.dataset.rrpp]||0)||a.dataset.rrpp.localeCompare(b.dataset.rrpp))
      .forEach(card=>grid.appendChild(card));
  },800);
}

function resetAdminSearch(){
  const input=document.getElementById("searchInput");
  if(!input?.value) return;
  input.value="";
  handleSearch();
}

function handleSearch(){
  const q=(document.getElementById("searchInput")?.value||"").trim().toLowerCase();
  const wrap=document.getElementById("searchResults");
  const list=document.getElementById("searchList");
  if(!wrap || !list) return;
  const cards=[...document.querySelectorAll(".rrpp-card")];
  if(!q){
    cards.forEach(card=>{ card.hidden=false; });
    wrap.classList.remove("show");
    return;
  }
  const matchingCards=cards.filter(card=>card.dataset.rrpp?.toLowerCase().includes(q));
  const rrppMatch=matchingCards.length>0;
  cards.forEach(card=>{ card.hidden=rrppMatch && !matchingCards.includes(card); });
  const lists=getLists()||{};
  let results=[];
  Object.entries(lists).forEach(([rrpp, arr])=>{
    arr.forEach(g=>{
      if(g.name.toLowerCase().includes(q)) results.push({rrpp, g});
    });
  });
  if(results.length===0){
    if(rrppMatch){ wrap.classList.remove("show"); return; }
    list.innerHTML=`<div style="color:var(--muted);font-size:13px;padding:8px">No se encontraron resultados para "${escapeHtml(q)}"</div>`;
    wrap.classList.add("show"); return;
  }
  list.innerHTML=results.map(r=>{
    const isIngreso=r.g.status==="ingreso", isSalio=r.g.status==="salio";
    const escRRPP=escapeHtml(r.rrpp);
    const displayRRPP=escapeHtml(formatDisplayName(r.rrpp));
    return `<div class="result-item">
      <div class="result-left"><div class="result-name">${escapeHtml(formatDisplayName(r.g.name))}</div><div class="result-meta">Lista de <b style="color:var(--secondary)">${displayRRPP}</b> • ${escapeHtml(r.g.timestamp||"")}</div></div>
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
  const latestStatusUpdate=arr.reduce((latest,guest)=>Math.max(latest,Number(guest.statusUpdatedAt)||0),0);
  arr[idx].statusUpdatedAt=Math.max(Date.now(),latestStatusUpdate+1);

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
  // Mantiene los colores intercambiados en la tarjeta y en la lista completa
  const newIngresados=lists[rrpp].filter(g=>g.status==="ingreso").length;
  const totalPersonas=newIngresados+(getTarjetaCounts()[rrpp]||0);
  document.querySelectorAll(`[data-ingreso="${CSS.escape(rrpp)}"]`).forEach(badge=>{
    badge.innerHTML=`<i class="fa-solid fa-check" style="font-size:10px"></i> ${newIngresados}`;
  });
  document.querySelectorAll(`[data-total-personas="${CSS.escape(rrpp)}"]`).forEach(badge=>{
    badge.classList.toggle("has-ingresos", totalPersonas>0);
    const value=badge.querySelector(".total-personas-value");
    if(value) value.textContent=totalPersonas;
  });

  try{
    const json=JSON.stringify(lists);
    localStorage.setItem(LS_KEYS.LISTS, json);
    _adminLastL = json;
    if(typeof cloudSaveLists==="function") cloudSaveLists(lists);
  }catch(e){ console.error(e); }
  const card=document.querySelector(`.rrpp-card[data-rrpp="${CSS.escape(rrpp)}"]`);
  const preview=card?.querySelector(".rrpp-body");
  if(preview){
    preview.innerHTML=renderGuestPreview(rrpp,lists[rrpp],getTarjetaCounts()[rrpp]||0);
    bindTarjetaControls(preview);
    preview.querySelectorAll(`button[data-id="${CSS.escape(String(id))}"]`).forEach(button=>{
      button.style.transform="scale(0.88)";
      setTimeout(()=>button.style.transform="scale(1)",160);
    });
  }
  if(btnEl?.closest("#sheetBody")) openSheet(rrpp);
  resetAdminSearch();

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
      : `<button class="btn btn-confirm-delete" style="height:28px;padding:0 10px" onclick="confirmDeleteUser('${escapeHtml(u.username)}')" title="Eliminar ${escapeHtml(u.username)}"><i class="fa-solid fa-trash"></i></button>`;
    return `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--card2);border:1px solid var(--border);border-radius:12px">
      <div class="avatar" style="width:36px;height:36px;font-size:11px">${avatarHTML(u)}</div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;width:100%;padding:8px 0">
            <div style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700;font-size:13px;color:white;">
              ${escapeHtml(formatDisplayName(u.username))}${selfLabel}
            </div>
            <div style="color:#A88A7A;font-size:13px;font-weight:700;margin-left:auto;">
              <span style="margin-right:4px;">Contra:</span>
              <span style="color:#FF4D00;font-weight:700;margin-left:4px;">${u.password||""}</span>
            </div>
        </div>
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
  btn.classList.add("btn-confirm-delete");
  btn.style.background=""; btn.style.borderColor=""; btn.style.color="";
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
  if(preview) preview.innerHTML=avatarHTML(u, 168);
  document.getElementById("modalAvatarView").classList.add("show");
  resetAdminSearch();
}
function openSheet(username){
  const sheet=document.getElementById("sheetList");
  const body=document.getElementById("sheetBody");
  if(!sheet || !body) return;
  const wasOpen=sheet.classList.contains("show");
  const previousScrollTop=body.scrollTop;
  const wasAtBottom=body.scrollHeight-body.clientHeight-body.scrollTop<=48;
  const previousGuestIds=new Set(JSON.parse(sheet.dataset.guestIds||"[]"));
  const lists=getLists()||{};
  const tarjetas=getTarjetaCounts()[username]||0;
  const users=getUsers()||[];
  const u=users.find(x=>x.username===username);
  const arr=lists[username]||[];
  const orderedArr=orderGuestsByLatestStatus(arr);
  const ingresados=arr.filter(g=>g.status==="ingreso").length;
  const totalPersonas=ingresados+tarjetas;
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
          <div class="badge badge-ingresos-state ${totalPersonas>0?'has-ingresos':''}" data-total-personas="${escapeHtml(username)}" title="Total de personas" aria-label="Total de personas"><i class="fa-solid fa-users"></i><span class="admin-total-label">TOTAL</span><span class="total-personas-value">${totalPersonas}</span></div>
          <div class="badge" data-ingreso="${escapeHtml(username)}"><i class="fa-solid fa-check" style="font-size:10px"></i> ${ingresados}</div>
          <button class="btn" onclick="closeSheet()" style="height:32px;padding:0 10px;background:transparent;flex-shrink:0"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>`;
  }
  if(arr.length===0 && tarjetas===0){
    body.innerHTML='<div class="empty">Sin invitados aún</div>';
  } else {
    body.innerHTML=orderedArr.map((g,idx)=>{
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
    }).join("") + renderTarjetaRow(username, tarjetas);
    bindTarjetaControls(body);
  }
  sheet.dataset.rrpp=username;
  const hasNewGuests=wasOpen && arr.some(guest=>!previousGuestIds.has(String(guest.id)));
  sheet.dataset.guestIds=JSON.stringify(arr.map(guest=>String(guest.id)));
  sheet.classList.add("show");
  if(wasOpen){
    body.scrollTop=hasNewGuests||wasAtBottom ? body.scrollHeight : Math.min(previousScrollTop,body.scrollHeight);
  }
  resetAdminSearch();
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
    const tarjetaCounts=getTarjetaCounts();
    if(username in tarjetaCounts){
      delete tarjetaCounts[username];
      saveTarjetaCounts(tarjetaCounts);
      _adminLastCards=JSON.stringify(tarjetaCounts);
    }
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
  document.getElementById("confirmDesc").textContent="Se eliminarán TODOS los nombres, se restablecerán las tarjetas y se vaciarán todos los chats. Los usuarios y fotos se conservarán. Esta acción no se puede deshacer.";
  const btn=document.getElementById("confirmBtn");
  btn.textContent="Confirmar";
  btn.classList.add("btn-confirm-delete");
  btn.style.background=""; btn.style.borderColor=""; btn.style.color="";
  btn.onclick=()=>{
    const lists=getLists(); Object.keys(lists).forEach(k=> lists[k]=[]); saveLists(lists);
    _adminLastL = JSON.stringify(getLists());
    saveTarjetaCounts({});
    _adminLastCards = JSON.stringify(getTarjetaCounts());
    closeModal("modalConfirm"); showToast("Listas reseteadas correctamente");
  };
  document.getElementById("modalConfirm").classList.add("show");
}
