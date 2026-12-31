// =========================================================
// Cursos: ejercicios de uno en uno, avance y cambio de parte
//
// Los cursos por partes (ingles, fundamentos, html-css, javascript y
// git-github) solo necesitan esto en su página:
//   <article class="parte" id="t1"> … <div data-ejercicios="t1"></div> </article>
//   Ejercicios.iniciar({ curso: "git-github", data: DATA, codigo: true });
// data    ejercicios de cada parte, con la misma clave que data-ejercicios
// codigo  true si las opciones pueden ser código (se ven con letra de código)
//
// Qué se guarda, y dónde:
//   En este navegador   localStorage "<curso>-avance" = { d, r, p }
//                         r  respuestas: {"t1:0": {respuesta, correcto}, …}
//                         d  a quién pertenecen (id de la cuenta, o null)
//                         p  las que todavía no se suben a la cuenta
//   En la cuenta        una fila por ejercicio, con la misma clave y el
//                       mismo valor (js/auth.js). Es opcional.
//
// Bases de datos guarda de otra forma y tiene ejercicios de SQL que se
// ejecutan. Arma lo suyo con estas mismas piezas (js/base-de-datos.js):
//   Ejercicios.grupo(…)   ejercicios de uno en uno
//   Ejercicios.partes(…)  menú de partes, avance y cierre
//   Ejercicios.cuenta(…)  avisa cuando alguien entra o sale de su cuenta
// =========================================================
const Ejercicios = (() => {
  const raiz = document.documentElement;
  const quieto = () => raiz.hasAttribute("data-quieto");
  const suave = () => (quieto() ? "auto" : "smooth");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Compara sin fijarse en mayúsculas, acentos, signos ni punto final.
  // El punto que empieza una palabra sí cuenta: «.git», «git add .»
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300\u0301\u0308]/g, "")
      .normalize("NFC")
      .replace(/[’‘`´]/g, "'")
      .replace(/[“”«»]/g, '"')
      .replace(/[,!?¿¡]/g, " ")
      .replace(/(\S)\.(?=\s|$)/g, "$1 ")
      .replace(/\s+/g, " ")
      .trim();

  const PALOMA = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>';
  const TACHE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  const pose = (nombre, w, h) => `<img src="img/personaje/${nombre}.webp" width="${w}" height="${h}" alt="">`;
  const POSES = {
    bien: pose("pulgar-arriba-chico", 319, 360),
    mal: pose("piensa-chico", 260, 360),
    racha: pose("celebra-chico", 336, 360),
    sorpresa: pose("sorpresa-chico", 371, 360),
  };
  const NUMEROS = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];

  // Papelitos de colores. Se quitan solos al terminar.
  function confeti(origen, cuantos = 46) {
    if (quieto() || !origen.animate) return;
    const r = origen.getBoundingClientRect();
    const capa = document.createElement("div");
    capa.className = "confeti";
    capa.setAttribute("aria-hidden", "true");
    const colores = ["#FFD23F", "#2468F2", "#FF7A4D", "#3CCFB4", "#6B35E8", "#FFFFFF"];
    const x0 = r.left + r.width / 2;
    const y0 = Math.min(Math.max(r.top + r.height * 0.4, 80), innerHeight * 0.75);
    for (let i = 0; i < cuantos; i++) {
      const p = document.createElement("i");
      p.style.background = colores[i % colores.length];
      if (i % 3 === 0) p.style.borderRadius = "50%";
      capa.append(p);
      const lado = (Math.random() - 0.5) * Math.min(innerWidth * 1.1, 900);
      const sube = 120 + Math.random() * 260;
      const gira = (Math.random() - 0.5) * 900;
      p.animate(
        [
          { transform: `translate(${x0}px, ${y0}px) rotate(0) scale(.4)`, opacity: 1 },
          { transform: `translate(${x0 + lado * 0.7}px, ${y0 - sube}px) rotate(${gira * 0.6}deg) scale(1)`, opacity: 1, offset: 0.35, easing: "cubic-bezier(.4, 0, .9, .6)" },
          { transform: `translate(${x0 + lado}px, ${innerHeight + 40}px) rotate(${gira}deg) scale(1)`, opacity: 1 },
        ],
        { duration: 1600 + Math.random() * 1000, easing: "cubic-bezier(.12, .8, .3, 1)", fill: "forwards" }
      );
    }
    document.body.append(capa);
    setTimeout(() => capa.remove(), 2700);
  }

  // =======================================================
  // Un grupo de ejercicios, de uno en uno
  //   caja       el elemento [data-ejercicios] donde se pinta
  //   lista      los ejercicios, de tres tipos:
  //                { t: "c", q, o: [opciones], a: 0, e: "explicación" }        elegir
  //                { t: "f", q: "… ___ …", h: "pista", a: ["respuestas"], e }  completar
  //                { q, etiqueta, pinta(caja, { resuelto, logra, casi }) }     se pinta solo
  //   res(i)     lo que ya se contestó: { respuesta, correcto }, o nada
  //   anota(i, valor)  lo guarda
  //   borra()    limpia el grupo; si devuelve otra lista, cambia los ejercicios
  //   alCambiar()      repinta el avance de la página
  //   semilla    texto que decide el orden de las opciones (siempre el mismo)
  //   codigo(opcion)   true si esa opción se ve con letra de código
  // =======================================================
  const TEXTOS = {
    numero: (i, n) => `Ejercicio ${i} de ${n}`,
    reinicia: "Empezar de nuevo",
    seguro: (c) => (c === 1 ? "¿Borrar tu respuesta?" : `¿Borrar tus ${c} respuestas?`),
    listo: "Listo, empiezas de nuevo.",
    final: (n) => `Terminaste los ${n} ejercicios`,
    mensaje: (ok, n) => (ok === n ? "¡Perfecto!" : ok >= n * 0.7 ? "¡Muy bien!" : "Repasa la teoría y vuelve a intentarlo"),
    reintenta: "Intentar otra vez",
    otra: "", // botón para pedir otros ejercicios, si los hay
  };

  function grupo({ caja, lista, res, anota, borra, alCambiar = () => {}, semilla = "", codigo = () => false, textos }) {
    const T = { ...TEXTOS, ...textos };
    const base = `ej-${caja.dataset.ejercicios}`;
    const contestados = () => lista.reduce((s, _, i) => s + (res(i) ? 1 : 0), 0);
    const correctos = () => lista.reduce((s, _, i) => s + (res(i)?.correcto ? 1 : 0), 0);
    const sinContestar = (desde) => {
      const n = lista.length;
      for (let k = 0; k < n; k++) if (!res((desde + k) % n)) return (desde + k) % n;
      return -1;
    };

    let actual = 0; // lista.length = resumen
    let repaso = null; // lista de los que falló, cuando los está repasando
    let racha = 0;
    let tocado = false;

    caja.innerHTML = `
      <div class="ej-tira" role="img"></div>
      <div class="ej"><div class="ej-cuerpo"></div><div class="ej-reaccion" hidden></div></div>
      <div class="ej-pie">
        <button type="button" data-hace="anterior">Anterior</button>
        <button type="button" data-hace="reinicia">${T.reinicia}</button>
        <button type="button" data-hace="salta">Saltar</button>
      </div>
      <p class="solo-lector" role="status"></p>`;
    const [tira, tarjeta, pie, aviso] = caja.children;
    const cuerpo = tarjeta.querySelector(".ej-cuerpo");
    const reaccion = tarjeta.querySelector(".ej-reaccion");
    const botonPie = (que) => pie.querySelector(`[data-hace="${que}"]`);

    function pintaTira() {
      tira.innerHTML = lista.map((_, i) => `<i class="${res(i) ? (res(i).correcto ? "bien" : "mal") : ""}${i === actual ? " aqui" : ""}"></i>`).join("");
      tira.setAttribute("aria-label", `${contestados()} de ${lista.length} contestados, ${correctos()} correctos`);
    }

    // Las opciones cambian de lugar (siempre igual para el mismo ejercicio),
    // porque la correcta estaba casi siempre en el mismo sitio. «Ninguna» y
    // parecidas se quedan al final.
    function orden(x, i) {
      const idx = x.o.map((_, j) => j);
      if (idx.length < 3) return idx;
      const alFinal = idx.filter((j) => /^(ningun[oa]s?|nunca|(da |un )?error)$|^ambas|^todas las anteriores/i.test(x.o[j]));
      const sueltas = idx.filter((j) => !alFinal.includes(j));
      let s = 7;
      for (const ch of semilla + i + x.q) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
      const azar = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      for (let j = sueltas.length - 1; j > 0; j--) {
        const k = Math.floor(azar() * (j + 1));
        [sueltas[j], sueltas[k]] = [sueltas[k], sueltas[j]];
      }
      return [...sueltas, ...alFinal];
    }

    function pintaCuerpo(x, i, r) {
      const hueco = `<span class="hueco"><span class="solo-lector">espacio en blanco</span><span class="hueco-texto" aria-hidden="true"></span></span>`;
      const pregunta = `<h3 class="ej-pregunta" id="${base}-q" tabindex="-1">${esc(x.q).split("___").join(hueco)}</h3>`;
      const arriba = `<p class="ej-numero">${T.numero(i + 1, lista.length)}${x.etiqueta ? ` <span class="ej-etiqueta">${esc(x.etiqueta)}</span>` : ""}</p>${pregunta}`;

      if (x.pinta) {
        cuerpo.innerHTML = `${arriba}<div class="ej-propio"></div>`;
        x.pinta(cuerpo.lastElementChild, {
          resuelto: !!r,
          logra: () => contesta("", true),
          casi: (que) => {
            racha = 0;
            tocado = true;
            reacciona({ bien: false, titulo: "Todavía no", recien: true, ...que });
            baja();
          },
        });
        return;
      }

      if (x.t === "f") {
        cuerpo.innerHTML = `${arriba}
          ${x.h ? `<p class="ej-pista" id="${base}-h"><strong>Pista:</strong> ${esc(x.h)}</p>` : ""}
          <form class="ej-forma" novalidate>
            <input type="text" class="mono" aria-labelledby="${base}-q" ${x.h ? `aria-describedby="${base}-h"` : ""} placeholder="Escribe tu respuesta"
              autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" ${r ? "readonly" : ""} value="${r ? esc(r.respuesta) : ""}">
            ${r ? "" : '<button class="btn" type="submit">Comprobar</button>'}
          </form>
          <p class="ej-falta" hidden>Escribe una respuesta primero.</p>`;

        // Lo que se escribe aparece también dentro de la frase
        const campo = cuerpo.querySelector("input");
        const falta = cuerpo.querySelector(".ej-falta");
        const huecos = cuerpo.querySelectorAll(".hueco");
        const llena = (texto) => huecos.forEach((h) => {
          h.classList.toggle("lleno", !!texto);
          h.lastElementChild.textContent = texto;
        });
        if (r) {
          llena(r.correcto ? r.respuesta : x.a[0]);
          huecos.forEach((h) => h.classList.add(r.correcto ? "bien" : "mal"));
        }
        campo.addEventListener("input", () => { tocado = true; llena(campo.value.trim()); falta.hidden = true; });
        cuerpo.querySelector("form").addEventListener("submit", (e) => {
          e.preventDefault();
          if (r) return;
          const v = norm(campo.value);
          if (!v) {
            falta.hidden = false;
            aviso.textContent = falta.textContent;
            return campo.focus();
          }
          contesta(campo.value.trim(), x.a.some((a) => norm(a) === v));
        });
        return;
      }

      cuerpo.innerHTML = `${arriba}
        <div class="ej-opciones" role="group" aria-labelledby="${base}-q">${orden(x, i)
          .map((j) => {
            const elegida = r && String(r.respuesta) === String(j);
            const buena = r && j === x.a;
            const clase = buena ? " es-buena" : elegida ? " es-mala" : "";
            const nota = buena ? " (respuesta correcta)" : elegida ? " (tu respuesta)" : "";
            return `<button type="button" class="opcion${clase}${elegida ? " elegida" : ""}" data-v="${j}"${r ? ' aria-disabled="true"' : ""}>
              <span class="opcion-marca" aria-hidden="true">${buena ? PALOMA : elegida ? TACHE : ""}</span>
              <span${codigo(x.o[j]) ? ' class="mono"' : ""}>${esc(x.o[j])}</span>${nota ? `<span class="solo-lector">${nota}</span>` : ""}</button>`;
          })
          .join("")}</div>`;
      cuerpo.querySelector(".ej-opciones").addEventListener("click", (e) => {
        const b = e.target.closest(".opcion");
        if (b && !r) contesta(b.dataset.v, Number(b.dataset.v) === x.a);
      });
    }

    // La franja de color donde el personaje dice cómo te fue
    function reacciona({ bien, titulo, detalle = [], personaje = bien ? "bien" : "mal", botones = "", recien = false }) {
      reaccion.hidden = false;
      reaccion.className = `ej-reaccion ${bien ? "es-bien" : "es-mal"}`;
      reaccion.innerHTML = `
        <span class="ej-pose">${POSES[personaje]}</span>
        <div class="ej-dice"><strong class="titular">${titulo}</strong>${detalle.map((d) => `<p>${d}</p>`).join("")}</div>
        ${botones ? `<div class="ej-sigue">${botones}</div>` : ""}`;
      tarjeta.classList.remove("recien", "fallo");
      if (!recien) return;
      void tarjeta.offsetWidth; // reinicia la animación
      tarjeta.classList.add("recien");
      tarjeta.classList.toggle("fallo", !bien);
      const dicho = document.createElement("div");
      dicho.innerHTML = `${titulo}. ${detalle.join(". ")}`;
      aviso.textContent = dicho.textContent;
    }

    function muestra(i, { abierto = false, recien = false, entra = 0, enfoca = false } = {}) {
      actual = i;
      const x = lista[i];
      const n = lista.length;
      const r = abierto ? null : res(i);
      if (!(recien && x.pinta)) pintaCuerpo(x, i, r);

      tarjeta.classList.toggle("contestada", !!r);
      tarjeta.classList.remove("entra-der", "entra-izq", "recien", "fallo");
      reaccion.hidden = true;
      if (r) {
        const enRacha = recien && racha > 0 && racha % 5 === 0 && racha <= 10;
        const correcta = x.pinta ? "" : x.t === "f" ? x.a[0] : x.o[x.a];
        reacciona({
          bien: r.correcto,
          titulo: !r.correcto ? "Casi" : enRacha ? `¡${NUMEROS[racha]} seguidas!` : x.pinta && !recien ? "¡Resuelto!" : "¡Correcto!",
          detalle: [r.correcto ? "" : `La respuesta es: <strong${codigo(correcta) ? ' class="mono"' : ""}>${esc(correcta)}</strong>`, x.e ? esc(x.e) : ""].filter(Boolean),
          personaje: r.correcto ? (enRacha ? "racha" : "bien") : "mal",
          botones: `${!r.correcto && !recien && T.reintenta ? `<button type="button" class="btn btn--blanco" data-hace="reintenta">${T.reintenta}</button>` : ""}<button type="button" class="btn" data-hace="siguiente">Siguiente</button>`,
          recien,
        });
      }
      if (entra) {
        void tarjeta.offsetWidth;
        tarjeta.classList.add(entra > 0 ? "entra-der" : "entra-izq");
      }

      botonPie("anterior").hidden = i === 0 || !!repaso;
      botonPie("salta").hidden = !!r || !!repaso || n - contestados() <= 1;
      botonPie("reinicia").hidden = contestados() === 0 || !!repaso;
      pintaTira();
      if (enfoca) lleva(recien);
    }

    function resumen({ enfoca = false } = {}) {
      const n = lista.length;
      actual = n;
      repaso = null;
      const ok = correctos();
      const fallos = n - ok;
      tarjeta.className = "ej";
      reaccion.hidden = true;
      cuerpo.innerHTML = `
        <div class="ej-resumen">
          <p class="ej-numero">${T.final(n)}</p>
          <h3 class="ej-puntos titular" tabindex="-1">${ok} de ${n}</h3>
          <p class="ej-mensaje">${T.mensaje(ok, n)}</p>
          <div class="ej-acciones">
            ${T.otra ? `<button type="button" class="btn" data-hace="otra">${T.otra}</button>` : ""}
            ${fallos && !T.otra ? `<button type="button" class="btn" data-hace="repasa">${fallos === 1 ? "Repasar el que fallaste" : `Repasar los ${fallos} que fallaste`}</button>` : ""}
            <button type="button" class="btn btn--blanco" data-hace="ver">Ver mis respuestas</button>
          </div>
        </div>`;
      botonPie("anterior").hidden = true;
      botonPie("salta").hidden = true;
      botonPie("reinicia").hidden = !!T.otra;
      pintaTira();
      if (enfoca) lleva(false);
    }

    const baja = () => {
      const acomoda = () => reaccion.scrollIntoView({ block: "nearest", behavior: suave() });
      setTimeout(acomoda, 40);
      setTimeout(acomoda, 420); // cuando el teclado del teléfono ya se cerró
    };

    // Pone el foco y acomoda la pantalla en lo que toca hacer ahora
    function lleva(recien) {
      if (recien) {
        reaccion.querySelector('[data-hace="siguiente"]').focus({ preventScroll: true });
        return baja();
      }
      const campo = cuerpo.querySelector("input:not([readonly]), textarea");
      const conTeclado = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      (campo && conTeclado ? campo : cuerpo.querySelector("h3")).focus({ preventScroll: true });
      const arriba = caja.getBoundingClientRect().top;
      if (arriba < 84 || arriba > innerHeight * 0.45) window.scrollBy({ top: arriba - 92, behavior: suave() });
    }

    function contesta(respuesta, correcto) {
      tocado = true;
      racha = correcto ? racha + 1 : 0;
      const antes = contestados();
      anota(actual, { respuesta, correcto });
      muestra(actual, { recien: true, enfoca: true });
      alCambiar();
      if (correcto) document.querySelectorAll("personita-crisomber").forEach((p) => p.alegra?.(1700));
      if (antes < lista.length && contestados() === lista.length) confeti(tarjeta);
    }

    function siguiente() {
      if (repaso) {
        repaso = repaso.filter((i) => i !== actual);
        if (repaso.length) return muestra(repaso[0], { abierto: true, entra: 1, enfoca: true });
        return resumen({ enfoca: true });
      }
      const falta = sinContestar(actual + 1);
      if (falta >= 0) return muestra(falta, { entra: 1, enfoca: true });
      if (actual + 1 < lista.length && !tarjeta.classList.contains("recien")) return muestra(actual + 1, { entra: 1, enfoca: true });
      resumen({ enfoca: true });
    }

    function reinicia() {
      repaso = null;
      racha = 0;
      const otra = borra();
      if (Array.isArray(otra)) lista = otra;
      muestra(0, { entra: 1, enfoca: true });
      aviso.textContent = T.listo;
      alCambiar();
    }

    let seguro = 0;
    function calma() {
      clearTimeout(seguro);
      seguro = 0;
      const b = botonPie("reinicia");
      b.textContent = T.reinicia;
      b.classList.remove("seguro");
    }
    caja.addEventListener("click", (e) => {
      const b = e.target.closest("[data-hace]");
      if (!b) return;
      const que = b.dataset.hace;
      if (que !== "reinicia") calma();
      tocado = true;
      if (que === "siguiente") siguiente();
      if (que === "salta") muestra(sinContestar(actual + 1), { entra: 1, enfoca: true });
      if (que === "anterior") muestra(actual - 1, { entra: -1, enfoca: true });
      if (que === "reintenta") muestra(actual, { abierto: true, enfoca: true });
      if (que === "ver") muestra(0, { entra: 1, enfoca: true });
      if (que === "otra") reinicia();
      if (que === "repasa") {
        repaso = lista.map((_, i) => i).filter((i) => !res(i)?.correcto);
        muestra(repaso[0], { abierto: true, entra: 1, enfoca: true });
      }
      if (que === "reinicia") {
        if (!seguro) {
          // Pide confirmar con un segundo toque
          b.textContent = T.seguro(contestados());
          b.classList.add("seguro");
          seguro = setTimeout(calma, 5000);
          return;
        }
        calma();
        reinicia();
      }
    });

    function refresca() {
      // Después de traer el avance de la cuenta, sin quitarle a nadie lo que está escribiendo
      if (repaso || (tocado && actual < lista.length && !res(actual))) return pintaTira();
      const falta = sinContestar(0);
      if (tocado && actual < lista.length) return muestra(actual);
      falta >= 0 ? muestra(falta) : resumen();
    }
    refresca();

    return { refresca, contestados, correctos, total: () => lista.length };
  }

  // =======================================================
  // Partes del curso: menú, avance y cierre
  //   recuerda       clave de localStorage con la última parte abierta
  //   total          ejercicios de todo el curso
  //   estado(parte)  { hechos, total } de esa parte
  //   cierre({ abierta, sigue, lista, pendiente })
  //                  { titulo, frase, texto, destino } del bloque final
  // =======================================================
  function partes({ recuerda, total: TOTAL, estado, cierre: textosCierre }) {
    const todas = [...document.querySelectorAll(".parte")];
    const enlaces = [...document.querySelectorAll(".partes a")];
    const completa = (parte) => {
      const { hechos, total } = estado(parte);
      return total > 0 && hechos === total;
    };
    const falta = (parte) => estado(parte).total > 0 && !completa(parte);
    let abierta = todas[0];
    document.getElementById("anio").textContent = new Date().getFullYear();

    function pinta() {
      let suma = 0;
      todas.forEach((parte, i) => {
        const { hechos, total } = estado(parte);
        const lista = completa(parte);
        suma += hechos;
        enlaces[i].style.setProperty("--hecho", total ? hechos / total : 0);
        enlaces[i].classList.toggle("completa", lista);
        enlaces[i].querySelector(".parte-hechos").innerHTML = lista ? PALOMA : "";
        enlaces[i].querySelector("[data-hechos]").textContent = total ? `, ${hechos} de ${total} ejercicios` : "";
      });
      document.querySelectorAll("[data-avance]").forEach((a) => {
        a.querySelector("strong").textContent = `${suma} de ${TOTAL}`;
        a.querySelector(".avance-riel > span").style.setProperty("--hecho", suma / TOTAL);
      });
      pintaCierre();
    }

    const cierre = document.getElementById("cierre");
    const personaje = document.getElementById("cierre-personaje");
    let celebrada = "";
    function pintaCierre() {
      const sigue = todas[todas.indexOf(abierta) + 1];
      const lista = completa(abierta);
      const { titulo, frase, texto, destino } = textosCierre({ abierta, sigue, lista, pendiente: todas.find((p) => falta(p) && p !== abierta) });
      document.getElementById("cierre-titulo").innerHTML = titulo;
      document.getElementById("cierre-frase").textContent = frase;
      const a = document.getElementById("cierre-enlace");
      a.textContent = texto;
      a.setAttribute("href", destino);
      const [archivo, w, h] = lista ? ["celebra", 803, 860] : ["senala-derecha", 703, 720];
      if (!personaje.src.endsWith(`/${archivo}.webp`)) {
        personaje.width = w;
        personaje.height = h;
        personaje.src = `img/personaje/${archivo}.webp`;
      }
      cierre.classList.toggle("festejo", lista);
      if (!lista && celebrada === abierta.id) celebrada = "";
    }
    if ("IntersectionObserver" in window) {
      // Papelitos la primera vez que se ve el cierre de una parte recién terminada
      const yaEstaban = new Set(todas.filter(completa).map((p) => p.id));
      new IntersectionObserver(([x]) => {
        if (!x.isIntersecting || !completa(abierta) || celebrada === abierta.id || yaEstaban.has(abierta.id)) return;
        celebrada = abierta.id;
        confeti(personaje, 60);
      }, { threshold: 0.45 }).observe(cierre);
    }

    function abre(parte, { usuario = false } = {}) {
      abierta = parte;
      todas.forEach((p) => (p.hidden = p !== parte));
      enlaces.forEach((a, i) => (todas[i] === parte ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
      try { localStorage.setItem(recuerda, parte.id); } catch {}
      pintaCierre();
      const menu = document.querySelector(".partes");
      const activo = enlaces[todas.indexOf(parte)];
      menu.scrollTo({ left: activo.offsetLeft - 20, top: activo.offsetTop - menu.clientHeight / 2, behavior: usuario ? suave() : "auto" });
      if (usuario) {
        document.getElementById("contenido").scrollIntoView({ block: "start", behavior: "instant" });
        parte.querySelector("h2").focus({ preventScroll: true });
        parte.classList.remove("cambia");
        void parte.offsetWidth;
        parte.classList.add("cambia");
      }
    }
    const deHash = () => todas.find((p) => "#" + p.id === location.hash);
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      const parte = a && todas.find((p) => "#" + p.id === a.getAttribute("href"));
      if (!parte) return;
      e.preventDefault();
      if (parte !== abierta) history.pushState(null, "", "#" + parte.id);
      abre(parte, { usuario: true });
    });
    window.addEventListener("popstate", () => abre(deHash() || todas[0], { usuario: true }));

    let recordada = null;
    try { recordada = todas.find((p) => p.id === localStorage.getItem(recuerda)); } catch {}
    abre(deHash() || recordada || todas[0]);
    pinta();

    // Las reacciones se descargan antes de necesitarlas
    if ("IntersectionObserver" in window) {
      const cerca = new IntersectionObserver((xs) => {
        if (!xs.some((x) => x.isIntersecting)) return;
        cerca.disconnect();
        ["pulgar-arriba-chico", "piensa-chico"].forEach((p) => (new Image().src = `img/personaje/${p}.webp`));
      }, { rootMargin: "600px" });
      document.querySelectorAll(".practica").forEach((p) => cerca.observe(p));
    }
    return { pinta };
  }

  // =======================================================
  // Cuenta: js/auth.js llega después, sin frenar la página
  //   entra(usuario)  al abrir la página con sesión, o al iniciarla
  //   sale()          al cerrar sesión
  // =======================================================
  function cuenta({ entra, sale }) {
    const conecta = () => {
      let habia = false;
      window.Cuenta.alCambiar((usuario) => {
        if (usuario) {
          habia = true;
          entra(usuario);
        } else if (habia) {
          habia = false;
          sale();
        }
      });
    };
    if (window.Cuenta) conecta();
    else document.addEventListener("cuenta-lista", conecta, { once: true });
  }

  // =======================================================
  // Los cinco cursos por partes
  // =======================================================
  function iniciar({ curso, data: DATA, codigo = false }) {
    const conjuntos = Object.keys(DATA);

    const LLAVE = `${curso}-avance`;
    const existe = (clave) => {
      const [c, i] = clave.split(":");
      return !!DATA[c]?.[Number(i)];
    };
    let avance = { d: null, r: {}, p: {} };
    try {
      const v = JSON.parse(localStorage.getItem(LLAVE));
      if (v?.r) avance = { d: v.d || null, r: Object.fromEntries(Object.entries(v.r).filter(([k]) => existe(k))), p: v.p || {} };
    } catch {}
    const persiste = () => { try { localStorage.setItem(LLAVE, JSON.stringify(avance)); } catch {} };
    const conSesion = () => !!window.Cuenta?.usuario();

    async function sube(filas) {
      if (!filas.length || !conSesion()) return;
      const bien = await window.Cuenta.guardarVarios(curso, filas);
      if (!bien) return; // se queda pendiente y se sube la próxima vez
      for (const { clave, valor } of filas) if (avance.r[clave] === valor) delete avance.p[clave];
      persiste();
    }
    function registra(clave, valor) {
      avance.r[clave] = valor;
      avance.p[clave] = 1;
      persiste();
      sube([{ clave, valor }]);
    }
    async function borra(conjunto) {
      for (const k of Object.keys(avance.r)) if (k.startsWith(conjunto + ":")) { delete avance.r[k]; delete avance.p[k]; }
      persiste();
      if (conSesion()) await window.Cuenta.borrarProgreso(curso, conjunto + ":");
    }

    const esCodigo = (o) => codigo && /[<>{}=;()[\]#*/%]|^\.|^git\b|^-{1,2}\w|\w\.\w/.test(o);
    const grupos = new Map(conjuntos.map((conjunto) => [conjunto, grupo({
      caja: document.querySelector(`[data-ejercicios="${conjunto}"]`),
      lista: DATA[conjunto],
      semilla: curso + conjunto,
      codigo: esCodigo,
      res: (i) => avance.r[`${conjunto}:${i}`],
      anota: (i, valor) => registra(`${conjunto}:${i}`, valor),
      borra: () => void borra(conjunto),
      alCambiar: () => vista.pinta(),
    })]));

    const vista = partes({
      recuerda: `${curso}-tab`,
      total: conjuntos.reduce((n, c) => n + DATA[c].length, 0),
      estado(parte) {
        const g = grupos.get(parte.querySelector("[data-ejercicios]").dataset.ejercicios);
        return { hechos: g.contestados(), total: g.total() };
      },
      cierre({ abierta, sigue, lista, pendiente }) {
        const { numero } = abierta.dataset;
        const logro = `¡Terminaste <br>la parte ${numero}!`;
        if (sigue) return {
          titulo: lista ? logro : `¿Vamos a <br>la parte ${sigue.dataset.numero}?`,
          frase: lista ? `Sigue con la parte ${sigue.dataset.numero}:` : "Sigue con:",
          texto: sigue.dataset.nombre,
          destino: "#" + sigue.id,
        };
        if (lista && pendiente) return {
          titulo: logro,
          frase: `Te faltan ejercicios de la parte ${pendiente.dataset.numero}:`,
          texto: pendiente.dataset.nombre,
          destino: "#" + pendiente.id,
        };
        return {
          titulo: lista ? "¡Terminaste <br>el curso!" : "¿Qué curso <br>sigue?",
          frase: lista ? "Elige el que sigue:" : "Hay seis, todos gratis y en español:",
          texto: "Ver todos los cursos",
          destino: "index.html#cursos",
        };
      },
    });

    const refresca = () => {
      grupos.forEach((g) => g.refresca());
      vista.pinta();
    };
    cuenta({
      // Al entrar con la cuenta se juntan los dos avances. Manda la cuenta,
      // salvo en lo que se contestó aquí y todavía no se había subido.
      async entra(usuario) {
        const nube = await window.Cuenta.cargarProgreso(curso);
        if (window.Cuenta.usuario()?.id !== usuario.id || nube.error) return;
        const mio = avance.d === usuario.id;
        const local = avance.d && !mio ? {} : avance.r;
        const r = {};
        for (const [k, v] of nube) if (existe(k) && v) r[k] = v;
        const filas = [];
        for (const [clave, valor] of Object.entries(local)) {
          const n = r[clave];
          if (avance.p[clave] && (!n || mio || (valor.correcto && !n.correcto))) {
            r[clave] = valor;
            filas.push({ clave, valor });
          }
        }
        avance = { d: usuario.id, r, p: Object.fromEntries(filas.map((f) => [f.clave, 1])) };
        persiste();
        sube(filas);
        refresca();
      },
      // Al salir, el avance se queda en la cuenta y se quita de este navegador
      sale() {
        if (Object.keys(avance.p).length) return;
        avance = { d: null, r: {}, p: {} };
        persiste();
        refresca();
      },
    });
  }

  return { iniciar, grupo, partes, cuenta, esc, quieto, suave, confeti };
})();
