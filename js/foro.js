// La Taberna. El navegador enseña y pide; quién escribe, cuánto y qué se ve lo decide la base.
import { $, avisar, base, conectada, el, entrar, fecha, numero, RAIZ, sesion } from "./comun.js";
import { SUPABASE_URL } from "./config.js";

const NORMAS = ["Trata a los demás como te gustaría que te trataran en su aldea. Nada de acoso, odio ni amenazas.", "Sin contenido sexual, violencia real ni datos personales de nadie.",
  "No vendas cuentas, monedas ni objetos por dinero real.", "Sube solo imágenes tuyas o de tus partidas.", "Si algo está mal, denúncialo. No contestes con lo mismo."];
const TIPOS = { corona: "👑", espadas: "⚔️", brindis: "🍻", antorcha: "🔥" };
const MOTIVOS = { acoso: "Acoso o insultos", odio: "Odio", sexual: "Contenido sexual", violencia: "Violencia o amenazas", datos: "Datos personales", estafa: "Estafa o venta", spam: "Spam", otro: "Otra cosa" };
const ERRORES = {
  normas_pendientes: "Antes tienes que aceptar las normas.", demasiado_rapido: "Vas muy deprisa. Espera un rato.", sancionado: "Ahora mismo no puedes escribir en el foro.",
  solo_equipo: "En esta sala solo escribe el equipo.", falta_foto: "Esta sala pide una imagen.", cerrada: "El tema está cerrado.", no_existe: "Ya no está disponible.",
  jugador_sancionado: "Ese jugador está sancionado. Quítale antes la sanción.", permisos_invalidos: "Marca al menos un permiso.",
  texto_invalido: "Revisa el título y el texto: falta algo o es demasiado largo.", sin_permiso: "No puedes hacer eso.", sesion_requerida: "Entra con Discord para participar.", foto_invalida: "Esa imagen no vale." };
const PERMISOS = { denuncias: ["Denuncias", "Ver la cola y decidir sobre lo denunciado."], ocultar: ["Ocultar", "Esconder o mostrar cualquier mensaje."], borrar: ["Borrar", "Eliminar para siempre lo que escriba otro."], fijar: ["Fijar", "Dejar un tema arriba de su sala."],
  cerrar: ["Cerrar", "Impedir que se siga comentando un tema."], sancionar: ["Sancionar", "Dejar a un jugador sin escribir unos días."], pregon: ["El pregón", "Publicar avisos oficiales."] };
const HECHOS = { ocultar: "ocultó un mensaje", mostrar: "volvió a mostrar un mensaje", borrar: "borró un mensaje de", fijar: "fijó un tema", soltar: "soltó un tema", cerrar: "cerró un tema", abrir: "abrió un tema", sancionar: "sancionó a", perdonar: "quitó la sanción a",
  nombrar: "nombró en el equipo a", permisos: "cambió los permisos de", retirar: "sacó del equipo a", monedas: "ajustó las monedas de" };
const decir = (e) => ERRORES[Object.keys(ERRORES).find((k) => String(e?.message).includes(k))] ?? "Algo ha fallado. Prueba otra vez.";

const imgJuego = (n) => new URL(`img/${n}`, RAIZ).href;
const ejemplo = (id, sala, titulo, texto, imagen, comentarios, tipos, lista = []) => ({ id, sala, titulo, texto, imagen, comentarios, tipos, lista, ejemplo: true,
  reacciones: Object.values(tipos).reduce((a, b) => a + b, 0), creado: "2026-12-29T10:00:00Z", autor: { id: "ejemplo", nombre: "Ejemplo", avatar: null, equipo: false } });
// Solo mientras no haya cuentas: enseñan cómo quedará. Van marcados como ejemplo.
const MUESTRA = {
  salas: [["pregon", "El pregón", "Avisos y novedades del equipo.", false, true], ["taberna", "La taberna", "Charla general y batallas que contar."], ["galeria", "Galería", "Capturas de tus aldeas, tropas y caballos.", true],
    ["clanes", "Busco clan", "Encuentra gente con quien jugar."], ["consejo", "Consejo de sabios", "Dudas y trucos."], ["ideas", "Buzón del rey", "Ideas y fallos que has encontrado."]]
    .map(([id, nombre, descripcion, pide_foto = false, solo_equipo = false]) => ({ id, nombre, descripcion, pide_foto, solo_equipo, temas: 0 })),
  temas: [
    ejemplo(1, "galeria", "Así se verá una captura en la galería", "Aquí irá lo que cuente quien la suba.", imgJuego("juego_aldea_noche.webp"), 2, { corona: 3, antorcha: 1 },
      [{ id: 1, texto: "Y así, un comentario debajo.", creado: "2026-12-29T10:05:00Z", responde_a: null, autor: { id: "ejemplo", nombre: "Ejemplo" } }, { id: 2, texto: "Las respuestas llevan una marca con lo que contestan.", creado: "2026-12-29T10:07:00Z", responde_a: 1, autor: { id: "ejemplo", nombre: "Ejemplo" } }]),
    ejemplo(2, "clanes", "Así se verá un anuncio de clan", "Nombre del clan, horario, si juegan en serio o por las risas, y cuántos huecos quedan.", null, 0, { espadas: 2 }),
    ejemplo(3, "consejo", "Así se verá una duda", "Una pregunta corta en el título, y aquí lo que ya probaste.", null, 0, {})] };

