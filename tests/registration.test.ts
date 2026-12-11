import { beforeEach, describe, expect, it } from "vitest";
import { emptyInput, effectiveStatus, normalize, validate, type Registration, type RegistrationInput } from "../src/lib/registration";
import { daily, medals, shirts, summary, toCsv, type ReportCategory } from "../src/lib/reports";
import { createMemoryStore } from "../src/server/store/memory";
import { setStore } from "../src/server/store";
import { applyPaymentEvent, createRegistration, markPaidManually, validationContext } from "../src/server/registrations";
import { mockProvider, MOCK_SIGNATURE_HEADER, signMock } from "../src/server/payments/mock";
import { categories } from "../src/data/categories";
import { waiver } from "../src/data/waiver";

const valid = (over: Partial<RegistrationInput> = {}): RegistrationInput => ({
  ...emptyInput(),
  categoryId: "10k",
  firstName: "Ana",
  lastName: "Prueba",
  docType: "dni",
  docNumber: "0801-1995-12345",
  birthDate: "1995-05-01",
  branch: "F",
  nationality: "Honduras",
  residenceCity: "Tegucigalpa",
  email: "ana@example.com",
  phone: "9999-1111",
  shirtCut: "dama",
  shirtSize: "M",
  emergencyName: "Luis Prueba",
  emergencyRelationship: "Pareja",
  emergencyPhone: "8888-2222",
  waiverVersion: waiver.version,
  waiverAccepted: true,
  rulesAccepted: true,
  privacyAccepted: true,
  ...over,
});

const ctx = { ...validationContext(), today: "2026-12-01" };

describe("validación", () => {
  it("acepta una inscripción completa y normaliza", () => {
    const r = normalize(valid(), ctx);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.docNumber).toBe("0801199512345");
      expect(r.value.ageGroupId).toBe("libre");
      expect(r.value.bibName).toBe("Ana");
      expect(r.price).toBe(600);
    }
  });
  it("sin exoneración no hay inscripción", () => {
    expect(validate(valid({ waiverAccepted: false }), ctx).waiverAccepted).toMatch(/exoneración/);
  });
  it("rechaza una versión vieja de la exoneración", () => {
    expect(validate(valid({ waiverVersion: "2020-01" }), ctx).waiverAccepted).toMatch(/cambió/);
  });
  it("exige edad mínima por distancia", () => {
    expect(validate(valid({ categoryId: "21k", birthDate: "2010-01-01" }), ctx).birthDate).toMatch(/desde 18/);
  });
  it("exige tutor a menores", () => {
    const e = validate(valid({ categoryId: "5k", birthDate: "2013-01-01" }), ctx);
    expect(e.guardianName).toBeTruthy();
    expect(e.guardianPhone).toBeTruthy();
  });
  it("no acepta el mismo teléfono como contacto de emergencia", () => {
    expect(validate(valid({ emergencyPhone: "+504 9999-1111" }), ctx).emergencyPhone).toMatch(/distinto/);
  });
});

describe("servicio de inscripción y pago (memoria)", () => {
  beforeEach(() => setStore(createMemoryStore()));
  const meta = { ip: "127.0.0.1", userAgent: "vitest", origin: "http://localhost" };

  it("crea una pendiente con precio del servidor y abre la pasarela", async () => {
    const r = await createRegistration(valid(), meta);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.registration.status).toBe("pendiente");
    expect(r.registration.price).toBe(600);
    expect(r.registration.waiverHash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.checkout.type).toBe("redirect");
  });

  it("bloquea documentos duplicados", async () => {
    await createRegistration(valid(), meta);
    const r = await createRegistration(valid({ email: "otra@example.com" }), meta);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fields?.docNumber).toBeTruthy();
  });

  it("aplica un webhook firmado una sola vez y verifica el monto", async () => {
    const r = await createRegistration(valid(), meta);
    if (!r.ok || r.checkout.type !== "redirect") throw new Error("sin checkout");
    const payload = (amount: number, eventId: string) => {
      const body = JSON.stringify({ eventId, providerRef: (r.checkout as any).providerRef, registrationId: r.registration.id, status: "aprobado", amount, currency: "HNL", reference: "AUT-1" });
      return new Request("http://x/api/pagos/webhook/mock", { method: "POST", headers: { [MOCK_SIGNATURE_HEADER]: signMock(body) }, body });
    };
    // Monto equivocado: no confirma.
    const bad = await mockProvider.parseWebhook(payload(1, "evt_bad"));
    expect((await applyPaymentEvent("mock", bad!)).ok).toBe(true);
    // Correcto: confirma; repetido: no hace nada.
    const good = await mockProvider.parseWebhook(payload(600, "evt_1"));
    expect(await applyPaymentEvent("mock", good!)).toMatchObject({ outcome: "aplicado" });
    const again = await mockProvider.parseWebhook(payload(600, "evt_1"));
    expect(await applyPaymentEvent("mock", again!)).toMatchObject({ outcome: "repetido" });
  });

  it("rechaza webhooks con firma falsa", async () => {
    const req = new Request("http://x", { method: "POST", headers: { [MOCK_SIGNATURE_HEADER]: "0".repeat(64) }, body: "{}" });
    expect(await mockProvider.parseWebhook(req)).toBeNull();
  });

  it("respeta el cupo", async () => {
    const store = createMemoryStore();
    setStore(store);
    const cap = categories.find((c) => c.id === "21k")!.capacity;
    for (let i = 0; i < cap; i++) {
      const res = await store.reserve(
        { ...(normalize(valid({ categoryId: "21k", docNumber: String(1e12 + i) }), ctx) as any).value, edition: "2027", codePrefix: "T", price: 1, currency: "HNL", expiresAt: "2999-01-01T00:00:00Z", waiverHash: "h", acceptedAt: new Date().toISOString(), ip: null, userAgent: null },
        cap,
      );
      expect(res.ok).toBe(true);
    }
    const r = await createRegistration(valid({ categoryId: "21k" }), meta);
    expect(r.ok).toBe(false);
  });

  it("pago manual desde el panel", async () => {
    const r = await createRegistration(valid(), meta);
    if (!r.ok) throw new Error();
    const u = await markPaidManually(r.registration.id, "TRF-123", "admin");
    expect(u?.status).toBe("pagada");
    expect(u?.paymentReference).toBe("TRF-123");
  });
});

