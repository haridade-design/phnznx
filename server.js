const express = require("express");
const session = require("express-session");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!ADMIN_PASSWORD || !SESSION_SECRET) {
  console.error("Configure ADMIN_PASSWORD e SESSION_SECRET no ambiente.");
  process.exit(1);
}

app.use(express.json({ limit: "10kb" }));
app.use(session({
  name: "meusite.sid",
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 2 * 60 * 60 * 1000
  }
}));
app.use(express.static(path.join(__dirname, "public")));

function adminOnly(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: "Não autorizado" });
}

app.post("/api/login", (req, res) => {
  if (req.body.password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Senha incorreta" });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Falha ao iniciar sessão" });
    req.session.isAdmin = true;
    res.json({ ok: true });
  });
});
app.post("/api/logout", adminOnly, (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});
app.get("/api/me", (req, res) => res.json({ admin: !!req.session?.isAdmin }));

// Dados transitórios em memória: são removidos quando o servidor reinicia.
const visitors = new Map();
const admins = new Set();

io.on("connection", socket => {
  socket.on("visitor:join", data => {
    const id = socket.id;
    const visitor = {
      id,
      label: typeof data?.label === "string" ? data.label.slice(0, 40) : "Visitante",
      connectedAt: new Date().toISOString(),
      location: null,
      sharingScreen: false
    };
    visitors.set(id, visitor);
    socket.data.visitorId = id;
    admins.forEach(admin => admin.emit("visitors:update", [...visitors.values()]));
  });

  socket.on("visitor:location", location => {
    const id = socket.data.visitorId;
    if (!id || !visitors.has(id)) return;
    if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) return;
    const v = visitors.get(id);
    v.location = {
      latitude: location.latitude,
      longitude: location.longitude,
      sharedAt: new Date().toISOString()
    };
    admins.forEach(admin => admin.emit("visitors:update", [...visitors.values()]));
  });

  socket.on("visitor:request-admin", () => {
    admins.forEach(admin => socket.emit("admin:ready", admin.id));
  });

  socket.on("visitor:screen-status", active => {
    const id = socket.data.visitorId;
    if (!id || !visitors.has(id)) return;
    visitors.get(id).sharingScreen = !!active;
    admins.forEach(admin => admin.emit("visitors:update", [...visitors.values()]));
  });

  // Sinalização WebRTC: a transmissão só começa após o visitante clicar
  // em compartilhar e aceitar o seletor de tela do próprio navegador.
  socket.on("rtc:offer", ({ to, offer }) => {
    if (socket.data.visitorId && admins.has(to)) io.to(to).emit("rtc:offer", { from: socket.id, offer });
  });
  socket.on("rtc:answer", ({ to, answer }) => {
    if (admins.has(socket.id) && visitors.has(to)) io.to(to).emit("rtc:answer", { from: socket.id, answer });
  });
  socket.on("rtc:ice", ({ to, candidate }) => {
    if (!to || !candidate) return;
    if (visitors.has(to) || admins.has(to)) io.to(to).emit("rtc:ice", { from: socket.id, candidate });
  });

  socket.on("admin:hello", () => {
    // Token temporário obtido por uma sessão autenticada via HTTP.
    if (socket.handshake.auth?.adminToken === process.env.ADMIN_SOCKET_TOKEN &&
        process.env.ADMIN_SOCKET_TOKEN) {
      admins.add(socket.id);
      socket.emit("visitors:update", [...visitors.values()]);
    }
  });

  socket.on("disconnect", () => {
    admins.delete(socket.id);
    const id = socket.data.visitorId;
    if (id) {
      visitors.delete(id);
      admins.forEach(admin => admin.emit("visitors:update", [...visitors.values()]));
      admins.forEach(admin => admin.emit("visitor:left", id));
    }
  });
});

// Endpoint de curta duração para o painel obter autorização do socket.
app.get("/api/socket-token", adminOnly, (req, res) => {
  res.json({ token: process.env.ADMIN_SOCKET_TOKEN || "" });
});

server.listen(PORT, () => console.log(`Meu Site rodando na porta ${PORT}`));