let salas = [], sala = null, modo = "nuevo", yo = null, estado = null, pagina = [], fin = false;
const ventana = $("#ventana"), sitio = $("#foro");
const cerrar = () => ventana.close();
const puede = (p) => Boolean(estado?.permisos?.includes(p));
ventana.addEventListener("click", (e) => { if (e.target === ventana) cerrar(); });
function abrir(titulo, ...cosas) {
  ventana.replaceChildren(el("div", { class: "dlg" }, el("button", { class: "cierra", type: "button", onclick: cerrar }, "Cerrar"), el("h2", {}, titulo), ...cosas));
  if (!ventana.open) ventana.showModal();
}
async function pedir(fn, datos = {}) {
  const { data, error } = await (await base()).rpc(fn, datos);
  if (error) throw error;
  return data;
}
/** Hace algo que escribe. Pide antes la sesión y las normas; si falla, lo dice donde toca. */
async function hacer(accion, nota = null, sinNormas = false) {
  if (!conectada) return avisar("El foro abrirá junto con las cuentas. Esto es una vista previa.");
  if (!yo) return entrar();
  if (!sinNormas && !estado?.normas) return normas(() => hacer(accion, nota));
  try { return await accion(); }
  catch (e) { const t = decir(e); if (nota) { nota.textContent = t; nota.className = "aviso mal"; } else avisar(t, "mal"); }
}

function normas(luego = null) {
  abrir("Normas de la casa", el("ol", { class: "normas" }, NORMAS.map((n) => el("li", {}, n))), el("p", {}, "Quien no las cumpla deja de poder escribir."),
    luego ? el("button", { class: "boton", type: "button", onclick: async () => { try { await pedir("foro_aceptar_normas"); estado.normas = true; cerrar(); luego(); } catch (e) { avisar(decir(e), "mal"); cerrar(); } } }, "Las acepto") : null);
}

