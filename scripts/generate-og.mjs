// Genera public/og.png (1200×630) con el nombre, fecha y lugar del evento.
// Requiere Node 22.18+ (lee src/data/*.ts con "type stripping").
// Uso: npm run gen:og   — vuelve a ejecutarlo cada vez que cambies event.ts.
import sharp from "sharp";
import { event } from "../src/data/event.ts";
import { categories } from "../src/data/categories.ts";
import { site } from "../src/data/site.ts";

const c = event.colors;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const date = new Intl.DateTimeFormat(site.lang, { dateStyle: "long", timeZone: event.timezone }).format(new Date(event.startDate));
const distances = categories.map((k) => k.id.toUpperCase()).join(" · ");
// Tamaño del título según su longitud, para que quepa en 1040 px.
const titleSize = Math.min(104, Math.floor(1040 / (event.name.length * 0.52)));
const font = "'Liberation Sans Narrow','Arial Narrow','Roboto Condensed',Arial,sans-serif";

// Curvas de nivel decorativas.
let contours = "";
for (let k = 0; k < 14; k++) {
  const r0 = 60 + k * 34;
  let d = "";
  for (let i = 0; i <= 360; i += 5) {
    const a = (i * Math.PI) / 180;
    const r = r0 * (1 + 0.16 * Math.sin(3 * a + k * 0.2) + 0.07 * Math.sin(5 * a + 1));
    d += `${i ? "L" : "M"}${(1010 + r * 1.3 * Math.cos(a)).toFixed(1)},${(300 + r * Math.sin(a)).toFixed(1)}`;
  }
  contours += `<path d="${d}Z" fill="none" stroke="${c.onPrimary}" stroke-opacity="${k % 4 ? 0.12 : 0.25}" stroke-width="2"/>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="${c.primary}"/>
${contours}
<rect x="0" y="590" width="1200" height="40" fill="${c.accent}"/>
<text x="80" y="140" font-family="${font}" font-size="30" font-weight="700" letter-spacing="4" fill="${c.accent}">${esc(distances)}</text>
<text x="76" y="270" font-family="${font}" font-size="${titleSize}" font-weight="700" fill="${c.onPrimary}">${esc(event.name.toUpperCase())}</text>
<text x="76" y="380" font-family="${font}" font-size="104" font-weight="700" fill="${c.accent}">${esc(event.edition)}</text>
<text x="80" y="470" font-family="${font}" font-size="40" fill="${c.onPrimary}">${esc(date)} · ${esc(event.venue.city)}, ${esc(event.venue.country)}</text>
${site.demo.enabled ? `<text x="80" y="618" font-family="${font}" font-size="22" font-weight="700" fill="${c.onAccent}">${esc(site.demo.label.toUpperCase())} · EVENTO FICTICIO</text>` : ""}
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile("public/og.png");
console.log("public/og.png generado");
