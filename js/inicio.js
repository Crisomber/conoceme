// =========================================================
// Página de inicio
//
//   1. Filtros y flechas de los videos
//   2. Vista rápida de cada video (tres capturas)
//   3. Avance real en las tarjetas de los cursos
//   4. El personaje en 3D
//   5. El ícono del curso viaja a su página
// Los videos y los cursos se añaden en index.html.
// =========================================================
{
  const raiz = document.documentElement;
  const quieto = () => raiz.hasAttribute("data-quieto");
  document.getElementById("anio").textContent = new Date().getFullYear();

  // ---------------------------------------------------------
  // 1. Filtros y flechas
  // ---------------------------------------------------------
  const carril = document.getElementById("lista-videos");
  const videos = [...carril.children];
  const filtros = document.querySelector(".filtros");
  const cuenta = document.getElementById("videos-cuenta");
  filtros.hidden = false;

  function filtra(tema) {
    for (const v of videos) {
      v.hidden = !!tema && v.dataset.tema !== tema;
      v.classList.add("visto"); // ya no espera a entrar en pantalla
    }
    carril.scrollTo({ left: 0, behavior: "instant" });
    flechas();
  }
  filtros.addEventListener("click", (e) => {
    const boton = e.target.closest("[data-filtro]");
    if (!boton || boton.getAttribute("aria-pressed") === "true") return;
    for (const b of filtros.children) b.setAttribute("aria-pressed", String(b === boton));
    boton.scrollIntoView({ block: "nearest", inline: "center", behavior: quieto() ? "auto" : "smooth" });
    detener();
    const tema = boton.dataset.filtro;
    if (document.startViewTransition && !quieto()) {
      videos.forEach((v) => { v.style.viewTransitionName = "v-" + v.dataset.video; v.style.viewTransitionClass = "video"; });
      const t = document.startViewTransition(() => filtra(tema));
      t.finished.finally(() => videos.forEach((v) => { v.style.viewTransitionName = ""; }));
    } else filtra(tema);
    const n = videos.filter((v) => !tema || v.dataset.tema === tema).length;
    cuenta.textContent = n === 1 ? "1 video" : n + " videos";
  });

  const botones = document.querySelector(".flechas");
  const [antes, luego] = botones.children;
  function flechas() {
    antes.disabled = carril.scrollLeft < 8;
    luego.disabled = carril.scrollLeft > carril.scrollWidth - carril.clientWidth - 8;
  }
  botones.hidden = false;
  botones.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mueve]");
    if (b) carril.scrollBy({ left: Number(b.dataset.mueve) * carril.clientWidth * 0.72, behavior: quieto() ? "auto" : "smooth" });
  });
  carril.addEventListener("scroll", flechas, { passive: true });
  window.addEventListener("resize", flechas);
  flechas();

  // ---------------------------------------------------------
  // 2. Vista rápida: al pasar el cursor (o al dejar un video en el
  //    centro, en el teléfono) corren tres capturas, como historias.
  // ---------------------------------------------------------
  const ahorro = navigator.connection?.saveData;
  const DURA = 1000;
  let corriendo = null;
  let reloj = 0;

  function detener() {
    clearTimeout(reloj);
    if (!corriendo) return;
    corriendo.classList.remove("corriendo");
    corriendo.querySelectorAll(".captura, .video-barras i").forEach((x) => x.classList.remove("va", "lista"));
    corriendo = null;
  }
  function preparar(video) {
    const marco = video.querySelector(".video-marco");
    if (!marco.querySelector(".captura")) {
      const barras = document.createElement("span");
      barras.className = "video-barras";
      for (let i = 1; i <= 3; i++) {
        const img = new Image(360, 640);
        img.className = "captura";
        img.alt = "";
        img.src = `img/videos/${video.dataset.video}-c${i}.webp`;
        marco.append(img);
        barras.append(document.createElement("i"));
      }
      marco.append(barras);
    }
    return marco;
  }
  async function correr(video, vueltas) {
    if (ahorro || quieto()) return;
    const marco = preparar(video);
    if (corriendo === marco) return;
    detener();
    corriendo = marco;
    const capturas = [...marco.querySelectorAll(".captura")];
    const barras = [...marco.querySelectorAll(".video-barras i")];
    try { await Promise.all(capturas.map((c) => c.decode())); } catch { return; }
    if (corriendo !== marco) return;
    marco.classList.add("corriendo");
    marco.style.setProperty("--dura", DURA + "ms");
    let i = 0;
    (function sigue() {
      if (corriendo !== marco) return;
      if (i >= capturas.length * vueltas) return detener();
      const k = i++ % capturas.length;
      capturas.forEach((c, j) => c.classList.toggle("va", j === k));
      barras.forEach((b, j) => { b.classList.toggle("lista", j < k); b.classList.toggle("va", j === k); });
      reloj = setTimeout(sigue, DURA);
    })();
  }

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let espera = 0;
    for (const v of videos) {
      const a = v.querySelector("a");
      a.addEventListener("pointerenter", () => { clearTimeout(espera); espera = setTimeout(() => correr(v, 20), 160); });
      a.addEventListener("pointerleave", () => { clearTimeout(espera); detener(); });
      a.addEventListener("focus", () => { if (a.matches(":focus-visible")) correr(v, 1); });
      a.addEventListener("blur", detener);
    }
  } else if ("IntersectionObserver" in window) {
    // En el teléfono corre una vez el que se queda más a la vista
    const vistos = new Set();
    let pausa = 0;
    function elige() {
      const c = carril.getBoundingClientRect();
      if (c.top < -c.height * 0.45 || c.top > innerHeight * 0.55) return;
      const centro = innerWidth / 2;
      const cerca = videos.filter((v) => !v.hidden)
        .map((v) => { const r = v.getBoundingClientRect(); return [Math.abs((r.left + r.right) / 2 - centro), v]; })
        .sort((x, y) => x[0] - y[0])[0]?.[1];
      if (!cerca || vistos.has(cerca)) return;
      vistos.add(cerca);
      correr(cerca, 1);
    }
    const alMover = () => { clearTimeout(pausa); pausa = setTimeout(elige, 700); };
    carril.addEventListener("scroll", () => { detener(); alMover(); }, { passive: true });
    window.addEventListener("scroll", alMover, { passive: true });
  }

  // ---------------------------------------------------------
  // 3. Avance guardado en este navegador (lo escriben los cursos)
  // ---------------------------------------------------------
  const lee = (clave) => { try { return JSON.parse(localStorage.getItem(clave)) || {}; } catch { return {}; } };
  const tarjetas = document.querySelectorAll("#lista-cursos a");
  function pintaAvance() {
    for (const a of tarjetas) {
      const curso = a.getAttribute("href").replace(".html", "");
      let hechos, total;
      if (curso === "base-de-datos") {
        const d = lee("bd-desde-cero-v1");
        hechos = Object.keys(d.quiz || {}).length + Object.keys(d.ex || {}).length;
        total = 64;
      } else {
        hechos = Object.keys(lee(curso + "-avance").r || {}).length;
        total = 60;
      }
      hechos = Math.min(hechos, total);
      let fila = a.querySelector(".curso-avance");
      if (!hechos) { fila?.remove(); continue; }
      if (!fila) {
        fila = document.createElement("span");
        fila.className = "curso-avance";
        fila.innerHTML = '<span class="avance-riel" aria-hidden="true"><span></span></span><span class="curso-hechos"></span>';
        a.querySelector(".curso-texto").append(fila);
      }
      fila.querySelector(".curso-hechos").textContent = `${hechos} de ${total}`;
      fila.querySelector(".avance-riel > span").style.setProperty("--hecho", hechos / total);
    }
  }
  pintaAvance();
  window.addEventListener("pageshow", pintaAvance); // al volver con «atrás»

  // ---------------------------------------------------------
  // 4. En 3D: un botón lo pone en escena (el video se baja al tocarlo)
  // ---------------------------------------------------------
  document.querySelectorAll("[data-tres-d]").forEach((marco) => {
    const PLAY = '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 2.6v14.8a1 1 0 0 0 1.5.9l12-7.4a1 1 0 0 0 0-1.8l-12-7.4A1 1 0 0 0 5 2.6Z"/></svg>';
    const ALTO = '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="14" height="14" rx="2.5"/></svg>';
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "ver-3d";
    let video;
    function pinta(enEscena) {
      marco.classList.toggle("en-escena", enEscena);
      boton.innerHTML = enEscena ? ALTO : PLAY;
      boton.setAttribute("aria-label", enEscena ? "Detener" : "Ver al personaje en 3D en movimiento");
    }
    pinta(false);
    boton.addEventListener("click", () => {
      if (marco.classList.contains("en-escena")) { video.pause(); return pinta(false); }
      if (!video) {
        video = document.createElement("video");
        video.src = marco.dataset.tresD;
        video.muted = true;
        video.playsInline = true;
        video.tabIndex = -1;
        video.setAttribute("aria-hidden", "true");
        video.addEventListener("ended", () => pinta(false));
        marco.insertBefore(video, boton);
      }
      video.currentTime = 0;
      video.play().then(() => pinta(true), () => pinta(false));
    });
    marco.append(boton);
  });

  // ---------------------------------------------------------
  // 5. Al abrir un curso, su ícono viaja hasta la portada del curso
  // ---------------------------------------------------------
  const iconoDe = (url) => {
    const pagina = new URL(url, location.href).pathname.split("/").pop();
    return pagina && document.querySelector(`#lista-cursos a[href="${pagina}"] .curso-icono img`);
  };
  const viaja = (e, url) => {
    const icono = e.viewTransition && url && iconoDe(url);
    if (!icono) return;
    icono.style.viewTransitionName = "icono-curso";
    e.viewTransition.finished.finally(() => (icono.style.viewTransitionName = ""));
  };
  window.addEventListener("pageswap", (e) => viaja(e, e.activation?.entry?.url));
  window.addEventListener("pagereveal", (e) => viaja(e, window.navigation?.activation?.from?.url));
}