const foto = (ruta) => !ruta ? null : /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(ruta) ? `${SUPABASE_URL}/storage/v1/object/public/foro/${ruta}` : !conectada ? ruta : null;
const cara = (a, t = 38) => el("img", { class: "cara", src: a?.avatar?.startsWith("https://cdn.discordapp.com/") ? a.avatar : new URL("img/icono.png", RAIZ).href, alt: "", width: t, height: t, loading: "lazy" });
function hace(f) {
  const m = Math.max(0, (Date.now() - new Date(f)) / 6e4);
  return m < 1 ? "ahora" : m < 60 ? `hace ${Math.floor(m)} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : m < 10080 ? `hace ${Math.floor(m / 1440)} d` : fecha(f);
}
const autor = (a) => el("button", { class: "autor", type: "button", onclick: () => ir({ jugador: a.id }) }, a?.nombre ?? "Jugador", a?.equipo ? el("span", { class: "sello" }, "Equipo") : null);
/** Texto con párrafos y enlaces. Todo entra como texto: no hay forma de colar HTML. */
function cuerpo(t) {
  return String(t ?? "").split(/\n{2,}/).map((p) => el("p", {}, p.split(/(https?:\/\/[^\s<>"']+)/).map((x, i) => i % 2 ? el("a", { href: x, target: "_blank", rel: "noopener nofollow ugc" }, x) : x)));
}

// ------------------------------------------------------------------ navegación: ?sala= ?tema= ?jugador=
let aqui = new URLSearchParams(location.search);
function ir(q) {
  aqui = new URLSearchParams(q);
  const u = new URL(location.href);
  u.search = aqui.toString();
  try { history.pushState(null, "", u); } catch { /* dentro de un marco sin historial se navega igual */ }
  mostrar();
  scrollTo({ top: 0 });
}
addEventListener("popstate", () => { aqui = new URLSearchParams(location.search); mostrar(); });

async function mostrar() {
  const q = aqui;
  try {
    if (q.has("equipo")) return await equipo();
    if (q.get("tema")) return await hilo(Number(q.get("tema")));
    if (q.get("jugador") && q.get("jugador") !== "ejemplo") return await perfil(q.get("jugador"));
    sala = salas.some((s) => s.id === q.get("sala")) ? q.get("sala") : null;
    pagina = []; fin = false;
    await mas();
  } catch (e) { console.error(e); sitio.replaceChildren(el("p", { class: "aviso mal" }, "No se pudo cargar. Recarga la página en un momento.")); }
}

async function mas() {
  const l = conectada ? await pedir("foro_ver", { p_sala: sala, p_modo: modo, p_antes: modo === "mejor" ? null : pagina.at(-1)?.movida ?? null, p_salta: pagina.length }) : MUESTRA.temas.filter((t) => !sala || t.sala === sala);
  fin = !conectada || l.length < 20;
  pagina.push(...l.filter((x) => !pagina.some((y) => y.id === x.id)));
  lista();
}

const nombreSala = (id) => salas.find((s) => s.id === id)?.nombre ?? id;
function lateral() {
  return el("nav", { class: "salas", "aria-label": "Salas" }, [{ id: null, nombre: "Todas las salas", descripcion: "Lo último de cada una." }, ...salas].map((s) =>
    el("button", { type: "button", "aria-current": s.id === sala ? "page" : null, onclick: () => ir(s.id ? { sala: s.id } : {}) }, el("b", {}, s.nombre), el("span", {}, s.descripcion))));
}

function lista() {
  const s = salas.find((x) => x.id === sala);
  const escribe = !s?.solo_equipo || puede("pregon");
  sitio.replaceChildren(lateral(), el("section", { class: "hilo" },
    el("div", { class: "cinta" }, el("div", { class: "modos", role: "group", "aria-label": "Orden" }, [["nuevo", "Lo último"], ["mejor", "Lo mejor del mes"], ["siguiendo", "A quienes sigo"]].map(([k, n]) =>
      el("button", { type: "button", "aria-pressed": String(k === modo), onclick: () => { if (k === "siguiendo" && conectada && !yo) return entrar(); modo = k; mostrar(); } }, n))),
      escribe ? el("button", { class: "boton", type: "button", onclick: () => redactar() }, "Escribir") : null),
    pagina.length ? pagina.map((t) => tarjeta(t)) : el("div", { class: "vacio" }, el("h2", {}, modo === "siguiendo" ? "Aún no sigues a nadie" : "Nadie ha dicho nada todavía"), el("p", {}, modo === "siguiendo" ? "Entra en el perfil de alguien y pulsa Seguir." : "La primera ronda la pagas tú.")),
    fin ? null : el("button", { class: "boton leve", type: "button", onclick: (e) => { e.currentTarget.disabled = true; mas(); } }, "Ver más")));
}

function reacciones(t) {
  return el("div", { class: "reac", role: "group", "aria-label": "Reacciones" }, Object.entries(TIPOS).map(([k, i]) =>
    el("button", { type: "button", "aria-pressed": String(t.mi_reaccion === k), "aria-label": `${k}: ${t.tipos[k] ?? 0}`, onclick: (ev) => { const caja = ev.currentTarget.parentNode; hacer(async () => {
      const nueva = t.mi_reaccion === k ? null : k;
      t.reacciones = await pedir("foro_reaccionar", { p_publicacion: t.id, p_tipo: nueva });
      if (t.mi_reaccion) t.tipos[t.mi_reaccion]--;
      if (nueva) t.tipos[nueva] = (t.tipos[nueva] ?? 0) + 1;
      t.mi_reaccion = nueva;
      caja.replaceWith(reacciones(t));
    }); } }, i, " ", el("span", {}, numero(t.tipos[k] ?? 0)))));
}

function tarjeta(t, entero = false) {
  const f = foto(t.imagen);
  return el("article", { class: "tema" + (t.oculta ? " oculto" : "") },
    el("header", {}, cara(t.autor), el("div", {}, autor(t.autor), el("span", { class: "tenue" }, `${t.ejemplo ? "Ejemplo, no es una publicación real" : hace(t.creado)} · ${nombreSala(t.sala)}${t.editado ? " · editado" : ""}`)),
      t.fijada ? el("span", { class: "sello" }, "Fijado") : null, t.cerrada ? el("span", { class: "sello" }, "Cerrado") : null, t.oculta ? el("span", { class: "sello rojo" }, "Oculto") : null),
    entero ? el("h1", {}, t.titulo) : el("h3", {}, el("a", { href: `?tema=${t.id}`, onclick: (e) => { e.preventDefault(); ir({ tema: t.id }); } }, t.titulo)),
    f ? el("a", entero ? { href: f, target: "_blank", rel: "noopener" } : { href: `?tema=${t.id}`, onclick: (e) => { e.preventDefault(); ir({ tema: t.id }); } }, el("img", { class: "foto", src: f, alt: `Imagen de ${t.titulo}`, loading: "lazy" })) : null,
    t.texto ? el("div", { class: "texto" }, cuerpo(entero || t.texto.length < 420 ? t.texto : t.texto.slice(0, 380).replace(/\s+\S*$/, "") + "…")) : null,
    el("footer", {}, reacciones(t), entero ? null : el("button", { class: "enlace", type: "button", onclick: () => ir({ tema: t.id }) }, `${numero(t.comentarios)} ${t.comentarios === 1 ? "comentario" : "comentarios"}`), opciones(t)));
}

/** Lo que cada uno puede hacer con un tema o un comentario. */
function opciones(t, c = null) {
  if (t.ejemplo) return null;
  const x = c ?? t, mio = c ? c.mio : t.mia, b = (n, f, clase = "enlace") => el("button", { class: clase, type: "button", onclick: f }, n), id = c ? { p_publicacion: null, p_comentario: c.id } : { p_publicacion: t.id, p_comentario: null };
  const mod = (accion) => hacer(async () => { await pedir("foro_moderar", { p_accion: accion, ...id }); mostrar(); });
  return el("span", { class: "ops" },
    mio && !c && !t.cerrada ? b("Editar", () => redactar(t)) : null,
    mio || puede("borrar") ? b("Borrar", () => confirmar(c ? "¿Borrar el comentario?" : "¿Borrar el tema con todos sus comentarios?", () => hacer(async () => {
      const f = await pedir("foro_borrar", id);
      if (f) await (await base()).storage.from("foro").remove([f]);
      cerrar();
      if (c) mostrar(); else ir({ sala: t.sala });
    }))) : null,
    mio ? null : b("Denunciar", () => denunciar(id)),
    puede("ocultar") ? b(x.oculta || x.oculto ? "Mostrar" : "Ocultar", () => mod(x.oculta || x.oculto ? "mostrar" : "ocultar")) : null,
    !c && puede("fijar") ? b(t.fijada ? "Soltar" : "Fijar", () => mod(t.fijada ? "soltar" : "fijar")) : null, !c && puede("cerrar") ? b(t.cerrada ? "Abrir" : "Cerrar", () => mod(t.cerrada ? "abrir" : "cerrar")) : null);
}
const confirmar = (texto, si) => abrir(texto, el("p", {}, "No se puede deshacer."), el("div", { class: "fila" }, el("button", { class: "boton", type: "button", onclick: si }, "Borrar"), el("button", { class: "boton leve", type: "button", onclick: cerrar }, "Dejarlo")));

function denunciar(id) {
  if (conectada && !yo) return entrar();
  const m = el("select", { id: "motivo" }, Object.entries(MOTIVOS).map(([k, n]) => el("option", { value: k }, n))), d = el("textarea", { id: "detalle", rows: 3, maxlength: 500 }), nota = el("p", { role: "status" }, "Lo lee el equipo. La otra persona no sabrá quién avisó.");
  abrir("Denunciar", el("label", { class: "campo", for: "motivo" }, "Qué pasa", m), el("label", { class: "campo", for: "detalle" }, "Detalles, si hacen falta", d), nota,
    el("button", { class: "boton", type: "button", onclick: async () => { try { await pedir("foro_denunciar", { ...id, p_motivo: m.value, p_detalle: d.value }); cerrar(); avisar("Gracias. El equipo lo mirará.", "bien"); } catch (e) { nota.textContent = decir(e); } } }, "Enviar"));
}

// ------------------------------------------------------------------ un tema y sus comentarios
async function hilo(id) {
  const t = conectada ? await pedir("foro_hilo", { p_id: id }) : MUESTRA.temas.find((x) => x.id === id);
  sala = t?.sala ?? null;
  if (!t) return sitio.replaceChildren(lateral(), el("div", { class: "vacio" }, el("h2", {}, "Ese tema ya no está"), el("p", {}, "Puede que lo hayan borrado.")));
  let a = null;
  const campo = el("textarea", { id: "comentar", rows: 3, maxlength: 2000, "aria-label": "Tu comentario", placeholder: "Escribe un comentario" }), nota = el("p", { role: "status" }), aQuien = el("p", { class: "tenue", hidden: true });
  const responder = (c) => { a = c?.id ?? null; aQuien.hidden = !c; aQuien.replaceChildren(...(c ? [`Respondes a ${c.autor.nombre}. `, el("button", { class: "enlace", type: "button", onclick: () => responder(null) }, "Quitar")] : [])); if (c) campo.focus(); };
  const enviar = (ev) => { ev.preventDefault(); const b = ev.submitter; hacer(async () => { b.disabled = true; try { await pedir("foro_comentar", { p_publicacion: t.id, p_texto: campo.value, p_responde_a: a }); await hilo(id); } finally { b.disabled = false; } }, nota); };
  const cita = (c) => { const o = t.lista.find((x) => x.id === c.responde_a); return o ? el("a", { class: "cita", href: `#c${o.id}` }, `En respuesta a ${o.autor.nombre}: ${(o.texto ?? "comentario oculto").slice(0, 80)}`) : null; };
  sitio.replaceChildren(lateral(), el("section", { class: "hilo" }, el("button", { class: "enlace", type: "button", onclick: () => ir({ sala: t.sala }) }, `← ${nombreSala(t.sala)}`), tarjeta(t, true),
    el("h2", { class: "sub" }, t.lista.length ? `${numero(t.lista.length)} ${t.lista.length === 1 ? "comentario" : "comentarios"}` : "Sin comentarios"),
    t.lista.map((c) => el("article", { class: "coment" + (c.responde_a ? " resp" : "") + (c.oculto ? " oculto" : ""), id: `c${c.id}` }, cara(c.autor, 32), el("div", {}, el("header", {}, autor(c.autor), el("span", { class: "tenue" }, t.ejemplo ? "Ejemplo" : hace(c.creado))),
      cita(c), c.texto === null ? el("p", { class: "tenue" }, "El equipo ocultó este comentario.") : cuerpo(c.texto), el("footer", {}, t.cerrada || t.ejemplo ? null : el("button", { class: "enlace", type: "button", onclick: () => responder(c) }, "Responder"), opciones(t, c))))),
    t.cerrada ? el("p", { class: "aviso" }, "El tema está cerrado.") : el("form", { class: "contesta", onsubmit: enviar }, aQuien, campo, nota, el("button", { class: "boton", type: "submit" }, "Comentar"))));
}

