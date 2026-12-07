import { event } from "../data/event";
import { categories } from "../data/categories";

/** JSON-LD SportsEvent con una oferta por categoría. */
export function sportsEventJsonLd(siteUrl: URL) {
  const url = (p: string) => new URL(p, siteUrl).toString();
  const v = event.venue;
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${event.name} ${event.edition}`,
    description: event.description,
    sport: "Running",
    startDate: event.startDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: [url(event.ogImage)],
    url: url("/"),
    location: {
      "@type": "Place",
      name: v.name,
      address: {
        "@type": "PostalAddress",
        streetAddress: v.address,
        addressLocality: v.city,
        addressRegion: v.region,
        addressCountry: v.countryCode,
      },
      geo: { "@type": "GeoCoordinates", latitude: v.lat, longitude: v.lng },
    },
    organizer: { "@type": "Organization", name: event.organizer.name, url: event.organizer.url },
    offers: categories.map((c) => ({
      "@type": "Offer",
      name: c.name,
      price: c.price,
      priceCurrency: event.registration.currency,
      availability: c.registered >= c.capacity ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      validThrough: event.registration.closesAt,
      url: url(`/inscripcion/?categoria=${c.id}`),
    })),
  };
}
