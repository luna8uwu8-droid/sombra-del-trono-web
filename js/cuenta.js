import { $, avisar, base, conectada, el, entrar, fecha, numero, RAIZ, salir, servidor, sesion } from "./comun.js";
import { DISCORD } from "./config.js";

const TIPOS = { compra_paypal: "Compra", reembolso_paypal: "Reembolso", ajuste_admin: "Ajuste", gasto: "Tienda", codigo: "Código" };

async function vueltaDePaypal(yo) {
  const q = new URLSearchParams(location.search), estado = q.get("pago"), orden = q.get("token");
  if (!estado) return;
  if (estado === "cancelado") { history.replaceState(null, "", location.pathname); return avisar("Cancelaste el pago. No se cobró nada."); }
  if (!yo) return avisar("Entra con el mismo Discord con el que compraste para confirmar el pago.");
  history.replaceState(null, "", location.pathname);
  avisar("Confirmando el pago con PayPal…");
  try {
    const r = await servidor("sombra-capturar-orden", { paypal_order_id: orden });
    if (r.estado === "pendiente") avisar("PayPal está revisando el pago. Las monedas llegarán solas cuando lo apruebe.");
    else avisar(`Pago confirmado. Ahora tienes ${numero(r.saldo)} Monedas de Sombra.`, "bien");
  } catch (e) { avisar(e.message, "mal"); }
}

/** Compras que quedaron a medias porque se cerró la ventana. Preguntar no suma nada: decide el servidor. */
async function pendientes(db, yo) {
  const { data } = await db.from("ordenes_paypal").select("paypal_order_id").eq("usuario", yo.id).in("estado", ["creada", "pendiente"])
    .not("paypal_order_id", "is", null).gte("creado", new Date(Date.now() - 30 * 864e5).toISOString()).limit(10);
  let alguna = false;
  for (const o of data ?? []) {
    try { alguna = (await servidor("sombra-capturar-orden", { paypal_order_id: o.paypal_order_id })).estado === "acreditada" || alguna; } catch { /* nunca se pagó */ }
  }
  return alguna;
}

async function pintar(db, yo) {
  const [{ data: p }, { data: cofre }, { data: mov }] = await Promise.all([
    db.from("perfiles").select("nombre, avatar_url").eq("id", yo.id).maybeSingle(), db.rpc("mi_cofre"),
    db.from("movimientos").select("cantidad, saldo_resultante, tipo, detalle, creado").eq("usuario", yo.id).order("creado", { ascending: false }).limit(50)]);
  $("#nombre").textContent = p?.nombre ?? "Jugador";
  if (p?.avatar_url?.startsWith("https://cdn.discordapp.com/")) $("#avatar").src = p.avatar_url;
  $("#saldo").textContent = numero(cofre?.saldo ?? 0);
  const cosas = [...(cofre?.propiedades ?? []).length ? [`${cofre.propiedades.length} artículos`] : [], ...Object.entries(cofre?.tokens ?? {}).map(([k, n]) => `${n} × token de ${k}`)];
  $("#cosas").textContent = cosas.length ? cosas.join(" · ") : "Todavía no has comprado nada.";
  $("#registro").replaceChildren(...(mov?.length ? mov.map((m) => el("tr", {}, el("td", {}, fecha(m.creado)), el("td", {}, `${TIPOS[m.tipo] ?? m.tipo}: ${m.detalle ?? ""}`),
    el("td", { class: m.cantidad > 0 ? "mas" : "menos" }, (m.cantidad > 0 ? "+" : "−") + numero(Math.abs(m.cantidad))), el("td", {}, numero(m.saldo_resultante)))) : [el("tr", {}, el("td", { colspan: 4 }, "Sin movimientos."))]));
}

