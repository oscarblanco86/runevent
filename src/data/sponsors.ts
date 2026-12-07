import type { Sponsor } from "./types";

// DEMO: todos los patrocinadores son ficticios. Sus logos son ilustraciones
// propias en public/sponsors/. No uses logos de marcas reales sin permiso.
export const sponsors: Sponsor[] = [
  { name: "Agua Cumbre", tier: "oro", logo: "/sponsors/agua-cumbre.svg" },
  { name: "Clínica Pulso", tier: "oro", logo: "/sponsors/clinica-pulso.svg" },
  { name: "Tostadores del Valle", tier: "plata", logo: "/sponsors/tostadores-del-valle.svg" },
  { name: "Ruta Bikes", tier: "plata", logo: "/sponsors/ruta-bikes.svg" },
  { name: "Radio Neblina", tier: "aliado", logo: "/sponsors/radio-neblina.svg" },
  { name: "Ferretería El Roble", tier: "aliado", logo: "/sponsors/ferreteria-el-roble.svg" },
];

export const sponsorTiers: Record<Sponsor["tier"], string> = {
  oro: "Patrocinadores oro",
  plata: "Patrocinadores plata",
  aliado: "Aliados",
};
