# RunEvent: plantilla web para carreras de ruta y trail

Plantilla **open source** para el sitio web de una carrera: inscripción, rutas con mapa,
resultados, calculadoras para corredores e información del evento. Se adapta a otro evento
**cambiando solo los datos** de `src/data/` y los GPX de `public/routes/`, sin tocar componentes.

Creada por [CoderHN](https://coderhn.dev), agencia digital de Honduras. La demo publicada
(**runevent.coderhn.dev**) muestra un evento **ficticio**: la *Carrera Valle de Neblina 2027*.

> ¿Organizas una carrera y prefieres que te la configuremos? Escríbenos desde la demo
> («Esta web puede ser tuya»). ¿Tienes equipo técnico? Úsala gratis: es MIT.

---

## Índice

- [Qué incluye](#qué-incluye)
- [Stack](#stack)
- [Empezar](#empezar)
- [Estructura](#estructura)
- [Crear un evento nuevo](#crear-un-evento-nuevo)
- [Agregar o cambiar una ruta (GPX)](#agregar-o-cambiar-una-ruta-gpx)
- [Actualizar resultados](#actualizar-resultados)
- [Imagen para redes (Open Graph)](#imagen-para-redes-open-graph)
- [Usarla para un cliente real (quitar la demo)](#usarla-para-un-cliente-real-quitar-la-demo)
- [Despliegue en Netlify](#despliegue-en-netlify)
- [Calculadoras: fórmulas y pruebas](#calculadoras-fórmulas-y-pruebas)
- [Rendimiento y accesibilidad](#rendimiento-y-accesibilidad)
- [Decisiones tomadas](#decisiones-tomadas)
- [Pendiente y placeholders](#pendiente-y-placeholders)
- [Auditoría de Alpha Running Club](#auditoría-de-alpha-running-club)
- [Repositorios](#repositorios)
- [Licencia](#licencia)

## Qué incluye

| Página | Ruta | Detalle |
| --- | --- | --- |
| Inicio | `/` | Hero con fecha, lugar y cuenta regresiva; distancias con precio y cupo; ruta destacada con perfil; patrocinadores; FAQ corta |
| Categorías y precios | `/categorias/` | Precio, cupo (estático), edad mínima, tiempo límite, categorías por edad y rama, qué incluye el kit |
| Rutas | `/rutas/` y `/rutas/<id>/` | Mapa Leaflet + OpenStreetMap, perfil de elevación, desnivel +/−, hidratación, salida/meta, descarga del GPX |
| Inscripción | `/inscripcion/` | Isla Vue: primero la **exoneración** (sin aceptarla no se muestra el formulario), luego los datos. Guarda en base de datos, reserva el cupo y abre la pasarela de pago. Ver [docs/backend-inscripciones.md](docs/backend-inscripciones.md) |
| Pago | `/pago/<id>/` | Estado de la inscripción, reintento de pago, instrucciones de transferencia y comprobante. Ver [docs/pasarela-de-pago.md](docs/pasarela-de-pago.md) |
| Panel | `/admin/` | Isla Vue con contraseña: inscritos, cupos, ingresos, medallas por distancia, camisetas por corte y talla, edades, procedencia, clubes, menores, salud y CSV. Ver [docs/panel-y-reportes.md](docs/panel-y-reportes.md) |
| Resultados | `/resultados/` | Búsqueda por nombre o dorsal, filtros por distancia, rama y categoría, orden por tiempo, filtros compartibles por URL, tarjetas en móvil |
| Calculadoras | `/calculadoras/` | Ritmo/tiempo/distancia, predictor de Riegel, parciales por km (constante o segunda mitad más rápida), zonas Karvonen, VO₂máx estimado |
| Info del corredor | `/informacion/` | Entrega de kits, programa del día, estacionamiento, FAQ, contacto |
| Reglamento y privacidad | `/reglamento/`, `/privacidad/` | Texto de ejemplo, marcado como demo |
| Cómo funciona | `/como-funciona/` | Qué incluye la plantilla, qué se personaliza y en cuánto tiempo |

Además: franja «Demo», franja comercial con WhatsApp, JSON-LD `SportsEvent` con una oferta por
categoría, Open Graph 1200×630, canonical, `lang="es-HN"`, sitemap, `robots.txt` y página 404.

## Stack

- [Astro 5](https://astro.build) (sitio 100 % estático) + TypeScript estricto
- [Tailwind CSS 4](https://tailwindcss.com) (configuración en CSS)
- [Leaflet](https://leafletjs.com) + mosaicos de OpenStreetMap (sin API key)
- [Vue 3](https://vuejs.org) en islas de Astro (`@astrojs/vue`): formulario de inscripción y panel
- Servidor bajo demanda solo en inscripción, pagos, panel y `/api` (`@astrojs/netlify`); el resto sigue siendo estático
- PostgreSQL ([Supabase](https://supabase.com) u otro) con el driver [`postgres`](https://github.com/porsager/postgres); sin base de datos, memoria (demo)
- [Vitest](https://vitest.dev) para las fórmulas, la validación, los reportes y el flujo de pago
- Despliegue en [Netlify](https://www.netlify.com)

JavaScript en el navegador **solo** donde hace falta: cuenta regresiva, mapa (Leaflet se descarga
cuando el mapa entra en pantalla), calculadoras, filtros de resultados y formulario. El perfil de
elevación es un SVG generado en el build: no necesita JS.

## Empezar

Requisitos: Node 22 o superior (ver `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:4321
npm test           # pruebas de las fórmulas y del contraste de colores
npm run build      # astro check + build a dist/
npm run preview    # sirve dist/
```

## Estructura

```text
src/
  data/                 ← TODO el contenido del evento vive aquí
    event.ts            nombre, fecha, lugar, colores, logo, contacto, pagos, kits, estacionamiento
    categories.ts       distancias, precio, cupo, edades, hora de salida, puntos de la ruta
    results.json        resultados de una edición pasada
    faq.ts              preguntas frecuentes (home: true = aparece en el inicio)
    schedule.ts         programa del día
    sponsors.ts         patrocinadores por nivel
    site.ts             navegación, modo demo y franja comercial
    waiver.ts           exoneración de responsabilidad (texto + versión)
    types.ts            tipos de todo lo anterior
  lib/
    calc.ts             fórmulas de las calculadoras (funciones puras)
    gpx.ts              lectura de GPX en el build: distancia, desnivel, perfil, puntos
    format.ts           fechas, dinero y distancias en es-HN
    seo.ts              JSON-LD SportsEvent
    registration.ts     modelo y validación de la inscripción (navegador y servidor)
    reports.ts          reportes del panel y CSV
  server/               solo servidor: store/ (Postgres, memoria), payments/, auth, reglas de negocio
  components/           componentes sin textos del evento
    registration/       isla Vue del formulario
    admin/              isla Vue del panel
  layouts/Base.astro    <head> (SEO, OG, colores de marca) + franjas + header/footer
  pages/                una página por sección (+ pago/, admin/ y api/ bajo demanda)
db/schema.sql           esquema PostgreSQL / Supabase
docs/                   backend, pasarela de pago, panel y reportes
public/
  routes/<id>.gpx       un GPX por distancia (el nombre = id de la categoría)
  sponsors/             logos de patrocinadores
  logo.svg, favicon.svg, og.png, hero-placeholder.svg
scripts/                generadores e importadores (ver abajo)
tests/                  fórmulas, inscripción y reportes; postgres.test.ts con TEST_DATABASE_URL
```

## Crear un evento nuevo

1. **`src/data/event.ts`**: nombre, edición, fecha (`startDate` en ISO con zona horaria,
   p. ej. `2027-03-14T05:30:00-06:00`), lugar con coordenadas, organizador, contacto
   (`whatsapp` solo dígitos con código de país), métodos de pago, entrega de kits y estacionamiento.
2. **Colores** (`event.colors`): se inyectan como variables CSS en `Base.astro`, así que todo el
   sitio se recolorea solo. `npm test` comprueba que las combinaciones de texto/fondo cumplan
   contraste **AA (≥ 4.5:1)**: si eliges un color que no cumple, la prueba falla y te dice cuál.
3. **`src/data/categories.ts`**: una entrada por distancia. El `id` (`5k`, `10k`, `21k`…) es
   también la URL de la ruta y el nombre del GPX. `waypoints` son los puntos de la ruta por km
   (salida, meta, hidratación, médico, referencia).
4. **`faq.ts`, `schedule.ts`, `sponsors.ts`**: textos y listas. Los logos de patrocinadores van en
   `public/sponsors/`.
5. **Logo y favicon**: reemplaza `public/logo.svg` y `public/favicon.svg`.
6. **Foto principal**: pon tu imagen en `public/` y actualiza `event.hero` (`isPlaceholder: false`).
7. **Rutas y resultados**: ver las dos secciones siguientes.
8. **Imagen para redes**: `npm run gen:og`.
9. **Textos legales**: el reglamento (`src/pages/reglamento.astro`) y la política de privacidad
   (`src/pages/privacidad.astro`) son texto de ejemplo. Toman datos de `src/data/` (categorías,
   fechas, organizador), pero la redacción hay que revisarla para cada evento.

Ningún componente tiene textos ni valores del evento: si algo no se puede cambiar desde
`src/data/`, es un error. Repórtalo.

## Agregar o cambiar una ruta (GPX)

1. Exporta el recorrido oficial como GPX (Strava, Garmin Connect, Komoot, Wikiloc, gpx.studio…).
   Debe tener puntos `<trkpt>` o `<rtept>` y, para el perfil, `<ele>` (altitud).
2. Guárdalo como `public/routes/<id>.gpx`, con el mismo `id` que su categoría.
3. Ajusta los `waypoints` de esa categoría en `categories.ts` (km de hidratación, etc.).
   Se ubican sobre el trazado proporcionalmente a la distancia oficial, así que funcionan
   aunque el GPX mida un poco más o menos.
4. `npm run build`. La distancia, el desnivel (con umbral de 2 m para filtrar ruido del GPS),
   la altitud mínima/máxima y el perfil se calculan solos.

Los GPX de la demo son **sintéticos** (`npm run gen:routes`): bucles alrededor de Valle de
Ángeles que no siguen calles reales.

## Actualizar resultados

Opción A, desde el CSV del cronometrador:

```bash
npm run import:results -- ruta/a/resultados.csv
```

El CSV (coma o punto y coma) necesita estas columnas:

```csv
dorsal,nombre,distancia,rama,categoria,tiempo
2015,María López,10k,F,libre,0:48:45
```

`distancia` es el `id` de la categoría; `categoria` es el `id` del grupo de edad
(`juvenil`, `libre`, `master`…); `rama` es `F` o `M`. Las filas con errores se listan y no se importan.

Opción B: editar `src/data/results.json` a mano (tiempo en segundos). Cambia también
`site.resultsEdition`. Las posiciones general y por rama, y el ritmo, se calculan en el build.

Los resultados de la demo son ficticios (`npm run gen:results`).

## Imagen para redes (Open Graph)

`npm run gen:og` genera `public/og.png` (1200×630) con el nombre, la fecha y el lugar del evento,
y los colores de marca. Vuelve a ejecutarlo cada vez que cambies `event.ts` y sube el PNG al repo.
(Requiere Node 22.18+ porque lee los `.ts` de datos directamente.)

## Usarla para un cliente real (quitar la demo)

En `src/data/site.ts`:

- `demo.enabled = false` quita la franja «Demo» y los avisos de datos ficticios.
- `sales.enabled = false` quita la franja comercial de CoderHN.
- Cambia `repoUrl` o quita el enlace del pie si no aplica.

Para inscripciones reales hacen falta además base de datos, contraseña del panel y pasarela (o
pago manual): sigue la lista de comprobación de
[docs/backend-inscripciones.md](docs/backend-inscripciones.md#producción-lista-de-comprobación).
También una exoneración, un reglamento y una política de privacidad revisados por un abogado.

## Despliegue en Netlify

`netlify.toml` ya define el comando (`npm run build`), la carpeta (`dist`), Node 22, caché
inmutable para `/_astro/*` y cabeceras de seguridad básicas.

1. En Netlify: *Add new site → Import from Git* y elige el repositorio.
2. Variable de entorno opcional `SITE_URL` (p. ej. `https://micarrera.com`): se usa en canonical,
   Open Graph, sitemap y `robots.txt`. Por defecto es `https://runevent.coderhn.dev`.
3. Dominio: en *Domain management* agrega tu dominio o subdominio.

## Calculadoras: fórmulas y pruebas

Todas están en `src/lib/calc.ts` y se prueban en `tests/calc.test.ts` (`npm test`). La página
muestra siempre: *«Estimaciones orientativas, no sustituyen consejo médico ni de un entrenador»*.

| Calculadora | Fórmula |
| --- | --- |
| Ritmo / tiempo / distancia | ritmo = tiempo / distancia (se llenan dos campos y se calcula el tercero) |
| Predictor (Riegel) | T₂ = T₁ × (D₂ / D₁)^1.06 |
| Parciales | Ritmo medio; con «segunda mitad más rápida», 1.ª mitad × (1 + X %) y 2.ª × (1 − X %): el total no cambia. Los km que cruzan la mitad se reparten exactamente |
| Zonas FC (Karvonen) | objetivo = (FCmáx − FCreposo) × %intensidad + FCreposo. FCmáx manual o estimada con Tanaka (208 − 0.7 × edad), marcada como aproximada |
| VO₂máx estimado (Daniels y Gilbert, 1979) | VO2 = −4.60 + 0.182258·v + 0.000104·v²; %VO2máx = 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t); VO₂máx estimado = VO2 / %VO2máx (v en m/min, t en min). Los tiempos equivalentes se obtienen invirtiendo la fórmula por bisección |

**Validación del VO₂máx estimado.** Las pruebas comparan la fórmula con las tablas de equivalencias
publicadas en *Daniels' Running Formula* para los índices 40, 50, 55 y 60 en 5K, 10K, medio maratón
y maratón (16 casos, tolerancia ±0.3). La fila 50 (5K 19:57, 10K 41:21, medio 1:31:35, maratón 3:10:49)
y la fila 55 se contrastaron con tablas públicas. Los valores también se recalcularon aparte
en Python con las mismas fórmulas: 5K en 19:57 → 49.95.

Resultado actual: **42 pruebas, todas en verde** (formato de tiempos, ritmo, Riegel, parciales,
Karvonen, VO₂máx estimado, edad el día de la carrera y contraste de los colores de marca).

## Rendimiento y accesibilidad

> Las mediciones de abajo son anteriores al backend de inscripciones. `/inscripcion/` ahora se
> sirve bajo demanda y carga Vue: no se ha vuelto a medir (el rendimiento quedó en segundo plano
> en esta etapa).

Lighthouse 13 en **móvil** (emulación por defecto: Moto G Power, 4× CPU, 4G lenta). En local,
contra `npm run preview`:

<!-- LIGHTHOUSE:START -->
Medición del 7 de diciembre de 2026, mediana de 3 corridas por página:

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 100 | 100 | 100 | 100 | 0.8 s | 30 ms | 0 |
| `/categorias/` | 100 | 100 | 100 | 100 | 0.6 s | 0 ms | 0 |
| `/rutas/` | 100 | 100 | 100 | 100 | 0.6 s | 40 ms | 0 |
| `/rutas/21k/` | 99 | 100 | 96 | 100 | 2.3 s | 40 ms | 0 |
| `/resultados/` | 100 | 100 | 100 | 100 | 0.8 s | 70 ms | 0 |
| `/calculadoras/` | 100 | 100 | 100 | 100 | 0.8 s | 0 ms | 0 |
| `/inscripcion/` | 100 | 100 | 100 | 100 | 0.7 s | 0 ms | 0 |
| `/informacion/` | 100 | 100 | 100 | 100 | 0.6 s | 40 ms | 0 |
| `/como-funciona/` | 100 | 100 | 100 | 100 | 0.6 s | 10 ms | 0 |

**En producción** (`https://runevent.coderhn.dev`, Netlify), mismo método:

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 96 | 100 | 100 | 100 | 0.8 s | 240 ms | 0.003 |
| `/rutas/21k/` | 97 | 100 | 96 | 100 | 2.2 s | 140 ms | 0 |
| `/resultados/` | 100 | 100 | 100 | 100 | 1.1 s | 90 ms | 0.003 |
| `/calculadoras/` | 100 | 100 | 100 | 100 | 0.9 s | 50 ms | 0 |
| `/inscripcion/` | 100 | 100 | 100 | 100 | 0.9 s | 20 ms | 0.003 |

Con la máquina cargada (*benchmarkIndex* ~700–1000 en vez de ~2200–3100), el rendimiento de
algunas páginas bajó a 71–85 en corridas anteriores, por el tiempo de estilo y layout. Las
optimizaciones aplicadas por eso: fuente de títulos estática y precargada, texto con fuentes del
sistema, cabecera sin `backdrop-filter` y `contain` en la cuenta regresiva (que se actualiza cada
segundo).
<!-- LIGHTHOUSE:END -->

Notas:

- La medición local depende de la carga de la máquina (Lighthouse reporta un *benchmarkIndex*).
  Con la máquina ocupada (índice bajo) la puntuación de rendimiento cae aunque el sitio no cambie.
  Mídelo también sobre la URL publicada con [PageSpeed Insights](https://pagespeed.web.dev).
- En `/rutas/*`, «Buenas prácticas» marca los mosaicos de OpenStreetMap como imágenes de baja
  resolución en pantallas de alta densidad. Pedir mosaicos retina multiplicaría las peticiones a
  los servidores de OSM, así que se dejó así.
- Accesibilidad: contraste AA verificado por pruebas, enlace «Saltar al contenido», foco visible,
  etiquetas y mensajes de error asociados (`aria-describedby`, `aria-invalid`) en el formulario,
  resumen de errores con foco, `alt` en imágenes, tablas con `caption` y `scope`, y menú móvil sin
  JS (`<details>`).

## Decisiones tomadas

Cuando algo era ambiguo se eligió la opción más simple:

- **Astro 5** (como pide el brief), aunque ya existe Astro 7. Subir de versión no debería
  afectar a los datos. Por compatibilidad con Astro 5 se fijó `@astrojs/language-server@2.16.16`
  (la 2.17 rompe `astro check`), y en `astro.config.mjs` el plugin de Tailwind lleva un *cast*
  de tipos (Tailwind 4.3 tipa contra Vite 7; Astro 5 usa Vite 6).
- **Sin el nombre comercial del índice de Daniels** (es marca registrada): la calculadora se llama
  «VO₂máx estimado». Usa las ecuaciones publicadas por Daniels y Gilbert, citadas como fuente.
- **Tipografía**: texto con fuentes del sistema y títulos con *Archivo Narrow* 700 (estática,
  ~20 KB, precargada). Una fuente variable con eje de anchura multiplicaba el coste de layout en móvil.
- **Un archivo TS por tipo de dato** en vez de *content collections*: se edita igual, se tipa
  igual y no hace falta aprender el API de colecciones.
- **Perfil de elevación en SVG estático** (build) en vez de un gráfico con JS.
- **Edad**: la que cumple el corredor el día de la carrera (habitual en reglamentos).
- **Zonas de FC**: 5 zonas de 50 % a 100 % de la reserva cardíaca, contiguas (el máximo de una
  zona es el mínimo de la siguiente), para evitar los huecos que tenía Alpha.
- **FC máxima por edad**: Tanaka (208 − 0.7·edad), más precisa que 220 − edad, y siempre marcada
  como aproximada.
- **WhatsApp de la demo**: los mensajes del formulario y del contacto llegan al número de CoderHN,
  para que nadie envíe datos a un número ficticio que podría ser de otra persona.
- **Documento**: DNI hondureño (13 dígitos, con o sin guiones) o pasaporte (6–12 alfanuméricos).
  El campo de salud es opcional y **no** se incluye en el mensaje de WhatsApp.
- **Resultados sin paginar**: 380 filas renderizadas en el HTML y filtradas en el navegador;
  funcionan sin JS (se ven todas). Para miles de filas, conviene paginar o separar por distancia.

## Pendiente y placeholders

Placeholders, marcados en el sitio:

- Evento, organizador, patrocinadores (logos propios), corredores y resultados: **ficticios**.
- Rutas GPX **sintéticas**: no siguen calles reales.
- Imagen principal: ilustración de curvas de nivel marcada «Imagen de muestra». Falta fotografía real.
- Cuentas bancarias de ejemplo (`0000-0000-0000`) y correo `inscripciones@example.com`.
- Reglamento, exoneración y política de privacidad: texto de ejemplo marcado como demo.
- Redes sociales del evento: el array `event.social` está vacío (el pie las muestra si se agregan).

Pendiente:

- Abrir el pull request de `feat/inscripciones-backend` hacia `main` (la rama ya está en GitHub:
  <https://github.com/oscarblanco86/runevent/pull/new/feat/inscripciones-backend>). Borrar este punto al fusionar.
- Cupos en tiempo real en inicio y `/categorias/` (son estáticos; `/inscripcion/` y el panel sí usan la base de datos).
- Correo de confirmación, asignación de dorsales y pasarela real (hay contrato y simulación: ver docs).
- Versión en inglés (no se pidió; la estructura de `src/data/` lo permitiría).
- Fotografía real del evento y del recorrido.

## Auditoría de Alpha Running Club

Se revisó la instancia publicada en `alpharunningclubhn.coderhn.dev` (no se tuvo acceso a su
código fuente). Resumen:

| Aspecto | Alpha | En RunEvent |
| --- | --- | --- |
| Stack | Astro 6 + Tailwind 4, isla de ruta que recibe `gpxUrl` | **Se conserva** el enfoque (Astro + Tailwind + GPX por distancia) |
| SEO | Títulos por página, OG 1200×630, `og:locale es_HN` | **Se conserva** y se completa: `lang="es-HN"` (Alpha usa `es`), canonical, descripción por página, JSON-LD `SportsEvent`, sitemap |
| Calculadora | Zonas Karvonen + predicción Riegel desde el último 5K, FCmáx = 220 − edad | **Se reutiliza la idea** y se amplía: 5 calculadoras con pruebas; zonas sin huecos (Alpha deja 167 ppm sin zona); FCmáx manual o Tanaka marcada como aproximada |
| Rutas | Páginas por distancia con estrategia por km | Se añade mapa interactivo, perfil SVG, desnivel, hidratación y descarga del GPX. Se corrige el tipo de error de Alpha (un tramo «km 9.5 a 10.5» en una 10K): los puntos se ubican por km sobre el trazado |
| Datos | Nombres de marca, ciudad, redes, carrera y slugs (`laprensa20265k`…) escritos en el código; un *handle* de TikTok con errata | **Se reemplaza** por `src/data/`: slugs = `id` de la categoría, nada escrito en los componentes |
| Contenido | Encabezados con emojis, `alt="Logo"` genéricos | Jerarquía tipográfica sin emojis, `alt` descriptivos |
| Faltaba | Inscripción, resultados, FAQ, patrocinadores, WhatsApp, fecha y cuenta regresiva | Incluidos |

Para migrar Alpha a esta plantilla: copiar sus GPX a `public/routes/`, pasar sus textos y
colores (acento `#22c55e`) a `src/data/`, y apagar `demo` y `sales`. El verde `#22c55e` no cumple
AA con texto blanco: las pruebas de contraste lo detectan y obligan a oscurecerlo.

## Repositorios

El código vive en dos remotos con el mismo contenido:

- `github.com/coderhn-dev/runevent` (organización CoderHN, referencia pública)
- `github.com/oscarblanco86/runevent` (cuenta personal, la que despliega Netlify)

```bash
git remote -v                # origin = personal, coderhn = organización
git push origin main && git push coderhn main
```

## Contribuir

Se aceptan issues y pull requests. Antes de enviar: `npm test` y `npm run build` sin errores.
Commits con [Conventional Commits](https://www.conventionalcommits.org/es/) (`feat:`, `fix:`, `chore:`…).

## Licencia

[MIT](./LICENSE) © CoderHN. Los datos del evento de la demo son ficticios; los mosaicos del mapa
son © colaboradores de OpenStreetMap.
