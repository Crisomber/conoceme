// =========================================================
// El personaje de la portada
//
// Sigue con la mirada el cursor o el dedo, voltea a ver lo que hay en
// la portada cuando nadie lo mueve, y saluda si lo tocas. Parpadear y
// respirar lo hace el CSS (css/inicio.css).
//
// Solo dibuja mientras algo se mueve: en reposo no gasta batería.
// =========================================================
{
  const caja = document.querySelector("[data-vivo]");
  if (caja) {
    const raiz = document.documentElement;
    const $ = (s) => caja.querySelector(s);
    const cabeza = $(".vivo-cabeza");
    const mano = $(".vivo-mano");
    const ojos = [...caja.querySelectorAll(".vivo-ojo")];
    const brillos = [...caja.querySelectorAll(".vivo-brillo")];
    const cejas = $(".vivo-cejas");
    const boca = $(".vivo-boca");
    const dientes = $(".vivo-dientes");
    const lengua = $(".vivo-lengua");
    const globo = document.querySelector("[data-globo]");

    const limita = (v, a, b) => Math.max(a, Math.min(b, v));
    const quieto = () => raiz.hasAttribute("data-quieto");

    // gx, gy: mirada · tx, ty: cabeza (llega un poco después) · son: sonrisa · sor: sorpresa
    const ve = { gx: 0, gy: 0, tx: 0, ty: 0, son: 1, sor: 0 };
    const va = { gx: 0, gy: 0, son: 1, sor: 0 };
    const RAPIDEZ = { gx: 11, gy: 11, tx: 5.5, ty: 5.5, son: 12, sor: 15 };
    const destino = (k) => (k === "tx" ? va.gx : k === "ty" ? va.gy : va[k]);

    let cuadro = 0;
    let antes = 0;
    let visible = true;
    let ultimoCursor = -1e9;

    function paso(ahora) {
      const dt = antes ? Math.min(0.05, (ahora - antes) / 1000) : 0.016;
      antes = ahora;
      let falta = 0;
      for (const k in ve) {
        const meta = destino(k);
        ve[k] += (meta - ve[k]) * (1 - Math.exp(-dt * RAPIDEZ[k]));
        falta = Math.max(falta, Math.abs(meta - ve[k]));
      }
      pinta();
      cuadro = falta > 0.002 && visible ? requestAnimationFrame(paso) : 0;
    }
    function despierta() {
      if (cuadro || !visible || quieto()) return;
      antes = 0;
      cuadro = requestAnimationFrame(paso);
    }

    // Las medidas están en las unidades del dibujo original (viewBox de .vivo-cara)
    function pinta() {
      const { gx, gy, tx, ty, son, sor } = ve;
      cabeza.style.transform = `translate(${(tx * 1.35).toFixed(3)}%, ${(ty * 0.8).toFixed(3)}%) rotate(${(tx * 3).toFixed(2)}deg)`;

      const fx = tx * 27 + gx * 19;
      const fy = ty * 24 + gy * 17;
      const grande = 1 + sor * 0.13;
      const centros = [[710.6, 684, tx < 0 ? 1 + tx * 0.13 : 1], [893.5, 675.4, tx > 0 ? 1 - tx * 0.2 : 1]];
      ojos.forEach((ojo, i) => {
        const [x, y, ancho] = centros[i];
        ojo.setAttribute("transform", `translate(${(fx + x).toFixed(1)} ${(fy + y).toFixed(1)}) scale(${(ancho * grande).toFixed(3)} ${grande.toFixed(3)}) translate(${-x} ${-y})`);
        brillos[i].setAttribute("transform", `translate(${(gx * 7).toFixed(1)} ${(gy * 6).toFixed(1)})`);
      });
      cejas.setAttribute("transform", `translate(${(fx * 0.8).toFixed(1)} ${(fy * 0.75 - son * 13 - sor * 24 - Math.max(0, -gy) * 6).toFixed(1)})`);

      // Boca: de sonrisa abierta a «oh»
      const f = (v) => v.toFixed(1);
      const cx = 809 + fx * 0.9;
      const cy = 795 + fy * 0.85;
      const w = 36 + son * 9 - sor * 9;
      const alto = Math.max(son * 40, sor * 38);
      const redonda = sor > son ? sor : 0;
      const a = cy - 8;
      const l = a + 8 * (1 - redonda) - alto * 0.9 * redonda;
      const h = a + alto * (1.36 - redonda * 0.2);
      boca.setAttribute("d", `M${f(cx - w)} ${f(a)}Q${f(cx)} ${f(l)} ${f(cx + w)} ${f(a)}C${f(cx + w * 0.92)} ${f(h)} ${f(cx - w * 0.92)} ${f(h)} ${f(cx - w)} ${f(a)}Z`);
      dientes.setAttribute("d", `M${f(cx - w * 0.86)} ${f(a + 2)}Q${f(cx)} ${f(l + 1)} ${f(cx + w * 0.86)} ${f(a + 2)}Q${f(cx)} ${f(l + 19)} ${f(cx - w * 0.86)} ${f(a + 2)}Z`);
      const sonriendo = son * (1 - redonda);
      dientes.style.opacity = sonriendo > 0.4 ? 1 : 0;
      lengua.style.opacity = sonriendo > 0.6 ? 1 : 0;
      for (const [k, v] of [["cx", cx], ["cy", a + alto * 0.8], ["rx", w * 0.44], ["ry", alto * 0.15]]) lengua.setAttribute(k, f(v));
    }

    // Voltea a ver un punto de la pantalla
    function mira(x, y) {
      const c = caja.getBoundingClientRect();
      va.gx = limita((x - (c.left + c.width * 0.42)) / Math.max(260, innerWidth * 0.42), -1, 1);
      va.gy = limita((y - (c.top + c.height * 0.36)) / Math.max(220, innerHeight * 0.5), -1, 1);
      despierta();
    }
    function alFrente() {
      va.gx = va.gy = 0;
      despierta();
    }

    let ola;
    function saluda() {
      if (quieto() || !mano.animate) return;
      ola?.cancel();
      const giros = [0, 15, -4, 15, -4, 13, 0].map((g) => ({ rotate: g + "deg" }));
      ola = mano.animate(giros, { duration: 1900, easing: "ease-in-out" });
    }

    // Lo que dice al tocarlo
    const FRASES = ["¡Hola! Soy Crisomber", "¿Un video o un curso?", "Los cursos son gratis", "¡Ey, eso da cosquillas!"];
    let frase = 0;
    function habla() {
      frase = (frase + 1) % FRASES.length;
      globo.textContent = FRASES[frase];
      if (!quieto() && globo.animate) {
        globo.animate([{ scale: 0.6, rotate: "-6deg" }, { scale: 1.06, rotate: "2deg", offset: 0.6 }, { scale: 1, rotate: "0deg" }], { duration: 380, easing: "ease-out" });
      }
    }
    const tocar = document.createElement("button");
    tocar.type = "button";
    tocar.className = "vivo-tocar";
    tocar.setAttribute("aria-label", "Saludar al personaje");
    tocar.addEventListener("click", () => {
      globo.setAttribute("aria-live", "polite");
      habla();
      saluda();
      va.sor = 1;
      va.son = 0;
      alFrente();
      setTimeout(() => { va.sor = 0; va.son = 1; despierta(); }, 420);
    });
    caja.after(tocar);

    // Cursor y dedo
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch" || !visible) return;
      ultimoCursor = performance.now();
      mira(e.clientX, e.clientY);
    }, { passive: true });
    window.addEventListener("pointerdown", (e) => {
      if (!visible || e.target === tocar) return;
      ultimoCursor = performance.now();
      mira(e.clientX, e.clientY);
    }, { passive: true });

    // Cuando nadie lo mueve, va viendo la portada y luego te ve a ti
    const paradas = [null, "#titulo", null, ".portada-botones", null, "[data-globo]"];
    let parada = 0;
    function curiosea() {
      setTimeout(curiosea, 1900 + Math.random() * 1700);
      if (!visible || document.hidden || quieto() || performance.now() - ultimoCursor < 3500) return;
      parada = (parada + 1) % paradas.length;
      const el = paradas[parada] && document.querySelector(paradas[parada]);
      const r = el?.getBoundingClientRect();
      if (r && r.bottom > 0 && r.top < innerHeight) mira(r.left + r.width / 2, r.top + r.height / 2);
      else alFrente();
    }
    setTimeout(curiosea, 3600);

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([x]) => {
        visible = x.isIntersecting;
        caja.classList.toggle("dormido", !visible);
        if (visible) despierta();
      }).observe(caja);
    }

    // Saluda en cuanto termina de asomarse
    setTimeout(saluda, 1250);
  }
}
