/* Links por dispositivo, avisos, zumbido y la lámpara apagada. */
(function () {
  "use strict";

  var ENLACES = window.ENLACES || {};

  function esCelular() {
    var prueba = /[?&]equipo=(celular|computador)/.exec(location.search);
    if (prueba) return prueba[1] === "celular";
    var d = navigator.userAgentData;
    if (d && d.mobile) return true;
    if (/Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(navigator.userAgent)) return true;
    // Los iPad nuevos se presentan como Mac
    return /Mac/.test(navigator.platform || "") && navigator.maxTouchPoints > 1;
  }
  var celular = esCelular();
  var mio = celular ? "celular" : "computador";

  function limpio(valor) {
    var s = String(valor || "").trim();
    if (/^www\./i.test(s)) s = "https://" + s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:/i.test(s)) return "";
    return s;
  }
  var links = { celular: limpio(ENLACES.celular), computador: limpio(ENLACES.computador) };

  var aviso = document.getElementById("aviso");
  var titulo = document.getElementById("aviso-titulo");
  var texto = document.getElementById("aviso-texto");
  var accion = document.getElementById("aviso-accion");
  var estado = document.getElementById("aviso-estado");

  function mostrar(t, p, boton, hacer) {
    titulo.textContent = t;
    texto.textContent = p;
    estado.textContent = "";
    accion.hidden = !boton;
    accion.textContent = boton || "";
    accion.onclick = hacer || null;
    if (!aviso.showModal) aviso.setAttribute("open", "");
    else if (!aviso.open) aviso.showModal();
  }
  function cerrar() {
    if (aviso.close) aviso.close();
    else aviso.removeAttribute("open");
  }
  document.getElementById("aviso-cerrar").addEventListener("click", cerrar);
  aviso.addEventListener("click", function (e) { if (e.target === aviso) cerrar(); });

  function compartir() {
    var url = location.href.split("#")[0];
    function aMano() { estado.textContent = "Copia esta dirección: " + url; }
    function copiar() {
      if (!navigator.clipboard) { aMano(); return; }
      navigator.clipboard.writeText(url).then(function () {
        estado.textContent = "Link copiado. Ábrelo en tu computador.";
      }, aMano);
    }
    if (!navigator.share) { copiar(); return; }
    navigator.share({ title: "Backrooms", url: url }).catch(function (e) {
      if (e.name !== "AbortError") copiar();
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-link]"), function (a) {
    var cual = a.getAttribute("data-link");
    var url = links[cual];
    var nota = a.querySelector("[data-nota]");
    if (url) a.href = url;
    if (nota) {
      a.classList.toggle("encendida", cual === mio);
      if (!url) nota.textContent = "El link se activa muy pronto";
      else if (cual === mio) nota.textContent = "Estás en un " + mio + ": es por aquí";
    }
    a.addEventListener("click", function (e) {
      if (cual === "computador" && celular) {
        e.preventDefault();
        mostrar("Este link es para computador",
          "Abre esta página en tu computador para jugar ahí. Puedes mandarte el link ahora.",
          "Mandar el link", compartir);
      } else if (!url) {
        e.preventDefault();
        mostrar("Este link se activa muy pronto", cual === "celular"
          ? "El juego ya está creado. Vuelve pronto para jugarlo en la web desde tu celular."
          : "El juego ya está creado. Vuelve pronto para jugarlo en tu computador.");
      }
    });
  });

  /* El zumbido de los tubos fluorescentes, solo si la persona lo pide */
  var boton = document.getElementById("zumbido");
  var ContextoAudio = window.AudioContext || window.webkitAudioContext;
  var audio = null, volumen = null, prendido = false;
  if (!ContextoAudio) boton.hidden = true;
  boton.addEventListener("click", function () {
    prendido = !prendido;
    if (!audio) {
      audio = new ContextoAudio();
      volumen = audio.createGain();
      volumen.gain.value = 0;
      volumen.connect(audio.destination);
      [[120, 0.5], [240, 0.28], [360, 0.12], [600, 0.05], [1200, 0.018]].forEach(function (n) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = n[0] + Math.random() * 0.6;
        g.gain.value = n[1];
        o.connect(g);
        g.connect(volumen);
        o.start();
      });
    }
    audio.resume();
    volumen.gain.setTargetAtTime(prendido ? 0.07 : 0, audio.currentTime, 0.25);
    boton.textContent = prendido ? "Silenciar las luces" : "Escuchar las luces";
  });
  document.addEventListener("visibilitychange", function () {
    if (!audio) return;
    if (document.hidden) audio.suspend();
    else audio.resume();
  });

  // Cuando se corta la luz, el zumbido también se calla un instante
  window.addEventListener("corte-de-luz", function (e) {
    if (!audio || !prendido) return;
    volumen.gain.cancelScheduledValues(audio.currentTime);
    volumen.gain.setValueAtTime(0, audio.currentTime);
    volumen.gain.setTargetAtTime(0.07, audio.currentTime + e.detail, 0.02);
  });

  /* La lámpara de App Store intenta encender una vez y se queda apagada */
  var lampara = document.getElementById("lampara");
  if ("IntersectionObserver" in window) {
    var ojo = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return;
      lampara.classList.add("intento");
      ojo.disconnect();
    }, { threshold: 0.6 });
    ojo.observe(lampara);
  }
})();
