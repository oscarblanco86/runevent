import type { AgeGroup, Category } from "./types";

// Categorías por edad comunes a todas las distancias (edad cumplida el día de la carrera).
const adultGroups: AgeGroup[] = [
  { id: "libre", label: "Libre (18–39)", min: 18, max: 39 },
  { id: "master", label: "Máster (40–49)", min: 40, max: 49 },
  { id: "veteranos", label: "Veteranos (50–59)", min: 50, max: 59 },
  { id: "leyendas", label: "Leyendas (60+)", min: 60 },
];

const baseKit = ["Camiseta técnica", "Dorsal con chip", "Medalla de finalista", "Hidratación y fruta en meta"];

export const categories: Category[] = [
  {
    id: "5k",
    name: "5K Recreativa",
    distanceKm: 5,
    price: 450,
    capacity: 400,
    registered: 312,
    minAge: 12,
    startTime: "06:15",
    cutoffMinutes: 60,
    surface: "Asfalto y empedrado",
    summary: "Ideal para tu primera carrera o para correr en familia. Recorrido por el casco histórico.",
    ageGroups: [{ id: "juvenil", label: "Juvenil (12–17)", min: 12, max: 17 }, ...adultGroups],
    includes: baseKit,
    waypoints: [
      { km: 0, type: "salida", label: "Salida — Parque Central" },
      { km: 2.5, type: "hidratacion", label: "Hidratación 1" },
      { km: 5, type: "meta", label: "Meta — Parque Central" },
    ],
  },
  {
    id: "10k",
    name: "10K Ruta",
    distanceKm: 10,
    price: 600,
    capacity: 350,
    registered: 288,
    minAge: 15,
    startTime: "06:00",
    cutoffMinutes: 100,
    surface: "Asfalto con dos subidas largas",
    summary: "Sale del casco histórico hacia el bosque de pinos y regresa por la carretera vieja.",
    ageGroups: [{ id: "juvenil", label: "Juvenil (15–17)", min: 15, max: 17 }, ...adultGroups],
    includes: baseKit,
    waypoints: [
      { km: 0, type: "salida", label: "Salida — Parque Central" },
      { km: 3, type: "hidratacion", label: "Hidratación 1" },
      { km: 5, type: "giro", label: "Retorno — Mirador" },
      { km: 6, type: "hidratacion", label: "Hidratación 2 + puesto médico" },
      { km: 8.5, type: "hidratacion", label: "Hidratación 3" },
      { km: 10, type: "meta", label: "Meta — Parque Central" },
    ],
    featured: true,
  },
  {
    id: "21k",
    name: "21K Medio Maratón",
    distanceKm: 21.0975,
    price: 850,
    capacity: 250,
    registered: 241,
    minAge: 18,
    startTime: "05:30",
    cutoffMinutes: 210,
    surface: "Asfalto, empedrado y 3 km de terracería compacta",
    summary: "El reto principal: más de 400 m de desnivel positivo entre pinares y aldeas.",
    ageGroups: adultGroups,
    includes: [...baseKit, "Toalla conmemorativa"],
    waypoints: [
      { km: 0, type: "salida", label: "Salida — Parque Central" },
      { km: 3, type: "hidratacion", label: "Hidratación 1" },
      { km: 6, type: "hidratacion", label: "Hidratación 2" },
      { km: 9, type: "hidratacion", label: "Hidratación 3 + gel" },
      { km: 10.5, type: "giro", label: "Retorno — Aldea alta" },
      { km: 12, type: "medico", label: "Puesto médico" },
      { km: 15, type: "hidratacion", label: "Hidratación 4 + gel" },
      { km: 18, type: "hidratacion", label: "Hidratación 5" },
      { km: 21.0975, type: "meta", label: "Meta — Parque Central" },
    ],
  },
];

export const getCategory = (id: string) => categories.find((c) => c.id === id);
