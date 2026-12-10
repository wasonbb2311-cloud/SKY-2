// rrpp.js — Chat estilo WhatsApp para RRPP
let currentRRPP=null;
let pendingDeleteId=null;

function initRRPP(){
  currentRRPP=requireRole("rrpp");
  if(!currentRRPP) return;
  // refrescar datos de usuario (foto puede haber cambiado)
  const users=getUsers();
  const fresh=users.find(u=>u.username===currentRRPP.username);
  if(fresh) currentRRPP=fresh;

  document.getElementById("rrppName").textContent=formatDisplayName(currentRRPP.username);
  document.getElementById("rrppAvatar").innerHTML=avatarHTML(currentRRPP,42);

  renderBlocked();
  renderBubbles();
  updateRRPPBadge();

  document.getElementById("rrppInput").addEventListener("keydown", handleRRPPKey);
  document.getElementById("rrppInput").addEventListener("input", function(){ autoResize(this); });
  // Tocar parte vacía del chat → baja teclado
  const messagesArea=document.getElementById("messagesArea");
  const rrppInputEl=document.getElementById("rrppInput");
  if(messagesArea && rrppInputEl){
    const blurIfNeeded=(e)=>{
      if(!e.target.closest(".bubble") && document.activeElement===rrppInputEl) rrppInputEl.blur();
    };
    messagesArea.addEventListener("click", blurIfNeeded);
    messagesArea.addEventListener("touchstart", blurIfNeeded, {passive:true});
    document.querySelector(".rrpp-header")?.addEventListener("click", (e)=>{
      if(!e.target.closest(".avatar") && document.activeElement===rrppInputEl) rrppInputEl.blur();
    });
    rrppInputEl.addEventListener("focus", ()=>{
      setTimeout(()=>{ messagesArea.scrollTop=messagesArea.scrollHeight; }, 280);
    });
  }

  window.addEventListener("storage", e=>{ if(e.key && e.key.startsWith("disco_")){ refreshRRPP(); }});
  window.addEventListener("disco:update", refreshRRPP);

  let lastL=JSON.stringify(getLists()), lastS=JSON.stringify(getStatus()), lastU=JSON.stringify(getUsers()), lastC=JSON.stringify(getTarjetaCounts());
  setInterval(()=>{
    const curL=JSON.stringify(getLists()), curS=JSON.stringify(getStatus()), curU=JSON.stringify(getUsers()), curC=JSON.stringify(getTarjetaCounts());
    if(curL!==lastL || curS!==lastS || curU!==lastU || curC!==lastC){ lastL=curL; lastS=curS; lastU=curU; lastC=curC; refreshRRPP(); }
  }, 800);

  if(window.visualViewport){
    const vv=window.visualViewport;
    let lastVH=vv.height;
    let rafId=null;
    const adjust=()=>{
      if(window.innerWidth>640){
        document.body.style.height=""; document.documentElement.style.height="";
        const m=document.getElementById("messagesArea"); if(m){ m.style.height=""; m.style.maxHeight=""; }
        return;
      }
      const vh=vv.height;
      if(Math.abs(vh - lastVH)<2 && document.body.style.height===vh+"px") return;
      lastVH=vh;
      document.body.style.height=vh+"px"; document.documentElement.style.height=vh+"px";
      if(vv.offsetTop) document.body.style.top=vv.offsetTop+"px"; else document.body.style.top="";
      requestAnimationFrame(()=> requestAnimationFrame(()=>{
        const topH=document.querySelector(".top-nav")?.offsetHeight||0;
        const header=document.querySelector(".rrpp-header");
        const inputBar=document.querySelector(".input-bar");
        const messages=document.getElementById("messagesArea");
        if(messages && header && inputBar){
          const msgH=Math.max(60, vh - topH - header.offsetHeight - inputBar.offsetHeight);
          messages.style.height=msgH+"px"; messages.style.maxHeight=msgH+"px";
          messages.scrollTop=messages.scrollHeight;
        }
      }));
    };
    const debouncedAdjust=()=>{ cancelAnimationFrame(rafId); rafId=requestAnimationFrame(()=> requestAnimationFrame(adjust)); };
    const waitKeyboard=()=>{
      let tries=0; const startH=vv.height;
      const poll=setInterval(()=>{
        tries++;
        if(vv.height!==startH){ debouncedAdjust(); clearInterval(poll); }
        if(tries>=6){ clearInterval(poll); debouncedAdjust(); }
      },50);
    };
    adjust();
    vv.addEventListener("resize", debouncedAdjust);
    vv.addEventListener("scroll", debouncedAdjust);
    window.addEventListener("load", ()=>{ lastVH=vv.height; adjust(); });
    const inp=document.getElementById("rrppInput");
    if(inp){
      inp.addEventListener("focus", ()=>{ waitKeyboard(); setTimeout(debouncedAdjust,300); setTimeout(()=>{ const m=document.getElementById("messagesArea"); if(m) m.scrollTop=m.scrollHeight; },320); });
      inp.addEventListener("blur", ()=> setTimeout(debouncedAdjust,80));
    }
  }
  const messages=document.getElementById("messagesArea");
  if(messages) requestAnimationFrame(()=>{ messages.scrollTop=messages.scrollHeight; });

  document.querySelectorAll(".modal-overlay").forEach(el=>{
    el.addEventListener("click", e=>{ if(e.target===el) el.classList.remove("show"); });
  });
}

