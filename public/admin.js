const loginBox = document.getElementById("loginBox");
const dashboard = document.getElementById("dashboard");
const loginStatus = document.getElementById("loginStatus");
let socket = null;
const peers = new Map();

async function checkSession() {
  const r = await fetch("/api/me");
  const data = await r.json();
  if (data.admin) showDashboard();
}
function showDashboard() {
  loginBox.hidden = true; dashboard.hidden = false; connectSocket();
}
document.getElementById("login").addEventListener("click", async () => {
  loginStatus.textContent = "Verificando…";
  const r = await fetch("/api/login", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:document.getElementById("password").value})});
  const data = await r.json();
  if (!r.ok) { loginStatus.textContent = data.error || "Não foi possível entrar."; return; }
  showDashboard();
});
document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", {method:"POST"});
  if (socket) socket.disconnect();
  dashboard.hidden = true; loginBox.hidden = false;
});
async function connectSocket() {
  const tokenResponse = await fetch("/api/socket-token");
  const tokenData = await tokenResponse.json();
  socket = io({auth:{adminToken: tokenData.token}});
  socket.emit("admin:hello");
  socket.on("visitors:update", renderVisitors);
  socket.on("visitor:left", id => {
    const pc = peers.get(id); if (pc) pc.close(); peers.delete(id);
  });
  socket.on("rtc:offer", async ({from, offer}) => {
    const pc = new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
    peers.set(from, pc);
    pc.ontrack = e => {
      const video = document.querySelector(`[data-screen="${from}"]`);
      if (video) { video.srcObject = e.streams[0]; video.hidden = false; }
    };
    pc.onicecandidate = e => { if (e.candidate) socket.emit("rtc:ice", {to:from,candidate:e.candidate}); };
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
    socket.emit("rtc:answer", {to:from,answer});
  });
  socket.on("rtc:ice", async ({from,candidate}) => {
    const pc = peers.get(from); if (pc && candidate) { try { await pc.addIceCandidate(candidate); } catch (_) {} }
  });
}
function renderVisitors(list) {
  const root = document.getElementById("visitors");
  if (!list.length) { root.innerHTML = '<p class="muted">Nenhum visitante conectado no momento.</p>'; return; }
  root.replaceChildren();
  list.forEach(v => {
    const card = document.createElement("article"); card.className = "visitor";
    const title = document.createElement("h3"); title.textContent = v.label;
    const time = document.createElement("p"); time.className="small"; time.textContent = "Conectado: " + new Date(v.connectedAt).toLocaleString();
    const loc = document.createElement("p"); loc.className="small";
    if (v.location) {
      const a = document.createElement("a");
      a.href = `https://www.openstreetmap.org/?mlat=${v.location.latitude}&mlon=${v.location.longitude}#map=16/${v.location.latitude}/${v.location.longitude}`;
      a.target="_blank"; a.rel="noopener noreferrer"; a.textContent="Ver localização compartilhada no mapa";
      loc.append(a);
    } else loc.textContent = "Localização não compartilhada.";
    const status = document.createElement("p"); status.className="small"; status.textContent = v.sharingScreen ? "Tela: compartilhamento ativo" : "Tela: não compartilhada";
    const video = document.createElement("video"); video.className="screen"; video.autoplay=true; video.playsInline=true; video.hidden=true; video.dataset.screen=v.id;
    card.append(title,time,loc,status,video); root.append(card);
  });
}
checkSession();
