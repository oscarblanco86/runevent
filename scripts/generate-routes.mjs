// Genera GPX SINTÉTICOS para la demo (public/routes/<id>.gpx).
// No son rutas reales: son bucles suaves alrededor del punto de salida con un
// perfil de altitud inventado. En un evento real, exporta el GPX desde Strava,
// Garmin Connect, Komoot, etc. y reemplaza el archivo (ver README).
//
// Uso: node scripts/generate-routes.mjs
import { writeFileSync, mkdirSync } from "node:fs";

const start = { lat: 14.15868, lng: -87.03856 };
const R_EARTH = 6371000;

const routes = [
  { id: "5k", name: "5K Recreativa", km: 5, heading: 200, shape: [0.18, 0.07], baseEle: 1312, hills: [[0.5, 28], [0.2, 6]] },
  { id: "10k", name: "10K Ruta", km: 10, heading: 40, shape: [0.32, 0.1], baseEle: 1312, hills: [[0.5, 120], [0.18, 14]] },
  { id: "21k", name: "21K Medio Maratón", km: 21.0975, heading: 70, shape: [0.42, 0.14], baseEle: 1312, hills: [[0.5, 270], [0.25, 45], [0.12, 12]] },
];

function haversine(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

function buildRoute({ km, heading, shape: [a, b] }) {
  // Curva cerrada en metros, con el punto de salida en el origen.
  const N = 2400;
  const pts = [];
  const rot = (heading * Math.PI) / 180;
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * 2 * Math.PI;
    const r = 1 + a * Math.sin(2 * th + 0.6) + b * Math.sin(5 * th + 1.3);
    // Elipse alargada; el centro queda desplazado para que θ=0 sea la salida.
    const x = 1.6 * r * Math.cos(th) - 1.6 * (1 + a * Math.sin(0.6) + b * Math.sin(1.3));
    const y = r * Math.sin(th);
    pts.push([x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  // Escala para que la longitud total sea exactamente la distancia oficial.
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const k = (km * 1000) / len;
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((start.lat * Math.PI) / 180);
  const geo = pts.map(([x, y]) => ({ lat: start.lat + (y * k) / mPerDegLat, lng: start.lng + (x * k) / mPerDegLng }));
  // Remuestrea a ~25 m entre puntos.
  const out = [geo[0]];
  let acc = 0;
  for (let i = 1; i < geo.length; i++) {
    acc += haversine(geo[i - 1], geo[i]);
    if (acc >= 25 || i === geo.length - 1) {
      out.push(geo[i]);
      acc = 0;
    }
  }
  return out;
}

function elevation(route, s, D) {
  // Perfil inventado: suma de colinas que empieza y termina a la misma altura.
  let e = route.baseEle;
  for (const [freq, amp] of route.hills) e += amp * Math.sin(Math.PI * (s / D) / freq) ** 2 * (freq === 0.5 ? 1 : 0.6);
  return e;
}

mkdirSync("public/routes", { recursive: true });
for (const r of routes) {
  const pts = buildRoute(r);
  let s = 0;
  const D = r.km * 1000;
  const trkpts = pts
    .map((p, i) => {
      if (i > 0) s += haversine(pts[i - 1], p);
      const ele = elevation(r, Math.min(s, D), D).toFixed(1);
      return `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"><ele>${ele}</ele></trkpt>`;
    })
    .join("\n");
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RunEvent demo (CoderHN)" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${r.name} — Carrera Valle de Neblina (DEMO)</name>
    <desc>Trazado sintético de demostración. No es una ruta real.</desc>
  </metadata>
  <trk>
    <name>${r.name}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>
`;
  writeFileSync(`public/routes/${r.id}.gpx`, gpx);
  console.log(`${r.id}: ${pts.length} puntos, ${(s / 1000).toFixed(3)} km`);
}
