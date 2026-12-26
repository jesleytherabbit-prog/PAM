// @ts-check
// 2.6.0 · Fichas con «tablilla» propia (diseños HTML hechos a medida): antes de leerlas se pasan al modelo oficial.
// El modelo del foro escribe «▋ Edad: 18», «→ Vigor: +2», «→ Pelea: Novato» y «✦ Accio: descripción». Una tablilla pone
// lo mismo en cajas: <div><span>Vigor</span><span>+2</span></div>, sin los dos puntos, y el lector no encontraba nada.
// Aquí NO se mira cómo se llaman las clases (cada diseño tiene las suyas), sino cómo están puestas las cajas:
//   · fila: una caja cuyo primer trozo es un campo, un Atributo o una Habilidad y el resto es su valor;
//   · entrada: en una lista (hechizos, idiomas, trasfondos…), una caja con el nombre, etiquetas opcionales y la descripción;
//   · título: una caja que solo dice «Historia», «Atributos»… (con o sin adorno: «琴 Atributos»).
// Solo se reescribe el trozo reconocido; lo demás queda tal cual, y una ficha con el modelo oficial no cambia.
// 2.7.0 · `cajasDe` devuelve además dónde está cada caja en el código, para que js/bbcode/EditorCajas.js pueda cambiarla.
// Lógica pura, sin DOM (el lector también corre fuera del navegador).