function refreshRRPP(){
  const users=getUsers()||[];
  const stillExists=users.find(u=>u.username===currentRRPP.username);
  if(!stillExists){
    showToast("Tu usuario fue eliminado por el administrador");
    setTimeout(()=>{ clearSession(); location.href="index.html"; }, 900);
    return;
  }
  const fresh=users.find(u=>u.username===currentRRPP.username);
  if(fresh && fresh.profilePic!==currentRRPP.profilePic){
    currentRRPP=fresh;
    document.getElementById("rrppAvatar").innerHTML=avatarHTML(currentRRPP,42);
    setSession(currentRRPP);
  } else if(fresh){
    currentRRPP=fresh;
  }
  renderBlocked();
  renderBubbles();
  updateRRPPBadge();
}
function updateRRPPBadge(){
  const badge=document.getElementById("rrppIngresoBadge");
  const countEl=document.getElementById("rrppIngresoCount");
  const tarjetasBadge=document.getElementById("rrppTarjetasBadge");
  const tarjetasEl=document.getElementById("rrppTarjetasCount");
  const totalBadge=document.getElementById("rrppTotalBadge");
  const totalEl=document.getElementById("rrppTotalCount");
  if(!badge || !countEl || !tarjetasBadge || !tarjetasEl || !totalBadge || !totalEl || !currentRRPP) return;
  const lists=getLists()||{};
  const arr=lists[currentRRPP.username]||[];
  const tarjetas=getTarjetaCounts()[currentRRPP.username]||0;
  const ingresados=arr.filter(g=>g.status==="ingreso").length;
  countEl.textContent=ingresados;
  tarjetasEl.textContent=tarjetas;
  totalEl.textContent=ingresados+tarjetas;
  badge.classList.toggle("has-ingresos",ingresados>0);
  badge.classList.toggle("is-zero",ingresados===0);
  tarjetasBadge.classList.toggle("has-tarjetas",tarjetas>0);
  totalBadge.classList.toggle("has-total",ingresados+tarjetas>0);
}

function renderBlocked(){
  const status=getStatus();
  const input=document.getElementById("rrppInput");
  const btn=document.getElementById("sendBtn");
  if(!input || !btn) return;
  if(status.state==="stop"){
    input.disabled=true; btn.disabled=true;
    input.placeholder="Listas cerradas por administrador";
  } else {
    input.disabled=false; btn.disabled=false;
    input.placeholder="Escribir";
  }
}

function renderBubbles(){
  const lists=getLists()||{};
  const arr=lists[currentRRPP.username]||[];
  const cont=document.getElementById("bubbles");
  if(!cont) return;
  const area=document.getElementById("messagesArea");
  const shouldStickToBottom=!area || area.scrollHeight-area.clientHeight-area.scrollTop<=48;
  const isLocked = getStatus().state==="stop";
  if(arr.length===0){
    cont.innerHTML=`<div style="text-align:center;padding:40px 20px;color:var(--muted);font-size:13px">
      <div style="width:56px;height:56px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);display:flex;align-items:center;justify-content:center;margin:0 auto 12px"><i class="fa-regular fa-comments" style="font-size:20px"></i></div>
      <b style="color:white">Tu lista está vacía</b><br>Escribe nombres abajo y aparecerán como burbujas.<br><span style="font-size:11px;opacity:0.7">Admite pegar desde Excel: uno por línea.</span>
    </div>`;
    return;
  }
  cont.innerHTML=arr.map((g, idx)=>{
    let bubbleClass="bubble", statusIcon="";
    if(g.status==="ingreso"){ bubbleClass+=" ingreso"; statusIcon='<span style="color:var(--primary);font-size:12px"><i class="fa-solid fa-circle-check"></i> ingresó</span>'; }
    else if(g.status==="salio"){ bubbleClass+=" salio"; statusIcon='<span style="color:#ff6b6b;font-size:12px"><i class="fa-solid fa-circle-xmark"></i> salió</span>'; }
    const swipeDel = isLocked ? '' : `<div class="swipe-delete" onclick="deleteDirect('${g.id}')"><i class="fa-solid fa-trash"></i> Eliminar</div>`;
    return `<div class="bubble-wrap" data-swipe-id="${g.id}">
      <div class="${bubbleClass}" data-bubble-id="${g.id}" style="${isLocked?'cursor:default;opacity:0.85':''}">
        <div class="bubble-top"><div class="bubble-num">${idx+1}</div><div class="bubble-name">${escapeHtml(formatDisplayName(g.name))}</div></div>
        <div class="bubble-meta"><span class="bubble-time">${escapeHtml(g.timestamp||"")}</span>${statusIcon}</div>
      </div>
      ${swipeDel}
    </div>`;
  }).join("");
  if(!isLocked) attachSwipeToBubbles();
  if(area && shouldStickToBottom) requestAnimationFrame(()=>{ area.scrollTop=area.scrollHeight; });
}

