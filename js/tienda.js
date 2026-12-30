// Tienda de objetos. El navegador enseña y pide; el precio, el saldo y la entrega los decide el servidor.
import { $, avisar, base, conectada, dinero, el, entrar, numero, RAIZ, servidor, sesion, traducir } from "./comun.js";
import { TERMINOS } from "./config.js";

const img = (n) => new URL(`img/${n}`, RAIZ).href;
const moneda = () => el("img", { src: img("moneda_96.webp"), alt: "", width: 24, height: 24 });
const PAQUETES = [   // solo para la vista previa; conectada, salen de la base
  { id: "punado_1200", nombre: "Puñado de Sombra", monedas: 1200, precio: 9.99, moneda: "USD", imagen: "monedas_1" },
  { id: "bolsa_2640", nombre: "Bolsa de Sombra", monedas: 2640, precio: 19.99, moneda: "USD", etiqueta: "10 % más", imagen: "monedas_2" },
  { id: "cofre_5040", nombre: "Cofre de Sombra", monedas: 5040, precio: 34.99, moneda: "USD", etiqueta: "20 % más", imagen: "monedas_3" },
  { id: "tesoro_7800", nombre: "Tesoro del Trono", monedas: 7800, precio: 49.99, moneda: "USD", etiqueta: "30 % más", imagen: "monedas_4" }];

let datos = null, saldo = null, yo = null, vista = "objetos", desfase = 0;

/** Sin servidor: la misma rotación de 3, 6 y 21 días, calculada con la fecha. */
async function vistaPrevia() {
  const todo = await (await fetch(new URL("datos/catalogo.json", RAIZ))).json();
  const dia = 864e5, hoy = Date.now(), ofertas = [];
  for (const [lugar, huecos] of [["grande", 1], ["mediano", 2], ["chico", 6]]) {
    const l = todo.filter((a) => a.lugar === lugar), usados = new Set();
    for (let h = 0; h < huecos; h++) {
      let i = (h * 3 + Math.floor(hoy / dia / 3)) % l.length;
      while (usados.has(i)) i = (i + 1) % l.length;
      usados.add(i);
      const a = l[i], paso = a.dias * dia;
      ofertas.push({ ...a, articulo: a.id, hueco: h + 1, fin: new Date((Math.floor(hoy / paso) + 1) * paso).toISOString(), tuyo: false });
    }
  }
  return { ahora: new Date().toISOString(), ofertas, tokens: todo.filter((a) => a.lugar === "token").map((a) => ({ ...a, articulo: a.id, tienes: 0 })) };
}

async function cargar() {
  if (!conectada) { datos = await vistaPrevia(); return; }
  const db = await base();
  yo = (await sesion())?.user ?? null;
  const { data, error } = await db.rpc("ver_tienda");
  if (error) throw error;
  datos = data;
  desfase = new Date(data.ahora) - Date.now();
  saldo = yo ? (await db.from("saldos").select("saldo").eq("usuario", yo.id).maybeSingle()).data?.saldo ?? 0 : null;
}

