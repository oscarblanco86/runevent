// Convierte un CSV del cronometrador en src/data/results.json.
//
// Uso: node scripts/import-results.mjs ruta/al/archivo.csv
//
// Columnas (con encabezado, separadas por coma o punto y coma):
//   dorsal,nombre,distancia,rama,categoria,tiempo
//   2015,María López,10k,F,libre,0:48:45
//
// - distancia: el `id` de la categoría en src/data/categories.ts (5k, 10k, 21k…)
// - rama: F o M
// - categoria: el `id` del grupo de edad (juvenil, libre, master…)
// - tiempo: h:mm:ss o mm:ss
import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("Uso: node scripts/import-results.mjs archivo.csv");
  process.exit(1);
}
const text = readFileSync(file, "utf8").replace(/^﻿/, "");
const lines = text.split(/\r?\n/).filter((l) => l.trim());
const sep = lines[0].includes(";") ? ";" : ",";
const head = lines[0].split(sep).map((h) => h.trim().toLowerCase());
const need = ["dorsal", "nombre", "distancia", "rama", "categoria", "tiempo"];
const missing = need.filter((n) => !head.includes(n));
if (missing.length) {
  console.error(`Faltan columnas: ${missing.join(", ")}`);
  process.exit(1);
}
const idx = Object.fromEntries(need.map((n) => [n, head.indexOf(n)]));
const toSec = (t) => t.split(":").map(Number).reduce((a, p) => a * 60 + p, 0);

const rows = [];
const errors = [];
lines.slice(1).forEach((line, i) => {
  const c = line.split(sep).map((x) => x.trim());
  const row = {
    bib: Number(c[idx.dorsal]),
    name: c[idx.nombre],
    category: c[idx.distancia].toLowerCase(),
    branch: c[idx.rama].toUpperCase(),
    ageGroup: c[idx.categoria].toLowerCase(),
    time: toSec(c[idx.tiempo]),
  };
  if (!row.bib || !row.name || !["F", "M"].includes(row.branch) || !(row.time > 0)) errors.push(`Línea ${i + 2}: ${line}`);
  else rows.push(row);
});
if (errors.length) {
  console.error(`Filas con errores (no se importaron):\n${errors.join("\n")}`);
}
rows.sort((a, b) => a.category.localeCompare(b.category, "es", { numeric: true }) || a.time - b.time);
writeFileSync("src/data/results.json", JSON.stringify(rows, null, 1) + "\n");
console.log(`${rows.length} resultados escritos en src/data/results.json`);
