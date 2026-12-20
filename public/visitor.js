const socket = io();
const locBtn = document.getElementById("location");
const screenBtn = document.getElementById("screen");
const stopBtn = document.getElementById("stop");
const locStatus = document.getElementById("locationStatus");
const screenStatus = document.getElementById("screenStatus");
let stream = null;
let pc = null;
let adminSocketId = null;

socket.emit("visitor:join", {label: "Visitante"});

locBtn.addEventListener("click", () => {
  if (!navigator.geolocation) { locStatus.textContent = "Geolocalização não disponível."; return; }
  locBtn.disabled = true;
  locStatus.textContent = "Aguardando sua permissão…";
  navigator.geolocation.getCurrentPosition(pos => {
    socket.emit("visitor:location", {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude
    });
    locStatus.textContent = "Localização compartilhada com o painel enquanto esta página estiver aberta.";
    locBtn.disabled = false;
  }, err => {
    locStatus.textContent = err.code === 1 ? "Permissão negada. Nada foi compartilhado." : "Não foi possível obter a localização.";
    locBtn.disabled = false;
  }, {enableHighAccuracy:false, timeout:12000});
});

async function createPeer() {
  pc = new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
  pc.onicecandidate = e => {
    if (e.candidate && adminSocketId) socket.emit("rtc:ice", {to:adminSocketId, candidate:e.candidate});
  };
  stream.getTracks().forEach(track => pc.addTrack(track, stream));
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  socket.emit("rtc:offer", {to:adminSocketId, offer});
}
socket.on("rtc:answer", async ({answer}) => {
  if (pc) await pc.setRemoteDescription(answer);
});
socket.on("rtc:ice", async ({candidate}) => {
  if (pc && candidate) { try { await pc.addIceCandidate(candidate); } catch (_) {} }
});
socket.on("admin:ready", async id => {
  adminSocketId = id;
  if (stream && !pc) {
    try { await createPeer(); }
    catch (_) { screenStatus.textContent = "Não foi possível iniciar a transmissão. Tente novamente."; }
  }
});

screenBtn.addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    screenStatus.textContent = "Seu navegador/dispositivo não oferece compartilhamento de tela neste contexto seguro.";
    return;
  }
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
    socket.emit("visitor:screen-status", true);
    screenStatus.textContent = "Compartilhamento iniciado. O navegador mostra um indicador; você pode parar a qualquer momento.";
    screenBtn.hidden = true; stopBtn.hidden = false;
    const track = stream.getVideoTracks()[0];
    track.addEventListener("ended", stopSharing);
    // O servidor encaminha a oferta ao painel administrador conectado.
    socket.emit("visitor:request-admin");
  } catch (e) {
    screenStatus.textContent = "Você cancelou ou não autorizou o compartilhamento.";
  }
});
async function stopSharing() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  if (pc) { pc.close(); pc = null; }
  stream = null; socket.emit("visitor:screen-status", false);
  screenStatus.textContent = "Compartilhamento encerrado.";
  screenBtn.hidden = false; stopBtn.hidden = true;
}
stopBtn.addEventListener("click", stopSharing);
window.addEventListener("beforeunload", () => { if (stream) stream.getTracks().forEach(t=>t.stop()); });
