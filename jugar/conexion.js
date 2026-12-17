/*
  Partidas sin servidor propio: solo, o con amigos por internet.

  El juego original habla con un servidor de red local. Aquí ese trabajo lo hace el
  navegador de quien crea la sala, con las mismas reglas (clase Sala). Los amigos se
  conectan directo a él con un código de 5 letras. PeerJS solo presenta a los jugadores.
*/
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var COLORES = ["#e0473a", "#3a8ee0", "#4fc45a", "#e0c33a", "#b04fe0", "#e08a3a", "#3ae0d0", "#e03aa0"];
  var LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  var PREFIJO = "backrooms-sala-";
  var MAXIMO = 8;

  /* ---------- Las reglas del servidor del juego ---------- */
  function Sala() {
    this.jugadores = new Map();
    this.sig = 1;
    this.semilla = 1 + Math.floor(Math.random() * 2e9);
    this.tomados = new Set(); // cosas ya recogidas por alguien
  }
  Sala.prototype.entrar = function (entregar) {
    var id = this.sig++;
    this.jugadores.set(id, { entregar: entregar, nombre: "Jugador " + id, color: COLORES[(id - 1) % COLORES.length], listo: false, oculto: false });
    return id;
  };
  // Mueve a los monstruos el más antiguo con la pantalla prendida; mejor un PC que un teléfono
  Sala.prototype.anfitrion = function () {
    var mejor = null, nota = Infinity;
    this.jugadores.forEach(function (j, id) {
      var n = (j.listo && !j.oculto ? 0 : 2e9) + (j.movil ? 1e9 : 0) + id;
      if (n < nota) { nota = n; mejor = id; }
    });
    return mejor;
  };
  Sala.prototype.enviar = function (id, m) {
    var j = this.jugadores.get(id);
    if (j) j.entregar(m);
  };
  Sala.prototype.aTodos = function (m, menos) {
    this.jugadores.forEach(function (j, id) { if (id !== menos) j.entregar(m); });
  };
  Sala.prototype.recibir = function (id, m) {
    var yo = this.jugadores.get(id);
    if (!yo || !m || typeof m !== "object") return;
    var antes = this.anfitrion();
    if (m.t === "unir") {
      yo.nombre = String(m.nombre || yo.nombre).slice(0, 16);
      yo.listo = true;
      yo.movil = !!m.movil;
      var otros = [];
      this.jugadores.forEach(function (j, k) { if (k !== id && j.listo) otros.push({ id: k, nombre: j.nombre, color: j.color }); });
      this.enviar(id, { t: "hola", id: id, semilla: this.semilla, anfitrion: this.anfitrion(), color: yo.color, otros: otros, tomados: Array.from(this.tomados) });
      this.aTodos({ t: "entra", id: id, nombre: yo.nombre, color: yo.color }, id);
      if (this.anfitrion() !== antes) this.aTodos({ t: "anfitrion", id: this.anfitrion() });
      return;
    }
    if (m.t === "oculto") {
      yo.oculto = !!m.v;
      if (this.anfitrion() !== antes) this.aTodos({ t: "anfitrion", id: this.anfitrion() });
      return;
    }
    if (m.t === "toma") { // el primero que llega se la queda
      var cosa = String(m.k).slice(0, 40);
      if (this.tomados.has(cosa) || this.tomados.size >= 20000) return;
      this.tomados.add(cosa);
      this.aTodos({ t: "toma", k: cosa, de: id });
      return;
    }
    m.de = id;
    if ("a" in m) this.enviar(m.a, m);
    else if (m.alAnfitrion) this.enviar(this.anfitrion(), m);
    else this.aTodos(m, id);
  };
  Sala.prototype.salir = function (id) {
    if (!this.jugadores.delete(id)) return;
    this.aTodos({ t: "sale", id: id, anfitrion: this.anfitrion() });
  };

  /* ---------- Lo que el juego cree que es su servidor ---------- */
  var sala = null;    // solo o creador
  var enlace = null;  // invitado: conexión con el creador
  var conexion = null;

  function Conexion() {
    var yo = this;
    conexion = yo;
    yo.readyState = 0;
    yo.conocidos = new Set();
    yo.id = 0;
    if (!enlace) {
      if (!sala) sala = new Sala();
      yo.local = sala.entrar(function (m) { yo.llega(JSON.stringify(m)); });
    }
    setTimeout(function () {
      yo.readyState = 1;
      if (yo.onopen) yo.onopen();
    }, 0);
  }
  Conexion.prototype.llega = function (texto) {
    var yo = this;
    setTimeout(function () {
      var m = JSON.parse(texto);
      if (m.t === "hola") { yo.id = m.id; m.otros.forEach(function (o) { yo.conocidos.add(o.id); }); }
      if (m.t === "entra") yo.conocidos.add(m.id);
      if (m.t === "sale") yo.conocidos.delete(m.id);
      if (yo.onmessage) yo.onmessage({ data: texto });
    }, 0);
  };
  Conexion.prototype.send = function (texto) {
    if (enlace) { if (enlace.open) enlace.send(texto); return; }
    if (this.suelto) {
      var m = JSON.parse(texto);
      if (m.a === this.id || m.alAnfitrion || m.t === "toma") { m.de = this.id; this.llega(JSON.stringify(m)); }
      return;
    }
    sala.recibir(this.local, JSON.parse(texto));
  };
  Conexion.prototype.close = function () { this.readyState = 3; };
  // Se fue quien creó la sala: la partida sigue, pero solo
  Conexion.prototype.soltar = function () {
    var yo = this;
    enlace = null;
    yo.suelto = true;
    Array.from(yo.conocidos).forEach(function (id) {
      yo.llega(JSON.stringify({ t: "sale", id: id, anfitrion: yo.id }));
    });
    codigo = "";
    pintarSala();
    aviso("Se cerró la sala. Sigues jugando solo.");
  };
  window.WebSocket = new Proxy(window.WebSocket, {
    construct: function (Real, args) {
      // Solo se reemplaza la conexión del juego; PeerJS usa la verdadera
      return /\/ws$/.test(args[0]) && args[0].indexOf(location.host + "/ws") > 0 ? new Conexion() : new Real(args[0], args[1]);
    }
  });

  /* ---------- Salas por internet ---------- */
  var codigo = "", peer = null, ocupado = false;

  function cargarPeer() {
    if (window.Peer) return Promise.resolve();
    return new Promise(function (si, no) {
      var s = document.createElement("script");
      s.src = "./lib/peerjs.min.js";
      s.onload = si;
      s.onerror = function () { no(new Error("red")); };
      document.head.appendChild(s);
    });
  }
  function abrirPeer(id) {
    return cargarPeer().then(function () {
      return new Promise(function (si, no) {
        var p = id ? new window.Peer(id) : new window.Peer();
        var reloj = setTimeout(function () { p.destroy(); no(new Error("red")); }, 15000);
        p.on("open", function () { clearTimeout(reloj); si(p); });
        p.on("error", function (e) { clearTimeout(reloj); no(e); });
      });
    });
  }
  function nuevoCodigo() {
    var n = new Uint32Array(5), s = "";
    crypto.getRandomValues(n);
    n.forEach(function (x) { s += LETRAS[x % LETRAS.length]; });
    return s;
  }
  function crearSala() {
    var c = nuevoCodigo();
    return abrirPeer(PREFIJO + c).then(function (p) {
      peer = p;
      codigo = c;
      sala = new Sala();
      // El creador ocupa siempre el primer lugar
      p.on("connection", function (con) {
        if (sala.jugadores.size >= MAXIMO) {
          con.on("open", function () { con.send("{\"t\":\"llena\"}"); setTimeout(function () { con.close(); }, 500); });
          return;
        }
        var id = 0;
        con.on("open", function () { id = sala.entrar(function (m) { if (con.open) con.send(JSON.stringify(m)); }); });
        con.on("data", function (texto) {
          var m;
          try { m = JSON.parse(texto); } catch (e) { return; }
          if (id) sala.recibir(id, m);
        });
        con.on("close", function () { if (id) sala.salir(id); });
      });
      // Si se corta con el servicio de salas, se reintenta para que sigan entrando amigos
      p.on("disconnected", function () { setTimeout(function () { if (!p.destroyed) p.reconnect(); }, 3000); });
    });
  }
  function entrarSala(c) {
    return abrirPeer("").then(function (p) {
      peer = p;
      return new Promise(function (si, no) {
        var con = p.connect(PREFIJO + c, { reliable: true });
        var reloj = setTimeout(function () { no(new Error("tiempo")); }, 20000);
        p.on("error", function (e) { clearTimeout(reloj); no(e); });
        con.on("open", function () {
          clearTimeout(reloj);
          enlace = con;
          codigo = c;
          si();
        });
        con.on("data", function (texto) {
          if (texto === "{\"t\":\"llena\"}") { enlace = null; conexion = null; no(new Error("llena")); $("estado").textContent = explicar(new Error("llena")); return; }
          if (conexion) conexion.llega(texto);
        });
        con.on("close", function () { if (conexion && enlace === con) conexion.soltar(); });
      });
    });
  }
  function explicar(e) {
    if (e && e.type === "peer-unavailable") return "No encontré esa sala. Revisa el código o pide uno nuevo.";
    if (e && e.message === "llena") return "Esa sala ya tiene 8 jugadores.";
    if (e && e.message === "tiempo") return "No pude conectar con esa sala. Prueba con otro wifi o con datos.";
    return "No hay conexión con las salas. Revisa tu internet o juega solo.";
  }
  window.addEventListener("pagehide", function () { if (peer) peer.destroy(); });

  /* ---------- Menú ---------- */
  function aviso(texto) {
    var d = document.createElement("div");
    d.textContent = texto;
    $("avisos").appendChild(d);
    setTimeout(function () { d.remove(); }, 7000);
  }
  function pintarSala() {
    $("sala").classList.toggle("oculto", !codigo);
    $("sala-codigo").textContent = codigo;
  }
  function online(preparar) {
    if (ocupado) return;
    ocupado = true;
    $("amigos").classList.add("espera");
    $("estado").textContent = "Conectando...";
    preparar().then(function () {
      $("amigos").classList.add("oculto");
      pintarSala();
      $("jugar").click();
    }, function (e) {
      if (peer) { peer.destroy(); peer = null; }
      sala = null;
      $("estado").textContent = explicar(e);
    }).then(function () {
      ocupado = false;
      $("amigos").classList.remove("espera");
    });
  }
  function entrarConCodigo() {
    var c = $("codigo").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 5) { $("estado").textContent = "El código de la sala tiene 5 letras o números."; $("codigo").focus(); return; }
    online(function () { return entrarSala(c); });
  }
  $("crear-sala").addEventListener("click", function () { online(crearSala); });
  $("entrar-sala").addEventListener("click", entrarConCodigo);
  $("codigo").addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Enter") entrarConCodigo(); });
  $("jugar").addEventListener("click", function () { $("amigos").classList.add("oculto"); });

  var enEstePc = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  $("sala-copiar").addEventListener("click", function () {
    var texto = enEstePc ? codigo : location.origin + location.pathname + "?sala=" + codigo;
    var b = this, listo = function () { b.textContent = "COPIADO"; setTimeout(function () { b.textContent = "COPIAR"; }, 2000); };
    if (navigator.share && !enEstePc && matchMedia("(pointer: coarse)").matches) navigator.share({ title: "Backrooms", text: "Entra a mi sala: " + codigo, url: texto }).catch(function () { });
    else if (navigator.clipboard) navigator.clipboard.writeText(texto).then(listo, function () { });
  });

  var invitado = (new URLSearchParams(location.search).get("sala") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  if (invitado) {
    $("codigo").value = invitado;
    $("estado").textContent = "Te invitaron a la sala " + invitado + ". Pon tu nombre y aprieta ENTRAR.";
  }
  if (location.protocol === "file:") {
    $("estado").textContent = "Para jugar, abre esta página desde Craft Anything o desde internet.";
    $("jugar").classList.add("oculto");
    $("amigos").classList.add("oculto");
  }
})();