// ------------------------------------------------------------------ vincular el juego: el jugador acepta aquí el código que ve en su pantalla
const FALLOS = { codigo_invalido: "Ese código no existe o ya caducó. Pide otro en el juego.", demasiado_rapido: "Demasiados intentos. Espera diez minutos." };
async function juego(db) {
  let codigo = new URLSearchParams(location.search).get("codigo") ?? "";
  try { codigo ||= sessionStorage.getItem("sombra-codigo") ?? ""; sessionStorage.removeItem("sombra-codigo"); } catch { /* nada */ }
  codigo = codigo.replace(/[^A-Za-z0-9-]/g, "").slice(0, 12).toUpperCase();
  if (new URLSearchParams(location.search).has("codigo")) history.replaceState(null, "", location.pathname);
  const caja = $("#juego"), campo = el("input", { id: "codigo", type: "text", maxlength: 12, value: codigo, autocomplete: "off", spellcheck: "false", placeholder: "ABCD-1234" }), nota = el("p", { role: "status" });
  const { data: equipos } = await db.rpc("juego_equipos");
  const mandar = async (ev) => {
    ev.preventDefault();
    const b = ev.submitter; b.disabled = true;
    const { error } = await db.rpc("juego_vincular", { p_codigo: campo.value });
    b.disabled = false;
    if (error) { nota.className = "aviso mal"; nota.textContent = FALLOS[Object.keys(FALLOS).find((k) => String(error.message).includes(k))] ?? "Algo ha fallado. Prueba otra vez."; return; }
    campo.value = ""; nota.className = "aviso bien"; nota.textContent = "Listo. Vuelve al juego: en unos segundos verás tu cuenta.";
  };
  caja.replaceChildren(...[el("h2", {}, "Vincular el juego"), el("p", {}, "En el juego, abre la Tienda y pulsa «Vincular mi cuenta». Acepta aquí solo el código que ves en tu propia pantalla: si te lo pasó otra persona, no lo aceptes."),
    el("form", { class: "contesta", onsubmit: mandar }, el("label", { class: "campo", for: "codigo" }, "Código", campo), nota, el("button", { class: "boton", type: "submit" }, "Aceptar el código")),
    equipos ? el("p", {}, `Tienes ${equipos} ${equipos === 1 ? "equipo vinculado" : "equipos vinculados"}. `, el("button", { class: "enlace", type: "button", onclick: async () => { await db.rpc("juego_desvincular"); juego(db); } }, "Desvincular todos")) : null].filter(Boolean));
  caja.hidden = false;
  if (codigo) campo.focus();
}

$("#entrar").addEventListener("click", () => { const c = new URLSearchParams(location.search).get("codigo"); try { if (c) sessionStorage.setItem("sombra-codigo", c); } catch { /* nada */ } entrar(); });
$("#salir").addEventListener("click", salir);
if (!conectada) {
  $("#entrar").disabled = true;
  avisar("Las cuentas se abrirán junto con la tienda.");
} else {
  const s = await sesion(), yo = s?.user;
  await vueltaDePaypal(yo);
  if (yo) {
    let volver = null;
    try { volver = sessionStorage.getItem("sombra-volver"); sessionStorage.removeItem("sombra-volver"); } catch { /* nada */ }
    if (["tienda/", "descargar/", "admin/"].some((r) => volver?.startsWith(new URL(r, RAIZ).pathname))) location.replace(volver);
    $("#fuera").hidden = true;
    $("#dentro").hidden = false;
    const db = await base();
    await pintar(db, yo);
    juego(db).catch(console.error);
    db.rpc("mi_acceso").then(({ data: a }) => {
      if (!a) return;
      $("#acceso").textContent = a.clave ? `Key del juego: ${a.clave}` : a.acceso ? "" : "Tu cuenta todavía no tiene una key del juego.";
      $("#panel").hidden = !a.admin;
    });
    if (DISCORD && s.provider_token) servidor("discord-rol", { provider_token: s.provider_token }).catch(() => {});
    if (await pendientes(db, yo)) { await pintar(db, yo); avisar("Confirmamos una compra que había quedado a medias.", "bien"); }
  }
}
