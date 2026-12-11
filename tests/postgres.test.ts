// Prueba de integración con PostgreSQL real. Solo corre con TEST_DATABASE_URL:
//   docker run -d --rm --name pg -e POSTGRES_PASSWORD=test -p 54329:5432 postgres:16-alpine
//   psql postgres://postgres:test@localhost:54329/postgres -f db/schema.sql
//   TEST_DATABASE_URL=postgres://postgres:test@localhost:54329/postgres npm test
import { describe, expect, it } from "vitest";
import { createPostgresStore } from "../src/server/store/postgres";
import type { NewRegistration } from "../src/server/store/types";

const url = process.env.TEST_DATABASE_URL;
const edition = `test-${Date.now()}`;

const input = (doc: string, over: Partial<NewRegistration> = {}): NewRegistration => ({
  categoryId: "5k", ageGroupId: "libre", branch: "F", firstName: "Ana", lastName: "Prueba", bibName: "Ana", docType: "dni", docNumber: doc,
  birthDate: "1990-01-01", nationality: "Honduras", residenceCity: "Tegucigalpa", email: "a@example.com", phone: "99991111", shirtCut: "dama", shirtSize: "M",
  club: null, bloodType: "O+", medicalNotes: null, emergencyName: "Luis", emergencyRelationship: "Pareja", emergencyPhone: "88882222",
  guardianName: null, guardianDoc: null, guardianPhone: null, estimatedMinutes: 30, referralSource: null, marketingOptIn: false, waiverVersion: "v1",
  edition, codePrefix: "TST", price: 450, currency: "HNL", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), waiverHash: "h",
  acceptedAt: new Date().toISOString(), ip: "127.0.0.1", userAgent: "vitest", ...over,
});

describe.skipIf(!url)("PostgreSQL", () => {
  const store = createPostgresStore(url!);

  it("reserva, lee y actualiza", async () => {
    const r = await store.reserve(input("1000000000001"), 100);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.registration.code).toMatch(/^TST-\d{5}$/);
    expect(r.registration.birthDate).toBe("1990-01-01");
    expect((await store.get(r.registration.id))?.price).toBe(450);
    const u = await store.update(r.registration.id, { status: "pagada", paymentReference: "X" });
    expect(u?.status).toBe("pagada");
    expect((await store.reserve(input("1000000000001"), 100)).ok).toBe(false); // duplicado
  });

  it("no vende más cupos de los que hay con reservas simultáneas", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => store.reserve(input(`20000000000${String(i).padStart(2, "0")}`, { categoryId: "10k" }), 5)));
    expect(results.filter((r) => r.ok).length).toBe(5);
    expect((await store.occupancy(edition))["10k"]).toBe(5);
  });

  it("libera cupos vencidos", async () => {
    const r = await store.reserve(input("3000000000001", { categoryId: "21k", expiresAt: new Date(Date.now() - 1000).toISOString() }), 1);
    expect(r.ok).toBe(true);
    const again = await store.reserve(input("3000000000002", { categoryId: "21k" }), 1);
    expect(again.ok).toBe(true);
  });

  it("pagos y webhooks idempotentes", async () => {
    const r = await store.reserve(input("4000000000001"), 100);
    if (!r.ok) throw new Error();
    await store.savePayment({ registrationId: r.registration.id, provider: "mock", providerRef: "ref1", amount: 450, currency: "HNL", status: "creado" });
    await store.savePayment({ registrationId: r.registration.id, provider: "mock", providerRef: "ref1", amount: 450, currency: "HNL", status: "aprobado", raw: { a: 1 } });
    expect((await store.getPayment("mock", "ref1"))?.status).toBe("aprobado");
    expect(await store.claimWebhookEvent("mock", `evt-${edition}`, { x: 1 })).toBe(true);
    expect(await store.claimWebhookEvent("mock", `evt-${edition}`, { x: 1 })).toBe(false);
  });
});
