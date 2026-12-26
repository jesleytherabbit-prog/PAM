// @ts-check
// 2.7.0 · Cambiar una ficha con tablilla propia: los datos están en cajas (<div><span>Vigor</span><span>+1</span></div>).
// js/lectores/Tablilla.js dice dónde está cada caja; aquí se cambia SOLO el texto que hace falta y, para añadir algo, se
// copia la caja de otro de la misma lista (así sale con el mismo diseño). Cada función recibe el código y sus cajas y
// devuelve el código nuevo, o null si no sabe hacerlo. No comprueba nada: EditorFicha vuelve a leer la ficha después de
// cada cambio y, si algo no quedó como debía, lo deshace y lo deja «a mano».
import { norm } from '../core/texto.js?v=2.7.0';

/** @typedef {import('../lectores/Tablilla.js').Caja} Caja */
const NIVEL = ['Desentrenado', 'Novato', 'Competente', 'Experto', 'Maestro', 'Legendario'];
const BONO = [0, 1, 2, 4, 7, 9];
const RE_NIVEL = /\b(?:Desentrenad|Novat|Competente|Expert|Maestr|Legendari)[oa]?\b/i;
const RE_IDIOMA = /\b(?:Nativ[oa]|Baj[oa]|Medi[oa]|Alt[oa]|Básico|Intermedio|Avanzado)\b/i;
const TIER = { dom: ['Domésticos', 'Domésticas'], bas: ['Básicos', 'Básicas'], int: ['Intermedios', 'Intermedias'], ava: ['Avanzados', 'Avanzadas'] };
const ORDEN = ['dom', 'bas', 'int', 'ava', 'leg'];
const TAG = /(<!--[\s\S]*?-->|<[^>]*>|\[\/?[a-z*]+(?:=[^\]]*)?\])/i;
const clave = s => norm(s).replace(/\s+/g, ' ').trim();
const como = (modelo, t) => (modelo === modelo.toUpperCase() && /\p{L}/u.test(modelo) ? t.toUpperCase() : modelo[0] === modelo[0].toLowerCase() ? t.toLowerCase() : t);

/** Cambia la primera aparición de `re` en el texto de [a, b), sin tocar las etiquetas. */
function enTexto(raw, a, b, re, por) {
  const T = raw.slice(a, b).split(TAG);
  const i = T.findIndex((x, k) => k % 2 === 0 && re.test(x));
  if (i < 0) return null;
  T[i] = T[i].replace(re, por);
  return raw.slice(0, a) + T.join('') + raw.slice(b);
}
/** Aplica cambios [a, b, texto] que no se pisan. */
const aplicar = (raw, L) => [...L].sort((x, y) => y[0] - x[0]).reduce((s, [a, b, t]) => s.slice(0, a) + t + s.slice(b), raw);
const de = (cajas, tipo, k) => cajas.find(c => c.tipo === tipo && clave(c.clave) === clave(k));

/** «Vigor» «+1» → «+2» (con «+» si la ficha lo escribe). */
export function atributo(raw, cajas, nombre, n) {
  const c = de(cajas, 'attr', nombre); if (!c) return null;
  const v = c.P.find(x => /^(?:\+?\s*\d{1,2}|[-–—])$/.test(x.t)); if (!v) return null;
  const conMas = v.t.startsWith('+') || !/\d/.test(v.t) && cajas.some(x => x.tipo === 'attr' && x.P.some(y => y.t.startsWith('+')));
  return enTexto(raw, v.ia, v.ib, /\+?\s*\d{1,2}|[-–—]/, (conMas ? '+' : '') + n);
}

