// 2.6.0 · Fichas con «tablilla» propia. Las estructuras son las de fichas reales del foro; los personajes, inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cargarSistema, cargarCompendio } from '../../js/datos/cargar.js';
import { LectorFicha, limpiarForo } from '../../js/lectores/LectorFicha.js';
import { partesVigentes } from '../../js/lectores/PartesFicha.js';
import { EditorFicha } from '../../js/bbcode/EditorFicha.js';

const lj = async u => JSON.parse(readFileSync(new URL(u), 'utf8'));
const S = await cargarSistema(lj), C = await cargarCompendio(lj), L = new LectorFicha(S, C);
const leer = (...p) => L.leer(p.map((bbcode, i) => ({ post: i + 1, bbcode }))).ficha;
const si = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
const nombres = f => f.arcanos.map(a => `${a.tipo}/${a.nivel} ${a.nombre}`);

test('cajas <span> y <div>: datos, atributos, habilidades y listas con etiqueta', () => {
  const it = (n, t, d) => `<div class="x-item"><div class="x-n">${n}</div>${t ? `<div class="x-t">${t}</div>` : ''}<div class="x-d">${d}</div></div>`;
  const f = leer(`<div class="hoja"><label>Datos</label><label>Magia</label><div class="panel"><div class="r"><span class="k">Nombre y Apellido</span><span class="v">Lia Fenn</span></div><div class="r"><span class="k">Edad</span><span class="v">18</span></div></div>
    <div class="panel"><div class="h"><span>Descripción Física</span></div><div class="p">Alta y pelirroja.</div><div class="h"><span>Descripción Psicológica</span></div><div class="p">Tranquila.</div><div class="duo"><div class="t up"><span class="tk">Punto Fuerte</span><span class="tv">Su calma</span></div><div class="t down"><span class="tk">Punto Débil</span><span class="tv">Su orgullo</span></div></div><div class="h"><span>Familia</span></div><div class="fam"><div class="c"><div class="fn">Ana Fenn</div><div class="fr">Madre</div><div class="ft">Sanadora.</div></div></div></div>
    <div class="panel"><div class="h"><span>Atributos</span></div><div class="a"><span class="an">Vigor</span><span class="av">+1</span></div><div class="a"><span class="an">Destreza</span><span class="av">-</span></div><div class="h"><span>Habilidades</span></div><details><summary>Vigor</summary><div class="s"><span class="sn">Atletismo</span><span class="pips"></span><span class="sl">Competente <i>(+2)</i></span></div></details></div>
    <details><summary>Hechizos</summary><details><summary>Básicos</summary>${it('Bombarda', 'Arcano de Combate', 'Pequeña detonación.')}</details></details><details><summary>Pociones</summary><div class="vacio">Pendiente.</div></details>
    <details><summary>Idiomas</summary>${it('Francés', 'Nativo', 'Su idioma.')}${it('Inglés Alto', '', 'Lo estudió.')}</details><details><summary>Trasfondos</summary>${it('Biblioteca — Cultura Mágica I', '', 'Un libro de cuentos.')}</details><details><summary>Talentos</summary><span class="g">Combate</span>${it('Primeros Auxilios', '', 'Sabe curar.')}</details></div>`);
  assert.deepEqual([f.nombre, f.datos.edad], ['Lia Fenn', '18']);
  assert.deepEqual([f.descripcion.fisica, f.descripcion.psico, f.descripcion.familia], ['Alta y pelirroja.', 'Tranquila.', 'Ana Fenn — Madre — Sanadora.']);
  assert.deepEqual([f.descripcion.fuerte, f.descripcion.debil], ['Su calma', 'Su orgullo']);
  assert.deepEqual(si(f.atributos), { Vigor: 1 });
  assert.deepEqual(si(f.habilidades), { Atletismo: 2 });
  assert.deepEqual(nombres(f), ['hechizo/bas Bombarda']);
  assert.deepEqual(f.idiomas.map(i => i.nombre + ' ' + i.nivel), ['Francés Nativo', 'Inglés Alto']);
  assert.deepEqual(f.trasfondos.map(t => [t.tipo, t.categoria, t.nivel]), [['Biblioteca', 'Cultura Mágica', 1]]);
  assert.deepEqual(f.talentos.map(t => t.nombre), ['Primeros Auxilios']);
});

