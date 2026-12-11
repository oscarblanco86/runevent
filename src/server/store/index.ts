import { env, isDemo } from "../env";
import { createMemoryStore } from "./memory";
import { createPostgresStore } from "./postgres";
import { seedDemo } from "./seed";
import type { Store } from "./types";

let store: Store | undefined;

/**
 * Devuelve el almacenamiento según el entorno:
 * - DATABASE_URL definida → PostgreSQL (Supabase u otro).
 * - Sin DATABASE_URL → memoria; en modo demo se llena con inscritos ficticios.
 */
export function getStore(): Store {
  if (store) return store;
  const url = env("DATABASE_URL");
  if (url) store = createPostgresStore(url);
  else {
    const mem = createMemoryStore();
    if (isDemo() && env("DEMO_SEED") !== "0") seedDemo(mem);
    store = mem;
  }
  return store;
}

/** Solo para pruebas. */
export const setStore = (s: Store | undefined) => (store = s);

export type { Store };