/** «Pelea» «Novato (+1)», o «Pelea» «Novato» «1», o solo «0». También los puntos dibujados (clases «l1», «l2»…). */
export function habilidad(raw, cajas, tipo, nombres, n) {
  const c = nombres.map(k => de(cajas, tipo, k)).find(Boolean); if (!c) return null;
  const resto = c.P.slice(1), filas = cajas.filter(x => (x.tipo === 'hab' || x.tipo === 'arte') && x.nodo.clase === c.nodo.clase);
  const palabra = resto.find(x => RE_NIVEL.test(x.t)), numero = resto.find(x => /^\d$/.test(x.t));
  // el número suelto suele ser el bono (Experto, 4); en alguna ficha es el grado (Experto, 3): lo dicen las demás filas
  const grado = filas.some(f => f.P.some(x => /^Expert/i.test(x.t)) && f.P.some(x => x.t === '3')), cifra = grado ? n : BONO[n];
  const viejo = palabra ? NIVEL.findIndex(x => clave(x).slice(0, 6) === clave(/** @type {any} */ (palabra.t.match(RE_NIVEL))[0]).slice(0, 6)) : numero ? Math.max(0, grado ? +numero.t : BONO.indexOf(+numero.t)) : 0;
  /** @type {[number, number, string][]} */ const L = [];
  const cambia = (x, re, t) => { const s = enTexto(raw, x.ia, x.ib, re, t); if (s != null) L.push([x.ia, x.ib, s.slice(x.ia, x.ib + s.length - raw.length)]); };
  if (palabra) {
    const sinPalabra = n === 0 && numero && palabra !== numero && filas.some(f => f.P.length === 2 && f.P[1].t === '0');
    if (sinPalabra) L.push([palabra.a, palabra.b, '']);
    else {
      let s = raw.slice(palabra.ia, palabra.ib);
      s = enTexto(s, 0, s.length, RE_NIVEL, m => como(m, NIVEL[n])) ?? s;
      s = enTexto(s, 0, s.length, /\+\s*\d/, '+' + BONO[n]) ?? s;
      L.push([palabra.ia, palabra.ib, s]);
    }
  } else if (numero && n > 0) {
    // las demás filas dicen también la palabra («Novato» «1») y esta, con 0, no: se le pone copiando la de otra
    const m = filas.map(f => f.P.length > 2 && RE_NIVEL.test(f.P[1].t) && f.P[1].el ? f.P[1] : null).find(Boolean);
    if (m) { const s = raw.slice(m.a, m.b); L.push([numero.a, numero.a, enTexto(s, 0, s.length, RE_NIVEL, x => como(x, NIVEL[n])) ?? '']); }
  }
  if (numero) cambia(numero, /\d/, String(cifra));
  const bono = resto.find(x => x !== palabra && /^\+\s*\d/.test(x.t));
  if (bono) cambia(bono, /\+\s*\d/, '+' + BONO[n]);
  if (!L.length) return null;
  // «l2» en las clases de la fila: el dibujo del nivel (solo en las etiquetas que no se están cambiando)
  const libre = i => !L.some(([a, b]) => i >= a && i < b && b > a);
  const re = /(class\s*=\s*["'][^"']*\bl)(\d)\b/gi, seg = raw.slice(c.nodo.a, c.nodo.b); let m;
  while ((m = re.exec(seg))) { const i = c.nodo.a + m.index + m[1].length; if (+m[2] === viejo && libre(i)) L.push([i, i + 1, String(n)]); }
  return aplicar(raw, L);
}

/** Un campo con un solo texto («Edad» «18»). Si el valor lleva enlaces o formato por dentro, a mano. */
export function campo(raw, cajas, k, valor) {
  const c = cajas.find(x => x.tipo === 'campo' && x.clave === k); if (!c || c.P.length !== 2) return null;
  const v = /^\d+$/.test(c.P[0].t) ? c.P[0] : c.P[1], // «6» «Puntos de Destino»: el número va delante
     dentro = raw.slice(v.ia, v.ib);
  if (TAG.test(dentro) || /[<>]/.test(valor)) return null;
  return raw.slice(0, v.ia) + dentro.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, i, f) => i + valor + f) + raw.slice(v.ib);
}

/** Un total de Combate o de puntos: el número del final y, si está, la cuenta. */
export function total(raw, cajas, nombre, n, cuenta) {
  const c = cajas.find(x => x.tipo === 'stat' && x.clave === clave(nombre)) ?? null; if (!c) return null;
  const delante = /^\d+$/.test(c.P[0].t), v = delante ? c.P[0] : c.P[c.P.length - 1];
  /** @type {[number, number, string][]} */ const L = [];
  if (!/^\+?\d+$/.test(v.t)) return null;
  const s = raw.slice(v.ia, v.ib); L.push([v.ia, v.ib, enTexto(s, 0, s.length, /\d+/, String(n)) ?? s]);
  const f = (delante ? c.P.slice(2) : c.P.slice(1, -1)).find(x => /[([].*\d.*[)\]]/.test(x.t));
  if (f) { if (TAG.test(raw.slice(f.ia, f.ib))) return null; L.push([f.ia, f.ib, /\[\d+\]/.test(f.t) ? cuenta.replace(/\[\/?b\]/g, '').replace(/\((\d+)\)/g, '[$1]') : cuenta]); }
  return aplicar(raw, L);
}