test('adornos en otro alfabeto, el nivel en número y «Nada por ahora»', () => {
  const fila = (a, ...r) => `<div class="f"><span>${a}</span>${r.join('')}</div><br>`;
  const f = leer(`<div class="z"><div class="h"><span class="sello">琴</span>Atributos</div><br>${fila('Vigor', '<i></i><b>1</b>')}${fila('Poder', '<b>2</b>')}<div class="h"><span class="sello">技</span>Habilidades</div><br>${fila('Pelea', '<b>0</b>')}${fila('Arte (Guqin)', '<i>Competente</i><b>2</b>')}${fila('Pociones', '<b>0</b>')}${fila('Rituales', '<i>Novato</i>', '<b>1</b>')}<div class="h"><span class="sello">法</span>Magia</div><details><summary>Hechizos</summary><div class="t"><b class="s">Domésticos</b><p><b>Accio:</b> Atrae un objeto.</p></div></details><details><summary>Trasfondos</summary><div class="t"><p>Nada por ahora.</p></div></details>Tablilla por Alguien</div>`);
  assert.deepEqual([si(f.atributos), si(f.habilidades), f.artes], [{ Vigor: 1, Poder: 2 }, { Rituales: 1 }, [{ nombre: 'Guqin', nivel: 2 }]]);
  assert.deepEqual(nombres(f), ['hechizo/dom Accio']);
  assert.equal(f.trasfondos.length + f.talentos.length, 0);
});

test('otras viñetas, romanos, (T) y femeninos: «★ Carisma (T): V», «⛧ Pelea: Experta»', () => {
  const f = leer('✧ Nombre y Apellido: Lia Fenn\n⸸ Edad: 20\n✧ Atributos:\n★ Vigor: IV\n★ Carisma (T): V\n● Voluntad:→ 3\n► Poder: (T) 6\nHabilidades\n⛧ Pelea: Experta (+4)\n✧ Hechizos\nDomésticos:\n⛧ Accio: Atrae un objeto.\n† Rituales Básicos ( XX ) †:\n• Herbivicus: Plantas.');
  assert.deepEqual([f.nombre, f.datos.edad, si(f.atributos), si(f.habilidades)], ['Lia Fenn', '20', { Vigor: 4, Carisma: 5, Voluntad: 3, Poder: 6 }, { Pelea: 3 }]);
  assert.deepEqual(nombres(f), ['hechizo/dom Accio', 'ritual/bas Herbivicus']);
});

test('una lista escrita a mano dentro de una caja no se junta en una sola entrada', () => {
  const f = leer('<div class="c"><b>TRASFONDOS</b><br><div class="d"><b>✦ Biblioteca — Cultura Mágica I</b>: Uno.<br><b>✦ Biblioteca — Arcanismo II</b>: Dos.<br><b>✦ Influencia — Hogwarts I</b>: Tres.</div></div>');
  assert.equal(f.trasfondos.length, 3);
});

test('el modelo oficial no cambia', () => {
  const t = readFileSync(new URL('../fixtures/fichas/mortimer-compacta.bbcode', import.meta.url), 'utf8');
  const f = leer(t);
  assert.ok(f.nombre && f.arcanos.length > 5 && Object.values(f.atributos).some(Boolean));
});

test('partes: una ficha en varios mensajes sin las marcas del modelo, y el aviso de actualización no es una parte', () => {
  const m = (id, html) => ({ id, autorId: 7, autor: 'Lia', fecha: '', html, texto: limpiarForo(html), imgs: 0 });
  const r = partesVigentes([m(1, '▋ Nombre y Apellido: Lia'), m(2, '✧ Magia<br>✧ Hechizos<br>Domésticos:<br>✧ Accio'), m(3, '<div>更新</div><div>Ficha actualizada</div>Atributos')]);
  assert.deepEqual([r.partes.map(p => p.id), r.historial.map(p => p.id)], [[1, 2], [3]]);
});

/** Aplica un cambio y devuelve el código nuevo; nada puede quedar «a mano» salvo que se diga. */
const editar = (bbcode, cambia, aMano = []) => {
  const p = [{ post: 1, bbcode }], a = L.leer(p).ficha, d = L.leer(p).ficha; cambia(d);
  const r = new EditorFicha(S, C, L).aplicar(a, d);
  assert.deepEqual(r.manual.filter(x => !x.startsWith('Combate: no encontré el bloque')), aMano); // (los ejemplos no llevan Combate)
  return r.partes[0].despues;
};
const arcano = (s, t, n, d = 'Abre puertas.') => ({ ...leer(`[b]${s}[/b]\n${t}\n✦ ${n}: ${d}`).arcanos[0], descripcion: d });

test('2.7.0 · valores en cajas: solo cambia el texto (y el dibujo del nivel)', () => {
  const c = editar(`<div class="z"><div class="h">Datos</div><div class="r"><span class="k">Edad</span><span class="v">18</span></div><div class="h">Atributos</div><div class="a"><span>Vigor</span><span>+1</span></div><div class="g"><b>4</b><span>Poder</span></div><div class="h">Habilidades</div><div class="s l1"><span>Pelea</span><span class="p"></span><span>Novato <i>(+1)</i></span></div><div class="s l2"><span>Vuelo</span><span class="p"></span><span>Competente <i>(+2)</i></span></div></div>`,
    d => { d.datos.edad = '19'; d.atributos.Vigor = 2; d.atributos.Poder = 5; d.habilidades.Pelea = 3; });
  assert.equal(c, `<div class="z"><div class="h">Datos</div><div class="r"><span class="k">Edad</span><span class="v">19</span></div><div class="h">Atributos</div><div class="a"><span>Vigor</span><span>+2</span></div><div class="g"><b>5</b><span>Poder</span></div><div class="h">Habilidades</div><div class="s l3"><span>Pelea</span><span class="p"></span><span>Experto <i>(+4)</i></span></div><div class="s l2"><span>Vuelo</span><span class="p"></span><span>Competente <i>(+2)</i></span></div></div>`);
});

