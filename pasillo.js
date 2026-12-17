/* El pasillo de la portada: un escenario propio dibujado en vivo (no es el juego). */
(function () {
  "use strict";

  var canvas = document.getElementById("pasillo");
  var portada = document.getElementById("portada");
  if (!canvas || !portada) return;

  var quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Con las animaciones apagadas en el equipo, el pasillo queda quieto salvo que la persona lo encienda
  var boton = document.getElementById("animar"), permitido = false;
  try { permitido = localStorage.getItem("animar") === "si"; } catch (e) { /* sin memoria */ }
  function calma() { return quieto.matches && !permitido; }
  var gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return; // sin 3D queda la imagen fija de fondo y el título normal

  var N = 32; // plano de 32 x 32 celdas de 1,2 m, se repite

  var VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }";

  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes; uniform vec3 uCam; uniform vec2 uGiro; uniform float uFoco, uHorizonte, uT, uAncho, uGrano;",
    "uniform sampler2D uMapa, uTitulo, uMonstruo; uniform vec3 uMon; uniform float uLuz;",
    "const float C=1.2, N=32., H=2.7;",
    "const vec2 LP=vec2(3.6,3.6); const vec2 LO=vec2(0.,-1.5); const vec2 LM=vec2(.6,.3);",

    "float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }",
    "float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);",
    "  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }",
    "float nubes(vec2 p){ return ruido(p)*.5+ruido(p*2.1+7.)*.3+ruido(p*4.3+3.)*.2; }",
    "bool muro(vec2 c){ return texture2D(uMapa,(c+.5)/N).r>.5; }",

    // Intensidad de cada lámpara: algunas apagadas, una que cambia suave
    "float lampara(vec2 k){",
    "  vec2 c=floor((k*LP+LO)/C); if(muro(c)) return 0.;",
    "  if(k.x==0.&&k.y>=-1.&&k.y<=0.) return 1.;",
    "  float r=h1(mod(k,32.)+11.3);",
    "  if(k.x==1.&&k.y==1.) return .62+.2*sin(uT*2.1)*sin(uT*1.3+1.);",
    "  if(r<.24) return .03; return .75+.3*r; }",

    // ¿Llega la luz? Recorre el plano de a a b
    "float libre(vec2 a, vec2 b){",
    "  vec2 d=b-a; float L=length(d); d/=L; d+=vec2(1e-5);",
    "  vec2 c=floor(a/C), s=sign(d), dd=abs(C/d), t=((c+max(s,0.))*C-a)/d;",
    "  for(int i=0;i<9;i++){ float m; if(t.x<t.y){ m=t.x; t.x+=dd.x; c.x+=s.x; } else { m=t.y; t.y+=dd.y; c.y+=s.y; }",
    "    if(m>=L) return 1.; if(muro(c)) return 0.; } return 1.; }",

    "vec3 luz(vec3 p, vec3 n, vec2 pix){",
    "  vec3 sum=vec3(0.); vec2 k0=floor((p.xz-LO)/LP+.5); float a=h1(pix+fract(uT*uGrano)*61.7);",
    "  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){",
    "    vec2 k=k0+vec2(float(i),float(j)); float e=lampara(k); if(e<=0.) continue;",
    "    a=fract(a+.618034); float b=fract(a*7.13+.37);",
    "    vec2 q=k*LP+LO+(vec2(a,b)*2.-1.)*LM;",
    "    vec3 d=vec3(q.x,H-.01,q.y)-p; float lh=length(d.xz); float w=1.-smoothstep(3.4,5.4,lh); if(w<=0.) continue;",
    "    vec2 q2=k*LP+LO-(vec2(a,b)*2.-1.)*LM; float v=.5*(libre(p.xz+n.xz*.004,q)+libre(p.xz+n.xz*.004,q2)); d=.5*(d+vec3(q2.x,H-.01,q2.y)-p); float d2=dot(d,d); vec3 l=d/sqrt(d2);",
    "    float dir=max(dot(n,l),0.)*max(l.y,0.)/(d2+.25);",
    "    float reb=.085/(1.+d2*.22);",
    "    sum+=e*w*(v*dir*2.5*vec3(1.,.95,.76)+(v*.8+.2)*reb*vec3(1.,.86,.5)); }",
    "  return sum+vec3(.012,.0105,.005); }",

    "vec3 papel(float u, float y, float far){",
    "  vec3 base=vec3(.68,.50,.155);",
    "  float f=1.-smoothstep(5.,13.,far);",
    "  float col=u/.16; float id=floor(col); float x=fract(col)-.5;",
    "  float raya=smoothstep(.44,.40,abs(x));",
    "  float yy=y/.13+mod(id,2.)*.5; float ch=fract(yy)-.5+abs(x)*.75-.14;",
    "  float flecha=smoothstep(.10,.05,abs(ch))*smoothstep(.30,.26,abs(x));",
    "  base*=mix(1.,.88+.12*raya,f); base*=1.-.17*flecha*f;",
    "  float m=nubes(vec2(u*.9,y*.55)); base*=mix(.80,1.1,m);",
    "  float hum=smoothstep(.55,.85,nubes(vec2(u*1.6+9.,3.))+(.35-y*.33)); base=mix(base,base*vec3(.62,.55,.42),hum*.55);",
    "  float junta=smoothstep(.006,.0,abs(fract(u/1.04)-.5)*1.04)*f; base*=1.-.22*junta;",
    "  return base; }",

    "void main(){",
    "  vec2 px=gl_FragCoord.xy; vec2 s=vec2(px.x-.5*uRes.x, px.y-uHorizonte*uRes.y)/uRes.y;",
    "  vec3 rd=normalize(vec3(s,uFoco)); vec3 ro=uCam;",
    "  float cp=cos(uGiro.y),sp=sin(uGiro.y); rd.yz=vec2(cp*rd.y+sp*rd.z,-sp*rd.y+cp*rd.z);",
    "  float cy=cos(uGiro.x),sy=sin(uGiro.x); rd.xz=vec2(cy*rd.x+sy*rd.z,-sy*rd.x+cy*rd.z);",
    "  rd+=vec3(1e-5);",
    "  float tp=rd.y>0.?(H-ro.y)/rd.y:-ro.y/rd.y;",
    "  vec2 c=floor(ro.xz/C),sg=sign(rd.xz),dd=abs(C/rd.xz),t=((c+max(sg,0.))*C-ro.xz)/rd.xz;",
    "  float tm=1e3; vec3 n=vec3(0.);",
    "  for(int i=0;i<44;i++){ float m; vec3 nn; if(t.x<t.y){ m=t.x;t.x+=dd.x;c.x+=sg.x;nn=vec3(-sg.x,0.,0.);} else {m=t.y;t.y+=dd.y;c.y+=sg.y;nn=vec3(0.,0.,-sg.y);}",
    "    if(m>tp) break; if(muro(c)){ tm=m;n=nn;break; } }",
    "  vec3 col; float d=min(tm,tp); vec3 p=ro+rd*d;",
    "  if(tm<tp){",
    "    float u=abs(n.x)>.5?p.z+3.7:p.x; vec3 alb=papel(u,p.y,d);",
    "    float ao=smoothstep(0.,.55,p.y)*.35+.65; ao*=smoothstep(0.,.4,H-p.y)*.3+.7;",
    "    if(p.y<.11){ alb=vec3(.50,.40,.17)*(p.y>.095?1.35:1.); ao*=smoothstep(0.,.03,p.y)*.6+.4; }",
    "    if(n.z<-.5&&abs(p.z)<.02){ vec2 q=vec2(p.x/uAncho+.5,(p.y-1.62)/(uAncho*.25)+.5);",
    "      if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ float a=texture2D(uTitulo,q).r; a*=.93+.07*ruido(p.xy*40.); alb=mix(alb,vec3(.030,.021,.008),a); } }",
    "    col=alb*luz(p,n,px)*ao;",
    "  } else if(rd.y<0.){",
    "    float f=1.-smoothstep(2.,9.,d); float g=mix(.5,h1(floor(p.xz*190.)),f*.75); float g2=ruido(p.xz*34.);",
    "    vec3 alb=vec3(.150,.098,.034)*(.55+.6*g+.3*g2); alb*=mix(.62,1.12,nubes(p.xz*.55));",
    "    col=alb*luz(p,vec3(0.,1.,0.),px);",
    "  } else {",
    "    vec2 g=p.xz/.6; vec2 gg=abs(fract(g)-.5); float f=1.-smoothstep(4.,16.,d);",
    "    float ln=smoothstep(.478,.488,max(gg.x,gg.y)); vec2 id=floor(g);",
    "    vec3 alb=vec3(.60,.54,.35)*(.86+.2*h1(mod(id,64.))); alb*=1.-.22*f*step(.80,ruido(p.xz*70.));",
    "    alb*=mix(1.,.72,smoothstep(.6,.8,nubes(p.xz*.8+4.))); alb=mix(alb,vec3(.66,.62,.48),ln*f);",
    "    col=alb*luz(p-vec3(0.,.02,0.),vec3(0.,-1.,0.),px)*1.35;",
    "    vec2 k=floor((p.xz-LO)/LP+.5); vec2 r=abs(p.xz-(k*LP+LO)); float e=lampara(k);",
    "    if(r.x<LM.x&&r.y<LM.y&&e>0.){ float b=smoothstep(0.,.035,min(LM.x-r.x,LM.y-r.y));",
    "      float tubo=.82+.18*cos(r.y/LM.y*9.4); col=mix(vec3(.10,.09,.06),vec3(1.5,1.42,1.12)*e*tubo+vec3(.05),b); }",
    "  }",
    // El monstruo es una figura plana de 1,2 x 2,7 m que mira a la cámara
    "  if(uMon.y>.5){ if(rd.y<0.&&d==tp){ vec2 e=(p.xz-vec2(uMon.x,uMon.z))/vec2(.55,.35); col*=1.-.65*exp(-dot(e,e)); }",
    "    float tz=(uMon.z-ro.z)/rd.z; vec3 q=ro+rd*tz; vec2 w=vec2((q.x-uMon.x)/1.2+.5,q.y/2.7);",
    "    if(tz>0.&&tz<d&&w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.){ vec4 b=texture2D(uMonstruo,w);",
    "      vec3 lm=b.rgb*b.rgb*(luz(q,vec3(0.,0.,-1.),px)*.75+luz(q,vec3(0.,1.,0.),px)*.2); col=mix(col,lm,b.a); d=mix(d,tz,b.a); } }",
    "  col*=uLuz;",
    "  col=mix(col,vec3(.030,.025,.010)*uLuz,1.-exp(-d*d*.0045));",
    "  vec2 vv=px/uRes-.5; col*=1.-.55*dot(vv,vv);",
    "  col*=2.5; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14); col=pow(clamp(col,0.,1.),vec3(1./2.2));",
    "  col+=(h1(px+fract(uT*uGrano)*37.)-.5)*.035;",
    "  gl_FragColor=vec4(col,1.); }"
  ].join("\n");

  function sombreador(tipo, fuente) {
    var s = gl.createShader(tipo);
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }
  var v = sombreador(gl.VERTEX_SHADER, VERT), f = sombreador(gl.FRAGMENT_SHADER, FRAG);
  if (!v || !f) return;
  var prog = gl.createProgram();
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return; }
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ["uRes", "uCam", "uGiro", "uFoco", "uHorizonte", "uT", "uAncho", "uGrano", "uMapa", "uTitulo", "uMonstruo", "uMon", "uLuz"].forEach(function (n) {
    U[n] = gl.getUniformLocation(prog, n);
  });

  /* El plano: x y z van de -16 a 15. La cámara mira hacia +z. */
  function hacerPlano() {
    var m = new Uint8Array(N * N);
    var semilla = 77;
    function azar() { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; }
    function celda(x, z) { return ((z % N + N) % N) * N + ((x % N + N) % N); }
    function caja(x0, x1, z0, z1, val) {
      for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) m[celda(x, z)] = val;
    }
    // Laberinto suelto de tabiques
    for (var z = -16; z < 16; z += 3) {
      for (var x = -16; x < 16; x += 3) {
        if (azar() < 0.8) m[celda(x, z)] = 255;
        var largo = 1 + Math.floor(azar() * 3), d = azar() < 0.5;
        if (azar() < 0.62) for (var k = 0; k < largo; k++) m[celda(x + (d ? k : 0), z + (d ? 0 : k))] = 255;
      }
    }
    caja(-4, 3, -8, -1, 0);    // sala de entrada
    caja(-5, -5, -8, -3, 255); // paredes de la sala
    caja(4, 4, -8, -3, 255);
    caja(-8, 7, 0, 7, 0);      // zona detrás de la pared
    caja(-2, 1, 0, 0, 255);    // pared del título
    caja(-5, -5, 0, 2, 255);   // costado izquierdo
    caja(4, 4, 0, 1, 255);     // costado derecho
    caja(-1, 0, 3, 3, 255);
    caja(-3, -3, 5, 6, 255);
    caja(2, 2, 4, 4, 255);
    caja(3, 5, 7, 7, 255);
    caja(-6, -5, 8, 8, 255);
    return m;
  }
  function textura(unidad) {
    gl.activeTexture(gl.TEXTURE0 + unidad);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  }
  textura(0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, N, N, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, hacerPlano());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  textura(1);
  gl.uniform1i(U.uMapa, 0);
  gl.uniform1i(U.uTitulo, 1);
  textura(2);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.uniform1i(U.uMonstruo, 2);

  function pintarTitulo() {
    var c = document.createElement("canvas");
    c.width = 2048;
    c.height = 512;
    var g = c.getContext("2d");
    g.fillStyle = "#000";
    g.fillRect(0, 0, 2048, 512);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    if ("letterSpacing" in g) g.letterSpacing = "-12px";
    var t = 400;
    g.font = "900 " + t + "px Overpass, sans-serif";
    t = Math.floor(t * 1960 / g.measureText("Backrooms").width);
    g.font = "900 " + t + "px Overpass, sans-serif";
    g.fillText("Backrooms", 1024, 256 + t * 0.36);
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /* El susto: corte de luz, aparece el monstruo, otro corte y ya no está.
     Son solo dos parpadeos por vez, y nunca ocurre si la persona pidió menos movimiento. */
  var CORTE = 0.085, PRESENTE = 0.75;
  var monstruoListo = false, susto = null, proximo = 0;
  var fijo = (/[?&]susto=(corte|monstruo)/.exec(location.search) || [])[1]; // para revisar cada momento
  (function () {
    var img = new Image();
    img.onload = function () {
      try {
        gl.activeTexture(gl.TEXTURE2);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        monstruoListo = true;
      } catch (e) { /* abierta como archivo suelto: la página sigue sin susto */ }
    };
    img.src = "imagenes/monstruo.png";
  })();
  function cortar() {
    window.dispatchEvent(new CustomEvent("corte-de-luz", { detail: CORTE }));
  }
  // Devuelve cuánta luz hay y si el monstruo está
  function momento(t) {
    if (!monstruoListo || calma()) return [1, 0];
    if (fijo) return fijo === "corte" ? [0.015, 0] : [1, 1];
    if (!proximo) proximo = t + 5 + Math.random() * 4;
    if (!susto && t >= proximo) {
      if (window.scrollY > alto * 0.4) { proximo = t + 4; return [1, 0]; }
      susto = { t: t, lado: Math.random() < 0.5 ? -1 : 1, segundo: false };
      cortar();
    }
    if (!susto) return [1, 0];
    var dt = t - susto.t;
    if (dt < CORTE) return [0.015, 0];
    if (dt < CORTE + PRESENTE) return [0.88, 1];
    if (!susto.segundo) { susto.segundo = true; susto.fin = t; cortar(); }
    if (t - susto.fin < CORTE) return [0.015, 0];
    susto = null;
    proximo = t + 12 + Math.random() * 14;
    return [1, 0];
  }

  var escala = 0.6, ancho = 0, alto = 0;
  function medir() {
    var r = canvas.getBoundingClientRect();
    ancho = Math.max(1, Math.round(r.width));
    alto = Math.max(1, Math.round(r.height));
    canvas.width = Math.max(1, Math.round(ancho * escala));
    canvas.height = Math.max(1, Math.round(alto * escala));
  }

  var giroMeta = 0, giro = 0, inclMeta = 0, incl = 0, lado = 0, avance = 0;

  function dibujar(t) {
    var asp = ancho / alto;
    var vertical = Math.max(0, Math.min(1, (1.25 - asp) / 0.75)); // 0 apaisado, 1 celular
    var foco = 1.02 - 0.12 * vertical;
    var anchoTitulo = 4.35;
    // Distancia para que el título entre siempre en pantalla
    var dist = Math.max(4.3, (anchoTitulo * 0.5 + 0.22) * 2 * foco / asp);
    dist = Math.min(dist, 8.6);
    var cabe = dist * asp / foco - 0.36;
    var scroll = Math.max(0, Math.min(1, window.scrollY / alto));
    avance += (scroll - avance) * 0.15;
    var m = calma() ? 0 : 1;
    if (!m) avance = 0;
    var x = Math.sin(t * 0.31) * 0.05 * m, y = 1.55 + Math.sin(t * 0.53) * 0.018 * m;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform3f(U.uCam, x, y, -dist + avance * 1.1);
    gl.uniform2f(U.uGiro, giro + Math.sin(t * 0.23) * 0.008 * m, incl - avance * 0.28);
    gl.uniform1f(U.uFoco, foco);
    gl.uniform1f(U.uHorizonte, 0.60 + 0.03 * vertical);
    gl.uniform1f(U.uT, m ? t : 2);
    gl.uniform1f(U.uGrano, m);
    gl.uniform1f(U.uAncho, Math.min(anchoTitulo, cabe));
    var mo = momento(t), ladoM = susto ? susto.lado : 1;
    // En pantallas anchas se asoma por una salida; en el celular, delante de la pared
    var medio = (dist + 0.6) * asp / (2 * foco), mx = 3.15, mz = 0.6;
    if (medio < 3.1) { mz = -1.1; mx = (dist - 1.1) * asp / (2 * foco) * 0.55; }
    gl.uniform3f(U.uMon, mx * ladoM, mo[1], mz);
    gl.uniform1f(U.uLuz, mo[0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  var visible = true, ultimo = 0, medidas = [], listo = false, pidiendo = false, bajo = false;

  // Sube o baja la nitidez según lo que aguante el equipo
  function ajustar(dt) {
    if (dt > 1500) return;
    medidas.push(dt);
    if (medidas.length < 20) return;
    medidas.sort(function (a, b) { return a - b; });
    var medio = medidas[10], antes = escala;
    var tope = Math.min(window.devicePixelRatio || 1, 1.25);
    medidas = [];
    if (medio > 55) escala = Math.max(0.25, escala * 0.75);
    else if (medio < 38 && escala < tope && !bajo) escala = Math.min(tope, escala * 1.3);
    if (escala < antes) bajo = true;
    if (escala !== antes) medir();
  }

  function cuadro(ahora) {
    if (!visible || document.hidden || calma()) { pidiendo = false; return; }
    requestAnimationFrame(cuadro);
    var dt = ahora - ultimo;
    if (dt < 30) return; // unos 30 cuadros por segundo, como una cámara casera
    ultimo = ahora;
    giro += (giroMeta + lado - giro) * 0.07;
    incl += (inclMeta - incl) * 0.07;
    dibujar(ahora / 1000);
    ajustar(dt);
  }

  function pintarBoton() {
    boton.hidden = !quieto.matches;
    boton.textContent = permitido ? "Parar animación" : "Ver animación";
  }
  boton.addEventListener("click", function () {
    permitido = !permitido;
    try { localStorage.setItem("animar", permitido ? "si" : "no"); } catch (e) { /* sin memoria */ }
    susto = null;
    proximo = 0;
    pintarBoton();
    arrancar();
  });

  function arrancar() {
    if (calma()) { escala = 1; medir(); dibujar(2); return; }
    if (!pidiendo && visible) { pidiendo = true; requestAnimationFrame(cuadro); }
  }

  function empezar() {
    pintarTitulo();
    medir();
    dibujar(2);
    if (gl.getError() !== gl.NO_ERROR) return;
    listo = true;
    document.documentElement.classList.add("con-pasillo");
    pintarBoton();
    arrancar();
  }
  var tiempo = new Promise(function (r) { setTimeout(r, 2500); });
  var espera = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load("900 100px Overpass", "Backrooms"), tiempo])
    : Promise.resolve();
  espera.then(empezar, empezar);

  window.addEventListener("resize", function () {
    if (!listo) return;
    medir();
    if (calma()) dibujar(2);
  });
  document.addEventListener("visibilitychange", function () { if (listo) arrancar(); });
  if (quieto.addEventListener) quieto.addEventListener("change", function () { if (listo) { pintarBoton(); arrancar(); } });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) {
      visible = e[e.length - 1].isIntersecting;
      if (listo && visible) arrancar();
    }).observe(portada);
  }
  canvas.addEventListener("webglcontextlost", function () {
    document.documentElement.classList.remove("con-pasillo");
    visible = false;
  });

  portada.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    giroMeta = (e.clientX / ancho - 0.5) * 0.10;
    inclMeta = -(e.clientY / alto - 0.5) * 0.04;
  });
  portada.addEventListener("pointerleave", function () { giroMeta = 0; inclMeta = 0; });

  // Al acercarse a un link, la mirada se va hacia su salida
  [["link-celular", -0.15], ["link-computador", 0.15]].forEach(function (par) {
    var a = document.getElementById(par[0]);
    if (!a) return;
    ["pointerenter", "focus"].forEach(function (ev) { a.addEventListener(ev, function () { lado = par[1]; }); });
    ["pointerleave", "blur"].forEach(function (ev) { a.addEventListener(ev, function () { lado = 0; }); });
  });
})();