/* ---------------- listas ---------------- */
const entradas = cajas => cajas.filter(c => c.tipo === 'entrada');
/** Las entradas con la caja más usada de la lista (una cita o un adorno entre medio no sirve de modelo). */
function tipicas(E) {
  const k = c => c.nodo.tag + '.' + c.nodo.clase, n = new Map();
  for (const c of E) n.set(k(c), (n.get(k(c)) || 0) + 1);
  const max = Math.max(0, ...n.values()), cual = [...n].filter(x => x[1] === max).pop()?.[0];
  return E.filter(c => k(c) === cual);
}
/** De la caja de «Nada por ahora», lo más de dentro: lo de fuera es el marco de la lista. */
function hueco(c) {
  let n = c.nodo;
  for (;;) { const h = n.hijos.filter(x => !('texto' in x) || x.texto.trim()); if (h.length !== 1 || 'texto' in h[0]) return n; if (!/^(?:p|div|li|ul|span)$/.test(h[0].tag)) return n; n = h[0]; }
}
const esPuntos = c => /:$/.test(c.P[0].t);

/**
 * Copia de una entrada con otro nombre y otra descripción. Las etiquetas de en medio se quitan (son de la otra), salvo
 * `marca`; los enlaces, los id y las clases que solo tiene esa entrada (su icono), también.
 */
function copiar(raw, cajas, c, nombre, desc, marca = '') {
  const P = c.P, ult = P[P.length - 1], off = c.nodo.a;
  /** @type {[number, number, string][]} */ const L = [[P[0].ia - off, P[0].ib - off, nombre + (esPuntos(c) ? ':' : '')]];
  P.slice(1, -1).forEach((x, i) => { if (i === 0 && marca) L.push([x.ia - off, x.ib - off, marca]); else L.push([x.a - off, x.b - off, '']); });
  if (desc) L.push([ult.ia - off, ult.ib - off, ult.el ? desc : ' ' + desc]); else L.push([ult.a - off, ult.b - off, '']);
  let s = aplicar(raw.slice(c.nodo.a, c.nodo.b), L);
  s = s.replace(/<\/?a\b[^>]*>|\[\/?url[^\]]*\]/gi, '').replace(/(<[^>]*?)\s+(?:id|for)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '$1');
  const usos = new Map(), clases = t => [...t.matchAll(/class\s*=\s*["']([^"']*)["']/gi)].flatMap(m => m[1].split(/\s+/));
  for (const e of entradas(cajas)) for (const k of new Set(clases(raw.slice(e.nodo.a, e.nodo.b)))) usos.set(k, (usos.get(k) || 0) + 1);
  if (entradas(cajas).length > 1) s = s.replace(/(class\s*=\s*["'])([^"']*)(["'])/gi, (_, a, k, z) => a + k.split(/\s+/).filter(x => (usos.get(x) || 0) !== 1).join(' ') + z);
  return s;
}
/** Lo que separa dos entradas seguidas (un salto de línea, nada…). */
function separador(raw, L) {
  for (let i = L.length - 1; i > 0; i--) { const s = raw.slice(L[i - 1].nodo.b, L[i].nodo.a); if (/^(?:\s|<br[^>]*>)*$/i.test(s)) return s; }
  return '';
}
/** La caja que tiene un título de nivel y sus entradas (un desplegable), si no comparte caja con otro nivel. */
function contenedor(cajas, t) {
  const p = t.nodo.padre;
  return p && p.tag !== '#' && !cajas.some(x => x.tipo === 'titulo' && x !== t && x.nodo.a >= p.a && x.nodo.b <= p.b) ? p : null;
}