// ------------------------------------------------------------------ escribir
/** Encoge la imagen y la pasa a WebP. De paso se pierden los datos ocultos de la foto, como el lugar donde se hizo. */
async function preparar(archivo) {
  if (!/^image\/(png|jpeg|webp)$/.test(archivo.type)) throw new Error("Usa una imagen PNG, JPG o WebP.");
  if (archivo.size > 25e6) throw new Error("La imagen pesa demasiado.");
  const m = await createImageBitmap(archivo), k = Math.min(1, 1920 / Math.max(m.width, m.height)), c = document.createElement("canvas");
  c.width = Math.round(m.width * k); c.height = Math.round(m.height * k);
  c.getContext("2d").drawImage(m, 0, 0, c.width, c.height);
  for (const q of [0.86, 0.72, 0.55]) {
    const b = await new Promise((ok) => c.toBlob(ok, "image/webp", q));
    if (b?.type === "image/webp" && b.size < 3e6) return b;
  }
  throw new Error("No se pudo preparar la imagen en este navegador.");
}

function redactar(t = null) {
  const donde = el("select", { id: "sala", disabled: Boolean(t) }, salas.filter((s) => !s.solo_equipo || puede("pregon")).map((s) => el("option", { value: s.id, selected: s.id === (t?.sala ?? sala ?? "taberna") }, s.nombre)));
  const titulo = el("input", { id: "titulo", type: "text", maxlength: 120, value: t?.titulo ?? "", autocomplete: "off" }), texto = el("textarea", { id: "texto", rows: 7, maxlength: 5000 }), nota = el("p", { role: "status" }), vista = el("img", { class: "foto", alt: "", hidden: true });
  texto.value = t?.texto ?? "";
  let imagen = null;
  const archivo = el("input", { id: "imagen", type: "file", accept: "image/png,image/jpeg,image/webp", onchange: async () => {
    imagen = null; vista.hidden = true; nota.textContent = "";
    if (!archivo.files[0]) return;
    try { imagen = await preparar(archivo.files[0]); vista.src = URL.createObjectURL(imagen); vista.hidden = false; } catch (e) { archivo.value = ""; nota.textContent = e.message; }
  } });
  const enviar = (ev) => { ev.preventDefault(); const b = ev.submitter;
    hacer(async () => {
      b.disabled = true;
      let ruta = null;
      const db = await base();
      try {
        if (t) { await pedir("foro_editar", { p_id: t.id, p_titulo: titulo.value, p_texto: texto.value }); cerrar(); return mostrar(); }
        if (salas.find((s) => s.id === donde.value)?.pide_foto && !imagen) throw new Error("falta_foto");
        if (imagen) {
          nota.textContent = "Subiendo la imagen…";
          const r = `${yo.id}/${crypto.randomUUID()}.webp`, { error } = await db.storage.from("foro").upload(r, imagen, { contentType: "image/webp", cacheControl: "31536000" });
          if (error) throw error;
          ruta = r;
        }
        const id = await pedir("foro_publicar", { p_sala: donde.value, p_titulo: titulo.value, p_texto: texto.value, p_imagen: ruta });
        ruta = null;
        cerrar();
        ir({ tema: id });
      } finally { b.disabled = false; if (ruta) db.storage.from("foro").remove([ruta]); }          // si no se publicó, la foto no se queda
    }, nota); };
  abrir(t ? "Editar" : "Escribir en el foro", el("form", { class: "forma", onsubmit: enviar }, el("label", { class: "campo", for: "sala" }, "Sala", donde), el("label", { class: "campo", for: "titulo" }, "Título", titulo), el("label", { class: "campo", for: "texto" }, "Texto", texto),
    t ? null : el("label", { class: "campo", for: "imagen" }, "Imagen", archivo), vista, nota, el("div", { class: "fila" }, el("button", { class: "boton", type: "submit" }, t ? "Guardar" : "Publicar"), el("button", { class: "enlace", type: "button", onclick: () => normas() }, "Ver las normas"))));
}

