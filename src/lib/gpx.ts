// Lectura de GPX en tiempo de build (Node). El perfil de elevación se dibuja
// como SVG estático; el navegador solo descarga Leaflet para el mapa.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Category } from "../data/types";

export interface RouteData {
  id: string;
  gpxUrl: string;
  /** [lat, lng] simplificados para el mapa. */
  line: [number, number][];
  lengthKm: number;
  gain: number;
  loss: number;
  minEle: number;
  maxEle: number;
  /** [km, altitud] remuestreado para el perfil. */
  profile: [number, number][];
  waypoints: (Category["waypoints"][number] & { lat: number; lng: number; ele: number })[];
}

const toRad = (d: number) => (d * Math.PI) / 180;
function haversine(a: [number, number], b: [number, number]) {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Extrae trkpt/rtept con lat, lon y ele. Admite atributos en cualquier orden. */
export function parseGpx(xml: string) {
  const pts: { lat: number; lng: number; ele: number }[] = [];
  const re = /<(?:trkpt|rtept)\b([^>]*)>([\s\S]*?)<\/(?:trkpt|rtept)>/g;
  for (const m of xml.matchAll(re)) {
    const lat = Number(/\blat="([^"]+)"/.exec(m[1])?.[1]);
    const lng = Number(/\blon="([^"]+)"/.exec(m[1])?.[1]);
    const ele = Number(/<ele>([^<]+)<\/ele>/.exec(m[2])?.[1] ?? NaN);
    if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push({ lat, lng, ele });
  }
  return pts;
}

const cache = new Map<string, RouteData>();

export function loadRoute(category: Category): RouteData {
  const hit = cache.get(category.id);
  if (hit) return hit;
  const file = join(process.cwd(), "public", "routes", `${category.id}.gpx`);
  const pts = parseGpx(readFileSync(file, "utf8"));
  if (pts.length < 2) throw new Error(`El GPX ${file} no tiene puntos de recorrido`);
  const hasEle = pts.every((p) => Number.isFinite(p.ele));

  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine([pts[i - 1].lat, pts[i - 1].lng], [pts[i].lat, pts[i].lng]));
  const total = cum[cum.length - 1];

  // Desnivel con umbral de 2 m para no sumar ruido del GPS.
  let gain = 0;
  let loss = 0;
  if (hasEle) {
    let ref = pts[0].ele;
    for (const p of pts) {
      const d = p.ele - ref;
      if (Math.abs(d) >= 2) {
        if (d > 0) gain += d;
        else loss -= d;
        ref = p.ele;
      }
    }
  }

  // Posición sobre el trazado para una distancia oficial (escala km oficiales ↔ longitud del GPX).
  const scale = total / (category.distanceKm * 1000);
  const at = (km: number) => {
    const target = Math.min(total, km * 1000 * scale);
    let i = cum.findIndex((c) => c >= target);
    if (i <= 0) i = 1;
    const f = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    const a = pts[i - 1];
    const b = pts[i];
    return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, ele: a.ele + (b.ele - a.ele) * f };
  };

  const samples = 160;
  const profile: [number, number][] = hasEle
    ? Array.from({ length: samples + 1 }, (_, i) => {
        const km = (category.distanceKm * i) / samples;
        return [km, Math.round(at(km).ele)];
      })
    : [];
  const eles = hasEle ? pts.map((p) => p.ele) : [0];
  const step = Math.max(1, Math.floor(pts.length / 400));
  const line = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))] as [number, number]);

  const data: RouteData = {
    id: category.id,
    gpxUrl: `/routes/${category.id}.gpx`,
    line,
    lengthKm: total / 1000,
    gain: Math.round(gain),
    loss: Math.round(loss),
    minEle: Math.round(Math.min(...eles)),
    maxEle: Math.round(Math.max(...eles)),
    profile,
    waypoints: category.waypoints.map((w) => ({ ...w, ...at(w.km) })),
  };
  cache.set(category.id, data);
  return data;
}
