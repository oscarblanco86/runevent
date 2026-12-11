# Pasarela de pago

Cómo cobra RunEvent, qué queda registrado de cada pago y cómo conectar una pasarela real.

## Índice

- [Resumen](#resumen)
- [Pasarelas incluidas](#pasarelas-incluidas)
- [Flujo de un pago con pasarela](#flujo-de-un-pago-con-pasarela)
- [Qué se registra (auditoría)](#qué-se-registra-auditoría)
- [Reglas que aplica el servidor](#reglas-que-aplica-el-servidor)
- [Registrar la pasarela: trámite comercial](#registrar-la-pasarela-trámite-comercial)
- [Registrar la pasarela: configuración técnica](#registrar-la-pasarela-configuración-técnica)
- [Implementar una pasarela nueva](#implementar-una-pasarela-nueva)
- [Probar](#probar)
- [Salir a producción](#salir-a-producción)
- [Conciliación, reembolsos y casos raros](#conciliación-reembolsos-y-casos-raros)
- [Opciones en Honduras y Centroamérica](#opciones-en-honduras-y-centroamérica)

## Resumen

- La pasarela se elige con `PAYMENT_PROVIDER`. Cada una implementa el contrato
  `PaymentProvider` (`src/server/payments/types.ts`): **crear el cobro** y **verificar el webhook**.
- El corredor paga **en la página de la pasarela** (pago alojado / *hosted checkout*). El sitio
  nunca ve ni guarda datos de tarjeta. Eso deja al organizador en el nivel más simple de
  cumplimiento PCI DSS (cuestionario SAQ A).
- Un pago solo se da por bueno cuando llega un **webhook con firma válida** (o cuando la
  organización lo marca a mano en el panel). Volver a la «URL de retorno» no confirma nada.
- Todo queda registrado en `payments` (cada intento de cobro) y `payment_events` (cada webhook).

## Pasarelas incluidas

| `PAYMENT_PROVIDER` | Para qué | Webhook |
| --- | --- | --- |
| `manual` | Transferencia o depósito. El corredor ve los datos bancarios y envía el comprobante; la organización lo marca como pagado en `/admin/` | No |
| `mock` | Pasarela **simulada** para desarrollo y demo. Redirige a `/pago/simulado/` con botones «Aprobar» y «Rechazar», y envía un webhook firmado con HMAC-SHA256 | Sí |

Por defecto: `mock` si `site.demo.enabled`, si no `manual`. `mock` lanza un error en producción
fuera de la demo (salvo `ALLOW_MOCK_PAYMENTS=1`, solo para un entorno de pruebas).

Aunque haya pasarela, la página `/pago/<id>/` también muestra la opción de transferencia.

## Flujo de un pago con pasarela

```text
Corredor          Sitio (servidor)                          Pasarela
   │  POST /api/inscripciones                                   │
   │──────────────▶ valida, reserva cupo (pendiente, 48 h)      │
   │                createCheckout(reg) ───────────────────────▶│ crea orden/sesión
   │                ◀───────────────── { url, providerRef } ────│
   │                guarda payments(status=creado)              │
   │◀── next.url ───│                                           │
   │────────────────────────── paga en la página de la pasarela ▶│
   │                                                            │
   │                POST /api/pagos/webhook/<id>  ◀─────────────│ (firmado; puede reintentar)
   │                parseWebhook: verifica firma                │
   │                claimWebhookEvent: ¿ya procesado? → 200     │
   │                payments(status=aprobado)                   │
   │                comprueba monto y moneda                    │
   │                registrations(status=pagada, paid_at, ref)  │
   │                ──────────────── 200 ──────────────────────▶│
   │◀──────────────── redirige a returnUrl (/pago/<id>/) ───────│
   │  ve «Tu cupo está confirmado»                              │
```

Si el corredor vuelve antes de que llegue el webhook, verá «falta el pago»; al recargar unos
segundos después verá el estado real. Si el pago se rechaza, puede reintentar con «Pagar en
línea» (`POST /api/pagos/checkout`), que crea un cobro nuevo.

## Qué se registra (auditoría)

**`payments`**: una fila por intento de cobro.

| Columna | Contenido |
| --- | --- |
| `registration_id` | Inscripción |
| `provider` | `manual`, `mock`, `pixelpay`… |
| `provider_ref` | Id de la orden/sesión/transacción en la pasarela. Único con `provider` |
| `amount`, `currency` | Lo que reporta la pasarela |
| `status` | `creado` → `aprobado` / `rechazado` → `reembolsado` |
| `raw` | Respuesta de la pasarela (JSON). **Nunca** datos de tarjeta |
| `created_at`, `updated_at` | Fechas |

Los pagos manuales también crean su fila: `provider = manual`,
`provider_ref = manual:<id>:<n.º de comprobante>` y en `raw` quién lo confirmó y cuándo.

**`payment_events`**: una fila por webhook recibido (`provider`, `event_id`, `payload`,
`received_at`). La clave primaria `(provider, event_id)` hace que un reintento de la pasarela no
se procese dos veces.

**`registrations`**: el resultado final: `status`, `paid_at`, `payment_provider`,
`payment_reference` (n.º de autorización o comprobante) y `admin_note` (bitácora con fecha de
cada incidencia o acción del panel).

Consultas útiles:

```sql
-- Pagos aprobados de una fecha, para cuadrar con el estado de cuenta de la pasarela
select r.code, r.first_name, r.last_name, p.provider, p.provider_ref, p.amount, p.updated_at
from payments p join registrations r on r.id = p.registration_id
where p.status = 'aprobado' and p.updated_at::date = '2027-02-15'
order by p.updated_at;

-- Inscripciones con incidencias de pago (monto distinto, pago tardío, conflicto)
select code, status, admin_note from registrations where admin_note ilike '%pago%';

-- Webhooks recibidos en la última hora
select provider, event_id, received_at from payment_events where received_at > now() - interval '1 hour';
```

## Reglas que aplica el servidor

En `applyPaymentEvent` (`src/server/registrations.ts`):

1. **Firma**: `parseWebhook` devuelve `null` si la firma no es válida → 401. La comparación es
   en tiempo constante.
2. **Idempotencia**: si el `eventId` ya está en `payment_events`, responde 200 sin hacer nada.
3. **Pertenencia**: el `providerRef` debe pertenecer a la misma inscripción.
4. **Monto y moneda**: deben coincidir con el precio guardado. Si no, el pago queda registrado
   pero la inscripción **no** se confirma y se anota para revisión.
5. **Pago tardío**: si llega con la inscripción vencida o cancelada, se confirma igualmente (el
   dinero ya se cobró) y se anota «Revisar cupo». Si el documento ya tiene otra inscripción
   activa, no se confirma y se anota «Reembolsar o fusionar».
6. **Rechazos**: se registran; la inscripción sigue pendiente hasta su vencimiento.
7. **Reembolsos** notificados por la pasarela: la inscripción pasa a `reembolsada`.
8. **Respuesta**: 200 para todo lo procesado (aunque se ignore), 500 solo ante errores internos,
   para que la pasarela reintente.

## Registrar la pasarela: trámite comercial

Cada pasarela tiene su proceso de afiliación; lo habitual es:

1. **Solicitud de comercio** a nombre del organizador (persona jurídica o natural con RTN). Suelen
   pedir: escritura o documentos de constitución, RTN, identidad del representante legal,
   cuenta bancaria a nombre del comercio para los depósitos, descripción del negocio y **la URL
   del sitio** con políticas visibles (términos, privacidad, reembolsos, contacto).
2. **Revisión del sitio**: muchas pasarelas revisan que el sitio muestre precios, la política de
   reembolso (en RunEvent: reglamento y exoneración) y datos de contacto.
3. **Contrato y tarifas**: comisión por transacción, plazo de depósito, retenciones y
   contracargos. Tenlo en cuenta en el precio de la inscripción.
4. **Credenciales de prueba (sandbox)** primero; las de producción, al aprobar la afiliación.

Esto puede tardar semanas: empieza el trámite antes de abrir inscripciones y, mientras tanto,
usa `manual`.

## Registrar la pasarela: configuración técnica

En el panel de comercio de la pasarela:

| Qué | Valor en RunEvent |
| --- | --- |
| URL de notificación / webhook / IPN | `https://<tu-dominio>/api/pagos/webhook/<id>` (p. ej. `/api/pagos/webhook/pixelpay`) |
| URL de retorno (éxito) | `https://<tu-dominio>/pago/<id-inscripción>/`: la envía `createCheckout` en cada cobro (`ctx.returnUrl`) |
| URL de cancelación | La misma `returnUrl` |
| Eventos a notificar | Pago aprobado, rechazado y reembolso |
| Moneda | La de `event.registration.currency` (HNL) |
| Secreto de firma | Cópialo a `PAYMENT_WEBHOOK_SECRET` |

En Netlify → **Environment variables**:

```bash
PAYMENT_PROVIDER=pixelpay        # el id de tu implementación
PAYMENT_API_KEY=...              # credenciales que te da la pasarela
PAYMENT_API_SECRET=...
PAYMENT_WEBHOOK_SECRET=...
PAYMENT_ENV=sandbox              # o production
SITE_URL=https://mi-carrera.com  # se usa para armar returnUrl y webhookUrl
```

Ojo con los webhooks enviados como **formulario** (`application/x-www-form-urlencoded`) en lugar
de JSON: la protección CSRF de Astro (`security.checkOrigin`) los rechaza con 403 porque no
traen cabecera `Origin`. Si tu pasarela los envía así, añade un middleware
(`src/middleware.ts`) que deje pasar esa ruta concreta, o pide a la pasarela el formato JSON.

## Implementar una pasarela nueva

1. Crea `src/server/payments/<id>.ts` (usa `mock.ts` como plantilla):

```ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env";
import type { PaymentProvider } from "./types";

export const miPasarela: PaymentProvider = {
  id: "mipasarela",
  label: "Tarjeta de crédito o débito",

  async createCheckout(reg, ctx) {
    // 1. Crear la orden en la API de la pasarela.
    const res = await fetch("https://api.pasarela.example/v1/checkout", {
      method: "POST",
      headers: { authorization: `Bearer ${env("PAYMENT_API_KEY")}`, "content-type": "application/json" },
      body: JSON.stringify({
        amount: reg.price,                 // ¿unidades o centavos? Revisa la documentación
        currency: reg.currency,
        order_id: reg.id,                  // para encontrar la inscripción en el webhook
        description: `Inscripción ${reg.code}`,
        customer: { email: reg.email, name: `${reg.firstName} ${reg.lastName}` },
        return_url: ctx.returnUrl,
        cancel_url: ctx.returnUrl,
        notify_url: ctx.webhookUrl,
      }),
    });
    if (!res.ok) throw new Error(`Pasarela: ${res.status} ${await res.text()}`);
    const data = await res.json();
    // 2. Devolver la URL de pago y el id de la orden.
    return { type: "redirect", url: data.checkout_url, providerRef: data.id, raw: data };
  },

  async parseWebhook(request) {
    const body = await request.text();     // el texto EXACTO: la firma se calcula sobre él
    const given = request.headers.get("x-signature") ?? "";
    const expected = createHmac("sha256", env("PAYMENT_WEBHOOK_SECRET")!).update(body).digest("hex");
    if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
    const e = JSON.parse(body);
    // Si la pasarela no firma, verifica consultando su API: GET /orders/<id> con tus credenciales.
    const status = e.status === "paid" ? "aprobado" : e.status === "refunded" ? "reembolsado" : "rechazado";
    return {
      eventId: e.event_id,                 // único por evento (si no hay, usa `${e.id}:${e.status}`)
      providerRef: e.order.id,
      registrationId: e.order.order_id,
      status,
      amount: Number(e.order.amount),      // misma unidad que reg.price
      currency: e.order.currency,
      reference: e.authorization_code,
      raw: e,
    };
  },
};
```

2. Regístrala en `src/server/payments/index.ts`:

```ts
import { miPasarela } from "./mipasarela";
const providers = { manual: manualProvider, mock: mockProvider, mipasarela: miPasarela };
```

3. Escribe pruebas como las de `tests/registration.test.ts` (firma válida, firma falsa, monto
   distinto, evento repetido) con ejemplos de webhook reales del sandbox.

Puntos que más fallan:

- **Centavos vs. unidades**: muchas APIs piden `85000` para L 850.00.
- **Firmar el cuerpo exacto**: lee `request.text()` una vez y verifica antes de `JSON.parse`.
- **Pasarelas sin webhook firmado**: verifica siempre consultando la orden en su API con tus
  credenciales; nunca confíes en parámetros de la URL de retorno.
- **Tiempo de respuesta**: responde rápido (< 10 s); si hay tareas lentas (correo), hazlas después.

## Probar

Con la pasarela simulada:

```bash
npm run dev
# 1. /inscripcion/ → acepta exoneración → llena → «Inscribirme y pagar»
# 2. /pago/simulado/ → «Aprobar pago» o «Rechazar pago»
# 3. /pago/<id>/ muestra el estado; /admin/ (demo) muestra el pago y su referencia
```

Webhook firmado a mano (útil para probar reintentos e idempotencia):

```bash
BODY='{"eventId":"evt_1","providerRef":"<ref>","registrationId":"<id>","status":"aprobado","amount":600,"currency":"HNL"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$PAYMENT_WEBHOOK_SECRET" -hex | cut -d' ' -f2)
curl -X POST localhost:4321/api/pagos/webhook/mock -H "content-type: application/json" -H "x-mock-signature: $SIG" -d "$BODY"
```

(Sin `PAYMENT_WEBHOOK_SECRET`, el secreto de `mock` es `runevent-mock-secret`.)

Para recibir webhooks del sandbox de una pasarela real en tu computadora, expón el puerto con un
túnel (`cloudflared tunnel`, `ngrok`) y registra esa URL temporal en el sandbox.

## Salir a producción

- [ ] Afiliación aprobada y credenciales de **producción** en Netlify (no en el código).
- [ ] `PAYMENT_ENV=production`, `PAYMENT_PROVIDER=<id>`, `SITE_URL` con el dominio final.
- [ ] Webhook registrado con la URL de producción y eventos de aprobado, rechazo y reembolso.
- [ ] Un pago real de monto bajo (por ejemplo, una categoría de prueba) y su reembolso.
- [ ] Verificar en `payments` y `payment_events` que quedó todo registrado.
- [ ] Logs de la función (`[webhook <id>] …`) visibles en Netlify → Functions.
- [ ] Política de reembolsos publicada (reglamento) y coherente con la exoneración.

## Conciliación, reembolsos y casos raros

- **Conciliación diaria**: compara los `aprobado` de `payments` con el reporte de liquidación de
  la pasarela (consulta de arriba). Diferencias típicas: comisiones, contracargos, pagos en
  revisión antifraude.
- **Pago manual**: en el panel, «Ver» → número de comprobante → «Marcar como pagada». Si la
  inscripción venció y la distancia está llena, el panel pide confirmación para sobrepasar el
  cupo.
- **Reembolsos**: se hacen en el panel de la pasarela. Si la pasarela notifica el reembolso, la
  inscripción pasa sola a `reembolsada`; si no, márcala en el panel («Reembolsada»).
- **Pago duplicado** (pagó dos veces): el segundo webhook se registra en `payments`; la
  inscripción ya estaba pagada. Reembolsa el segundo cobro desde la pasarela.
- **Monto distinto**: queda en `admin_note`. Decide si completar el pago, reembolsar o confirmar a
  mano.

## Opciones en Honduras y Centroamérica

Puntos de partida a evaluar (verifica condiciones, tarifas y disponibilidad vigentes con cada
proveedor; cambian a menudo):

- **PixelPay**: pasarela hondureña, cobro en lempiras con tarjetas locales e internacionales.
- **Tilopay**: pasarela regional (Centroamérica), con página de pago alojada y enlaces de pago.
- **Botones / e-commerce de los bancos** (por ejemplo, BAC Credomatic u otros bancos locales):
  conviene si el organizador ya tiene cuenta empresarial con ellos.
- **PayPal**: útil para corredores extranjeros; cobra en USD, así que el precio debería
  mostrarse también en dólares.

Al elegir, compara: cobro en HNL, comisión, plazo de depósito, si tiene **página de pago
alojada** (evita manejar tarjetas), **webhooks firmados**, entorno de pruebas y calidad de la
documentación de la API.
