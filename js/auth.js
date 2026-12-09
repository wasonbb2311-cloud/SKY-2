// auth.js — Autenticación y sesión
function getSession(){
  let raw=localStorage.getItem("disco_session");
  if(!raw){
    try{ raw=sessionStorage.getItem("disco_session"); }catch{}
  }
  if(!raw) return null;
  try{
    const stored=JSON.parse(raw);
    if(!stored || typeof stored.username!=="string" || !["admin","rrpp"].includes(stored.role)){
      clearSession();
      return null;
    }
    const session={username:stored.username,role:stored.role};
    if(raw!==JSON.stringify(session)) setSession(session);
    return session;
  }catch{
    clearSession();
    return null;
  }
}
function setSession(user){
  localStorage.setItem("disco_session", JSON.stringify({username:user.username,role:user.role}));
  sessionStorage.removeItem("disco_session");
}
function clearSession(){
  localStorage.removeItem("disco_session");
  sessionStorage.removeItem("disco_session");
}
function logout(){
  clearSession();
  location.href = "index.html";
}
function requireRole(role){
  const s=getSession();
  if(!s){ location.href="login.html?role="+role; return null; }
  if(s.role!==role){
    // Si es admin intentando entrar a rrpp o viceversa, redirigir a su panel
    if(s.role==="admin") location.href="admin.html";
    else location.href="rrpp.html";
    return null;
  }
  return s;
}
function handleLoginSubmit(e){
  e.preventDefault();
  const userEl=document.getElementById("loginUser");
  const passEl=document.getElementById("loginPass");
  const errEl=document.getElementById("loginError");
  const errText=document.getElementById("loginErrorText");
  const u=userEl.value.trim();
  const p=passEl.value;
  const params=new URLSearchParams(location.search);
  const expectedRole=params.get("role") || sessionStorage.getItem("login_role"); // admin | rrpp

  const users=getUsers()||[];
  let found = users.find(x=> x.username===u && x.password===p)
           || users.find(x=> x.username.toLowerCase()===u.toLowerCase() && x.password===p);

  if(!found){
    errText.textContent="Usuario o contraseña incorrectos";
    errEl.classList.add("show"); return;
  }
  // Si el rol no coincide, igual dejar entrar y redirigir a su panel (evita confusión en móvil si el badge quedó cacheado)
  // if(expectedRole && found.role!==expectedRole){
  //   errText.textContent=`Este usuario es ${found.role.toUpperCase()}, usa el botón correcto`;
  //   errEl.classList.add("show"); return;
  // }
  setSession(found);
  errEl.classList.remove("show");
  if(found.role==="admin") location.href="admin.html";
  else location.href="rrpp.html";
}
function initLoginPage(){
  const params=new URLSearchParams(location.search);
  let role=params.get("role") || sessionStorage.getItem("login_role") || "rrpp";
  // limpia el guardado después de leer para no dejarlo pegado
  try{ sessionStorage.removeItem("login_role"); }catch(e){}
  const badge=document.getElementById("loginBadgeText");
  const title=document.getElementById("loginTitle");
  const sub=document.getElementById("loginSub");
  const icon=document.getElementById("loginIcon");
  const iconWrap=document.getElementById("loginIconWrap");
  if(badge){
    if(role==="admin"){
      badge.textContent="Administrador"; title.textContent="Acceso Admin"; sub.textContent="Panel de control de listas";
      if(icon){ icon.className="fa-solid fa-crown"; icon.style.fontSize="26px"; }
      if(iconWrap) iconWrap.style.borderColor="rgba(191,0,255,0.22)";
    } else {
      badge.textContent="RRPP"; title.textContent="Acceso RRPP"; sub.textContent="Tu chat de invitados";
      if(icon){ icon.className="fa-solid fa-users"; icon.style.fontSize="28px"; }
      if(iconWrap) iconWrap.style.borderColor="rgba(191,0,255,0.22)";
    }
  }
  // si ya hay sesión y coincide con el rol pedido, redirigir; si no, dejar elegir
  const s=getSession();
  if(s && s.role===role){
    if(s.role==="admin") location.href="admin.html";
    else location.href="rrpp.html";
  }
  ["loginUser","loginPass"].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.addEventListener("input",()=>document.getElementById("loginError").classList.remove("show"));
  });
  // Enter: usuario -> contraseña, contraseña -> ingresar solo si ambos llenos
  const userInput=document.getElementById("loginUser");
  const passInput=document.getElementById("loginPass");
  const form=document.getElementById("loginForm");
  if(userInput && passInput && form){
    userInput.addEventListener("keydown", (e)=>{
      if(e.key==="Enter"){
        e.preventDefault();
        if(userInput.value.trim()===""){
          userInput.focus();
        } else {
          passInput.focus();
        }
      }
    });
    passInput.addEventListener("keydown", (e)=>{
      if(e.key==="Enter"){
        e.preventDefault();
        const u=userInput.value.trim();
        const p=passInput.value.trim();
        if(u && p){
          // dispara submit real
          if(form.requestSubmit) form.requestSubmit();
          else handleLoginSubmit(e);
        } else if(!u){
          userInput.focus();
        }
      }
    });
  }
}
