// =========================================================
// JavaScript global — compartido por todas las páginas
// Cárgalo al final del <body>:
//   <script src="js/global.js"></script>
//
//   1. Header que se oculta al bajar
//   2. Menú del teléfono
//   3. Bloques que entran al aparecer en pantalla
//   4. La personita, que solo se descarga cuando hace falta
//   5. Botón «Pausar animaciones»
// =========================================================
{
  const raiz = document.documentElement;

  // ---------------------------------------------------------
  // 1. Header que se oculta al bajar y reaparece al subir
  //
  // Cualquier elemento con el atributo data-ocultar-al-bajar la usa:
  //   <header class="site-header" data-ocultar-al-bajar>
  // El valor (opcional) son los píxeles mínimos de scroll para reaccionar:
  //   <header class="site-header" data-ocultar-al-bajar="20">
  // Mientras está oculto lleva la clase "is-hidden" (los estilos están en css/global.css).
  // ---------------------------------------------------------
  document.querySelectorAll("[data-ocultar-al-bajar]").forEach((header) => {
    const umbral = Number(header.dataset.ocultarAlBajar) || 6;
    let ultimoY = window.scrollY;

    function actualizar() {
      const y = window.scrollY;
      const dif = y - ultimoY;
      if (Math.abs(dif) < umbral) return;
      const bajando = dif > 0 && y > header.offsetHeight;
      // No ocultarlo mientras el menú está abierto o el teclado está dentro del header
      const ocupado = header.querySelector(".site-menu.abierto") || header.contains(document.activeElement);
      header.classList.toggle("is-hidden", bajando && !ocupado);
      ultimoY = y;
    }

    window.addEventListener("scroll", actualizar, { passive: true });
    header.addEventListener("focusin", () => header.classList.remove("is-hidden"));
  });

  // ---------------------------------------------------------
  // 2. Menú del teléfono
  //   <button class="menu-boton" aria-controls="menu" aria-expanded="false">
  //   <div class="site-menu" id="menu">…</div>
  // ---------------------------------------------------------
  document.querySelectorAll(".menu-boton").forEach((boton) => {
    const menu = document.getElementById(boton.getAttribute("aria-controls"));
    const abierto = () => boton.getAttribute("aria-expanded") === "true";
    function poner(abrir) {
      boton.setAttribute("aria-expanded", String(abrir));
      boton.setAttribute("aria-label", abrir ? "Cerrar menú" : "Abrir menú");
      menu.classList.toggle("abierto", abrir);
    }
    boton.addEventListener("click", () => poner(!abierto()));
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) poner(false); });
    document.addEventListener("click", (e) => {
      if (abierto() && !menu.contains(e.target) && !boton.contains(e.target)) poner(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && abierto()) { poner(false); boton.focus(); }
    });
    // Al salir con el tabulador se cierra, para no tapar lo que sigue
    menu.addEventListener("focusout", (e) => {
      if (abierto() && e.relatedTarget && !menu.contains(e.relatedTarget) && e.relatedTarget !== boton) poner(false);
    });
  });

  // ---------------------------------------------------------
  // 3. Entradas: <div data-entra>, data-entra="salta|asoma|golpe"
  //    Dentro de un [data-cascada] entran uno tras otro.
  // ---------------------------------------------------------
  document.querySelectorAll("[data-cascada]").forEach((grupo) => {
    grupo.querySelectorAll("[data-entra]").forEach((el, i) => el.style.setProperty("--espera", Math.min(i, 9) * 0.07 + "s"));
  });
  const porEntrar = [...document.querySelectorAll("[data-entra]")].filter((el) => {
    // Lo que ya se ve al abrir la página se queda como está, sin parpadear
    const r = el.getBoundingClientRect();
    const aLaVista = r.top < innerHeight && r.bottom > 0;
    if (aLaVista) el.removeAttribute("data-entra");
    return !aLaVista;
  });
  raiz.classList.add("con-js");
  if ("IntersectionObserver" in window) {
    const ojo = new IntersectionObserver((entradas) => {
      for (const { isIntersecting, target } of entradas) {
        if (!isIntersecting) continue;
        target.classList.add("visto");
        ojo.unobserve(target);
      }
    }, { rootMargin: "0px 0px -9% 0px", threshold: 0.01 });
    porEntrar.forEach((el) => ojo.observe(el));
  } else {
    porEntrar.forEach((el) => el.classList.add("visto"));
  }

  // ---------------------------------------------------------
  // 4. La personita (js/personita.js, 80 KB) se descarga al acercarse
  //    a su sitio:  <div data-personita='{"lado":"izquierda"}'></div>
  // ---------------------------------------------------------
  const sitios = document.querySelectorAll("[data-personita]");
  let descarga;
  const traerPersonita = () => (descarga ||= new Promise((listo, mal) => {
    const s = document.createElement("script");
    s.src = "js/personita.js";
    s.onload = listo;
    s.onerror = mal;
    document.head.append(s);
  }));
  if (sitios.length && "IntersectionObserver" in window) {
    const cerca = new IntersectionObserver((entradas) => {
      for (const { isIntersecting, target } of entradas) {
        if (!isIntersecting || raiz.hasAttribute("data-quieto")) continue;
        cerca.unobserve(target);
        traerPersonita().then(() => {
          const p = document.createElement("personita-crisomber");
          for (const [k, v] of Object.entries(JSON.parse(target.dataset.personita || "{}"))) p.setAttribute(k, v);
          target.append(p);
        }, () => {});
      }
    }, { rootMargin: "0px 0px -4% 0px", threshold: 0.25 });
    sitios.forEach((s) => cerca.observe(s));
  }

  // ---------------------------------------------------------
  // 5. Pausar animaciones: <button class="pausa" data-pausa hidden>
  //    Se recuerda en este navegador. Si el sistema ya pide menos
  //    movimiento, el botón no aparece porque todo está quieto.
  // ---------------------------------------------------------
  document.querySelectorAll("[data-pausa]").forEach((boton) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pintar = () => (boton.textContent = raiz.hasAttribute("data-quieto") ? "Activar animaciones" : "Pausar animaciones");
    boton.hidden = false;
    pintar();
    boton.addEventListener("click", () => {
      const pausar = !raiz.hasAttribute("data-quieto");
      raiz.toggleAttribute("data-quieto", pausar);
      try { pausar ? localStorage.setItem("movimiento", "no") : localStorage.removeItem("movimiento"); } catch {}
      document.querySelectorAll("personita-crisomber").forEach((p) => (p.hidden = pausar));
      // Lo que un script tenga a medias (el saludo, el confeti) termina ya
      if (pausar) document.getAnimations?.().forEach((a) => a.animationName || a.transitionProperty || a.finish());
      pintar();
    });
  });
}
