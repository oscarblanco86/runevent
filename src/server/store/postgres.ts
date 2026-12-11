// Almacenamiento en PostgreSQL con el driver `postgres` (porsager/postgres).
// Sirve igual para Supabase, Neon, Railway, RDS o un Postgres propio: solo
// cambia DATABASE_URL. El esquema está en db/schema.sql.
//
// Supabase: usa la cadena del «Connection pooler» en modo Transaction
// (puerto 6543) desde funciones serverless; `prepare: false` es obligatorio ahí.

import postgres from "postgres";
import type { Registration } from "../../lib/registration";
import type { NewRegistration, Payment, RegistrationPatch, ReserveResult, Store } from "./types";

type Row = Record<string, any>;

const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

function toRegistration(r: Row): Registration {
  return {
    id: r.id,
    code: r.code,
    edition: r.edition,
    categoryId: r.category_id,
    ageGroupId: r.age_group_id,
    branch: r.branch,
    firstName: r.first_name,
    lastName: r.last_name,
    bibName: r.bib_name,
    docType: r.doc_type,
    docNumber: r.doc_number,
    birthDate: day(r.birth_date),
    nationality: r.nationality,
    residenceCity: r.residence_city,
    email: r.email,
    phone: r.phone,
    shirtCut: r.shirt_cut,
    shirtSize: r.shirt_size,
    club: r.club,
    bloodType: r.blood_type,
    medicalNotes: r.medical_notes,
    emergencyName: r.emergency_name,
    emergencyRelationship: r.emergency_relationship,
    emergencyPhone: r.emergency_phone,
    guardianName: r.guardian_name,
    guardianDoc: r.guardian_doc,
    guardianPhone: r.guardian_phone,
    estimatedMinutes: r.estimated_minutes,
    referralSource: r.referral_source,
    marketingOptIn: r.marketing_opt_in,
    waiverVersion: r.waiver_version,
    waiverHash: r.waiver_hash,
    waiverAcceptedAt: iso(r.waiver_accepted_at)!,
    rulesAcceptedAt: iso(r.rules_accepted_at)!,
    privacyAcceptedAt: iso(r.privacy_accepted_at)!,
    ip: r.ip,
    userAgent: r.user_agent,
    price: Number(r.price),
    currency: r.currency,
    status: r.status,
    expiresAt: iso(r.expires_at),
    paidAt: iso(r.paid_at),
    paymentProvider: r.payment_provider,
    paymentReference: r.payment_reference,
    adminNote: r.admin_note,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

function toPayment(r: Row): Payment {
  return {
    id: r.id,
    registrationId: r.registration_id,
    provider: r.provider,
    providerRef: r.provider_ref,
    amount: Number(r.amount),
    currency: r.currency,
    status: r.status,
    raw: r.raw,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

const PATCH_COLUMNS: Record<keyof RegistrationPatch, string> = {
  status: "status",
  paidAt: "paid_at",
  paymentProvider: "payment_provider",
  paymentReference: "payment_reference",
  adminNote: "admin_note",
};

export function createPostgresStore(url: string): Store {
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 3),
    idle_timeout: 20,
    // Los poolers en modo transacción (Supabase :6543, PgBouncer) no admiten sentencias preparadas.
    prepare: false,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
  });

  return {
    kind: "postgres",

    async reserve(input: NewRegistration, capacity: number): Promise<ReserveResult> {
      try {
        return await sql.begin(async (tx) => {
          // Un bloqueo por (edición, categoría) serializa las reservas de esa distancia.
          await tx`select pg_advisory_xact_lock(hashtext(${input.edition + ":" + input.categoryId}))`;
          await tx`update registrations set status = 'vencida', updated_at = now()
                   where edition = ${input.edition} and status = 'pendiente' and expires_at < now()`;
          const [{ n }] = await tx`select count(*)::int as n from registrations
                   where edition = ${input.edition} and category_id = ${input.categoryId} and status in ('pendiente','pagada')`;
          if (n >= capacity) return { ok: false, reason: "sin_cupo" } as const;
          const [row] = await tx`
            insert into registrations (
              code, edition, category_id, age_group_id, branch, first_name, last_name, bib_name,
              doc_type, doc_number, birth_date, nationality, residence_city, email, phone,
              shirt_cut, shirt_size, club, blood_type, medical_notes,
              emergency_name, emergency_relationship, emergency_phone,
              guardian_name, guardian_doc, guardian_phone, estimated_minutes, referral_source, marketing_opt_in,
              waiver_version, waiver_hash, waiver_accepted_at, rules_accepted_at, privacy_accepted_at,
              ip, user_agent, price, currency, status, expires_at
            ) values (
              ${input.codePrefix} || '-' || lpad(nextval('registration_code_seq')::text, 5, '0'),
              ${input.edition}, ${input.categoryId}, ${input.ageGroupId}, ${input.branch},
              ${input.firstName}, ${input.lastName}, ${input.bibName},
              ${input.docType}, ${input.docNumber}, ${input.birthDate}, ${input.nationality}, ${input.residenceCity},
              ${input.email}, ${input.phone}, ${input.shirtCut}, ${input.shirtSize}, ${input.club}, ${input.bloodType}, ${input.medicalNotes},
              ${input.emergencyName}, ${input.emergencyRelationship}, ${input.emergencyPhone},
              ${input.guardianName}, ${input.guardianDoc}, ${input.guardianPhone}, ${input.estimatedMinutes}, ${input.referralSource}, ${input.marketingOptIn},
              ${input.waiverVersion}, ${input.waiverHash}, ${input.acceptedAt}, ${input.acceptedAt}, ${input.acceptedAt},
              ${input.ip}, ${input.userAgent}, ${input.price}, ${input.currency}, 'pendiente', ${input.expiresAt}
            ) returning *`;
          return { ok: true, registration: toRegistration(row) } as const;
        });
      } catch (err: any) {
        // Índice único parcial registrations_doc_active: mismo documento ya inscrito.
        if (err?.code === "23505") return { ok: false, reason: "duplicado" };
        throw err;
      }
    },

    async get(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const [r] = await sql`select * from registrations where id = ${id}`;
      return r ? toRegistration(r) : null;
    },
    async getByCode(code) {
      const [r] = await sql`select * from registrations where code = ${code.toUpperCase()}`;
      return r ? toRegistration(r) : null;
    },
    async list(edition) {
      await sql`update registrations set status = 'vencida', updated_at = now()
                where edition = ${edition} and status = 'pendiente' and expires_at < now()`;
      const rows = await sql`select * from registrations where edition = ${edition} order by created_at`;
      return rows.map(toRegistration);
    },
    async occupancy(edition) {
      const rows = await sql`select category_id, count(*)::int as n from registrations
        where edition = ${edition} and (status = 'pagada' or (status = 'pendiente' and expires_at >= now()))
        group by category_id`;
      return Object.fromEntries(rows.map((r) => [r.category_id, r.n]));
    },
    async update(id, patch) {
      const cols: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) if (v !== undefined) cols[PATCH_COLUMNS[k as keyof RegistrationPatch]] = v;
      if (!Object.keys(cols).length) return this.get(id);
      const [r] = await sql`update registrations set ${sql(cols)}, updated_at = now() where id = ${id} returning *`;
      return r ? toRegistration(r) : null;
    },
    async savePayment(p) {
      const [r] = await sql`
        insert into payments (registration_id, provider, provider_ref, amount, currency, status, raw)
        values (${p.registrationId}, ${p.provider}, ${p.providerRef}, ${p.amount}, ${p.currency}, ${p.status}, ${sql.json((p.raw ?? null) as any)})
        on conflict (provider, provider_ref) do update
          set status = excluded.status, amount = excluded.amount, raw = excluded.raw, updated_at = now()
        returning *`;
      return toPayment(r);
    },
    async getPayment(provider, providerRef) {
      const [r] = await sql`select * from payments where provider = ${provider} and provider_ref = ${providerRef}`;
      return r ? toPayment(r) : null;
    },
    async listPayments(registrationId) {
      const rows = await sql`select * from payments where registration_id = ${registrationId} order by created_at`;
      return rows.map(toPayment);
    },
    async claimWebhookEvent(provider, eventId, payload) {
      const rows = await sql`insert into payment_events (provider, event_id, payload)
        values (${provider}, ${eventId}, ${sql.json((payload ?? null) as any)})
        on conflict do nothing returning event_id`;
      return rows.length > 0;
    },
  };
}
