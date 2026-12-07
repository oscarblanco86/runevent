// Genera src/data/results.json con resultados FICTICIOS de una edición pasada.
// Los nombres se combinan al azar (semilla fija, siempre el mismo resultado).
// En un evento real, reemplaza results.json con el archivo de tu cronometrador
// (ver README: "Actualizar resultados").
//
// Uso: node scripts/generate-results.mjs
import { writeFileSync } from "node:fs";

let seed = 20260315;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const gauss = () => {
  let u = 0;
  for (let i = 0; i < 6; i++) u += rand();
  return u / 6 - 0.5;
};

const weights = { juvenil: 0.08, libre: 0.5, master: 0.26, veteranos: 0.12, leyendas: 0.04 };
const weighted = (groups) => {
  const total = groups.reduce((t, g) => t + weights[g[0]], 0);
  let r = rand() * total;
  for (const g of groups) if ((r -= weights[g[0]]) <= 0) return g;
  return groups[0];
};

const female = ["María", "Ana", "Daniela", "Gabriela", "Sofía", "Andrea", "Karla", "Paola", "Valeria", "Lourdes", "Fernanda", "Alejandra", "Wendy", "Iris", "Gloria", "Mónica", "Carolina", "Jimena", "Nohemí", "Rosa", "Dunia", "Lesly", "Ingrid", "Yesenia"];
const male = ["José", "Carlos", "Luis", "Jorge", "Mario", "Óscar", "Fernando", "Daniel", "Kevin", "Allan", "Marvin", "Edwin", "Ricardo", "Javier", "Héctor", "Elvin", "Josué", "Andrés", "Roberto", "Selvin", "Nelson", "Wilmer", "Iván", "Samuel"];
const last = ["Hernández", "López", "Martínez", "Rodríguez", "García", "Mejía", "Flores", "Reyes", "Zelaya", "Cruz", "Ramos", "Castillo", "Pineda", "Ordóñez", "Aguilar", "Banegas", "Velásquez", "Maradiaga", "Sierra", "Rivera", "Paz", "Funes", "Galeano", "Bonilla", "Matute", "Turcios", "Andino", "Euceda"];

// Distancia: [id, km, participantes, ritmo base (s/km) hombres, mujeres, grupos de edad]
const ageGroups = [
  ["libre", 18, 39],
  ["master", 40, 49],
  ["veteranos", 50, 59],
  ["leyendas", 60, 72],
];
const races = [
  ["5k", 5, 140, 330, 375, [["juvenil", 12, 17], ...ageGroups]],
  ["10k", 10, 130, 335, 380, [["juvenil", 15, 17], ...ageGroups]],
  ["21k", 21.0975, 110, 345, 390, ageGroups],
];

const rows = [];
let bib = 1;
for (const [id, km, n, paceM, paceF, groups] of races) {
  bib = id === "5k" ? 1001 : id === "10k" ? 2001 : 3001;
  for (let i = 0; i < n; i++) {
    const branch = rand() < 0.42 ? "F" : "M";
    const g = weighted(groups);
    const age = g[1] + Math.floor(rand() * (g[2] - g[1] + 1));
    const agePenalty = Math.max(0, age - 35) * 2.2 + (age < 18 ? 12 : 0);
    const base = branch === "M" ? paceM : paceF;
    const pace = Math.min(590, Math.max(190, base + agePenalty + gauss() * 480 + rand() ** 2 * 120));
    const name = `${pick(branch === "F" ? female : male)} ${pick(last)} ${pick(last)}`;
    rows.push({ bib: bib++, name, category: id, branch, ageGroup: g[0], time: Math.round(pace * km) });
  }
}
rows.sort((a, b) => a.category.localeCompare(b.category, "es", { numeric: true }) || a.time - b.time);
writeFileSync("src/data/results.json", JSON.stringify(rows, null, 1) + "\n");
console.log(`${rows.length} resultados`);
