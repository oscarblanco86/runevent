import type { ScheduleItem } from "./types";

// Programa del día de la carrera (hora local).
export const schedule: ScheduleItem[] = [
  { time: "04:30", title: "Cierre de calles", detail: "Perímetro del parque central y ruta de salida." },
  { time: "04:45", title: "Apertura de guardarropa y baños" },
  { time: "05:10", title: "Calentamiento guiado", detail: "Frente al escenario principal." },
  { time: "05:30", title: "Salida 21K" },
  { time: "06:00", title: "Salida 10K" },
  { time: "06:15", title: "Salida 5K" },
  { time: "07:15", title: "Cierre de la 5K" },
  { time: "07:40", title: "Cierre de la 10K" },
  { time: "08:30", title: "Premiación 5K y 10K" },
  { time: "09:00", title: "Cierre de la 21K y premiación", detail: "La ruta se abre al tráfico." },
];