// ------------------------------------------------------------------ perfil, avisos y moderación
async function perfil(id) {
  const [p, temas] = conectada ? await Promise.all([pedir("foro_perfil", { p_usuario: id }), pedir("foro_ver", { p_autor: id })]) : [null, []];
  sala = null;
  if (!p) return sitio.replaceChildren(lateral(), el("div", { class: "vacio" }, el("h2", {}, "No hay nadie con ese nombre")));
  const cambia = (fn, si) => hacer(async () => { await pedir(fn, { p_usuario: id, p_si: si }); perfil(id); });
  sitio.replaceChildren(lateral(), el("section", { class: "hilo" }, el("div", { class: "hoja ficha-pj" }, cara(p, 84), el("div", {}, el("h1", {}, p.nombre), p.lema ? el("p", {}, p.lema) : null,
    el("p", { class: "tenue" }, `Desde ${fecha(p.desde)} · ${numero(p.temas)} temas · ${numero(p.seguidores)} seguidores · sigue a ${numero(p.siguiendo)}`),
    el("div", { class: "fila" }, p.soy_yo ? el("button", { class: "boton", type: "button", onclick: () => lema(p) }, "Cambiar mi lema")
      : [el("button", { class: "boton", type: "button", onclick: () => cambia("foro_seguir", !p.lo_sigo) }, p.lo_sigo ? "Dejar de seguir" : "Seguir"), el("button", { class: "enlace", type: "button", onclick: () => cambia("foro_bloquear", !p.lo_bloqueo) }, p.lo_bloqueo ? "Desbloquear" : "Bloquear"),
        puede("sancionar") && !p.equipo ? el("button", { class: "enlace", type: "button", onclick: () => sancionar(p) }, "Sancionar") : null]))), temas.map((t) => tarjeta(t))));
}
function lema(p) {
  const c = el("input", { type: "text", id: "lema", maxlength: 160, value: p.lema }), nota = el("p", { role: "status" });
  abrir("Tu lema", el("label", { class: "campo", for: "lema" }, "Una frase que te presente", c), nota, el("button", { class: "boton", type: "button", onclick: () => hacer(async () => { await pedir("foro_mi_lema", { p_lema: c.value }); cerrar(); perfil(p.id); }, nota) }, "Guardar"));
}
function sancionar(p) {
  const d = el("input", { type: "number", id: "dias", min: 1, max: 3650, value: 3 }), m = el("input", { type: "text", id: "porque", maxlength: 300 }), nota = el("p", { role: "status" }, "Podrá leer, pero no escribir. Verá el motivo.");
  abrir(`Sancionar a ${p.nombre}`, el("label", { class: "campo", for: "dias" }, "Días", d), el("label", { class: "campo", for: "porque" }, "Motivo", m), nota, el("div", { class: "fila" },
    el("button", { class: "boton", type: "button", onclick: () => hacer(async () => { await pedir("foro_moderar", { p_accion: "sancionar", p_usuario: p.id, p_dias: Number(d.value), p_motivo: m.value }); cerrar(); avisar("Sanción puesta.", "bien"); }, nota) }, "Sancionar"),
    el("button", { class: "enlace", type: "button", onclick: () => hacer(async () => { await pedir("foro_moderar", { p_accion: "perdonar", p_usuario: p.id }); cerrar(); avisar("Sanción retirada.", "bien"); }, nota) }, "Quitar la que tenga")));
}
async function avisos() {
  const que = { comentario: "ha comentado en", reaccion: "ha reaccionado a", seguidor: "ha empezado a seguirte" };
  abrir("Avisos", estado.lista.length ? el("ul", { class: "avisos" }, estado.lista.map((a) => el("li", { class: a.nuevo ? "nuevo" : "" }, el("button", { type: "button", onclick: () => { cerrar(); ir(a.publicacion ? { tema: a.publicacion } : { jugador: a.quien.id }); } },
    el("b", {}, a.quien?.nombre ?? "Alguien"), ` ${que[a.que]} `, a.titulo ? el("i", {}, a.titulo) : null, el("span", { class: "tenue" }, ` · ${hace(a.creado)}`))))) : el("p", {}, "Nada nuevo por aquí."));
  await pedir("foro_avisos_vistos");
  estado.lista.forEach((a) => { a.nuevo = false; });
  cabecera();
}
async function cola() {
  const l = await pedir("foro_denuncias");
  const decide = (d, accion) => hacer(async () => { await pedir("foro_moderar", { p_accion: accion, p_publicacion: d.publicacion, p_comentario: d.comentario }); cola(); });
  abrir("Denuncias", l.length ? l.map((d) => el("article", { class: "tema" }, el("p", {}, el("b", {}, d.autor?.nombre), ` · ${d.veces} ${d.veces === 1 ? "aviso" : "avisos"}: ${d.motivos.map((m) => MOTIVOS[m]).join(", ")}${d.oculto ? " · ya está oculto" : ""}`), d.titulo ? el("h3", {}, d.titulo) : null, cuerpo(d.texto),
    foto(d.imagen) ? el("img", { class: "foto", src: foto(d.imagen), alt: "" }) : null, (d.detalles ?? []).map((x) => el("p", { class: "tenue" }, `“${x}”`)),
    el("div", { class: "fila" }, el("button", { class: "boton", type: "button", onclick: () => decide(d, "ocultar") }, "Ocultar"), el("button", { class: "boton leve", type: "button", onclick: () => decide(d, "mostrar") }, "Está bien"), el("button", { class: "enlace", type: "button", onclick: () => { cerrar(); ir({ tema: d.hilo }); } }, "Ver el tema")))) : el("p", {}, "No hay nada pendiente."));
}

