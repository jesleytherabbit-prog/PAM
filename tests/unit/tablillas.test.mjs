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

test('editar una tablilla: lo que no se puede cambiar solo queda «a mano», sin tocar el código', () => {
  const p = [{ post: 1, bbcode: '<div class="z"><div class="h">Atributos</div>\n<div class="f"><span>Vigor</span><span>1</span></div>\n</div>' }];
  const a = L.leer(p).ficha, d = L.leer(p).ficha; d.atributos.Vigor = 2;
  const r = new EditorFicha(S, C, L).aplicar(a, d);
  assert.equal(r.partes[0].despues, p[0].bbcode);
  assert.ok(r.manual.some(x => /Vigor/.test(x)));
});