/** Añade un arcano. `tipo`: hechizo, pocion, ritual, objeto; `nivel`: dom, bas, int, ava. */
export function arcanoNuevo(raw, cajas, { tipo, nivel, nombre, desc }) {
  const sec = 'm:' + tipo, E = tipicas(entradas(cajas).filter(c => c.sec && c.sec[0] === 'm')), delSec = E.filter(c => c.sec === sec);
  const esNivel = c => ORDEN.some(n => (TIER[n] || []).some(w => clave(c.clave).includes(clave(w))));
  // una lista sin separar por niveles: va al final de ella
  const conNiveles = cajas.some(c => c.tipo === 'titulo' && c.sec === sec && esNivel(c)), mios = conNiveles ? delSec.filter(c => c.nivel === nivel) : delSec;
  if (!E.length) return null;
  // «Arcano de Combate. …»: si la tablilla lo pone en una etiqueta, va a la etiqueta
  const m = String(desc || '').match(/^Arcano de (\p{L}+)\.\s*/iu), etiquetas = E.flatMap(c => c.P.slice(1, -1).map(x => x.t));
  const marca = m ? (etiquetas.find(t => clave(t) === clave('Arcano de ' + m[1])) ?? etiquetas.find(t => clave(t) === clave(m[1])) ?? '') : '';
  const cand = [...mios].reverse().concat([...E].reverse());
  const base = (marca && cand.find(c => c.P.length > 2)) || cand.find(c => c.P.length === 2) || cand[0];
  const nueva = copiar(raw, cajas, base, nombre, marca ? String(desc).slice(/** @type {any} */ (m)[0].length) : desc, marca);
  if (mios.length) { const u = mios[mios.length - 1]; return raw.slice(0, u.nodo.b) + separador(raw, mios.length > 1 ? mios : E) + nueva + raw.slice(u.nodo.b); }

  // no hay ninguno de ese nivel: hace falta su título, copiado del de otro
  const T = cajas.filter(c => c.tipo === 'titulo' && c.sec && c.sec[0] === 'm' && esNivel(c));
  const palabra = (TIER[nivel] || [])[tipo === 'pocion' ? 1 : 0]; if (!palabra) return null;
  const delTipo = T.filter(c => c.sec === sec), modelo = T.find(c => c.nivel === nivel && c.sec !== sec) ?? delTipo[0] ?? T[0];
  if (!modelo) { // la tablilla no separa por niveles
    const v = cajas.find(c => c.tipo === 'vacio' && c.sec === sec); if (!v) return null;
    const h = hueco(v); return raw.slice(0, h.a) + nueva + raw.slice(h.b);
  }
  const reT = new RegExp(Object.values(TIER).flat().join('|'), 'i');
  const titulo = s => enTexto(s, 0, s.length, reT, x => como(x, palabra));
  const vacio = cajas.find(c => c.tipo === 'vacio' && c.sec === sec), marco = vacio && hueco(vacio).padre;
  const caja = contenedor(cajas, modelo), dentro = E.filter(c => c.sec === modelo.sec && c.nivel === modelo.nivel);
  let bloque;
  if (caja && dentro.length) {
    // si la lista vacía ya tiene ese mismo marco, solo lo de dentro
    const igual = marco && marco.tag === caja.tag && marco.clase === caja.clase && marco.clase !== '', [a, b] = igual ? [caja.ia, caja.ib] : [caja.a, caja.b];
    bloque = titulo(raw.slice(a, dentro[0].nodo.a) + nueva + raw.slice(dentro[dentro.length - 1].nodo.b, b));
  }
  else { const t = titulo(raw.slice(modelo.nodo.a, modelo.nodo.b)); bloque = t && t + (dentro.length ? raw.slice(modelo.nodo.b, dentro[0].nodo.a).replace(/[^\s]+/g, '') : '') + nueva; }
  if (!bloque) return null;
  if (vacio) { const h = hueco(vacio); return raw.slice(0, h.a) + bloque + raw.slice(h.b); }
  const o = ORDEN.indexOf(nivel), menor = [...delTipo].reverse().find(c => ORDEN.indexOf(c.nivel) < o), mayor = delTipo.find(c => ORDEN.indexOf(c.nivel) > o);
  if (menor) {
    const p = contenedor(cajas, menor), su = E.filter(c => c.sec === sec && c.nivel === menor.nivel).pop(), i = p ? p.b : (su ?? menor).nodo.b;
    return raw.slice(0, i) + '\n' + bloque + raw.slice(i);
  }
  if (mayor) { const i = (contenedor(cajas, mayor) ?? mayor.nodo).a; return raw.slice(0, i) + bloque + '\n' + raw.slice(i); }
  return null;
}