// ------------------------------------------------------------------ el equipo: solo para administradores
const EQUIPO = [{ id: "1", nombre: "Tú", rol: "admin", permisos: [], acciones: 0, desde: "2026-12-29T10:00:00Z" }, { id: "2", nombre: "Moderador de ejemplo", rol: "moderador", permisos: ["denuncias", "ocultar", "cerrar"], acciones: 12, desde: "2026-12-29T10:00:00Z", por: "Tú" }];
const HISTORIAL = [{ id: 2, quien: "Moderador de ejemplo", accion: "ocultar", creado: "2026-12-29T18:00:00Z" }, { id: 1, quien: "Tú", accion: "nombrar", a_quien: "Moderador de ejemplo", permisos: ["denuncias", "ocultar", "cerrar"], creado: "2026-12-29T17:00:00Z" }];
function casillas(m, marcados) {
  return el("fieldset", { class: "permisos" }, el("legend", {}, `Permisos de ${m.nombre}`), Object.entries(PERMISOS).map(([k, [n, d]]) =>
    el("label", { class: "permiso", for: `p-${m.id}-${k}` }, el("input", { type: "checkbox", id: `p-${m.id}-${k}`, value: k, checked: marcados.includes(k) }), el("span", {}, el("b", {}, n), el("small", {}, d)))));
}
const marcadas = (c) => [...c.querySelectorAll("input:checked")].map((i) => i.value);
/** Guarda lo marcado. Lo que vale es lo que responde la base: si ella dice que no, aquí se ve por qué. */
function ficha(m, nuevo = false) {
  const nota = el("p", { role: "status" }), c = casillas(m, nuevo ? ["denuncias"] : m.permisos);
  const guardar = (ev) => { ev.preventDefault(); hacer(async () => { await pedir("equipo_poner", { p_usuario: m.id, p_permisos: marcadas(c) }); avisar(nuevo ? `${m.nombre} ya está en el equipo.` : "Permisos guardados.", "bien"); await equipo(); }, nota, true); };
  const quitar = () => abrir(`¿Sacar a ${m.nombre} del equipo?`, el("p", {}, "Pierde sus permisos al momento. Su cuenta y sus mensajes siguen igual."), el("div", { class: "fila" },
    el("button", { class: "boton", type: "button", onclick: () => hacer(async () => { await pedir("equipo_quitar", { p_usuario: m.id }); cerrar(); await equipo(); }, null, true) }, "Sacar del equipo"), el("button", { class: "boton leve", type: "button", onclick: cerrar }, "Dejarlo")));
  return el("form", { class: "tema miembro", onsubmit: guardar }, el("header", {}, cara(m), el("div", {}, el("b", {}, m.nombre), el("span", { class: "tenue" }, nuevo ? "Todavía no está en el equipo" : `En el equipo desde el ${fecha(m.desde)}${m.por ? `, por ${m.por}` : ""} · ${numero(m.acciones)} ${m.acciones === 1 ? "acción" : "acciones"} este mes`))),
    c, nota, el("div", { class: "fila" }, el("button", { class: "boton", type: "submit" }, nuevo ? "Nombrar moderador" : "Guardar"), nuevo ? null : el("button", { class: "enlace", type: "button", onclick: quitar }, "Sacar del equipo")));
}
async function equipo() {
  sala = null;
  if (conectada && !estado?.admin) return sitio.replaceChildren(lateral(), el("div", { class: "vacio" }, el("h2", {}, "Esta parte es de la administración"), el("p", {}, "Tu cuenta no puede nombrar moderadores.")));
  const [gente, hechos] = conectada ? await Promise.all([pedir("equipo_ver"), pedir("equipo_registro")]) : [EQUIPO, HISTORIAL];
  const campo = el("input", { type: "search", id: "busca", maxlength: 40, autocomplete: "off", placeholder: "Nombre o ID de Discord" }), salida = el("div", { class: "hallados" });
  const buscar = (ev) => { ev.preventDefault(); hacer(async () => {
    const l = await pedir("equipo_buscar", { p_texto: campo.value });
    salida.replaceChildren(...(l.length ? l.map((p) => el("div", { class: "hallado" }, cara(p, 32), el("b", {}, p.nombre), p.equipo ? el("span", { class: "tenue" }, "Ya está en el equipo") : p.sancionado ? el("span", { class: "tenue" }, "Sancionado")
      : el("button", { class: "boton leve", type: "button", onclick: () => { const f = ficha(p, true); salida.replaceChildren(f); f.querySelector("input").focus(); } }, "Elegir"))) : [el("p", { class: "tenue" }, "No aparece nadie. Tiene que haber entrado al menos una vez con Discord.")]));
  }, null, true); };
  const linea = (h) => el("li", {}, el("b", {}, h.quien ?? "El equipo"), ` ${HECHOS[h.accion] ?? h.accion} `, h.a_quien ? el("b", {}, h.a_quien) : null, h.permisos ? `: ${h.permisos.map((p) => PERMISOS[p]?.[0] ?? p).join(", ")}` : null, h.dias ? ` (${h.dias} ${h.dias === 1 ? "día" : "días"})` : null,
    h.motivo ? `. ${h.motivo}` : null, h.texto ? `: “${h.texto}”` : null, el("span", { class: "tenue" }, ` · ${hace(h.creado)}`), h.tema ? [" ", el("button", { class: "enlace", type: "button", onclick: () => ir({ tema: h.tema }) }, "Ver")] : null);
  const jefes = gente.filter((m) => m.rol === "admin"), mods = gente.filter((m) => m.rol !== "admin");
  sitio.replaceChildren(lateral(), el("section", { class: "hilo" }, el("h1", {}, "El equipo"), conectada ? null : el("p", { class: "aviso" }, "Ejemplo de cómo se verá tu panel. Nada de lo que marques aquí se guarda."),
    el("p", {}, "Administración: ", jefes.map((m) => m.nombre).join(", ") || "nadie", ". Puede con todo y solo se cambia desde Supabase."),
    el("form", { class: "contesta", onsubmit: buscar }, el("label", { class: "campo", for: "busca" }, "Añadir a alguien", campo), el("button", { class: "boton", type: "submit" }, "Buscar"), salida),
    el("h2", { class: "sub" }, mods.length ? `${numero(mods.length)} ${mods.length === 1 ? "moderador" : "moderadores"}` : "Todavía no hay moderadores"), mods.map((m) => ficha(m)),
    el("h2", { class: "sub" }, "Qué ha hecho el equipo"), hechos.length ? el("ul", { class: "registro" }, hechos.map(linea)) : el("p", { class: "tenue" }, "Nada por ahora.")));
}

