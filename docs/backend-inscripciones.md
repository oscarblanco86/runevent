# Backend de inscripciones

Inscripción con base de datos, exoneración obligatoria, reserva de cupo, pago (pasarela o
manual) y panel para la organización. Funciona con **Supabase**, con **cualquier PostgreSQL**
o, sin base de datos, en **memoria** (demo y desarrollo).

- Pasarela de pago: [`pasarela-de-pago.md`](./pasarela-de-pago.md)
- Panel y reportes: [`panel-y-reportes.md`](./panel-y-reportes.md)

## Índice

- [Arquitectura](#arquitectura)
- [Flujo del corredor](#flujo-del-corredor)
- [Exoneración (descargo)](#exoneración-descargo)
- [Datos que se piden y por qué](#datos-que-se-piden-y-por-qué)
- [Cupos y estados](#cupos-y-estados)
- [Puesta en marcha](#puesta-en-marcha)
- [API](#api)
- [Seguridad](#seguridad)
- [Usar otra base de datos](#usar-otra-base-de-datos)
- [Pruebas](#pruebas)
- [Límites conocidos](#límites-conocidos)

## Arquitectura

```text
Navegador                         Servidor (Astro on-demand → Netlify Functions)        Datos
─────────────────────────────     ─────────────────────────────────────────────────     ──────────────
/inscripcion/  (isla Vue)  ──POST /api/inscripciones──▶ src/server/registrations.ts ──▶ Store
  1. exoneración                     valida (src/lib/registration.ts)                  ├ postgres.ts
  2. formulario                      reserva cupo (atómico)                            └ memory.ts
                                     abre cobro en la pasarela activa
                       ◀── { next: redirect | manual } ──
Pasarela ──────────────────POST /api/pagos/webhook/<id>──▶ verifica firma → marca pagada
/pago/<id>/  (estado del pago, instrucciones, comprobante)
/admin/      (isla Vue: panel)  ──GET/POST /api/admin/*──▶ sesión con cookie firmada
```

- **Astro híbrido**: el sitio sigue siendo estático. Solo `inscripcion`, `pago/*`, `admin/*` y
  `api/*` llevan `export const prerender = false` y se sirven bajo demanda con
  `@astrojs/netlify`.
- **Vue con islas**: `RegistrationForm.vue` y `AdminDashboard.vue` se hidratan con `client:load`;
  el resto del sitio no carga Vue.
- **Una sola validación**: `src/lib/registration.ts` la usan el navegador y el servidor. El
  servidor siempre vuelve a validar y calcula el precio: nunca confía en el formulario.
- **Almacenamiento intercambiable**: `src/server/store/types.ts` define el contrato `Store`.
  `getStore()` elige Postgres si hay `DATABASE_URL`; si no, memoria.

| Archivo | Qué hace |
| --- | --- |
| `src/data/waiver.ts` | Texto y versión de la exoneración |
| `src/data/event.ts` | `registration` (cortes, tallas, prefijo del código, plazo de pago) y `logistics` (márgenes, premiación) |
| `src/lib/registration.ts` | Tipos, validación, normalización, estados |
| `src/lib/reports.ts` | Reportes del panel y CSV (funciones puras) |
| `src/server/registrations.ts` | Reglas de negocio: crear, cobrar, aplicar pagos |
| `src/server/store/*` | Postgres, memoria y datos de demo |
| `src/server/payments/*` | Contrato de pasarela, `manual`, `mock` |
| `src/server/auth.ts` | Contraseña y cookie de sesión del panel |
| `db/schema.sql` | Esquema de PostgreSQL / Supabase |

## Flujo del corredor

1. **Exoneración.** `/inscripcion/` muestra solo el texto de la exoneración. Si el corredor pulsa
   «No acepto», ve un aviso y **no se muestra el formulario**. Para continuar tiene que marcar la
   casilla y pulsar «Acepto y quiero continuar».
2. **Formulario.** Distancia (con cupos en vivo), datos personales, kit, salud y emergencia,
   tutor (solo si será menor de edad el día de la carrera), reglamento y privacidad.
3. **Envío.** `POST /api/inscripciones` valida, reserva el cupo por `deadlineHours` (48 h) y
   crea el cobro. Respuesta: o redirige a la pasarela, o lleva a `/pago/<id>/` con las
   instrucciones de transferencia.
4. **Pago.** La pasarela confirma por webhook → la inscripción pasa a `pagada`. Con pago manual,
   la organización lo marca desde el panel al ver el comprobante.
5. **Comprobante.** `/pago/<id>/` muestra el estado. El `id` es un UUID aleatorio: funciona como
   enlace privado del corredor.

## Exoneración (descargo)

- Texto en `src/data/waiver.ts`. **Si lo cambias, sube `version`.**
- Se guarda con cada inscripción: `waiver_version`, `waiver_hash` (SHA-256 del texto exacto),
  `waiver_accepted_at`, `ip` y `user_agent`. Con eso se puede demostrar qué texto aceptó cada
  persona y cuándo.
- Si alguien envía el formulario con una versión vieja abierta en el navegador, el servidor lo
  rechaza y le pide recargar.
- La aceptación se exige **dos veces**: la interfaz no muestra el formulario sin ella, y la API
  responde 422 si `waiverAccepted` no es `true`.
- Para menores, el texto incluye la aceptación por la madre, el padre o el tutor, y el formulario
  pide sus datos.

> El texto incluido es un ejemplo. Para un evento real, que lo revise un abogado.

## Datos que se piden y por qué

| Dato | Obligatorio | Para qué |
| --- | --- | --- |
| Nombres, apellidos, documento | Sí | Identidad en la entrega de kits; detectar duplicados; resultados |
| Fecha de nacimiento | Sí | Edad mínima por distancia y categoría de edad |
| Rama | Sí | Clasificación y premiación |
| Nacionalidad, ciudad | Sí | Seguro, estadísticas de procedencia (turismo, patrocinadores, alcaldía) |
| Correo, teléfono | Sí | Confirmación y avisos del evento |
| Corte y talla de camiseta | Sí | Pedido al proveedor (reporte por corte y talla) |
| Nombre en el dorsal | No | Impresión de dorsales personalizados |
| Club | No | Premio por equipos, descuentos grupales |
| Tiempo estimado | No | Ordenar corrales u oleadas de salida |
| Contacto de emergencia + parentesco | Sí | Atención en emergencias |
| Tipo de sangre, condiciones médicas | No | Equipo médico (dato sensible) |
| Tutor (menores) | Sí si < 18 | Autorización legal |
| ¿Cómo te enteraste? | No | Medir qué canales de difusión funcionan |
| Acepta noticias | No | Consentimiento de marketing separado del obligatorio |

## Cupos y estados

```text
              pago aprobado               reembolso
 pendiente ───────────────────▶ pagada ─────────────▶ reembolsada
     │  ▲                         │
     │  └── admin marca pagada ───┘ (también desde vencida/cancelada si hay cupo)
     │
     ├── pasa expires_at ──▶ vencida   (libera el cupo)
     └── admin cancela ────▶ cancelada (libera el cupo)
```

- **Ocupan cupo**: `pagada` y `pendiente` dentro de plazo.
- **Vencimiento perezoso**: no hace falta un cron. Al reservar o listar, las pendientes fuera de
  plazo se marcan `vencida` en la misma operación.
- **Sin sobreventa**: en Postgres la reserva toma un bloqueo por (edición, distancia)
  (`pg_advisory_xact_lock`), cuenta y luego inserta, todo en una transacción. Probado con 12
  reservas simultáneas para 5 cupos: entran exactamente 5.
- **Un documento, una inscripción activa por edición**: índice único parcial
  `registrations_doc_active`.

## Puesta en marcha

### Demo / desarrollo (sin base de datos)

```bash
npm install
npm run dev
# /inscripcion/  → pasarela simulada
# /admin/        → contraseña: demo (solo con site.demo.enabled = true)
```

Con `site.demo.enabled = true` y sin `DATABASE_URL`, el servidor arranca con ~890 inscritos
ficticios para que el panel tenga datos. `DEMO_SEED=0` lo desactiva.

### Supabase

1. Crea el proyecto en [supabase.com](https://supabase.com).
2. **SQL Editor** → pega `db/schema.sql` → **Run**. Es idempotente.
3. **Project Settings → Database → Connection string** → copia la cadena del **Transaction
   pooler** (puerto **6543**). Es la indicada para funciones serverless.
4. En Netlify (o `.env` local) define `DATABASE_URL` con esa cadena, `ADMIN_PASSWORD`,
   `ADMIN_SESSION_SECRET`, `SITE_URL` y `PAYMENT_PROVIDER`.

El esquema activa **RLS sin políticas** en las tres tablas: la API REST pública de Supabase
(clave `anon`) no puede leer ni escribir nada. Solo el servidor, conectado con `DATABASE_URL`,
tiene acceso. No uses la clave `anon` para inscripciones.

### PostgreSQL propio (Neon, Railway, RDS, VPS…)

```bash
psql "$DATABASE_URL" -f db/schema.sql
```

El driver activa SSL salvo para `localhost`. `prepare: false` permite usar PgBouncer o
cualquier pooler en modo transacción.

### Producción: lista de comprobación

- [ ] `site.demo.enabled = false` y `site.sales.enabled = false` (`src/data/site.ts`).
- [ ] `DATABASE_URL` configurada y `db/schema.sql` aplicado.
- [ ] `ADMIN_PASSWORD` fuerte y `ADMIN_SESSION_SECRET` aleatorio (≥ 32 caracteres).
- [ ] `PAYMENT_PROVIDER` = `manual` o tu pasarela real (nunca `mock`).
- [ ] Datos bancarios reales en `event.registration.payment`.
- [ ] Exoneración, reglamento y privacidad revisados por un abogado.
- [ ] Una inscripción de prueba completa, de principio a fin, en el entorno real.

## API

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `POST /api/inscripciones` | Público | Crea una inscripción pendiente. 201 con `{ id, code, total, expiresAt, next }`; 422 con `fields` si hay errores; 409 si no hay cupo o el documento ya está inscrito |
| `POST /api/pagos/webhook/<provider>` | Pasarela | Confirma pagos. Verifica la firma |
| `POST /api/pagos/checkout` | Público | Reabre la pasarela para una pendiente (`id` en el formulario) |
| `POST /api/pagos/simulado` | Solo con `mock` | Botones de la pasarela simulada |
| `POST /api/admin/login` | Público | Inicia (`password`) o cierra (`action=logout`) sesión |
| `GET /api/admin/inscripciones` | Panel | Lista de la edición |
| `GET/POST /api/admin/inscripciones/<id>` | Panel | Detalle con pagos / acciones: `marcar_pagada`, `cancelar`, `reembolsar`, `nota` |
| `GET /api/admin/export?tipo=…&alcance=…` | Panel | CSV: `inscritos`, `kits`, `medallas`, `premiacion`, `camisetas`, `menores`, `medico`, `clubes` |

## Seguridad

- **Validación y precio en el servidor**: el navegador no decide nada que importe.
- **Campo trampa** (`website`) contra bots simples.
- **Pagos solo por webhook verificado** (o acción del panel). La URL de retorno de la pasarela
  solo *muestra* el estado; nunca lo cambia.
- **Panel**: contraseña comparada en tiempo constante, pausa fija contra fuerza bruta, cookie
  `HttpOnly`, `Secure`, `SameSite=Strict`, firmada con HMAC y con caducidad de 12 h.
- **CSRF**: Astro comprueba el origen de los POST de formularios en producción
  (`security.checkOrigin`, activo por defecto). `astro dev` no lo aplica.
- **CSV**: celdas que empiezan con `=`, `+`, `-` o `@` se neutralizan (inyección de fórmulas).
- **Datos sensibles**: salud y menores solo en el panel. Comparte esos CSV solo con quien los
  necesita y bórralos tras el evento.

Pendiente para eventos grandes: límite de peticiones por IP en `/api/inscripciones` (Netlify
Rate Limiting o una tabla de intentos) y usuarios con roles en el panel (Supabase Auth).

## Usar otra base de datos

Implementa la interfaz `Store` de `src/server/store/types.ts` (MySQL, SQLite/Turso, Firestore,
la API de Supabase…) y devuélvela en `getStore()` (`src/server/store/index.ts`). Lo único
delicado es `reserve()`: debe comprobar cupo y duplicado **e insertar en la misma operación
atómica** (transacción con bloqueo, o una restricción única + contador). Copia las pruebas de
`tests/postgres.test.ts` para verificarlo, sobre todo la de reservas simultáneas.

## Pruebas

```bash
npm test                    # validación, servicio de pago, reportes (memoria)

# Integración con Postgres real:
docker run -d --rm --name pg -e POSTGRES_PASSWORD=test -p 54329:5432 postgres:16-alpine
psql postgres://postgres:test@localhost:54329/postgres -f db/schema.sql
TEST_DATABASE_URL=postgres://postgres:test@localhost:54329/postgres npm test
```

## Límites conocidos

- **Memoria en producción**: cada instancia de función tiene su propia memoria. Sin
  `DATABASE_URL` la demo publicada puede mostrar datos distintos entre peticiones. Para
  inscripciones reales, siempre base de datos.
- **Cupos de las páginas estáticas**: inicio y `/categorias/` muestran `registered` de
  `categories.ts` (se generan en el build). `/inscripcion/` sí muestra el cupo real.
- **Correo de confirmación**: no se envía. Punto de enganche: después de `store.update(... "pagada")`
  en `applyPaymentEvent` y `markPaidManually` (Resend, Postmark, SES…).
- **Dorsales**: no se asignan automáticamente; se puede añadir una columna `bib_number` y un rango
  por distancia.
