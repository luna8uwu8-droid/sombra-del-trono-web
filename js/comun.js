import { ABIERTA, SUPABASE_URL, SUPABASE_CLAVE_PUBLICABLE, DESCARGA, DISCORD } from "./config.js";

export const conectada = Boolean(ABIERTA && SUPABASE_URL && SUPABASE_CLAVE_PUBLICABLE);
export const RAIZ = new URL("../", import.meta.url);
export const $ = (s, e = document) => e.querySelector(s);
export const numero = (n) => new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format(n);
export const dinero = (n, m = "USD") => `${m === "USD" ? "US$" : m} ${Number(n).toFixed(2).replace(".", ",")}`;
export const fecha = (f) => new Date(f).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });

/** Crea un elemento. Los textos entran como texto, nunca como HTML: nada de lo que venga de la base puede colar código. */
export function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...hijos.flat().filter((h) => h !== null && h !== undefined && h !== false));
  return e;
}

let _db = null;
export async function base() {
  if (!conectada) return null;
  if (_db) return _db;
  await new Promise((ok, mal) => document.head.append(el("script", { src: new URL("js/externo/supabase.js", RAIZ).href, onload: ok, onerror: mal })));
  _db = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE_PUBLICABLE,
    { auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "sombra-sesion" } });
  return _db;
}
export async function sesion() {
  const db = await base();
  return db ? (await db.auth.getSession()).data.session : null;
}
export async function entrar() {
  const db = await base();
  if (!db) return false;
  try { sessionStorage.setItem("sombra-volver", location.pathname); } catch { /* sin memoria: vuelve a Mi cuenta */ }
  await db.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: new URL("cuenta/", RAIZ).href, scopes: DISCORD ? "identify guilds.join" : "identify" } });
  return true;
}
export async function salir() { await (await base())?.auth.signOut(); location.reload(); }

/** Llama a una función del servidor y convierte su error en un texto que se pueda enseñar. */
export async function servidor(nombre, cuerpo) {
  const db = await base();
  const { data, error } = await db.functions.invoke(nombre, { body: cuerpo });
  if (!error) return data;
  let texto = "No hay conexión con el servidor. Prueba otra vez.";
  try { texto = (await error.context.json()).error ?? texto; } catch { /* sin detalle */ }
  throw new Error(texto);
}
const ERRORES = {
  saldo_insuficiente: "No te alcanzan las Monedas de Sombra.", ya_lo_tienes: "Ya lo tienes.",
  no_disponible: "Ese artículo ya no está a la venta. Recarga la tienda.", precio_cambio: "El precio ha cambiado. Recarga la tienda.",
  sesion_requerida: "Entra con Discord para continuar.",
};
export const traducir = (e) => ERRORES[Object.keys(ERRORES).find((k) => String(e?.message).includes(k))] ?? "Algo ha fallado. No se cobró nada.";

export function avisar(texto, tono = "") {
  const a = $("#aviso");
  if (!a) return;
  a.className = "aviso " + tono;
  a.textContent = texto;
  a.hidden = !texto;
  if (texto) a.scrollIntoView({ block: "nearest" });
}

// Enlaces que dependen de config.js
for (const b of document.querySelectorAll("[data-descarga]")) {
  if (DESCARGA) b.href = DESCARGA;
  else { b.removeAttribute("href"); b.setAttribute("aria-disabled", "true"); b.classList.add("leve"); b.textContent = "Descarga: muy pronto"; }
}
for (const b of document.querySelectorAll("[data-discord]")) { if (DISCORD) b.href = DISCORD; else b.hidden = true; }
