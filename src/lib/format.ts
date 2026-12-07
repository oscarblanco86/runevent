import { event } from "../data/event";
import { site } from "../data/site";

const tz = event.timezone;

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { dateStyle: "full" }) =>
  new Intl.DateTimeFormat(site.lang, { timeZone: tz, ...opts }).format(new Date(iso));

export const fmtTimeOfDay = (iso: string) =>
  new Intl.DateTimeFormat(site.lang, { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** "06:15" → "6:15 a. m." usando la configuración regional del sitio. */
export const fmtClock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(Date.UTC(2000, 0, 1, h, m));
  return new Intl.DateTimeFormat(site.lang, { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(d);
};

export const fmtMoney = (n: number) =>
  `${event.registration.currencySymbol} ${new Intl.NumberFormat(site.lang).format(n)}`;

export const fmtKm = (km: number) =>
  `${new Intl.NumberFormat(site.lang, { maximumFractionDigits: km % 1 ? 1 : 0 }).format(km)} km`;

export const fmtDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};

/** Ruta interna con barra final (coincide con el sitemap y el canonical). */
export const href = (path: string) => (path.endsWith("/") ? path : `${path}/`);
