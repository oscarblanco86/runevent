import type { APIRoute } from "astro";
import { adminPassword, checkPassword, endSession, startSession } from "../../../server/auth";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  if (form.get("action") === "logout") {
    endSession(cookies);
    return redirect("/admin/login/", 303);
  }
  if (!adminPassword()) return redirect("/admin/login/?error=desactivado", 303);
  // Pausa fija: encarece los intentos por fuerza bruta.
  await new Promise((r) => setTimeout(r, 400));
  if (!checkPassword(String(form.get("password") ?? ""))) return redirect("/admin/login/?error=1", 303);
  startSession(cookies);
  return redirect("/admin/", 303);
};