function cabecera() {
  const nuevos = estado?.lista?.filter((a) => a.nuevo).length ?? 0;
  $("#mio").replaceChildren(...(!conectada ? [el("button", { class: "boton leve", type: "button", onclick: () => ir({ equipo: 1 }) }, "Panel del equipo (ejemplo)")] : !yo ? [el("button", { class: "boton", type: "button", onclick: entrar }, "Entrar con Discord")]
    : [el("button", { class: "boton leve", type: "button", onclick: avisos }, nuevos ? `Avisos (${nuevos})` : "Avisos"), el("button", { class: "boton leve", type: "button", onclick: () => ir({ jugador: yo.id }) }, "Mi perfil"),
      puede("denuncias") ? el("button", { class: "boton leve", type: "button", onclick: cola }, "Denuncias") : null,
      estado?.admin ? el("button", { class: "boton leve", type: "button", onclick: () => ir({ equipo: 1 }) }, "Equipo") : null].filter(Boolean)));
}

$("#normas").addEventListener("click", () => normas());
try {
  if (conectada) {
    yo = (await sesion())?.user ?? null;
    [salas, estado] = await Promise.all([pedir("foro_salas"), yo ? pedir("foro_avisos") : null]);
    if (estado?.sancion) avisar(`No puedes escribir hasta el ${fecha(estado.sancion.hasta)}. Motivo: ${estado.sancion.motivo}`, "mal");
  } else {
    salas = MUESTRA.salas;
    avisar("Vista previa. El foro abrirá junto con las cuentas. Lo que ves abajo son ejemplos, no mensajes de jugadores.");
  }
  cabecera();
  await mostrar();
} catch (e) {
  console.error(e);
  avisar("No se pudo cargar el foro. Recarga la página en un momento.", "mal");
}
