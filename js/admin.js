// Panel de administradora. Aquí no se decide nada: cada llamada la comprueba la base (rol admin). Sin ese rol, la página está vacía.
import { $, base, conectada, dinero, el, entrar, fecha, numero, RAIZ, sesion } from "./comun.js";

const SECCIONES = [["resumen", "Resumen"], ["keys", "Keys"], ["jugadores", "Jugadores"], ["compras", "Compras"], ["tienda", "Tienda"], ["versiones", "Versiones"], ["ajustes", "Ajustes"], ["registro", "Registro"]];
const FALLOS = {
  sin_permiso: "Tu cuenta no tiene permiso.", cantidad_invalida: "Ese número no es válido.", falta_motivo: "Escribe un motivo de al menos tres letras.", saldo_insuficiente: "No tiene tantas monedas.",
  ya_tiene_key: "Esa cuenta ya tiene otra key activa.", en_uso: "Esa es la versión que se está descargando. Activa otra antes de quitarla.", partes_invalidas: "La subida quedó incompleta. Prueba otra vez.", no_existe: "Ya no existe. Recarga la página.",
  versiones_que_version_key: "Esa versión ya está publicada. Sube el número.",
};
const zona = $("#zona"), ventana = $("#ventana"), letrero = $("#aviso"), casa = letrero.parentElement;
let db, cuerpo, actual, subiendo = false;

const hora = (f) => f ? new Date(f).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Nunca";
const mb = (n) => `${numero(Math.round(n / 1048576))} MB`;
const boton = (texto, onclick, clase = "boton leve") => el("button", { class: clase, type: "button", onclick }, texto);
const enlace = (texto, onclick, clase = "") => el("button", { class: "enlace " + clase, type: "button", onclick }, texto);
const tabla = (cab, filas, vacio) => filas.length ? el("div", { class: "tabla" }, el("table", {}, el("thead", {}, el("tr", {}, cab.map((c) => el("th", { scope: "col" }, c)))), el("tbody", {}, filas.map((f) => el("tr", {}, f.map((c) => el("td", {}, c))))))) : el("p", { class: "nada" }, vacio);
const chapa = (texto, tono) => el("span", { class: `chapa ${tono}` }, texto);

let reloj;
function decir(texto, mal = false) {
  const a = letrero; clearTimeout(reloj);
  (ventana.open ? ventana : casa).append(a);          // con una ventana abierta, lo de detrás no se ve
  a.className = "aviso flota " + (mal ? "mal" : "bien"); a.textContent = texto; a.hidden = false;
  reloj = setTimeout(() => { a.hidden = true; }, mal ? 9000 : 5000);
}
async function pedir(fn, args) {
  const { data, error } = await db.rpc(fn, args);
  if (error) { const m = String(error.message ?? ""); throw new Error(FALLOS[Object.keys(FALLOS).find((k) => m.includes(k))] ?? "El servidor no contesta bien. Prueba otra vez."); }
  return data;
}
/** Hace algo y lo cuenta. Devuelve false si falló. */
async function hacer(cosa, bien) {
  try { const r = await cosa(); if (bien) decir(bien); return r ?? true; } catch (e) { decir(e.message, true); return false; }
}
function abrir(titulo, ...cosas) {
  const queda = letrero.parentElement === ventana;
  ventana.replaceChildren(el("div", { class: "dlg" }, el("button", { class: "cierra", type: "button", onclick: () => ventana.close() }, "Cerrar"), el("h2", {}, titulo), ...cosas));
  if (queda) ventana.append(letrero);
  if (!ventana.open) ventana.showModal();
}
ventana.addEventListener("close", () => casa.append(letrero));
function seguro(titulo, texto, si, accion) {
  abrir(titulo, el("p", {}, texto), el("div", { class: "fila" }, boton(si, async () => { ventana.close(); await accion(); }, "boton peligro"), boton("Cancelar", () => ventana.close())));
}
async function copiar(texto, dicho) {
  try { await navigator.clipboard.writeText(texto); decir(dicho); } catch { abrir("Copia el texto", el("textarea", { class: "copia", rows: 10, readonly: true }, texto)); }
}
function guardar(nombre, texto) {
  const a = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + texto], { type: "text/csv;charset=utf-8" })), download: nombre });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
