import { $, avisar, base, conectada, el, entrar, RAIZ, servidor, sesion } from "./comun.js";

const ARCHIVO = "Launcher La Sombra del Trono.exe";
const mb = (n) => `${Math.max(1, Math.round(n / 1048576))} MB`;
const caja = $("#pasos");
let ocupado = false;

const hexa = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Baja un trozo, lo descomprime y comprueba que sea exactamente el publicado. */
async function trozo(p, avance) {
  for (let intento = 0; ; intento++) {
    try {
      const r = await fetch(p.url);
      if (!r.ok) throw new Error("red");
      const partes = [], lector = r.body.getReader();
      let n = 0;
      for (let q; !(q = await lector.read()).done;) { partes.push(q.value); n += q.value.length; avance(n); }
      const datos = await new Response(new Blob(partes).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      if (datos.byteLength !== p.peso || await hexa(datos) !== p.sha256) throw new Error("distinto");
      return new Blob([datos]);
    } catch (e) { avance(0); if (intento >= 2) throw e; }
  }
}

async function bajar(boton, barra, nota) {
  if (ocupado) return;
  ocupado = true; boton.disabled = true; barra.hidden = false; nota.className = "tenue"; nota.textContent = "Preparando la descarga…";
  try {
    const d = await servidor("sombra-descarga", { que: "launcher" });
    const total = d.partes.reduce((s, p) => s + p.bajada, 0), llevo = d.partes.map(() => 0), blobs = [];
    barra.max = total;
    for (let i = 0; i < d.partes.length; i++) {
      blobs.push(await trozo(d.partes[i], (n) => { llevo[i] = n; const s = llevo.reduce((a, b) => a + b, 0); barra.value = s; nota.textContent = `Descargando: ${mb(s)} de ${mb(total)}`; }));
    }
    const a = el("a", { href: URL.createObjectURL(new Blob(blobs, { type: "application/octet-stream" })), download: ARCHIVO });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    nota.className = "aviso bien"; nota.textContent = `Listo: «${ARCHIVO}» está en tu carpeta de descargas. Ábrelo para instalar el juego.`;
  } catch (e) { nota.className = "aviso mal"; nota.textContent = ["red", "distinto", "Failed to fetch"].includes(e.message) ? "Se cortó la descarga. Prueba otra vez." : e.message; }
  ocupado = false; boton.disabled = false;
}

const paso = (n, titulo, hecho, ...dentro) => el("section", { class: "paso" + (hecho ? " hecho" : ""), "aria-label": titulo }, el("span", { class: "num", "aria-hidden": "true" }, hecho ? "✓" : String(n)), el("div", {}, el("h2", {}, titulo), ...dentro));

async function pintar() {
  if (!conectada) {
    caja.replaceChildren(paso(1, "Muy pronto", false, el("p", {}, "La descarga se abrirá junto con las cuentas. Para entrar hará falta una key.")));
    return;
  }
  const s = await sesion();
  if (!s) {
    caja.replaceChildren(
      paso(1, "Entra con Discord", false, el("p", {}, "Tu key quedará unida a esta cuenta de Discord."), el("button", { class: "boton", type: "button", onclick: () => entrar("descargar/") }, "Entrar con Discord")),
      paso(2, "Escribe tu key", false), paso(3, "Descarga el launcher", false));
    return;
  }
  const db = await base(), { data: a, error } = await db.rpc("mi_acceso");
  if (error) return avisar("No hay conexión con el servidor. Prueba más tarde.", "mal");
  const nombre = s.user.user_metadata?.custom_claims?.global_name || s.user.user_metadata?.full_name || "tu cuenta";
  const uno = paso(1, "Entraste con Discord", true, el("p", {}, `Cuenta: ${nombre}`));
  if (!a.acceso) {
    const campo = el("input", { id: "key", type: "text", maxlength: 24, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "SDT-XXXXX-XXXXX-XXXXX" }), nota = el("p", { role: "status" });
    const mandar = async (ev) => {
      ev.preventDefault();
      if (!campo.value.trim()) return campo.focus();
      const b = ev.submitter; b.disabled = true;
      const { data, error: e } = await db.rpc("canjear_clave", { p_codigo: campo.value });
      b.disabled = false;
      if (e || !data.ok) { nota.className = "aviso mal"; nota.textContent = e ? "Algo ha fallado. Prueba otra vez." : data.error; return; }
      await pintar(); $("#bajar")?.focus();
    };
    caja.replaceChildren(uno, paso(2, "Escribe tu key", false, el("p", {}, "Una key vale para una sola cuenta de Discord y no se puede pasar a otra."),
      el("form", { onsubmit: mandar }, el("label", { class: "campo", for: "key" }, "Key del juego", campo), nota, el("button", { class: "boton", type: "submit" }, "Usar esta key"))), paso(3, "Descarga el launcher", false));
    return;
  }
  const nota = el("p", { role: "status", class: "tenue" }), barra = el("progress", { hidden: true, "aria-label": "Descarga" });
  const boton = el("button", { class: "boton", id: "bajar", type: "button", disabled: !a.launcher, onclick: () => bajar(boton, barra, nota) }, a.launcher ? `Descargar el launcher ${a.launcher.version}` : "Aún no hay versión publicada");
  caja.replaceChildren(uno, paso(2, "Tienes acceso", true, el("p", {}, a.clave ? `Key: ${a.clave}` : a.admin ? "Entras como administradora." : "Ahora mismo no hace falta key.")),
    paso(3, "Descarga el launcher", false, el("p", {}, "Instala el juego, lo mantiene al día y lo abre. Solo para Windows de 64 bits."), boton, barra, nota,
      el("p", { class: "tenue" }, "Windows puede avisar de que no conoce el programa: pulsa «Más información» y luego «Ejecutar de todas formas».")));
}
await pintar();