/** Añade a una lista (idiomas, trasfondos, ventajas, talentos, títulos). `nivel`: el del idioma, si la lista lo pone aparte. */
export function entradaNueva(raw, cajas, { sec, nombre, desc = '', nivel = '' }) {
  const mias = tipicas(entradas(cajas).filter(c => c.sec === sec)), vacio = cajas.find(c => c.tipo === 'vacio' && c.sec === sec);
  const base = mias[mias.length - 1] ?? (vacio && entradas(cajas).filter(c => c.sec && c.sec[0] === 'o').pop());
  if (!base) return null;
  let s = null;
  if (nivel) {
    const aparte = base.P.length > 1 && RE_IDIOMA.test(base.P[1].t) && base.P[1].t.length < 20;
    if (mias.length && !aparte) { const m = base.P[0].t.match(/^(.+?)(\s*[—–\-:(]?\s*)(Nativ[oa]|Baj[oa]|Medi[oa]|Alt[oa]|Básico|Intermedio|Avanzado)(.*?):?$/i); if (!m) return null; s = copiar(raw, cajas, base, nombre + m[2] + como(m[3], nivel) + m[4], desc); }
    else if (aparte) s = copiar(raw, cajas, base, nombre, desc || nivel, desc ? nivel : '');
    else s = copiar(raw, cajas, base, `${nombre} (${nivel})`, desc);
  } else s = copiar(raw, cajas, base, nombre, desc);
  if (!mias.length) { const v = hueco(/** @type {Caja} */ (vacio)); return raw.slice(0, v.a) + s + raw.slice(v.b); }
  return raw.slice(0, base.nodo.b) + separador(raw, mias) + s + raw.slice(base.nodo.b);
}

/** Cambia un trozo del nombre (o de las etiquetas) de una entrada: el nivel de un trasfondo, una ventaja o un idioma. */
export function entradaCambia(raw, cajas, sec, esta, viejo, nuevo) {
  const c = entradas(cajas).find(x => x.sec === sec && esta(x.clave, x)); if (!c) return null;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${viejo})(?![\\p{L}\\p{N}])(?!.*[^\\p{L}\\p{N}]${viejo}(?![\\p{L}\\p{N}]))`, 'iu');
  for (const x of c.P.slice(0, Math.max(1, c.P.length - (c.P.length > 1 ? 1 : 0)))) { const s = enTexto(raw, x.ia, x.ib, re, (_, a, v) => a + como(v, nuevo)); if (s) return s; }
  return null;
}

/** Quita una entrada (con su salto de línea). */
export function entradaFuera(raw, cajas, sec, esta) {
  const c = entradas(cajas).find(x => x.sec === sec && esta(x.clave, x)); if (!c) return null;
  const cola = raw.slice(c.nodo.b).match(/^(?:<br[^>]*>)?\n?/i);
  return raw.slice(0, c.nodo.a) + raw.slice(c.nodo.b + (cola ? cola[0].length : 0));
}

/** Añade un Arte o Artesanía copiando la fila de otro («Arte (Baile)» «Competente» «2»). */
export function arteNuevo(raw, cajas, nombre, n) {
  const c = cajas.filter(x => x.tipo === 'arte' && /\(.+\)/.test(x.P[0].t)).pop();
  if (!c) { // «Arte / Artesanía — Desentrenado», la fila sin estrenar: pasa a ser la de este Arte
    const g = cajas.find(x => x.tipo === 'arte' && x.P.some(y => /Desentrenad|^0$/i.test(y.t))); if (!g) return null;
    const con = habilidad(raw, cajas, 'arte', [g.clave], n);
    return con && enTexto(con, g.P[0].ia, g.P[0].ib, /\s*$/, ` (${nombre})`);
  }
  const sep = raw.slice(c.nodo.b).match(/^\s*/)?.[0] ?? '';
  const fila = enTexto(raw.slice(c.nodo.a, c.nodo.b), 0, c.nodo.b - c.nodo.a, /\([^)]*\)/, `(${nombre})`); if (!fila) return null;
  // la fila nueva va delante de la copiada, así las posiciones ya leídas de la copia son las mismas
  const con = raw.slice(0, c.nodo.a) + fila + sep + raw.slice(c.nodo.a), d = fila.length - (c.nodo.b - c.nodo.a);
  const suya = { ...c, clave: nombre, P: c.P.map((x, i) => (i ? { ...x, a: x.a + d, b: x.b + d, ia: x.ia + d, ib: x.ib + d } : x)), nodo: { ...c.nodo, b: c.nodo.b + d } };
  return habilidad(con, [suya], 'arte', [nombre], n) ?? con;
}
/** Quita la fila de un Arte. */
export function arteFuera(raw, cajas, nombre) {
  const c = de(cajas, 'arte', nombre); if (!c) return null;
  const cola = raw.slice(c.nodo.b).match(/^(?:<br[^>]*>)?\n?/i);
  return raw.slice(0, c.nodo.a) + raw.slice(c.nodo.b + (cola ? cola[0].length : 0));
}
