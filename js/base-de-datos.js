// =========================================================
// Bases de datos: laboratorio SQL, recorrido de una consulta,
// preguntas y ejercicios que se ejecutan, examen y chuleta.
//
// El contenido está en base-de-datos.html, que termina con:
//   BaseDeDatos.iniciar({ SCHEMA, SAMPLE, QUIZ, EXTRA, EX, CHEAT });
// En cada capítulo, data-quiz y data-sql dicen qué preguntas y qué
// ejercicios le tocan:
//   <div class="ejercicios" data-ejercicios="cap4" data-quiz="cap4" data-sql="e1 e2"></div>
// Un ejemplo con <pre class="sql" data-try> lleva botón para probarlo.
//
// Qué se guarda, y dónde:
//   En este navegador   localStorage "bd-desde-cero-v1" = { quiz, ex, bestExam, d, p }
//                         quiz      opción elegida: {"cap1:0": 1, …}
//                         ex        ejercicios resueltos: {"e1": true, …}
//                         bestExam  mejor nota del examen
//                         d         a quién pertenece (id de la cuenta, o null)
//                         p         true si falta subirlo a la cuenta
//   En la cuenta        una sola fila, con clave "estado" y { quiz, ex, bestExam }
// =========================================================
const BaseDeDatos = (() => {
  const { esc, quieto, suave } = Ejercicios;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const CURSO = "base-de-datos";
  const LLAVE = "bd-desde-cero-v1";
  const MOTOR = "https://cdn.jsdelivr.net/npm/sql.js@1.8.0/dist/sql-asm.js";
  const FILAS = 200; // las que se pintan como mucho en un resultado

  const PALABRAS = new Set(
    ("SELECT FROM WHERE AND OR NOT IN IS NULL LIKE BETWEEN ORDER BY GROUP HAVING LIMIT OFFSET AS DISTINCT INSERT INTO VALUES UPDATE " +
      "SET DELETE CREATE TABLE DATABASE ALTER ADD DROP COLUMN TRUNCATE PRIMARY KEY FOREIGN REFERENCES UNIQUE DEFAULT CHECK INDEX " +
      "VIEW ON JOIN INNER LEFT RIGHT FULL OUTER CROSS UNION ALL ASC DESC BEGIN COMMIT ROLLBACK TRANSACTION SAVEPOINT GRANT REVOKE TO " +
      "CASE WHEN THEN ELSE END EXISTS INTEGER INT TEXT VARCHAR DECIMAL REAL DATE BOOLEAN AUTOINCREMENT AUTO_INCREMENT CONSTRAINT IF " +
      "RENAME COUNT SUM AVG MIN MAX ROUND COALESCE TOP FETCH FIRST ROWS ONLY WITH CASCADE SERIAL USE USER PASSWORD EXPLAIN QUERY " +
      "PLAN PRAGMA TRY CATCH EXCEPTION RAISE NOTICE DO DECLARE EXIT HANDLER FOR PROCEDURE START IGNORE CONFLICT IDENTIFIED CAST").split(" ")
  );

  // Colores del SQL. Cada renglón es un bloque: si no cabe, sigue abajo con sangría
  const colorea = (sql) =>
    sql.split("\n").map((renglon, i, todos) =>
      `<span class="renglon" style="--s: ${renglon.search(/\S|$/)}">${renglon.replace(/(--.*|#.*)|('(?:[^']|'')*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|([&<>"])/g, (_, nota, texto, numero, palabra, signo) => {
        if (nota) return `<span class="c">${esc(nota)}</span>`;
        if (texto) return `<span class="s">${esc(texto)}</span>`;
        if (numero) return `<span class="d">${numero}</span>`;
        if (palabra) return PALABRAS.has(palabra.toUpperCase()) ? `<span class="k">${palabra}</span>` : palabra;
        return esc(signo);
      })}${i < todos.length - 1 ? "\n" : ""}</span>`
    ).join("");

  // Los teléfonos cambian ' y " por comillas tipográficas, que SQL no entiende
  const limpia = (sql) => sql.replace(/[‘’´`]/g, "'").replace(/[“”]/g, '"').trim();

  const celda = (v) =>
    v === null ? '<td><span class="nulo">NULL</span></td>'
    : typeof v === "number" ? `<td class="num">${Number.isInteger(v) ? v : Math.round(v * 10000) / 10000}</td>`
    : `<td>${esc(v)}</td>`;
  const cuantas = (n) => `${n} ${n === 1 ? "fila" : "filas"}`;

  function hoja({ columns, values }) {
    const filas = values.slice(0, FILAS);
    const pie = values.length > FILAS ? `${cuantas(values.length)}, se muestran ${FILAS}` : cuantas(values.length);
    const deNumeros = (i) => filas.length && filas.every((f) => f[i] === null || typeof f[i] === "number");
    return `
      <div class="datos"><div class="datos-hoja" tabindex="0" role="region" aria-label="Resultado, ${pie}"><table>
        <thead><tr>${columns.map((c, i) => `<th scope="col"${deNumeros(i) ? ' class="num"' : ""}>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${filas.map((f, i) => `<tr style="--i: ${Math.min(i, 12)}">${f.map(celda).join("")}</tr>`).join("")}</tbody>
      </table></div><p class="datos-pie">${pie}</p></div>`;
  }

  // Qué significa cada error, en español
  const PISTAS_DE_ERROR = [
    ["unique constraint", "Intentaste repetir un valor en una columna PRIMARY KEY o UNIQUE (SQLSTATE 23505)."],
    ["foreign key", "El valor de la clave foránea no existe en la tabla a la que apunta, o hay filas hijas que dependen de esta (SQLSTATE 23503)."],
    ["not null", "Falta un valor en una columna obligatoria (SQLSTATE 23502)."],
    ["check constraint", "El valor no cumple la condición CHECK de la columna (SQLSTATE 23514)."],
    ["syntax error", "Revisa la ortografía de las palabras clave, las comas y las comillas cerca de donde indica el mensaje."],
    ["no such table", "La tabla no existe. Tablas disponibles: clientes, productos, pedidos."],
    ["no such column", "Esa columna no existe en la tabla. Revisa sus columnas arriba."],
    ["misuse of aggregate", "No puedes usar COUNT, SUM, AVG… en el WHERE. Usa HAVING después del GROUP BY."],
    ["already exists", "Ya existe un objeto con ese nombre. Usa IF NOT EXISTS o restaura los datos originales."],
  ];
  const explica = (error) => (PISTAS_DE_ERROR.find(([trozo]) => error.toLowerCase().includes(trozo)) || [])[1] || "";

  function iniciar({ SCHEMA, SAMPLE, QUIZ, EXTRA, EX, CHEAT }) {
    // -------------------------------------------------------
    // Motor SQL: SQLite completo dentro del navegador (sql.js).
    // Pesa cerca de 1 MB, así que se descarga cuando hace falta:
    // al abrir el laboratorio o al acercarse a un ejercicio de SQL.
    // -------------------------------------------------------
    let SQL = null;
    let labDb = null;
    let descarga = null;
    const estadoLab = $("#lab-status");

    const tiendaNueva = () => {
      const db = new SQL.Database();
      db.exec(SCHEMA);
      return db;
    };

    function traeMotor() {
      return (descarga ||= new Promise((listo, mal) => {
        estadoLab.textContent = "Cargando el motor SQLite…";
        const s = document.createElement("script");
        s.src = MOTOR;
        s.onload = () => initSqlJs().then(listo, mal);
        s.onerror = () => mal(new Error("No se pudo cargar el motor SQL"));
        document.head.append(s);
      }).then(
        (motor) => {
          SQL = motor;
          labDb = tiendaNueva();
          pintaTablas();
          estadoLab.classList.add("listo");
          estadoLab.textContent = "Motor SQLite listo. Base «tienda» con 3 tablas. Toca cada tabla para ver sus columnas.";
        },
        (error) => {
          descarga = null; // para poder intentarlo otra vez
          estadoLab.textContent = "No se pudo cargar el motor SQL. Revisa tu conexión y vuelve a intentarlo. Las preguntas siguen funcionando.";
          throw error;
        }
      ));
    }

    // Cuando no hay tabla que enseñar, cuenta qué hizo la última sentencia
    function sinTabla(db, sql) {
      const ultima = sql.replace(/--.*|\/\*[\s\S]*?\*\//g, "").split(";").map((s) => s.trim()).filter(Boolean).pop() || "";
      const cambia = /^(INSERT|UPDATE|DELETE|REPLACE)\b|^WITH\b[\s\S]*\b(INSERT|UPDATE|DELETE)\b/i.test(ultima);
      if (cambia) return `Hecho. Filas modificadas por la última sentencia: ${db.getRowsModified()}`;
      if (/^(SELECT|WITH|VALUES|EXPLAIN)\b/i.test(ultima)) return "La consulta no devolvió ninguna fila.";
      return "Hecho.";
    }

    // Ejecuta y pinta el resultado. Devuelve las tablas, o el error como texto.
    function corre(db, sql, salida) {
      const t0 = performance.now();
      try {
        const tablas = db.exec(sql);
        const ms = `${(performance.now() - t0).toFixed(1)} ms`;
        salida.innerHTML = tablas.length
          ? `${tablas.map(hoja).join("")}<p class="apunte">${ms}</p>`
          : `<p class="sql-nota">${sinTabla(db, sql)}</p><p class="apunte">${ms}</p>`;
        return { tablas };
      } catch (e) {
        salida.innerHTML = `<p class="sql-error">Error: ${esc(e.message)}</p>`;
        return { error: e.message };
      }
    }

    // -------------------------------------------------------
    // Laboratorio. En el teléfono tapa toda la pantalla (se cierra
    // también con el botón Atrás); en computadora queda a un lado
    // y se puede seguir leyendo.
    // -------------------------------------------------------
    const lab = $("#lab");
    const labCampo = $("#lab-input");
    const labSalida = $("#lab-out");
    const conTeclado = window.matchMedia("(hover: hover) and (pointer: fine)");
    const pantallaChica = window.matchMedia("(max-width: 759.98px)");

    async function labEjecuta() {
      try { await traeMotor(); } catch { return; }
      const { error } = corre(labDb, limpia(labCampo.value), labSalida);
      if (error && explica(error)) labSalida.insertAdjacentHTML("beforeend", `<p class="sql-nota">${esc(explica(error))}</p>`);
      pintaTablas();
      labSalida.scrollIntoView({ block: "nearest", behavior: suave() });
    }
    function abreLab(sql) {
      if (!lab.open) pantallaChica.matches ? lab.showModal() : lab.show();
      if (sql != null) {
        labCampo.value = sql;
        labSalida.innerHTML = "";
        labEjecuta();
      } else traeMotor().catch(() => {});
      // Con un ejemplo ya escrito, el teclado del teléfono taparía el resultado
      (conTeclado.matches || sql == null ? labCampo : $("#lab-titulo")).focus({ preventScroll: true });
    }
    function cierraLab() {
      if (quieto()) return lab.close();
      lab.classList.add("se-va");
      setTimeout(() => { lab.classList.remove("se-va"); lab.close(); }, 220);
    }
    $("#lab-toggle").addEventListener("click", () => (lab.open ? cierraLab() : abreLab()));
    $("#lab-close").addEventListener("click", cierraLab);
    // En pantallas angostas el botón flotante solo sale durante la lección:
    // más abajo taparía la respuesta o el enlace que sigue. En el examen no sale
    if ("IntersectionObserver" in window) {
      const enLeccion = new IntersectionObserver((xs) => {
        for (const x of xs) x.target.dataset.abajo = x.isIntersecting ? "si" : "";
        $("#lab-toggle").classList.toggle("aparte", !$('.leccion[data-abajo="si"]'));
      }, { rootMargin: "-75% 0px 0px 0px" });
      $$(".parte:not(#examen) .leccion").forEach((l) => enLeccion.observe(l));
    }
    $("#lab-run").addEventListener("click", labEjecuta);
    $("#lab-reset").addEventListener("click", () => {
      if (!labDb) return;
      labDb.close();
      labDb = tiendaNueva();
      pintaTablas();
      labSalida.innerHTML = '<p class="sql-nota sql-nota--bien">Datos restaurados: la tienda vuelve a su estado original.</p>';
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && lab.open && !lab.matches(":modal")) cierraLab(); });
    const conCtrlEnter = (campo, hace) => campo.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); hace(); }
    });
    conCtrlEnter(labCampo, labEjecuta);

    function pintaTablas() {
      const abiertas = new Set($$("details[open]", lab).map((d) => d.dataset.tabla));
      const [tablas] = labDb.exec("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name");
      $("#lab-schema").innerHTML = (tablas ? tablas.values : []).map(([nombre, tipo]) => {
        const id = `"${nombre.replace(/"/g, '""')}"`;
        const [columnas] = labDb.exec(`PRAGMA table_info(${id})`);
        const filas = labDb.exec(`SELECT COUNT(*) FROM ${id}`)[0].values[0][0];
        return `<details data-tabla="${esc(nombre)}"${abiertas.has(nombre) ? " open" : ""}><summary>${esc(nombre)}${tipo === "view" ? " (vista)" : ""} · ${filas}</summary>
          <ul>${(columnas ? columnas.values : []).map((c) => `<li>${esc(c[1])} <span>${esc(c[2] || "")}${c[5] ? " · PK" : ""}</span></li>`).join("")}</ul></details>`;
      }).join("");
    }

    // -------------------------------------------------------
    // Ejemplos de código
    // -------------------------------------------------------
    $$("pre.sql").forEach((pre) => {
      const sql = pre.textContent;
      pre.innerHTML = colorea(sql);
      if (!pre.hasAttribute("data-try")) return;
      const marco = document.createElement("div");
      marco.className = "codigo";
      pre.replaceWith(marco);
      marco.append(pre);
      marco.insertAdjacentHTML("beforeend", '<button type="button" class="probar"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>Probar en el laboratorio</button>');
      marco.lastElementChild.addEventListener("click", () => abreLab(sql));
    });
    $$("[data-try-sql]").forEach((b) => b.addEventListener("click", () => abreLab(b.dataset.trySql)));

    // -------------------------------------------------------
    // Las tablas de la tienda (capítulo 2)
    // -------------------------------------------------------
    $("#sample-tables").innerHTML = Object.entries(SAMPLE).map(([nombre, { cols, rows, pk, fk = [] }]) => {
      const titulo = `${nombre} · ${rows.length} filas (se muestran 5)`;
      const llave = (c) => (c === pk ? ' <span class="llave">PK</span>' : fk.includes(c) ? ' <span class="llave llave--ajena">FK</span>' : "");
      const precio = cols.indexOf("precio");
      const valor = (v, i) => (i === precio ? `<td class="num">${v.toFixed(2)}</td>` : celda(v));
      return `<div class="datos"><p class="datos-titulo">${titulo}</p><div class="datos-hoja" tabindex="0" role="region" aria-label="${titulo}"><table>
        <thead><tr>${cols.map((c) => `<th scope="col">${c}${llave(c)}</th>`).join("")}</tr></thead>
        <tbody>${rows.slice(0, 5).map((f) => `<tr>${f.map(valor).join("")}</tr>`).join("")}</tbody></table></div></div>`;
    }).join("");

    // -------------------------------------------------------
    // Recorrido de una consulta (capítulo 1)
    // -------------------------------------------------------
    {
      const ciudad = $("#demo-city");
      const boton = $("#demo-next");
      const dice = $("#demo-msg");
      const tabla = $("#demo-table");
      const resultado = $("#demo-result");
      const pasos = $$("#demo-pipeline li");
      const clientes = SAMPLE.clientes;
      const deCiudad = (f) => f[2] === ciudad.value;
      let paso = 0;
      let reloj = 0;

      ciudad.innerHTML = [...new Set(clientes.rows.map((f) => f[2]))].map((c) => `<option${c === "Lima" ? " selected" : ""}>${esc(c)}</option>`).join("");

      const QUE_PASA = {
        1: () => "Tu aplicación (una web, una app móvil, un programa) envía este texto al servidor de base de datos por la red. Para el SGBD es solo una cadena de caracteres.",
        2: () => "El parser comprueba que la sintaxis sea válida y que existan la tabla clientes y las columnas nombre y ciudad. Si escribieras SELEC o una columna inexistente, se detendría aquí con un error.",
        3: () => `El optimizador busca el camino más barato. Como no hay índice sobre ciudad, elige un «full table scan»: leer las 8 filas una por una. Con un índice, saltaría directo a '${ciudad.value}'.`,
        4: () => `El motor recorre la tabla y evalúa ciudad = '${ciudad.value}' en cada fila. Verde: cumple la condición. Gris: se descarta.`,
        5: () => "Se proyectan solo las columnas pedidas (nombre y ciudad) y se devuelve el resultado a la aplicación.",
      };

      function empieza() {
        clearInterval(reloj);
        paso = 0;
        boton.disabled = false;
        boton.textContent = "Siguiente paso";
        $("#demo-sql").innerHTML = colorea(`SELECT nombre, ciudad\nFROM clientes\nWHERE ciudad = '${ciudad.value}';`);
        tabla.innerHTML = `<table><thead><tr>${clientes.cols.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${clientes.rows.map((f) => `<tr>${f.map(celda).join("")}</tr>`).join("")}</tbody></table>`;
        pasos.forEach((li) => li.classList.remove("aqui", "pasado"));
        dice.textContent = "Pulsa «Siguiente paso» para empezar.";
        resultado.innerHTML = '<p class="datos-vacio">Aún no hay resultado.</p>';
      }
      function recorre() {
        const filas = $$("tbody tr", tabla);
        let i = 0;
        boton.disabled = true;
        const sigue = () => {
          if (i > 0) filas[i - 1].className = deCiudad(clientes.rows[i - 1]) ? "cumple" : "descartada";
          if (i < filas.length) filas[i].className = "leyendo";
          else {
            clearInterval(reloj);
            boton.disabled = false;
          }
          i++;
        };
        if (quieto()) for (let k = 0; k <= filas.length; k++) sigue();
        else {
          sigue();
          reloj = setInterval(sigue, 420);
        }
      }
      boton.addEventListener("click", () => {
        if (paso === 5) return empieza();
        paso++;
        pasos.forEach((li, i) => {
          li.classList.toggle("aqui", i + 1 === paso);
          li.classList.toggle("pasado", i + 1 < paso);
        });
        dice.textContent = QUE_PASA[paso]();
        if (paso === 4) recorre();
        if (paso === 5) {
          const values = clientes.rows.filter(deCiudad).map((f) => [f[1], f[2]]);
          resultado.innerHTML = $(".datos-hoja", Object.assign(document.createElement("div"), { innerHTML: hoja({ columns: ["nombre", "ciudad"], values }) })).innerHTML;
          resultado.insertAdjacentHTML("beforeend", `<p class="datos-pie">${cuantas(values.length)}</p>`);
          resultado.classList.add("recien");
          boton.textContent = "Volver a empezar";
          resultado.closest(".datos").scrollIntoView({ block: "nearest", behavior: suave() });
        }
      });
      $("#demo-reset").addEventListener("click", empieza);
      ciudad.addEventListener("change", empieza);
      empieza();
    }

    // -------------------------------------------------------
    // Avance: qué se contestó y dónde se guarda
    // -------------------------------------------------------
    const limpio = (v) => ({ quiz: { ...v?.quiz }, ex: { ...v?.ex }, ...(v?.bestExam ? { bestExam: v.bestExam } : {}) });
    let avance = limpio();
    let dueno = null;
    let pendiente = false;
    try {
      const v = JSON.parse(localStorage.getItem(LLAVE));
      if (v) {
        avance = limpio(v);
        dueno = v.d || null;
        pendiente = !!v.p;
      }
    } catch {}
    const persiste = () => { try { localStorage.setItem(LLAVE, JSON.stringify({ ...avance, d: dueno, p: pendiente })); } catch {} };

    async function guarda() {
      pendiente = true;
      persiste();
      if (!window.Cuenta?.usuario()) return;
      const enviado = avance;
      const bien = await window.Cuenta.guardarProgreso(CURSO, "estado", enviado);
      if (!bien || enviado !== avance) return; // se queda pendiente y se sube la próxima vez
      pendiente = false;
      persiste();
    }
    // Cada cambio crea un objeto nuevo: así guarda() sabe si algo cambió mientras subía
    const cambia = (parche) => {
      avance = { ...avance, ...parche };
      guarda();
    };

    // -------------------------------------------------------
    // Preguntas y ejercicios de cada capítulo, de uno en uno
    // -------------------------------------------------------
    const pregunta = (x) => ({ t: "c", q: x.q, o: x.o, a: x.a, e: x.why });
    const esCodigo = (o) => /^[A-Z0-9_ ()'",.%*/:;→…=<>-]+$/.test(o) || /^'.*'$/.test(o) || /\bJOIN\b/.test(o);

    // Compara el resultado de la consulta con el de la solución
    const redondea = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v);
    const ultimas = (tablas, ordenadas) => {
      const filas = tablas.length ? tablas[tablas.length - 1].values.map((f) => JSON.stringify(f.map(redondea))) : [];
      return ordenadas ? filas : filas.sort();
    };
    const columnas = (tablas) => (tablas.length ? tablas[tablas.length - 1].columns.length : 0);

    function revisa(ex, suyaDb, tablas) {
      const buenaDb = tiendaNueva();
      try {
        let buenas = buenaDb.exec(ex.solution);
        let suyas = tablas;
        if (ex.check) {
          buenas = buenaDb.exec(ex.check);
          try { suyas = suyaDb.exec(ex.check); } catch { return "Tu consulta se ejecutó, pero no encuentro lo que pide el ejercicio."; }
        } else if (columnas(suyas) !== columnas(buenas)) {
          return `Revisa las columnas: se esperaban ${columnas(buenas)} y tu consulta devuelve ${columnas(suyas)}.`;
        }
        const a = ultimas(suyas, ex.ordered);
        const b = ultimas(buenas, ex.ordered);
        if (a.length !== b.length) return `Se esperaban ${cuantas(b.length)} y obtuviste ${a.length}.`;
        if (a.some((f, i) => f !== b[i])) return `El número de filas cuadra, pero los valores${ex.ordered ? " o el orden" : ""} no coinciden.`;
        return "";
      } finally {
        buenaDb.close();
      }
    }

    const borradores = {};
    const TABLAS = Object.entries(SAMPLE).map(([nombre, { cols }]) => `<li><b>${nombre}</b> ${cols.join(", ")}</li>`).join("");

    function ejercicioSql(id) {
      const ex = EX[id];
      return {
        q: ex.t,
        etiqueta: "SQL",
        pinta(caja, { logra, casi }) {
          caja.innerHTML = `
            <p>${ex.task}</p>
            <details class="sql-tablas"><summary>Ver las tablas</summary><ul>${TABLAS}</ul><button type="button" class="btn btn--linea" data-sql="datos">Ver sus datos en el laboratorio</button></details>
            <label for="ex-${id}">Tu consulta</label>
            <textarea class="sql-campo" id="ex-${id}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="Escribe aquí tu SQL…"></textarea>
            <div class="sql-botones">
              <button type="button" class="btn" data-sql="corre">Ejecutar y comprobar</button>
              <button type="button" class="btn btn--linea" data-sql="pista">Pista</button>
              <button type="button" class="btn btn--linea" data-sql="solucion">Ver solución</button>
            </div>
            <div class="sql-salida"></div>`;
          const campo = $("textarea", caja);
          const salida = $(".sql-salida", caja);
          campo.value = borradores[id] || "";
          campo.addEventListener("input", () => (borradores[id] = campo.value));

          async function comprueba() {
            const sql = limpia(campo.value);
            if (!sql) {
              salida.innerHTML = '<p class="sql-nota">Escribe una consulta primero.</p>';
              return campo.focus();
            }
            if (!SQL) {
              salida.innerHTML = '<p class="sql-nota">Cargando el motor SQL…</p>';
              try { await traeMotor(); } catch {
                salida.innerHTML = '<p class="sql-error">No se pudo cargar el motor SQL. Revisa tu conexión y vuelve a intentarlo.</p>';
                return;
              }
              if (!caja.isConnected) return;
            }
            const db = tiendaNueva();
            const { tablas, error } = corre(db, sql, salida);
            const falla = error ? "" : revisa(ex, db, tablas);
            db.close();
            if (error) casi({ titulo: "Hay un error", detalle: [esc(explica(error) || "Lee el mensaje: dice cerca de dónde está el problema.")], personaje: "sorpresa" });
            else if (falla) casi({ detalle: [falla] });
            else logra();
          }
          caja.addEventListener("click", (e) => {
            const que = e.target.closest("[data-sql]")?.dataset.sql;
            if (que === "corre") comprueba();
            if (que === "datos") abreLab("SELECT * FROM clientes;\nSELECT * FROM productos;\nSELECT * FROM pedidos;");
            if (que === "pista") salida.innerHTML = `<p class="sql-nota"><strong>Pista:</strong> ${esc(ex.hint)}</p>`;
            if (que === "solucion") salida.innerHTML = `<pre class="sql">${colorea(ex.solution.replace(/; /g, ";\n"))}</pre><p class="apunte">Cópiala, entiéndela y vuelve a escribirla tú: así se aprende.</p>`;
          });
          conCtrlEnter(campo, comprueba);
        },
      };
    }

    const grupos = new Map();
    $$("[data-quiz], [data-sql].ejercicios").forEach((caja) => {
      const { ejercicios: id, quiz } = caja.dataset;
      const preguntas = quiz ? QUIZ[quiz] : [];
      const ids = (caja.dataset.sql || "").split(" ").filter(Boolean);
      const n = preguntas.length;
      const clave = (i) => (i < n ? `${quiz}:${i}` : ids[i - n]);
      grupos.set(id, Ejercicios.grupo({
        caja,
        lista: [...preguntas.map(pregunta), ...ids.map(ejercicioSql)],
        semilla: CURSO + id,
        codigo: esCodigo,
        res(i) {
          if (i >= n) return avance.ex[clave(i)] ? { respuesta: "", correcto: true } : undefined;
          const elegida = avance.quiz[clave(i)];
          return elegida === undefined ? undefined : { respuesta: String(elegida), correcto: elegida === preguntas[i].a };
        },
        anota(i, { respuesta }) {
          if (i < n) cambia({ quiz: { ...avance.quiz, [clave(i)]: Number(respuesta) } });
          else cambia({ ex: { ...avance.ex, [clave(i)]: true } });
        },
        borra() {
          const mias = new Set([...preguntas, ...ids].map((_, i) => clave(i)));
          const sin = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !mias.has(k)));
          cambia({ quiz: sin(avance.quiz), ex: sin(avance.ex) });
        },
        alCambiar: () => vista.pinta(),
        textos: n ? undefined : { numero: (i, de) => `Reto ${i} de ${de}`, final: (de) => `Terminaste los ${de} retos` },
      }));
    });

    // El motor se descarga al acercarse a un bloque con ejercicios de SQL
    if ("IntersectionObserver" in window) {
      const cerca = new IntersectionObserver((xs) => {
        if (!xs.some((x) => x.isIntersecting)) return;
        cerca.disconnect();
        traeMotor().catch(() => {});
      }, { rootMargin: "400px" });
      $$(".ejercicios[data-sql]").forEach((caja) => cerca.observe(caja));
    }

    // -------------------------------------------------------
    // Examen: diez preguntas al azar. No cuenta para el avance;
    // solo se guarda la mejor nota.
    // -------------------------------------------------------
    const bolsa = Object.values(QUIZ).flat().concat(EXTRA).map(pregunta);
    function sortea() {
      const todas = [...bolsa];
      for (let i = todas.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [todas[i], todas[j]] = [todas[j], todas[i]];
      }
      return todas.slice(0, 10);
    }
    let contestadas = [];
    const examen = Ejercicios.grupo({
      caja: $('[data-ejercicios="examen"]'),
      lista: sortea(),
      semilla: String(Math.random()),
      codigo: esCodigo,
      res: (i) => contestadas[i],
      anota: (i, valor) => (contestadas[i] = valor),
      borra() {
        contestadas = [];
        return sortea();
      },
      alCambiar() {
        const nota = examen.correctos();
        if (examen.contestados() === 10 && nota > (avance.bestExam || 0)) cambia({ bestExam: nota });
        pintaNota();
      },
      textos: {
        numero: (i, n) => `Pregunta ${i} de ${n}`,
        reinicia: "Nuevo examen",
        seguro: () => "¿Cambiar las 10 preguntas?",
        listo: "Examen nuevo, con otras diez preguntas.",
        final: () => "Tu nota",
        mensaje: (ok) => (ok === 10 ? "¡Perfecto! Dominas lo básico." : ok >= 8 ? "Muy bien. Repasa los fallos." : ok >= 5 ? "Aprobado. Vuelve a los capítulos donde fallaste." : "Toca repasar. Relee los capítulos y repite."),
        otra: "Nuevo examen",
        reintenta: "",
      },
    });
    function pintaNota() {
      $("#examen-nota").textContent = avance.bestExam ? `Tu mejor nota: ${avance.bestExam} de 10.` : "Al terminar verás aquí tu mejor nota.";
    }

    // -------------------------------------------------------
    // Capítulos, avance y cierre
    // -------------------------------------------------------
    const total = [...grupos.values()].reduce((n, g) => n + g.total(), 0);
    const vista = Ejercicios.partes({
      recuerda: `${LLAVE}:seccion`,
      total,
      estado(parte) {
        const g = grupos.get(parte.id);
        return { hechos: g ? g.contestados() : 0, total: g ? g.total() : 0 };
      },
      cierre({ abierta, sigue, lista, pendiente: falta }) {
        const { numero } = abierta.dataset;
        const logro = numero ? `¡Capítulo ${numero} <br>terminado!` : "¡Terminaste <br>los retos!";
        const anterior = $("#cierre-anterior");
        const previa = abierta.previousElementSibling;
        anterior.hidden = !previa;
        if (previa) anterior.innerHTML = `Antes: <a href="#${previa.id}">${previa.dataset.nombre}</a>`;
        if (!sigue) return {
          titulo: "¿Qué curso <br>sigue?",
          frase: falta ? `O termina lo que te falta de «${falta.dataset.nombre}».` : "Hay seis, todos gratis y en español:",
          texto: "Ver todos los cursos",
          destino: "index.html#cursos",
        };
        const invita = {
          retos: ["¿Vamos a <br>los retos?", "Nueve ejercicios más difíciles:"],
          examen: ["¿Listo para <br>el examen?", "Diez preguntas al azar:"],
          chuleta: ["Llévate <br>la chuleta", "Todos los comandos, en un solo lugar:"],
        }[sigue.id] || [`¿Vamos al <br>capítulo ${sigue.dataset.numero}?`, "Sigue con:"];
        return { titulo: lista ? logro : invita[0], frase: invita[1], texto: sigue.dataset.nombre, destino: "#" + sigue.id };
      },
    });
    pintaNota();

    const refresca = () => {
      grupos.forEach((g) => g.refresca());
      vista.pinta();
      pintaNota();
    };

    const borraTodo = $("#reset-progress");
    let seguro = 0;
    const calma = () => { clearTimeout(seguro); seguro = 0; borraTodo.classList.remove("seguro"); };
    borraTodo.addEventListener("click", () => {
      if (!seguro) {
        borraTodo.textContent = "¿Seguro? Pulsa otra vez";
        borraTodo.classList.add("seguro");
        seguro = setTimeout(() => { calma(); borraTodo.textContent = "Borrar mi progreso"; }, 4000);
        return;
      }
      calma();
      avance = limpio();
      guarda();
      refresca();
      borraTodo.textContent = "Progreso borrado";
    });

    Ejercicios.cuenta({
      // Al entrar con la cuenta se juntan los dos avances. Si una pregunta está
      // en ambos lados gana la cuenta, salvo que lo de aquí falte por subir.
      async entra(usuario) {
        const mapa = await window.Cuenta.cargarProgreso(CURSO);
        if (window.Cuenta.usuario()?.id !== usuario.id || mapa.error) return;
        const nube = limpio(mapa.get("estado"));
        const local = dueno && dueno !== usuario.id ? limpio() : avance;
        const [debajo, encima] = pendiente && dueno === usuario.id ? [nube, local] : [local, nube];
        const juntos = limpio({ quiz: { ...debajo.quiz, ...encima.quiz }, ex: { ...local.ex, ...nube.ex }, bestExam: Math.max(local.bestExam || 0, nube.bestExam || 0) });
        const igual = (a, b) => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);
        avance = juntos;
        dueno = usuario.id;
        if (igual(juntos.quiz, nube.quiz) && igual(juntos.ex, nube.ex) && juntos.bestExam === nube.bestExam) {
          pendiente = false;
          persiste();
        } else guarda();
        refresca();
      },
      // Al salir, el avance se queda en la cuenta y se quita de este navegador
      sale() {
        if (pendiente) return;
        avance = limpio();
        dueno = null;
        persiste();
        refresca();
      },
    });

    // -------------------------------------------------------
    // Chuleta con buscador
    // -------------------------------------------------------
    const sinAcentos = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    function chuleta(busca = "") {
      const q = sinAcentos(busca.trim());
      const filas = CHEAT.filter((f) => sinAcentos(f.join(" ")).includes(q));
      $("#cheat-body").innerHTML = filas.length
        ? filas.map(([que, hace, ejemplo]) => `<tr role="row"><th scope="row" role="rowheader"><code>${esc(que)}</code></th><td role="cell">${esc(hace)}</td><td role="cell"><code>${esc(ejemplo)}</code></td></tr>`).join("")
        : `<tr role="row"><td role="cell" colspan="3">No hay comandos que coincidan con «${esc(busca.trim())}».</td></tr>`;
    }
    $("#cheat-q").addEventListener("input", (e) => chuleta(e.target.value));
    chuleta();
  }

  return { iniciar };
})();