// comillas dobles, y un apóstrofo delante de lo que Excel tomaría por fórmula
const celda = (v) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`; };
function paginas(desde, cuantas, total, ir) {
  return total > cuantas ? el("div", { class: "fila paginas" }, el("button", { class: "boton leve", type: "button", disabled: desde === 0, onclick: () => ir(Math.max(0, desde - cuantas)) }, "Anteriores"), el("span", {}, `${numero(desde + 1)} a ${numero(Math.min(desde + cuantas, total))} de ${numero(total)}`),
    el("button", { class: "boton leve", type: "button", disabled: desde + cuantas >= total, onclick: () => ir(desde + cuantas) }, "Siguientes")) : null;
}
const buscador = (id, rotulo, valor, buscar) => { const i = el("input", { id, type: "search", value: valor, maxlength: 40, autocomplete: "off" }); return el("form", { class: "busca", onsubmit: (e) => { e.preventDefault(); buscar(i.value); } }, el("label", { class: "campo", for: id }, rotulo, i), el("button", { class: "boton leve", type: "submit" }, "Buscar")); };

// ------------------------------------------------------------------ secciones
const VER = {
  async resumen() {
    const r = await pedir("admin_resumen"), dato = (n, t, ir) => el(ir ? "button" : "div", { class: "dato", type: ir ? "button" : null, onclick: ir ? () => ver(ir) : null }, el("b", {}, n), el("span", {}, t));
    const pend = [!r.versiones.launcher && "Falta publicar el launcher: nadie puede descargarlo todavía.", !r.versiones.juego && "Falta publicar el juego: el launcher no tiene qué instalar.", !r.libres && "No quedan keys libres.", !r.ajustes.cuentas && "Las cuentas del juego están cerradas: nadie puede vincular el launcher.", !r.ajustes.claves && "No se está pidiendo key: cualquiera con cuenta puede descargar."].filter(Boolean);
    return [el("h2", {}, "Resumen"), pend.length ? el("ul", { class: "pendientes" }, pend.map((p) => el("li", {}, p))) : null,
      el("div", { class: "datos" }, dato(numero(r.jugadores), `cuentas, ${numero(r.nuevos)} esta semana`, "jugadores"), dato(numero(r.usadas), "keys en uso", "keys"), dato(numero(r.libres), "keys libres", "keys"), dato(numero(r.activos), "jugaron esta semana"),
        dato(numero(r.descargas), "descargas en 30 días", "versiones"), dato(Object.entries(r.ingresos).map(([m, n]) => dinero(n, m)).join(" · ") || dinero(0), `${numero(r.compras)} ${r.compras === 1 ? "compra cobrada" : "compras cobradas"}`, "compras"), dato(numero(r.monedas), "monedas sin gastar"), dato(numero(r.denuncias), "denuncias por mirar en el foro")),
      el("div", { class: "fila" }, boton("Crear keys", () => ver("keys"), "boton"), el("a", { class: "boton leve", href: new URL("foro/?equipo=1", RAIZ).href }, "Moderadores del foro"))];
  },

  async keys(e = { filtro: "todas", texto: "", desde: 0 }) {
    const POR = 50, ir = (x) => ver("keys", { ...e, desde: 0, ...x }), d = await pedir("admin_claves", { p_filtro: e.filtro, p_texto: e.texto, p_desde: e.desde, p_cuantas: POR });
    const cuantas = el("input", { id: "cuantas", type: "number", min: 1, max: 1000, value: 1, inputmode: "numeric", required: true }), nota = el("input", { id: "nota", type: "text", maxlength: 120, autocomplete: "off", placeholder: "Para quién son" });
    const crear = async (ev) => {
      ev.preventDefault(); const b = ev.submitter; b.disabled = true;
      const l = await hacer(() => pedir("admin_claves_crear", { p_cuantas: Number(cuantas.value), p_nota: nota.value })); b.disabled = false;
      if (!l) return;
      const texto = l.join("\n");
      abrir(l.length === 1 ? "Key creada" : `${numero(l.length)} keys creadas`, el("textarea", { class: "copia", rows: Math.min(12, l.length + 1), readonly: true, "aria-label": "Keys" }, texto), el("div", { class: "fila" }, boton(l.length === 1 ? "Copiar" : "Copiar todas", () => copiar(texto, "Copiado."), "boton")), el("p", { class: "tenue" }, "Quedan guardadas en la lista: puedes volver a verlas cuando quieras."));
      ir({ filtro: "todas", texto: "" });
    };
    const accion = (k, que, bien) => async () => { if (await hacer(() => pedir("admin_clave", { p_id: k.id, p_que: que }), bien)) ver("keys", e); };
    const cambiarNota = (k) => { const i = el("input", { id: "nueva-nota", type: "text", maxlength: 120, value: k.nota }); abrir("Nota de la key", el("form", { class: "forma", onsubmit: async (ev) => { ev.preventDefault(); if (await hacer(() => pedir("admin_clave", { p_id: k.id, p_que: "nota", p_texto: i.value }), "Nota guardada.")) { ventana.close(); ver("keys", e); } } }, el("label", { class: "campo", for: "nueva-nota" }, k.codigo, i), el("button", { class: "boton", type: "submit" }, "Guardar"))); };
    const excel = async () => { const t = await hacer(() => pedir("admin_claves", { p_filtro: e.filtro, p_texto: e.texto, p_desde: 0, p_cuantas: 5000 })); if (t) guardar("keys.csv", ["Key;Estado;Nota;Discord;ID de Discord;Creada;Usada", ...t.filas.map((k) => [k.codigo, k.anulada ? "Anulada" : k.usada ? "En uso" : "Libre", k.nota, k.nombre, k.discord_id && `ID ${k.discord_id}`, hora(k.creado), k.usada ? hora(k.usada) : ""].map(celda).join(";"))].join("\r\n")); };
    return [el("h2", {}, "Keys"),
      el("form", { class: "bloque alinea", onsubmit: crear }, el("label", { class: "campo corto", for: "cuantas" }, "Cuántas", cuantas), el("label", { class: "campo", for: "nota" }, "Nota (solo la ves tú)", nota), el("button", { class: "boton", type: "submit" }, "Crear keys")),
      el("div", { class: "cinta" }, el("div", { class: "modos" }, [["todas", "Todas"], ["libres", "Libres"], ["usadas", "En uso"], ["anuladas", "Anuladas"]].map(([k, n]) => el("button", { type: "button", "aria-pressed": String(k === e.filtro), onclick: () => ir({ filtro: k }) }, n))), buscador("busca-key", "Key, nota o jugador", e.texto, (t) => ir({ texto: t }))),
      tabla(["Key", "Estado", "Discord", "Nota", "Creada", ""], d.filas.map((k) => [el("code", {}, k.codigo), k.anulada ? chapa("Anulada", "rojo") : k.usada ? chapa("En uso", "azul") : chapa("Libre", "verde"), k.usuario ? enlace(k.nombre, () => ficha(k.usuario)) : k.usada ? "Cuenta borrada" : "", k.nota, hora(k.creado),
        el("div", { class: "ops" }, enlace("Copiar", () => copiar(k.codigo, "Key copiada.")), enlace("Nota", () => cambiarNota(k)),
          k.usada && !k.anulada ? enlace("Soltar", () => seguro("Soltar la key", `${k.nombre ?? "Esa cuenta"} perderá el acceso y la key quedará libre para otra persona.`, "Soltar", accion(k, "soltar", "La key vuelve a estar libre."))) : null,
          k.anulada ? enlace("Reactivar", accion(k, "activar", "Key reactivada.")) : enlace("Anular", () => seguro("Anular la key", k.usada ? `${k.nombre ?? "Esa cuenta"} dejará de poder descargar y jugar.` : "Nadie podrá usar esta key.", "Anular", accion(k, "anular", "Key anulada.")), "rojo"))]), "No hay keys que mostrar."),
      el("div", { class: "fila" }, paginas(e.desde, POR, d.total, (n) => ver("keys", { ...e, desde: n })), d.total ? boton("Descargar para Excel", excel) : null)];
  },

  async jugadores(e = { texto: "", desde: 0 }) {
    const d = await pedir("admin_jugadores", { p_texto: e.texto, p_desde: e.desde });
    return [el("h2", {}, "Jugadores"), buscador("busca-pj", "Nombre o ID de Discord", e.texto, (t) => ver("jugadores", { texto: t, desde: 0 })),
      tabla(["Jugador", "Acceso", "Monedas", "Última vez en el juego", "Desde"], d.filas.map((p) => [el("span", { class: "quien" }, el("img", { src: p.avatar?.startsWith("https://cdn.discordapp.com/") ? p.avatar : new URL("img/icono.png", RAIZ).href, alt: "", width: 32, height: 32, loading: "lazy" }), enlace(p.nombre, () => ficha(p.id)), p.rol ? chapa(p.rol === "admin" ? "Administradora" : "Moderador", "azul") : null),
        p.acceso || p.rol === "admin" ? chapa("Sí", "verde") : chapa("Sin key", "gris"), numero(p.saldo), hora(p.visto), fecha(p.desde)]), "Nadie coincide con esa búsqueda."), paginas(e.desde, 40, d.total, (n) => ver("jugadores", { ...e, desde: n }))];
  },

  async compras(e = { estado: "todas", desde: 0 }) {
    const E = { creada: ["Sin pagar", "gris"], pendiente: ["En revisión", "azul"], acreditada: ["Cobrada", "verde"], reembolsada: ["Devuelta", "rojo"], fallida: ["Fallida", "gris"] }, d = await pedir("admin_ordenes", { p_estado: e.estado, p_desde: e.desde });
    return [el("h2", {}, "Compras"), el("div", { class: "modos" }, [["todas", "Todas"], ["acreditada", "Cobradas"], ["pendiente", "En revisión"], ["reembolsada", "Devueltas"], ["creada", "Sin pagar"]].map(([k, n]) => el("button", { type: "button", "aria-pressed": String(k === e.estado), onclick: () => ver("compras", { estado: k, desde: 0 }) }, n))),
      tabla(["Fecha", "Jugador", "Monedas", "Importe", "Estado", "Número de PayPal"], d.filas.map((o) => [hora(o.creado), enlace(o.nombre, () => ficha(o.usuario)), numero(o.monedas), dinero(o.precio, o.moneda), chapa(...E[o.estado]), o.pago ? el("code", {}, o.pago) : ""]), "Todavía no hay compras."), paginas(e.desde, 50, d.total, (n) => ver("compras", { ...e, desde: n })),
      el("p", { class: "tenue" }, "Las devoluciones se hacen en PayPal; aquí se descuentan solas las monedas.")];
  },

  async tienda() {
    const l = await pedir("admin_articulos"), L = { grande: "Grande", mediano: "Mediano", chico: "Pequeño", token: "Token" };
    const editar = (a) => {
      const p = el("input", { id: "precio", type: "number", min: 1, max: 1000000, value: a.precio, required: true }), o = el("input", { id: "oferta", type: "number", min: 1, max: 1000000, value: a.oferta ?? "" }), v = el("input", { type: "checkbox", id: "venta", checked: a.activo });
      abrir(a.nombre, el("form", { class: "forma", onsubmit: async (ev) => { ev.preventDefault(); if (await hacer(() => pedir("admin_articulo", { p_id: a.id, p_activo: v.checked, p_precio: Number(p.value), p_oferta: o.value ? Number(o.value) : null }), "Artículo guardado.")) { ventana.close(); ver("tienda"); } } },
        el("label", { class: "campo", for: "precio" }, "Precio en monedas", p), el("label", { class: "campo", for: "oferta" }, "Precio de oferta (vacío: sin oferta)", o), el("label", { class: "casilla", for: "venta" }, v, el("span", {}, "A la venta")), el("button", { class: "boton", type: "submit" }, "Guardar")));
    };
    return [el("h2", {}, "Tienda"), el("p", { class: "tenue" }, "Los artículos rotan solos. Quien ya compró algo lo conserva aunque lo retires."), tabla(["Artículo", "Tamaño", "Precio", "Vendidos", "Estado", ""], l.map((a) => [el("span", { class: "quien" }, el("img", { src: new URL(`img/tienda/${a.imagen}.webp`, RAIZ).href, alt: "", width: 40, height: 40, loading: "lazy" }), a.nombre), L[a.lugar], a.oferta ? el("span", {}, numero(a.oferta), " ", el("s", {}, numero(a.precio))) : numero(a.precio), numero(a.vendidos),
      !a.activo ? chapa("Retirado", "gris") : a.ahora || a.lugar === "token" ? chapa("En la tienda", "verde") : chapa("Esperando turno", "azul"), enlace("Cambiar", () => editar(a))]), "Sin artículos.")];
  },

  async versiones() {
    const l = await pedir("admin_versiones"), N = { juego: "Juego", launcher: "Launcher" };
    const que = el("select", { id: "que" }, el("option", { value: "launcher" }, "Launcher"), el("option", { value: "juego" }, "Juego")), arch = el("input", { id: "arch", type: "file", accept: ".exe", required: true }), ver_ = el("input", { id: "ver", type: "text", required: true, pattern: "\\d+\\.\\d+\\.\\d+", maxlength: 12, placeholder: "0.1.0", autocomplete: "off" }), notas = el("textarea", { id: "notas", rows: 3, maxlength: 2000 }), nota = el("p", { role: "status", class: "tenue" }), barra = el("progress", { hidden: true, max: 1, "aria-label": "Subida" });
    arch.addEventListener("change", () => { const f = arch.files[0]; if (f) que.value = /launcher/i.test(f.name) ? "launcher" : "juego"; });
    const subir = async (ev) => {
      ev.preventDefault(); if (subiendo) return;
      const b = ev.submitter; subiendo = true; b.disabled = true; barra.hidden = false; barra.value = 0;
      try { await publicar(arch.files[0], que.value, ver_.value, notas.value, (x, t) => { barra.value = x; nota.textContent = t; }); decir(`${N[que.value]} ${ver_.value} publicado.`); subiendo = false; return ver("versiones"); }
      catch (e) { nota.className = "aviso mal"; nota.textContent = e.message; }
      subiendo = false; b.disabled = false; barra.hidden = true;
    };
    return [el("h2", {}, "Versiones"),
      el("form", { class: "bloque forma", onsubmit: subir }, el("h3", {}, "Publicar una versión"), el("label", { class: "campo", for: "arch" }, "Archivo .exe", arch), el("div", { class: "alinea" }, el("label", { class: "campo corto", for: "que" }, "Qué es", que), el("label", { class: "campo corto", for: "ver" }, "Número de versión", ver_)), el("label", { class: "campo", for: "notas" }, "Novedades (las verán en el launcher)", notas), el("button", { class: "boton", type: "submit" }, "Publicar"), barra, nota),
      tabla(["Qué", "Versión", "Tamaño", "Publicada", "Descargas", "Estado", ""], l.map((v) => [N[v.que], v.version, mb(v.peso), hora(v.creado), numero(v.descargas), v.activa ? chapa("Es la que se descarga", "verde") : chapa("Guardada", "gris"),
        v.activa ? "" : el("div", { class: "ops" }, enlace("Activar", async () => { if (await hacer(() => pedir("admin_version", { p_id: v.id, p_que: "activar" }), "Ahora se descarga esa versión.")) ver("versiones"); }),
          enlace("Borrar", () => seguro("Borrar la versión", `Se borrarán los archivos de ${N[v.que].toLowerCase()} ${v.version}. No se puede deshacer.`, "Borrar", async () => { if (await hacer(async () => { await pedir("admin_version", { p_id: v.id, p_que: "quitar" }); await db.storage.from("descargas").remove(v.partes.map((p) => p.ruta)); }, "Versión borrada.")) ver("versiones"); }), "rojo"))]), "Todavía no has publicado nada."),
      el("p", { class: "tenue" }, `Ocupado: ${mb(l.reduce((s, v) => s + v.partes.reduce((a, p) => a + Number(p.bajada), 0), 0))} de unos 1024 MB del plan gratuito de Supabase. Borra las versiones viejas.`)];
  },

  async ajustes() {
    const { ajustes: a } = await pedir("admin_resumen"), T = { claves: ["Pedir key", "Solo descarga y juega quien tenga una key. Si lo apagas, basta con entrar con Discord."], cuentas: ["Cuentas del juego", "Permite vincular el launcher y el juego con Discord."], tienda: ["Tienda abierta", "El juego enseña la tienda como abierta y entrega lo comprado."] };
    return [el("h2", {}, "Ajustes"), ...Object.entries(T).map(([k, [n, t]]) => {
      const c = el("input", { type: "checkbox", role: "switch", id: `aj-${k}`, checked: a[k] });
      c.addEventListener("change", async () => { c.disabled = true; if (!await hacer(() => pedir("admin_ajuste", { p_clave: k, p_valor: c.checked }), `${n}: ${c.checked ? "activado" : "desactivado"}.`)) c.checked = !c.checked; c.disabled = false; });
      return el("label", { class: "bloque llave", for: `aj-${k}` }, c, el("span", {}, el("b", {}, n), el("small", {}, t)));
    })];
  },

  async registro(antes = null) {
    const l = await pedir("admin_historial", { p_antes: antes }), D = { launcher: "el launcher", juego: "el juego", claves: "Pedir key", cuentas: "Cuentas del juego", tienda: "Tienda abierta" };
    const T = { crear_keys: (d) => `creó ${numero(d.cuantas)} ${d.cuantas === 1 ? "key" : "keys"}${d.nota ? ` («${d.nota}»)` : ""}`, key_anular: (d) => `anuló ${d.key}`, key_activar: (d) => `reactivó ${d.key}`, key_soltar: (d) => `soltó ${d.key}`, key_nota: (d) => `cambió la nota de ${d.key}`, monedas: (d) => `${d.cantidad > 0 ? "dio" : "quitó"} ${numero(Math.abs(d.cantidad))} monedas: ${d.motivo}`,
      jugador_dar: (d) => `dio ${d.articulo}`, jugador_quitar: (d) => `quitó ${d.articulo}`, jugador_equipos: () => "desvinculó sus equipos", jugador_clave: () => "dio acceso", articulo: (d) => `cambió ${d.articulo}: ${numero(d.precio)} monedas, ${d.activo ? "a la venta" : "retirado"}`, ajuste: (d) => `${d.valor ? "activó" : "desactivó"} «${D[d.ajuste] ?? d.ajuste}»`, publicar: (d) => `publicó ${D[d.que]} ${d.version}`, version_activar: (d) => `activó ${D[d.que]} ${d.version}`, version_quitar: (d) => `borró ${D[d.que]} ${d.version}` };
    return [el("h2", {}, "Registro"), l.length ? el("ul", { class: "registro" }, l.map((r) => el("li", {}, el("b", {}, r.por ?? "Alguien"), " ", T[r.accion]?.(r.detalle) ?? r.accion, r.a ? ` · ${r.a}` : "", el("span", { class: "tenue" }, ` · ${hora(r.creado)}`)))) : el("p", { class: "nada" }, "Aún no hay nada escrito."), l.length === 50 ? boton("Ver más antiguo", () => ver("registro", l.at(-1).id)) : null];
  },
};

/** Todo lo de una persona, con lo que se le puede hacer. */
async function ficha(id) {
  const p = await hacer(() => pedir("admin_jugador", { p_id: id }));
  if (!p?.id) return;
  const arts = await hacer(() => pedir("admin_articulos")); if (!arts) return;
  const obra = async (args, bien) => { if (await hacer(() => pedir("admin_jugador_hacer", { p_id: id, ...args }), bien)) { await ficha(id); if (actual === "jugadores" || actual === "keys") ver(actual); } };
  const cant = el("input", { id: "cant", type: "number", min: -100000, max: 100000, required: true, placeholder: "500 o -500" }), mot = el("input", { id: "mot", type: "text", maxlength: 200, required: true, autocomplete: "off" }), art = el("select", { id: "art" }, arts.map((a) => el("option", { value: a.id }, a.nombre)));
  abrir(p.nombre, el("p", { class: "tenue" }, `ID de Discord ${p.discord_id ?? "desconocido"} · desde ${fecha(p.desde)} · última vez en el juego: ${hora(p.visto)}`, " ", enlace("Copiar ID", () => copiar(p.discord_id ?? "", "ID copiado."))),
    el("section", { class: "bloque" }, el("h3", {}, "Acceso"), p.clave ? el("p", {}, el("code", {}, p.clave.codigo), ` desde ${fecha(p.clave.usada)}`, p.clave.nota ? ` · ${p.clave.nota}` : "") : el("p", {}, p.rol === "admin" ? "Entra siempre, por ser administradora." : "No tiene key."),
      el("div", { class: "fila" }, p.clave ? boton("Quitar el acceso", async () => { if (await hacer(() => pedir("admin_clave", { p_id: p.clave.id, p_que: "anular" }), "Acceso retirado.")) ficha(id); }, "boton peligro") : p.rol === "admin" ? null : boton("Dar acceso", () => obra({ p_que: "clave" }, "Ya puede descargar y jugar.")), p.equipos ? boton(`Desvincular sus ${p.equipos === 1 ? "equipo" : p.equipos + " equipos"}`, () => obra({ p_que: "equipos" }, "Equipos desvinculados.")) : null)),
    el("form", { class: "bloque forma", onsubmit: async (ev) => { ev.preventDefault(); if (await hacer(() => pedir("admin_monedas", { p_id: id, p_cantidad: Number(cant.value), p_motivo: mot.value }), "Saldo cambiado.")) ficha(id); } }, el("h3", {}, `${numero(p.saldo)} Monedas de Sombra`), el("div", { class: "alinea" }, el("label", { class: "campo corto", for: "cant" }, "Sumar o restar", cant), el("label", { class: "campo", for: "mot" }, "Motivo", mot), el("button", { class: "boton leve", type: "submit" }, "Aplicar"))),
    el("section", { class: "bloque forma" }, el("h3", {}, "Artículos"), p.articulos.length + p.tokens.length ? el("ul", { class: "cosas" }, p.articulos.map((a) => el("li", {}, a.nombre, " ", enlace("Quitar", () => obra({ p_que: "quitar", p_articulo: a.id }, "Artículo quitado."), "rojo"))), p.tokens.map((a) => el("li", {}, `${a.cantidad} × ${a.nombre}`, " ", enlace("Quitar uno", () => obra({ p_que: "quitar", p_articulo: a.id }, "Token quitado."), "rojo")))) : el("p", {}, "No tiene nada."),
      el("div", { class: "alinea" }, el("label", { class: "campo", for: "art" }, "Regalar", art), boton("Dar", () => obra({ p_que: "dar", p_articulo: art.value }, "Entregado. Lo verá al abrir el juego.")))),
    p.movimientos.length ? el("details", {}, el("summary", {}, "Últimos movimientos"), tabla(["Fecha", "Qué", "Monedas", "Saldo"], p.movimientos.map((m) => [hora(m.creado), m.detalle ?? m.tipo, numero(m.cantidad), numero(m.saldo_resultante)]), "")) : null,
    p.descargas.length ? el("details", {}, el("summary", {}, "Descargas"), tabla(["Fecha", "Qué"], p.descargas.map((d) => [hora(d.creado), `${d.que} ${d.version}`]), "")) : null);
}

/** Parte el .exe en trozos, los comprime, los sube al almacén privado y solo al final lo anuncia. */
const TROZO = 40 * 1048576;
const hexa = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
async function publicar(f, que, version, notas, avance) {
  if (!f) throw new Error("Elige el archivo.");
  const inicio = new Uint8Array(await f.slice(0, 2).arrayBuffer());
  if (inicio[0] !== 0x4d || inicio[1] !== 0x5a) throw new Error("Ese archivo no es un programa de Windows (.exe).");
  avance(0, "Preparando el archivo…");
  const todo = await f.arrayBuffer(), sha = await hexa(todo), id = crypto.randomUUID().slice(0, 8), n = Math.ceil(f.size / TROZO), partes = [], almacen = db.storage.from("descargas");
  try {
    for (let i = 0; i < n; i++) {
      avance(i / n, `Subiendo la parte ${i + 1} de ${n}. No cierres esta página.`);
      const crudo = todo.slice(i * TROZO, (i + 1) * TROZO), gz = await new Response(new Blob([crudo]).stream().pipeThrough(new CompressionStream("gzip"))).blob(), ruta = `${que}/${version}/${id}-${String(i).padStart(3, "0")}.gz`;
      for (let intento = 0; ; intento++) {
        const { error } = await almacen.upload(ruta, new Blob([gz], { type: "application/gzip" }), { contentType: "application/gzip", upsert: true });
        if (!error) break;
        if (intento >= 2) throw new Error(`No se pudo subir la parte ${i + 1}: ${error.message}`);
      }
      partes.push({ ruta, peso: crudo.byteLength, bajada: gz.size, sha256: await hexa(crudo) });
    }
    avance(1, "Publicando…");
    await pedir("admin_version_nueva", { p_que: que, p_version: version, p_notas: notas, p_peso: f.size, p_sha256: sha, p_partes: partes });
  } catch (e) { if (partes.length) await almacen.remove(partes.map((p) => p.ruta)); throw e; }
}

async function ver(k, e) {
  if (subiendo && k !== "versiones") return decir("Espera a que termine la subida.", true);
  actual = k;
  for (const b of zona.querySelectorAll(".lados button")) b.toggleAttribute("aria-current", b.dataset.k === k);
  history.replaceState(null, "", `#${k}`);
  try { const c = await VER[k](e); if (actual === k) cuerpo.replaceChildren(...c.filter(Boolean)); } catch (x) { cuerpo.replaceChildren(el("p", { class: "aviso mal" }, x.message), boton("Probar otra vez", () => ver(k, e))); }
}
window.addEventListener("beforeunload", (e) => { if (subiendo) e.preventDefault(); });
ventana.addEventListener("click", (e) => { if (e.target === ventana) ventana.close(); });

const s = conectada ? await sesion() : null;
if (!conectada) zona.replaceChildren(el("p", { class: "nada" }, "El panel funciona cuando la web está conectada. Ábrela con «Probar en privado»."));
else if (!s) zona.replaceChildren(el("div", { class: "nada" }, el("p", {}, "Entra con la cuenta de Discord de la administradora."), boton("Entrar con Discord", () => entrar("admin/"), "boton")));
else {
  db = await base();
  const { data: a } = await db.rpc("mi_acceso");
  if (!a?.admin) zona.replaceChildren(el("p", { class: "nada" }, "Aquí no hay nada para tu cuenta."));
  else {
    cuerpo = el("div", { class: "cuerpo" });
    zona.replaceChildren(el("nav", { class: "lados", "aria-label": "Secciones del panel" }, SECCIONES.map(([k, n]) => el("button", { type: "button", "data-k": k, onclick: () => ver(k) }, n))), cuerpo);
    const k = location.hash.slice(1);
    ver(VER[k] ? k : "resumen");
  }
}