const VACIOS = new Set(['br', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr', 'area', 'col', 'embed', 'param', 'track']);
const CAJAS = new Set(['div', 'li', 'tr', 'p', 'section', 'article', 'dl', 'summary', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'label', 'blockquote', 'header', 'td', 'figure', 'span', 'b', 'strong']);
const EN_LINEA = new Set(['span', 'b', 'strong', 'i', 'em', 'u', 'font', 'a', 'small']);
const SALTAR = new Set(['style', 'script', 'svg']);
const NIVEL = ['Desentrenado', 'Novato', 'Competente', 'Experto', 'Maestro', 'Legendario'];
const RE_NIVEL = /^(Desentrenad|Novat|Competente|Expert|Maestr|Legendari)[oa]?\b/i;
const NIVEL_IDIOMA = /^(?:nivel\s+)?(Nativ[oa]|Baj[oa]|Medi[oa]|Alt[oa]|Básico|Intermedio|Avanzado)\.?$/i;
/** Apartado sin nada todavía («Nada por ahora.», «Pendiente.»): no es contenido. */
const NADA = /^(?:nada(?: por ahora| todav[ií]a| a[uú]n)?|pendiente|por completar|vac[ií]o|pr[oó]ximamente|ning[uú]n[oa]?)\s*[.…]*$/i;
/** Lo que se calcula solo (Combate y puntos). */
const STATS = /^(?:iniciativa|(?:ataque|lucha) (?:f[ií]sic[oa]|m[aá]gic[oa])|defensa|pas|umbral de heridas|heridas|puntos de (?:pociones|rituales))$/i;
const FIRMA = /^(?:tablilla|ficha|c[oó]digo|dise[ñn]o|plantilla|code|template)\s+(?:por|by)\s*:?\s*\S.{0,40}$/i;

/**
 * El HTML como árbol, con la posición de cada elemento en el texto original.
 * (`a`-`b`: el elemento entero; `ia`-`ib`: lo de dentro)
 * @typedef {{ texto: string, a: number, b: number }} Texto
 * @typedef {{ tag: string, clase: string, a: number, b: number, ia: number, ib: number, padre: Nodo|null, hijos: (Nodo | Texto)[] }} Nodo
 * @param {string} raw @returns {Nodo}
 */
function arbol(raw) {
  /** @type {Nodo} */ const raiz = { tag: '#', clase: '', a: 0, b: raw.length, ia: 0, ib: raw.length, padre: null, hijos: [] };
  const pila = [raiz];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  let m, fin = 0;
  const texto = hasta => { if (hasta > fin) pila[pila.length - 1].hijos.push({ texto: raw.slice(fin, hasta), a: fin, b: hasta }); };
  while ((m = re.exec(raw))) {
    texto(m.index); fin = re.lastIndex;
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      let i = pila.length - 1; while (i > 0 && pila[i].tag !== tag) i--;
      if (i > 0) { while (pila.length > i) { const n = /** @type {Nodo} */ (pila.pop()); n.b = pila.length === i ? fin : m.index; n.ib = m.index; } }
      continue;
    }
    if (SALTAR.has(tag)) { const c = raw.toLowerCase().indexOf('</' + tag, fin); if (c >= 0) { fin = re.lastIndex = raw.indexOf('>', c) + 1; } continue; }
    /** @type {Nodo} */ const n = { tag, clase: (m[3].match(/\bclass\s*=\s*["']([^"']*)/i) || ['', ''])[1], a: m.index, b: fin, ia: fin, ib: fin, padre: pila[pila.length - 1], hijos: [] };
    pila[pila.length - 1].hijos.push(n);
    if (!VACIOS.has(tag) && !/\/\s*$/.test(m[3])) pila.push(n);
  }
  texto(raw.length);
  while (pila.length > 1) { const n = /** @type {Nodo} */ (pila.pop()); n.b = n.ib = raw.length; }
  return raiz;
}

/**
 * Una caja reconocida. `tipo`: 'attr' | 'hab' | 'arte' | 'campo' | 'stat' | 'entrada' | 'titulo' | 'vacio'; `clave`: el Atributo, la
 * Habilidad, el campo («d.edad»)…; `P`: sus trozos con texto; `sec` y `nivel`: la lista en la que está («m:hechizo», «bas»).
 * @typedef {{ tipo: string, clave: string, nodo: Nodo, P: { t: string, el: boolean, a: number, b: number, ia: number, ib: number }[], sec: string|null, nivel: string }} Caja
 */
/** El mensaje en el modelo oficial, para leerlo. */
export const alModeloOficial = (raw, m) => cajasDe(raw, m).texto;

/**
 * @param {string} raw el código o el HTML de un mensaje de la ficha
 * @param {{ limpiar: (s: string) => string, norm: (s: string) => string, seccion: (l: string) => string[]|null,
 *   etiquetas: Record<string, string>, atributos: string[], habilidades: string[] }} m lo que sabe LectorFicha
 * @returns {{ texto: string, cajas: Caja[] }}
 */
export function cajasDe(raw, { limpiar, norm, seccion, etiquetas, atributos, habilidades }) {
  raw = String(raw ?? '');
  if (!/<(?:div|table|ul|dl|section|details)\b/i.test(raw)) return { texto: raw, cajas: [] };
  const plano = s => limpiar(s).replace(/\s*\n\s*/g, ' ').trim();
  const clave = s => norm(s).replace(/\s+/g, ' ').trim();
  const attr = new Map(atributos.map(a => [clave(a), a])), hab = new Map(habilidades.map(h => [clave(h), h]));
  const memo = new Map();
  /** @param {any} n */
  const textoDe = n => { if ('texto' in n) return plano(n.texto); if (!memo.has(n)) memo.set(n, plano(raw.slice(n.a, n.b))); return memo.get(n); };
  /** El nombre de una entrada: si lleva una marca al lado («<b><a>Accio</a><a>Predilecta</a></b>»), solo el nombre. */
  const nombreDe = x => { const S = x.el ? trozos(x.h) : []; return S.length > 1 && S.every(y => y.el) ? S[0].t : x.t; };
  // un adorno: iconos y letras que no son del alfabeto latino («琴», «★»); un «-» o un número sí son un valor
  const esAdorno = t => !!t && !/[\p{Script=Latin}\d]/u.test(t) && !/^[-–—]$/.test(t);
  /** Los trozos con texto de una caja, sin adornos. */
  const trozos = n => n.hijos.map(h => ({ h, t: textoDe(h), el: !('texto' in h) })).filter(x => x.t && !esAdorno(x.t));

  /** @type {{ a: number, b: number, por: string }[]} */ const cambios = [];
  const poner = (n, por) => { cambios.push({ a: n.a, b: n.b, por: '\n' + por + '\n' }); };
  /** @type {Caja[]} */ const cajas = [];
  const anotar = (tipo, clave_, nodo, P) => cajas.push({ tipo, clave: clave_, nodo, sec, nivel, P: P.map(x => ({ t: x.t, el: x.el, a: x.h.a, b: x.h.b, ia: x.h.ia ?? x.h.a, ib: x.h.ib ?? x.h.b })) });
  let nivel = '', enComb = false;
  let sec = /** @type {string|null} */ (null), enDesc = false, enHab = false;
  const enSeccion = t => { const s = seccion(t); if (s) for (const c of s) if (/^[mo]:/.test(c)) { sec = c; enDesc = enHab = enComb = false; nivel = c === 'm:hechizo' ? 'dom' : c[0] === 'm' ? 'bas' : ''; } else if (c.startsWith('t:') && sec && sec[0] === 'm') nivel = c.slice(2); return !!s; };

  /** «Vigor» + «+1», «Pelea» + «Novato (+1)», «Edad» + «11 años»: la línea del modelo, o null. */
  function fila(P, n = null) {
    // «T» + «8» + «Carisma»: la marca de Talentoso no cuenta; «4» + «Vigor»: el número antes
    if (P.length === 3 && P.some(x => x.t === 'T') && P.some(x => attr.has(clave(x.t)))) P = P.filter(x => x.t !== 'T');
    if (P.length === 2 && P[1].el && (attr.has(clave(P[1].t)) || /^extra\.pd/.test(etiquetas[clave(P[1].t)] ?? '')) && /^\+?\s*\d{1,2}$/.test(P[0].t)) P = [P[1], P[0]];
    const k = P[0].t, resto = P.slice(1).map(x => x.t).filter(Boolean);
    if (!P[0].el || k.length > 45 || /[:▋→]/.test(k) || !resto.length || resto.length > 3 || conCajas(P)) return null; // (un panel entero que empieza por «Descripción Física» no es una fila)
    const c = clave(k), v = resto.join(' ');
    if (attr.has(c) && /^(?:\+?\s*\d{1,2}|[-–—])$/.test(v)) { if (n) anotar('attr', attr.get(c), n, P); return `→ ${attr.get(c)}: ${/\d/.test(v) ? '+' + (v.match(/\d+/) || [0])[0] : '0'}`; }
    const arte = /^(?:arte|artesan[ií]a)\b/i.test(k);
    if (hab.has(c) || arte) {
      const nv = resto.map(r => r.match(RE_NIVEL)).find(Boolean);
      const i = nv ? NIVEL.findIndex(x => clave(x).startsWith(clave(nv[1]))) : /^[0-5]$/.test(v) ? +v : -1;
      if (i >= 0 && n) anotar(hab.has(c) ? 'hab' : 'arte', hab.has(c) ? hab.get(c) : k.replace(/^.*?\(\s*|\s*\)\s*$/g, ''), n, P);
      if (i >= 0) return `→ ${hab.get(c) ?? k}: ${NIVEL[i]}`;
    }
    const campo = etiquetas[c];
    if (campo && !campo.startsWith('_')) { if (n) anotar('campo', campo, n, P); return `▋ ${k}: ${v}`; }
    return null;
  }

  /** ¿Son varias cajas iguales (una lista) y no los trozos de una sola? */
  const esLista = P => P.length > 1 && P[0].el && P[1].el && P[0].h.tag === P[1].h.tag && P[0].h.clase === P[1].h.clase && (P[0].h.clase !== '' || CAJAS.has(P[0].h.tag) && P[0].h.tag !== 'span');
  /** ¿Alguno de los trozos tiene a su vez cajas con contenido? (entonces es un contenedor) */
  const conCajas = P => P.some(x => x.el && (['details', 'ul', 'table'].includes(x.h.tag) || x.h.hijos.some(y => !('texto' in y) && ['div', 'details', 'ul', 'table', 'p'].includes(y.tag) && textoDe(y))));

  /**
   * ¿Es UNA sola cosa (nombre + lo suyo) y no varias seguidas? Ante la duda, no: si no, una lista entera escrita a mano
   * («<b>Biblioteca I</b>: …<br><b>Influencia II</b>: …») se leía como una única entrada y se perdía el resto.
   */
  function unaSola(n, P) {
    if (!P[0].el || P.length < 2 || P.length > 6 || conCajas(P)) return false;
    if (P.slice(0, -1).some(x => !x.el)) return false; // el texto suelto, solo al final
    if (P.some(x => x.el && trozos(x.h).length > 1 && fila(trozos(x.h)))) return false; // «Punto fuerte» y «Punto débil» lado a lado: dos filas
    if (P.slice(1).some(x => /^[^\p{L}\p{N}\s"'“«(¿¡[+]|:$/u.test(x.t) || seccion(x.t))) return false;
    // el nombre y la descripción no se repiten; las etiquetas de en medio sí pueden («Sanación», «Medimago 1»)
    const tipo = x => (x.el ? x.h.tag + '.' + x.h.clase : ''), tipos = P.map(tipo);
    if (tipos.indexOf(tipos[0], 1) !== -1 || tipos.indexOf(tipos[tipos.length - 1]) !== tipos.length - 1) return false;
    const i = n.hijos.indexOf(P[0].h), j = n.hijos.indexOf(P[P.length - 1].h);
    return !n.hijos.slice(i, j).some(x => !('texto' in x) && x.tag === 'br');
  }

  /** Si la entrada va al lado de su icono («<div><span class=icono></span><div>Accio…</div></div>»), la caja es la de los dos. */
  function conIcono(n) {
    const p = n.padre;
    if (!p || p.tag === '#' || !['div', 'li', 'p'].includes(p.tag)) return n;
    const otros = p.hijos.filter(x => x !== n && !('texto' in x && !x.texto.trim()));
    return otros.length && otros.every(x => !('texto' in x) && !textoDe(x)) ? p : n;
  }

  /** Una entrada de lista: «✦ Accio: Encantamiento convocador. Atrae…», «✦ Inglés — Alto. Aprendió…». */
  function entrada(n, P) {
    if (!sec || !unaSola(n, P)) return null;
    const conPuntos = /:$/.test(P[0].t), k = nombreDe(P[0]).replace(/\s*:$/, '').trim();
    if (!k || k.length > 90 || /^[✦✧•●○◆❖♦▪■▋→*]|^[-–—]\s/.test(k) || /^varita$|^[IVX]+$|·/i.test(k) || seccion(k) || etiquetas[clave(k)]) return null;
    anotar('entrada', k, conIcono(n), P);
    if (conPuntos && !sec.startsWith('m:')) return null; // «<b>Inglés (alto):</b> lo aprendió…» ya se lee bien
    const resto = P.slice(1).map(x => x.t);
    if (sec === 'o:idiomas' && NIVEL_IDIOMA.test(resto[0])) return `✦ ${k} — ${resto[0].replace(/\.$/, '')}. ${resto.slice(1).join(' ')}`.trim();
    const ni = sec === 'o:idiomas' && k.match(/^(.+?)\s+(Nativo|Bajo|Medio|Alto|Básico|Intermedio|Avanzado)$/i);
    if (ni) return `✦ ${ni[1]} — ${ni[2]}. ${resto.join(' ')}`; // «Inglés Alto» + descripción
    if (sec === 'o:tit') return `${k} — ${resto.join('. ')}`;
    return `✦ ${k}: ${resto.map((t, i) => (i < resto.length - 1 && !/[.:!?…]$/.test(t) ? t + '.' : t)).join(' ')}`;
  }

  /** En las descripciones: «Jean — Abuelo — Tienen…» y las etiquetas sueltas separadas por comas (se pegaban las palabras). */
  function suelta(n, P) {
    if (!enDesc || P.some(x => /[▋→]/.test(x.t)) || n.hijos.some(x => !('texto' in x) && x.tag === 'br')) return null;
    if (!conCajas(P) && P.every(x => x.el && x.h.tag === 'span') && esLista(P)) return P.map(x => x.t).join(', ');
    if (!unaSola(n, P) || P[0].t.length > 70 || /[.,:;!?…]$/.test(P[0].t) || !P[0].h.clase && !['b', 'strong'].includes(P[0].h.tag)) return null;
    return P.map(x => x.t).join(' — ');
  }

  /** @param {Nodo} n */
  function mirar(n) {
    for (const h of n.hijos) {
      if ('texto' in h) { for (const l of limpiar(h.texto).split('\n')) if (l) enSeccion(l); continue; }
      const t = textoDe(h);
      if (!t) continue;
      if (CAJAS.has(h.tag)) {
        const P = trozos(h);
        // «Domésticos» + «9 arcanos»: el recuento no es parte del título
        const conRecuento = P.length === 2 && !(enHab && hab.has(clave(P[0].t))) && seccion(P[0].t) && /^\(?\d+(?:\s+\p{L}+)?\)?$/u.test(P[1].t);
        const limpio = conRecuento ? P[0].t : P.map(x => x.t).join(' ');
        if (P.length && limpio.length <= 60 && !P.some(x => /[▋→:]/.test(x.t))) {
          if (enSeccion(limpio)) { anotar('titulo', limpio, h, P); if (limpio !== t) poner(h, limpio); continue; }
          const campo = etiquetas[clave(limpio)];
          // (en los Talentos, «Combate» es un grupo de talentos, no el apartado de Combate)
          if (campo && !(sec === 'o:tal' && campo === '_x') && P.length === 1 && (campo.startsWith('_') || campo.startsWith('desc.')) && esTitulo(n, h)) { sec = null; enDesc = campo.startsWith('desc.'); enHab = campo === '_skills'; enComb = campo === '_x'; poner(h, `▋ ${limpio}:`); continue; }
        }
        if (sec && NADA.test(t) || FIRMA.test(t)) { if (NADA.test(t)) anotar('vacio', '', h, P); poner(h, ''); continue; }
        if (P.length > 1) {
          // en Combate y en «Acceso rápido», «Iniciativa 4» es el total, no la Habilidad
          if (enComb && !sec && P[0].el && STATS.test(P[0].t) && /\d$/.test(P[P.length - 1].t) && !conCajas(P)) { anotar('stat', clave(P[0].t), h, P); continue; }
          // «12» «Defensa» «5 + Destreza [3]…»: con el número delante
          if (!sec && P.length < 4 && P[1]?.el && /^\d{1,2}$/.test(P[0].t) && STATS.test(P[1].t) && (P[2] ? /\d/.test(P[2].t) : !/^iniciativa$/i.test(P[1].t)) && !conCajas(P)) { anotar('stat', clave(P[1].t), h, P); continue; }
          const l = fila(P, h) ?? entrada(h, P) ?? suelta(h, P);
          if (l) { poner(h, l); continue; }
        } else if (sec === 'o:idiomas' && P.length === 1 && P[0].el && t.length < 45) { // «Latín Bajo», sin descripción
          const m = t.match(/^([\p{L}' ]+?)\s+(Nativo|Bajo|Medio|Alto|Básico|Intermedio|Avanzado)$/iu);
          if (m) { anotar('entrada', t, h, P); poner(h, `✦ ${m[1]} — ${m[2]}.`); continue; }
        }
      }
      mirar(h);
    }
  }
  /** Un título está solo en su renglón: lo que tiene al lado son otras cajas de bloque, no su valor. */
  function esTitulo(padre, h) {
    if (!EN_LINEA.has(h.tag)) return true;
    const i = padre.hijos.indexOf(h);
    const corta = lista => { for (const x of lista) { if (!('texto' in x) && (x.tag === 'br' || !EN_LINEA.has(x.tag))) return true; if (textoDe(x) && !esAdorno(textoDe(x))) return false; } return true; };
    return corta(padre.hijos.slice(i + 1)) && corta(padre.hijos.slice(0, i).reverse());
  }
  mirar(arbol(raw));

  let out = '', fin = 0;
  for (const c of cambios) { if (c.a < fin) continue; out += raw.slice(fin, c.a) + c.por; fin = c.b; }
  return { texto: out + raw.slice(fin), cajas };
}
