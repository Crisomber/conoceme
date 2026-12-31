# Conóceme · Crisomber

Página personal y cursos gratis de programación e inglés, en español: https://crisomber.github.io/conoceme/

Es una página estática: HTML, CSS y JavaScript sin librerías ni pasos de compilación. Se publica con GitHub Pages desde la rama `main`.

## Páginas

| Archivo | Qué es |
|---|---|
| `index.html` | Inicio: portada con el personaje, videos, cursos, sobre mí y contacto |
| `base-de-datos.html` | Bases de datos y SQL: 10 capítulos, 40 preguntas, 24 ejercicios que se ejecutan de verdad, laboratorio, examen y chuleta |
| `ingles.html`, `fundamentos.html`, `html-css.html`, `javascript.html`, `git-github.html` | Un curso por página, en tres partes, con 60 ejercicios |
| `404.html` | Lo que se ve cuando un enlace no existe. Si la página cambia de dirección, hay que cambiar su `<base>` |

## Archivos compartidos

| Archivo | Qué hace |
|---|---|
| `css/marca.css` | Colores, letra, rayos, botones, globos y animaciones. Va siempre primero |
| `css/global.css` | Header, menú del teléfono, interruptor de tema y cuenta |
| `css/inicio.css` · `css/curso.css` · `css/base-de-datos.css` | Estilos de cada tipo de página |
| `js/tema.js` | Tema claro u oscuro. Se carga en el `<head>` |
| `js/global.js` | Header que se esconde al bajar, menú, entradas al hacer scroll, personita y botón «Pausar animaciones» |
| `js/vivo.js` | El personaje de la portada: saluda, parpadea y sigue el cursor o el dedo |
| `js/inicio.js` | Filtros y vista rápida de los videos, avance en las tarjetas y personaje en 3D |
| `js/personita.js` | La personita que se asoma. Se descarga solo cuando hace falta |
| `js/ejercicios.js` | Los ejercicios de uno en uno, las partes del curso y el avance |
| `js/base-de-datos.js` | Laboratorio SQL, examen, recorrido de una consulta y chuleta |
| `js/auth.js` | Cuenta y avance en la nube |

Al cambiar un archivo de `css/` o `js/`, sube también su número (`?v=2`) en las páginas que lo usan, para que nadie se quede con la copia anterior.

## Tareas frecuentes

- **Añadir un video:** en `index.html`, copia un `<li class="video">` y cambia el enlace, el título, el tema (Historias, Duelos, Explicaciones o Comunidad) y la duración. Sus imágenes van en `img/videos/`: `nombre-320.webp`, `nombre-560.webp` y tres capturas, `nombre-c1.webp` a `nombre-c3.webp`.
- **Añadir un curso:** copia una de las cinco páginas de curso, cambia los textos y su `DATA`, y añade su tarjeta en `index.html`.
- **Escribir un ejercicio:** en el `DATA` de la página. `{t: "c", q, o: [opciones], a: 0, e}` es de elegir y `{t: "f", q: "Un ___ en la frase", h: "pista", a: ["respuesta", "otra válida"], e}` es de escribir. `e` es la explicación. Las opciones se mezclan solas.

No cambies el orden de los ejercicios ni borres uno del medio: el avance guardado de cada persona se reconoce por su posición. Los nuevos van al final.

## Animaciones

Todo se queda quieto si el sistema de la persona pide menos movimiento o si usa «Pausar animaciones», al pie de la página. Lo que se anime tiene que respetar `data-quieto` en `<html>`.

## Cuenta y avance (Supabase)

Sin cuenta, todo funciona y el avance se guarda en el navegador. Con cuenta, además se guarda en [Supabase](https://supabase.com) y sigue a la persona en otros dispositivos.

- `js/auth.js` añade el botón de la cuenta en los headers con `data-boton-cuenta` y ofrece `window.Cuenta`: `usuario()`, `alCambiar(cb)`, `guardarProgreso(curso, clave, valor)`, `cargarProgreso(curso)` y `borrarProgreso(curso, prefijoClave)`.
- Hay una sola tabla, `progreso` (`user_id, curso, clave, valor jsonb`), con Row Level Security: cada quien solo lee y escribe lo suyo.
- `curso` es el nombre de la página sin `.html`. En los cursos por partes, cada respuesta es una fila con clave `<parte>:<índice>`. En Bases de datos hay una sola fila, con clave `estado`.
- En el navegador se usan las claves `<curso>-avance` y `bd-desde-cero-v1`. Lo que no se pudo subir queda marcado y se vuelve a intentar.

## Créditos

- Tux: Larry Ewing y The GIMP. Logo de Git: Jason Long, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), modificado. Estos créditos son obligatorios y están al pie de la página.
- Letras Archivo y JetBrains Mono, con licencia SIL OFL 1.1 (`fuentes/`). Están recortadas a letras latinas y a los grosores que se usan.
- El laboratorio usa [sql.js](https://sql.js.org) (SQLite en el navegador).
- Personaje, íconos, portadas y videos: Crisomber.