function handleRRPPKey(e){
  if(e.key==="Enter" && !e.shiftKey){ e.preventDefault(); sendRRPP(); }
}
function autoResize(el){
  el.style.height="auto";
  el.style.height=Math.min(el.scrollHeight, 120)+"px";
}
function sendRRPP(){
  const input=document.getElementById("rrppInput");
  if(!input || input.disabled) return;
  const raw=input.value;
  if(!raw.trim()) return;
  const status=getStatus();
  if(status.state==="stop"){ renderBlocked(); return; }
  const lines=raw.split("\n").map(s=> sanitizeName(s)).filter(s=> s.length>0);
  if(lines.length===0) return;
  const lists=getLists();
  if(!lists[currentRRPP.username]) lists[currentRRPP.username]=[];
  const time=new Date().toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});
  lines.forEach(name=>{
    lists[currentRRPP.username].push({ id: Date.now()+Math.random(), name, status:"none", timestamp: time });
  });
  saveLists(lists);
  touchLastModified(currentRRPP.username);
  input.value=""; autoResize(input);
  setTimeout(()=> input.focus(), 0);
}

function deleteDirect(id){
  if(getStatus().state==="stop"){ showToast("Listas cerradas: no puedes eliminar"); return; }
  const lists=getLists();
  lists[currentRRPP.username]=lists[currentRRPP.username].filter(g=> String(g.id)!==String(id));
  saveLists(lists);
  touchLastModified(currentRRPP.username);
  showToast("Invitado eliminado");
}
function attachSwipeToBubbles(){
  document.querySelectorAll(".bubble-wrap[data-swipe-id]").forEach(wrap=>{
    const bubble=wrap.querySelector(".bubble");
    if(!bubble || bubble._swipeBound) return;
    bubble._swipeBound=true;
    let startX=0, curX=0, dragging=false;
    const start=(x)=>{ startX=x; curX=0; dragging=true; bubble.style.transition="none"; wrap.querySelector(".swipe-delete").style.transition="none"; };
    const move=(x)=>{
      if(!dragging) return;
      curX=x-startX;
      if(curX<0) curX=0;
      const delW=wrap.querySelector(".swipe-delete").offsetWidth || 160;
      if(curX>delW) curX=delW;
      bubble.style.transform=`translateX(${curX}px)`;
      wrap.querySelector(".swipe-delete").style.transform=`translateX(${-delW+curX}px)`;
    };
    const end=()=>{
      if(!dragging) return;
      dragging=false;
      const delW=wrap.querySelector(".swipe-delete").offsetWidth || 160;
      bubble.style.transition=""; wrap.querySelector(".swipe-delete").style.transition="";
      if(curX>delW*0.92){
        const id=wrap.getAttribute("data-swipe-id");
        bubble.style.transform=""; wrap.querySelector(".swipe-delete").style.transform="";
        wrap.classList.remove("swipe-open");
        if(id){
          wrap.classList.add("deleting");
          setTimeout(()=> deleteDirect(id), 320);
        }
      } else {
        wrap.classList.remove("swipe-open");
        bubble.style.transform=""; wrap.querySelector(".swipe-delete").style.transform="";
      }
      curX=0;
    };
    bubble.addEventListener("touchstart", e=> start(e.touches[0].clientX), {passive:true});
    bubble.addEventListener("touchmove", e=>{ move(e.touches[0].clientX); if(curX<0) e.preventDefault(); }, {passive:false});
    bubble.addEventListener("touchend", end, {passive:true});
    bubble.addEventListener("mousedown", e=>{
      start(e.clientX);
      const mm=ev=> move(ev.clientX);
      const mu=()=>{ end(); window.removeEventListener("mousemove",mm); window.removeEventListener("mouseup",mu); };
      window.addEventListener("mousemove",mm);
      window.addEventListener("mouseup",mu);
    });
    // tap en bubble sin swipe no hace nada (antes abría modal)
  });
}
function askDelete(id){ deleteDirect(id); }

