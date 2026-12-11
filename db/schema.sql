-- ─────────────────────────────────────────────────────────────────────────────
-- RunEvent · esquema de inscripciones y pagos (PostgreSQL 13+ / Supabase)
--
-- Aplicar:
--   psql "$DATABASE_URL" -f db/schema.sql
--   Supabase: SQL Editor → pegar este archivo → Run.
-- Es idempotente: se puede volver a ejecutar sin perder datos.
-- ─────────────────────────────────────────────────────────────────────────────

create sequence if not exists registration_code_seq;

create table if not exists registrations (
  id                      uuid primary key default gen_random_uuid(),
  code                    text not null unique,              -- VN27-00042: referencia para el corredor y el banco
  edition                 text not null,                      -- "2027": permite varias ediciones en la misma base
  category_id             text not null,                      -- id de src/data/categories.ts (5k, 10k, 21k)
  age_group_id            text,                               -- categoría de edad calculada al día de la carrera
  branch                  char(1) not null check (branch in ('F', 'M')),

  first_name              text not null,
  last_name               text not null,
  bib_name                text,                               -- nombre impreso en el dorsal
  doc_type                text not null check (doc_type in ('dni', 'pasaporte')),
  doc_number              text not null,                      -- sin guiones
  birth_date              date not null,
  nationality             text not null,
  residence_city          text not null,
  email                   text not null,
  phone                   text not null,

  shirt_cut               text not null,                      -- dama / caballero (event.registration.shirtCuts)
  shirt_size              text not null,
  club                    text,

  blood_type              text,                               -- dato de salud: acceso restringido
  medical_notes           text,                               -- dato de salud: acceso restringido
  emergency_name          text not null,
  emergency_relationship  text not null,
  emergency_phone         text not null,

  guardian_name           text,                               -- solo menores de 18
  guardian_doc            text,
  guardian_phone          text,

  estimated_minutes       int check (estimated_minutes is null or estimated_minutes between 5 and 1440),
  referral_source         text,
  marketing_opt_in        boolean not null default false,

  -- Evidencia de aceptación: qué versión del texto, su hash, cuándo y desde dónde.
  waiver_version          text not null,
  waiver_hash             text not null,                      -- SHA-256 del texto aceptado
  waiver_accepted_at      timestamptz not null,
  rules_accepted_at       timestamptz not null,
  privacy_accepted_at     timestamptz not null,
  ip                      text,
  user_agent              text,

  price                   numeric(10, 2) not null check (price >= 0),
  currency                char(3) not null,
  status                  text not null default 'pendiente'
                          check (status in ('pendiente', 'pagada', 'vencida', 'cancelada', 'reembolsada')),
  expires_at              timestamptz,                        -- fin del plazo para pagar
  paid_at                 timestamptz,
  payment_provider        text,                               -- manual, mock, pixelpay, tilopay…
  payment_reference       text,                               -- n.º de transacción o de comprobante
  admin_note              text,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- Un documento solo puede tener una inscripción activa por edición.
create unique index if not exists registrations_doc_active
  on registrations (edition, doc_type, doc_number)
  where status in ('pendiente', 'pagada');

create index if not exists registrations_edition_category on registrations (edition, category_id, status);
create index if not exists registrations_pending_expiry on registrations (expires_at) where status = 'pendiente';
create index if not exists registrations_email on registrations (lower(email));

-- Un registro por intento de cobro en la pasarela.
create table if not exists payments (
  id               uuid primary key default gen_random_uuid(),
  registration_id  uuid not null references registrations (id) on delete restrict,
  provider         text not null,
  provider_ref     text not null,                              -- id de orden/sesión/transacción en la pasarela
  amount           numeric(10, 2) not null,
  currency         char(3) not null,
  status           text not null check (status in ('creado', 'aprobado', 'rechazado', 'reembolsado')),
  raw              jsonb,                                      -- respuesta de la pasarela (NUNCA datos de tarjeta)
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index if not exists payments_registration on payments (registration_id);

-- Bitácora de webhooks: cada evento se procesa una sola vez aunque la pasarela lo reintente.
create table if not exists payment_events (
  provider     text not null,
  event_id     text not null,
  payload      jsonb,
  received_at  timestamptz not null default now(),
  primary key (provider, event_id)
);

-- Supabase expone las tablas del esquema public por su API REST con la clave
-- anónima. Activar RLS sin políticas bloquea ese acceso: solo el servidor
-- (conexión directa con DATABASE_URL o service_role) puede leer y escribir.
alter table registrations  enable row level security;
alter table payments       enable row level security;
alter table payment_events enable row level security;