test('2.7.0 · filas con el nivel en número: la palabra se pone como en las demás, y un Arte nuevo copia la fila', () => {
  const c = editar('<div class="z"><div class="h">Habilidades</div><div class="f"><span>Pelea</span><b>0</b></div><div class="f"><span>Arte (Baile)</span><i>Competente</i><b>2</b></div></div>',
    d => { d.habilidades.Pelea = 1; d.artes.push({ nombre: 'Costura', nivel: 1 }); });
  assert.ok(c.includes('<div class="f"><span>Pelea</span><i>Novato</i><b>1</b></div>'), c);
  assert.ok(c.includes('<div class="f"><span>Arte (Costura)</span><i>Novato</i><b>1</b></div>') && c.includes('<span>Arte (Baile)</span><i>Competente</i><b>2</b>'), c);
});

test('2.7.0 · añadir y quitar arcanos: copia la caja con su icono y no deja restos', () => {
  const it = (n, k, d) => `<div class="arc"><span class="ico s-${k}"></span><div class="tx"><span class="n">${n}</span><span class="d">${d}</span></div></div>`;
  const hoja = x => `<div class="z"><details><summary>Hechizos</summary><details><summary>Básicos</summary>\n${x}\n</details></details></div>`;
  const uno = it('Bombarda', 'bom', 'Detona.'), dos = it('Protego', 'pro', 'Protege.');
  const c = editar(hoja(uno + '\n' + dos), d => { d.arcanos.push(arcano('HECHIZOS', 'BÁSICOS', 'Alohomora')); });
  assert.equal(c, hoja(uno + '\n' + dos + '\n<div class="arc"><span class="ico"></span><div class="tx"><span class="n">Alohomora</span><span class="d">Abre puertas.</span></div></div>'));
  assert.equal(editar(hoja(uno + '\n' + dos), d => { d.arcanos = d.arcanos.filter(a => a.nombre !== 'Bombarda'); }), hoja(dos));
});

test('2.7.0 · una lista vacía («Nada por ahora») se estrena sin perder su marco', () => {
  const c = editar('<div class="z"><details><summary>Hechizos</summary><div class="t"><b class="s">Domésticos</b><p><b>Accio:</b> Atrae.</p></div></details><details><summary>Pociones</summary><div class="t"><p>Nada por ahora.</p></div></details></div>',
    d => { d.arcanos.push(arcano('POCIONES', 'BÁSICAS', 'Poción calmante', 'Calma.')); });
  assert.ok(c.includes('<summary>Pociones</summary><div class="t"><b class="s">Básicas</b><p><b>Poción calmante:</b> Calma.</p></div>'), c);
});

test('2.7.0 · dos trasfondos con el mismo nombre y distinto nivel: solo cambia el pedido', () => {
  const it = (n, d) => `<div class="it"><b>${n}</b><p>${d}</p></div>`;
  const hoja = n => `<div class="z"><details><summary>Trasfondos</summary>${it('Informantes Académicos III', 'Un grupo de gente.')}${it('Informantes Académicos ' + n, 'Biólogos.')}${it('Biblioteca de Medicina I', 'Apuntes.')}</details></div>`;
  assert.equal(editar(hoja('I'), d => { d.trasfondos.find(t => t.nota.includes('Biólogos')).nivel = 2; }), hoja('II'));
  assert.equal(editar(hoja('I'), () => {}), hoja('I'));
});

test('2.7.0 · «[b]Inglés — Alto[/b]. …»: lo nuevo lleva el mismo formato', () => {
  const hoja = x => `<div class="z"><details><summary>IDIOMAS</summary>\n[color=#5F507B]✦[/color] [b]Inglés — Alto[/b]. Estudió en Hogwarts.${x}</details></div>`;
  assert.equal(editar(hoja(''), d => { d.idiomas.push({ nombre: 'Latín', nivel: 'Bajo', nota: 'Por su cuenta.' }); }), hoja('\n[color=#5F507B]✦[/color] [b]Latín — Bajo[/b]. Por su cuenta.'));
});

test('2.7.0 · lo que no se sabe escribir queda «a mano» y el código, igual', () => {
  const b = '<div class="z"><div class="h">Atributos</div><div class="f"><span>Vigor</span><span>1</span></div></div>';
  const p = [{ post: 1, bbcode: b }], a = L.leer(p).ficha, d = L.leer(p).ficha; d.atributos.Poder = 2;
  const r = new EditorFicha(S, C, L).aplicar(a, d);
  assert.equal(r.partes[0].despues, b);
  assert.ok(r.manual.some(x => /Poder/.test(x)));
});