function queda(fin) {
  const m = Math.max(0, Math.floor((new Date(fin) - Date.now() - desfase) / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
  const u = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  return d ? `${u(d, "día", "días")} ${u(h, "hora", "horas")}` : h ? `${u(h, "hora", "horas")} ${u(m % 60, "minuto", "minutos")}` : u(m, "minuto", "minutos");
}
const cuesta = (a) => a.precio_oferta ?? a.precio;
function precio(a) {
  return el("span", { class: "precio" }, moneda(), numero(cuesta(a)), a.precio_oferta ? el("s", { "aria-label": `Antes ${numero(a.precio)}` }, numero(a.precio)) : null);
}

function tarjeta(a) {
  return el("button", { class: `art ${a.lugar === "token" || !a.lugar ? "chico" : a.lugar}`, type: "button", onclick: () => detalle(a) },
    el("span", { class: "disco" }, el("img", { src: img(`tienda/${a.imagen}.webp`), alt: "", loading: "lazy" })),
    el("span", { class: "pie-art" }, el("span", { class: "nombre" }, a.nombre), a.tuyo ? el("span", { class: "tuyo" }, "Lo tienes") : precio(a),
      a.fin ? el("span", { class: "tiempo" }, "Quedan ", el("span", { "data-fin": a.fin }, queda(a.fin))) : a.tienes ? el("span", { class: "tiempo" }, `Tienes ${a.tienes}`) : null));
}

function pintar() {
  for (const p of document.querySelectorAll(".pestana")) p.setAttribute("aria-selected", p.dataset.vista === vista);
  $("#saldo").replaceChildren(...(saldo === null ? [] : [moneda(), numero(saldo)]));
  const e = $("#escaparate");
  e.className = "escaparate" + (vista === "tokens" ? " tokens" : "");
  if (vista === "dlc") {
    e.replaceChildren(el("div", { class: "vacio" }, el("h2", {}, "Próximamente"), el("p", {}, "Los contenidos descargables llegarán más adelante.")));
    return;
  }
  const lista = vista === "tokens" ? datos.tokens : datos.ofertas;
  // el orden en pantalla: el grande, los dos medianos a su lado y la fila de seis
  e.replaceChildren(...(lista.length ? lista.map(tarjeta) : [el("div", { class: "vacio" }, el("h2", {}, "La tienda está vacía"), el("p", {}, "Vuelve pronto: estamos colocando los artículos."))]));
}

const ventana = $("#ventana");
function abrir(...cosas) {
  ventana.replaceChildren(...cosas);
  if (!ventana.open) ventana.showModal();
}
const cerrar = () => ventana.close();
const botonCerrar = () => el("button", { class: "cierra", type: "button", onclick: cerrar }, "Cerrar");
ventana.addEventListener("click", (e) => { if (e.target === ventana) cerrar(); });

function detalle(a, mensaje = "") {
  const falta = saldo !== null && saldo < cuesta(a);
  const boton = !conectada ? el("button", { class: "boton", disabled: true }, "La tienda aún no ha abierto")
    : a.tuyo ? el("span", { class: "tuyo" }, "Lo tienes")
    : !yo ? el("button", { class: "boton", type: "button", onclick: entrar }, "Entrar con Discord")
    : falta ? el("button", { class: "boton", type: "button", onclick: monedas }, `Te faltan ${numero(cuesta(a) - saldo)}: comprar monedas`)
    : el("button", { class: "boton", type: "button", onclick: (ev) => comprar(a, ev.currentTarget) }, "Comprar por ", numero(cuesta(a)));
  abrir(el("div", { class: "dlg detalle" }, botonCerrar(), el("span", { class: "disco" }, el("img", { src: img(`tienda/${a.imagen}.webp`), alt: "" })),
    el("div", { class: "dicho" }, el("h2", {}, a.nombre), el("p", {}, a.descripcion), a.fin ? el("p", {}, "Se va en ", el("span", { "data-fin": a.fin }, queda(a.fin)), ".") : null,
      a.tuyo ? null : precio(a), mensaje ? el("p", { class: "aviso mal", role: "alert" }, mensaje) : null, boton)));
}

async function comprar(a, b) {
  b.disabled = true;
  b.textContent = "Comprando…";
  a._ref ??= `web-${crypto.randomUUID()}`;          // si se corta la red y se repite, no cobra dos veces
  const { data, error } = await (await base()).rpc("comprar_articulo", { p_articulo: a.articulo, p_precio_visto: cuesta(a), p_referencia: a._ref });
  if (error) return detalle(a, traducir(error));
  saldo = data.saldo;
  await cargar();
  pintar();
  cerrar();
  avisar(`${a.nombre} ya es tuyo. Lo verás en el juego la próxima vez que entres.`, "bien");
}

async function monedas() {
  let lista = PAQUETES;
  if (conectada) lista = (await (await base()).from("paquetes").select("*").order("orden")).data ?? [];
  const casilla = el("input", { type: "checkbox", id: "acepto" });
  const caja = el("label", { class: "casilla", for: "acepto" }, casilla, el("span", {}, "He leído y acepto los ", el("a", { href: new URL("terminos/", RAIZ).href, target: "_blank" }, "términos y condiciones"), "."));
  const nota = el("p", { role: "status" }, conectada ? "Pagas en PayPal. Las monedas se suman cuando PayPal confirma el pago." : "La tienda aún no ha abierto. Estos serán los paquetes.");
  const pagar = async (p, b) => {
    if (!conectada) return;
    if (!yo) return entrar();
    if (!casilla.checked) { caja.classList.add("falta"); casilla.focus(); nota.textContent = "Marca la casilla de los términos para continuar."; return; }
    for (const x of ventana.querySelectorAll(".paquete")) x.disabled = true;
    nota.textContent = "Abriendo PayPal…";
    try { location.href = (await servidor("sombra-crear-orden", { paquete: p.id, acepta_terminos: true, terminos_version: TERMINOS })).url_pago; }
    catch (e) { nota.textContent = e.message; for (const x of ventana.querySelectorAll(".paquete")) x.disabled = false; }
  };
  casilla.addEventListener("change", () => caja.classList.remove("falta"));
  abrir(el("div", { class: "dlg" }, botonCerrar(), el("h2", {}, "Comprar Monedas de Sombra"),
    el("div", { class: "paquetes" }, lista.map((p) => el("button", { class: "paquete", type: "button", onclick: (e) => pagar(p, e.currentTarget) },
      p.etiqueta ? el("span", { class: "extra" }, p.etiqueta) : null, el("img", { src: img(`${p.imagen}.webp`), alt: "" }), el("b", {}, numero(p.monedas)), el("span", {}, p.nombre), el("span", { class: "usd" }, dinero(p.precio, p.moneda))))),
    conectada ? caja : null, nota));
}

function codigo() {
  const campo = el("input", { type: "text", autocomplete: "off", spellcheck: "false", maxlength: 32, id: "codigo" });
  const nota = el("p", { role: "status" }, conectada ? "" : "Los códigos funcionarán cuando abra la tienda.");
  const enviar = async (ev) => {
    ev.preventDefault();
    if (!conectada || !campo.value.trim()) return;
    if (!yo) return entrar();
    const { data, error } = await (await base()).rpc("canjear_codigo", { p_codigo: campo.value });
    if (error || !data.ok) { nota.textContent = error ? traducir(error) : data.error; return; }
    await cargar();
    pintar();
    cerrar();
    avisar("Código canjeado: " + [data.monedas ? `${numero(data.monedas)} Monedas de Sombra` : "", data.articulo ?? ""].filter(Boolean).join(" y ") + ".", "bien");
  };
  abrir(el("form", { class: "dlg", onsubmit: enviar }, botonCerrar(), el("h2", {}, "Canjear código"), el("label", { class: "campo", for: "codigo" }, "Código", campo), nota,
    el("div", { class: "fila" }, el("button", { class: "boton", type: "submit", disabled: !conectada }, "Canjear"))));
}

for (const p of document.querySelectorAll(".pestana")) p.addEventListener("click", () => { vista = p.dataset.vista; pintar(); });
$("#comprar-monedas").addEventListener("click", monedas);
$("#canjear").addEventListener("click", codigo);
setInterval(() => { for (const t of document.querySelectorAll("[data-fin]")) t.textContent = queda(t.dataset.fin); }, 30_000);
if (!conectada) avisar("Vista previa. La tienda todavía no ha abierto: los artículos pueden cambiar. Cada imagen sale del propio juego.");
try {
  await cargar();
  pintar();
  if (location.hash === "#monedas") monedas();
} catch (e) {
  console.error(e);
  avisar("No se pudo cargar la tienda. Recarga la página en un momento.", "mal");
}