// Avatar — Solo archivo (sin URL) + compresión automática
function openAvatarModal(){
  document.getElementById("avatarFile").value="";
  const e=document.getElementById("avatarError"); e.textContent=""; e.classList.remove("show"); e.style.display="none";
  const modalUser=document.getElementById("avatarModalUser");
  if(modalUser && currentRRPP) modalUser.textContent=formatDisplayName(currentRRPP.username);
  const fileName=document.getElementById("avatarFileName");
  if(fileName) fileName.textContent="";
  const preview=document.getElementById("avatarPreview");
  if(preview && currentRRPP) preview.innerHTML=avatarHTML(currentRRPP, 168);
  // preview en vivo al elegir archivo
  const fileInput=document.getElementById("avatarFile");
  if(fileInput && !fileInput._previewBound){
    fileInput._previewBound=true;
    fileInput.addEventListener("change", ()=>{
      const f=fileInput.files && fileInput.files[0];
      if(!f){
        if(fileName) fileName.textContent="";
        return;
      }
      if(fileName) fileName.textContent=f.name;
      if(!f.type.startsWith("image/") || !preview) return;
      const r=new FileReader();
      r.onload=ev=>{ preview.innerHTML=`<img src="${ev.target.result}" style="width:100%;height:100%;object-fit:cover">`; };
      r.readAsDataURL(f);
    });
  }
  document.getElementById("modalAvatar").classList.add("show");
}
function compressImage(file, callback){
  const reader=new FileReader();
  reader.onload=e=>{
    const img=new Image();
    img.onload=()=>{
      const max=512; // tamaño máximo
      let w=img.width, h=img.height;
      if(w>max || h>max){
        const ratio=Math.min(max/w, max/h);
        w=Math.round(w*ratio); h=Math.round(h*ratio);
      }
      const canvas=document.createElement("canvas");
      canvas.width=w; canvas.height=h;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(img,0,0,w,h);
      // JPEG 0.75 reduce mucho peso, mantiene calidad
      const dataUrl=canvas.toDataURL("image/jpeg", 0.75);
      callback(dataUrl);
    };
    img.onerror=()=> callback(e.target.result); // fallback sin comprimir
    img.src=e.target.result;
  };
  reader.readAsDataURL(file);
}
function saveAvatar(){
  const fileInput=document.getElementById("avatarFile");
  const err=document.getElementById("avatarError");
  const finish=(pic)=>{
    try{
      let users=getUsers();
      const idx=users.findIndex(u=>u.username===currentRRPP.username);
      if(idx!==-1){
        users[idx].profilePic=pic;
        saveUsers(users);
        currentRRPP.profilePic=pic;
        setSession(currentRRPP);
        touchLastModified(currentRRPP.username);
      }
      closeModal("modalAvatar");
      document.getElementById("rrppAvatar").innerHTML=avatarHTML(currentRRPP,42);
      showToast("Foto actualizada");
    }catch{
      err.textContent="No se pudo guardar: almacenamiento lleno. Prueba con otra imagen más pequeña.";
      err.classList.add("show"); err.style.display="block";
    }
  };
  if(fileInput.files && fileInput.files[0]){
    const file=fileInput.files[0];
    if(!file.type.startsWith("image/")){ err.textContent="Solo imágenes"; err.classList.add("show"); err.style.display="block"; return; }
    // muestra cargando
    err.textContent="Procesando imagen..."; err.classList.add("show"); err.style.display="block"; err.style.color="var(--cyan)"; err.style.borderColor="rgba(0,240,255,0.3)"; err.style.background="rgba(0,240,255,0.08)";
    compressImage(file, (compressed)=>{
      err.style.color=""; err.style.borderColor=""; err.style.background="";
      err.textContent=""; err.classList.remove("show"); err.style.display="none";
      finish(compressed);
    });
  } else {
    err.textContent="Selecciona un archivo de imagen"; err.classList.add("show"); err.style.display="block";
  }
}
function closeModal(id){ document.getElementById(id).classList.remove("show"); }