// ─── Reportes ───────────────────────────────────────────────────────────────

const cats: ReportCategory[] = [
  { id: "5k", name: "5K", capacity: 10, price: 100, distanceKm: 5, ageGroups: [{ id: "a", label: "A", min: 0, max: 39 }, { id: "b", label: "B", min: 40 }] },
];
let n = 0;
const reg = (over: Partial<Registration>): Registration =>
  ({
    id: String(++n), code: `T-${n}`, edition: "2027", categoryId: "5k", ageGroupId: "a", branch: "F", firstName: "X", lastName: "Y", bibName: "X",
    docType: "dni", docNumber: String(n), birthDate: "1990-01-01", nationality: "Honduras", residenceCity: "Tegucigalpa", email: "", phone: "",
    shirtCut: "dama", shirtSize: "M", club: null, bloodType: null, medicalNotes: null, emergencyName: "", emergencyRelationship: "", emergencyPhone: "",
    guardianName: null, guardianDoc: null, guardianPhone: null, estimatedMinutes: null, referralSource: null, marketingOptIn: false,
    waiverVersion: "1", waiverHash: "", waiverAcceptedAt: "", rulesAcceptedAt: "", privacyAcceptedAt: "", ip: null, userAgent: null,
    price: 100, currency: "HNL", status: "pagada", expiresAt: "2999-01-01T00:00:00Z", paidAt: null, paymentProvider: null, paymentReference: null,
    adminNote: null, createdAt: "2026-12-01T15:00:00Z", updatedAt: "", ...over,
  }) as Registration;

describe("reportes", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  const list = [
    reg({}),
    reg({ branch: "M", shirtCut: "caballero", shirtSize: "L" }),
    reg({ ageGroupId: "b" }),
    reg({ status: "pendiente", expiresAt: "2026-12-20T00:00:00Z" }),
    reg({ status: "pendiente", expiresAt: "2026-12-01T00:00:00Z" }), // vencida
    reg({ status: "cancelada" }),
  ];

  it("estado efectivo: pendiente con plazo vencido = vencida", () => {
    expect(effectiveStatus(list[4], now)).toBe("vencida");
  });

  it("resumen y cupo", () => {
    const s = summary(list, cats, now);
    expect(s.paid).toBe(3);
    expect(s.pending).toBe(1);
    expect(s.expired).toBe(1);
    expect(s.categories[0].available).toBe(6);
    expect(s.revenuePaid).toBe(300);
  });

  it("medallas con margen y premios limitados por inscritos", () => {
    const m = medals(list, cats, { scope: "activas", marginPct: 10, podiumGeneral: 3, podiumByAgeGroup: 3 }, now);
    expect(m.rows[0].registered).toBe(4);
    expect(m.rows[0].finisher).toBe(5); // ceil(4 * 1.1)
    expect(m.rows[0].podiumGeneral).toBe(3 + 1); // F: 3 (de 3), M: 1
    expect(m.rows[0].podiumByGroup).toBe(2 + 1 + 1); // a-F 2, a-M 1, b-F 1
    expect(m.rows[0].podiumMax).toBe(6 + 12);
  });

  it("camisetas por corte y talla", () => {
    const s = shirts(list, ["S", "M", "L"], [{ id: "dama", label: "Dama" }, { id: "caballero", label: "Caballero" }], { scope: "pagadas", marginPct: 0 }, now);
    expect(s.rows[0].counts).toEqual([0, 2, 0]);
    expect(s.rows[1].counts).toEqual([0, 0, 1]);
    expect(s.total).toBe(3);
  });

  it("serie diaria continua en la zona del evento", () => {
    const d = daily([reg({ createdAt: "2026-12-01T05:00:00Z" }), reg({ createdAt: "2026-12-03T18:00:00Z" })], "America/Tegucigalpa");
    expect(d.map((x) => x.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(d[3].cumulative).toBe(2);
  });

  it("CSV escapa comillas y neutraliza fórmulas", () => {
    expect(toCsv(["a"], [['=1+1'], ['x,"y"']])).toBe('﻿a\r\n\'=1+1\r\n"x,""y"""\r\n');
  });
});
