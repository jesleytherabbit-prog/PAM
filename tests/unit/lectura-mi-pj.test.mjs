// 2.5.6 · Mi PJ no actualizaba ni las grageas ni el sueldo de Hana: la lectura esperaba a contar la veteranía (116
// páginas con sesión) y no guardaba nada hasta el final; y una inicial («Serenity L. Clark») partía la aprobación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { pedidoYRespuesta, estadoSueldo } from '../../js/reglas/Sueldo.js';
import { analizarBoveda } from '../../js/lectores/LectorBoveda.js';
import { crearVeteraniaDelForo } from '../../js/servicios/VeteraniaDelForo.js';
import { leerMiPj } from '../../js/servicios/MiPj.js';

const espera = ms => new Promise(r => setTimeout(r, ms));
const respuesta = (texto, yo = 'Hana Park') => pedidoYRespuesta([{ id: 1, autor: 'Staff', texto: '' }, { id: 50, autor: yo, texto: '{Sueldo» 125' }, { id: 51, autor: 'Inspector', texto }], yo).resp?.v ?? null;

test('sueldo: una inicial en la lista de nombres no parte la aprobación', () => {
  const t = 'Hana Park, Cora Blest, Lia L. Fenn, Bruno Ketch y Magnus Roe vuestros sueldos son correctos y podéis agregarlos a vuestra bóveda.';
  assert.equal(respuesta(t), 'aprobado');
  assert.equal(respuesta(t, 'Bruno Ketch'), 'aprobado');
  assert.equal(respuesta(t, 'Lia L. Fenn'), 'aprobado');
  assert.equal(respuesta(t, 'Otra Persona'), null);
});
test('sueldo: menciones con @ en lista; y lo de uno no se le pega a otro', () => {
  assert.equal(respuesta('@Hana Park, @Bruno Ketch y @Cora Blest vuestros sueldos son correctos.'), 'aprobado');
  const dos = '@Bruno Ketch tu sueldo es correcto, @Hana Park falta el enlace del rol.';
  assert.equal(respuesta(dos), 'corregir');
  assert.equal(respuesta(dos, 'Bruno Ketch'), 'aprobado');
  assert.equal(respuesta('@Hana Park, falta el enlace. @Bruno Ketch es correcto.'), 'corregir');
});

test('bóveda con diseño propio y varios formularios por mensaje: las grageas y el sueldo cobrado', () => {
  const F = (i, d, f, t) => `Actualización de Bóveda\nGrageas iniciales\n${i}\nSe añaden/quitan\n${d}\nGrageas actuales\n${f}\nGrageas totales\n${t}\nPETICIÓN\nACEPTACIÓN\nsave complete\n`;
  const p = (id, texto, html = '') => ({ id, autorId: 7, autor: 'Hana Park', fecha: '', texto, html, imgs: 0 });
  const b = analizarBoveda([p(1, 'GRAGEAS\nINVENTARIO\nPUNTOS LEGENDARIOS\nREGISTRO\nINICIALES\n14.000\nTOTALES\n29.155\nACTUALES\n76'),
    p(60, F(40, '+125', 165, '29.044') + F(165, '+51', 216, '29.095') + F(216, '-200', 16, '29.095'), '<a href="https://foro.example/t900-sueldos#51">Aceptación</a>'),
    p(70, F(16, '+60', 76, '29.155') + 'Actualización de Bóveda\nPuntos legendarios iniciales\n2\nSe añaden/quitan\n-2\nPuntos legendarios actuales\n0\nPuntos legendarios totales\n15')], { url: '/t1-' });
  assert.deepEqual([b.act, b.tot, b.pla], [76, 29155, 0]);
  assert.equal(estadoSueldo({ tid: 900, pedido: { id: 50, monto: 125 }, resp: { v: 'aprobado', id: 51 } }, b).k, 'cobrado');
});

/* ---------------- la veteranía no frena ni empieza de cero ---------------- */
const N = 12; // páginas del registro
const post = (id, autor, t) => `<div class="post" id="p${id}"><p class="author">por <strong>${autor}</strong> Lun 4 Nov 2024 - 8:35</p><div class="content">${t}</div></div>`;
const pagina = k => `<html><body><h1 class="page-title"><a href="/t500-registro">Registro</a></h1><a href="/t500p${(N - 1) * 15}-registro">x</a>${post(k * 10 + 1, 'Lia Fenn', 'Mi veteranía')}${post(k * 10 + 2, 'Staff', '¡Felicidades, Lia ! Te corresponden 2.000 grageas por tu veteranía.')}</body></html>`;
const memoria = () => { const m = new Map(); return { gv: (k, d) => (m.has(k) ? m.get(k) : d), sv: (k, v) => m.set(k, JSON.parse(JSON.stringify(v))) }; };

test('veteranía: si se corta, la vez siguiente sigue desde donde quedó y no cuenta dos veces', async () => {
  let leidas = [], corte = 8;
  const agente = { leer: async r => { const k = Number(r.match(/p(\d+)-/)?.[1] ?? 0) / 15; leidas.push(k); if (k >= corte) throw new Error('se cambió de página'); return new JSDOM(pagina(k)).window.document; } };
  const vet = crearVeteraniaDelForo(agente, { cfg: { registro: '/t500-registro' }, memoria: memoria() });
  assert.equal(await vet.leer({ pj: 'Lia Fenn', rutaFicha: null }), null, 'a medias no se enseñan números');
  corte = Infinity; leidas = [];
  const r = await vet.leer({ pj: 'Lia Fenn', rutaFicha: null });
  assert.equal(r.cobradas, N);
  assert.ok(!leidas.includes(3) && leidas.includes(8), 'no relee las primeras: ' + leidas);
});

test('Mi PJ: lo demás se entrega sin esperar a la veteranía, que llega después', async () => {
  let soltar; const freno = new Promise(r => { soltar = r; });
  const agente = {
    hola: async () => ({ agente: 'x', foro: 'foro.example', cuenta: { id: 7, nombre: 'Lia Fenn' } }),
    leer: async r => { if (/^\/t500/.test(r)) { await freno; return new JSDOM(pagina(Number(r.match(/p(\d+)-/)?.[1] ?? 0) / 15)).window.document; } throw new Error('404 ' + r); }
  };
  let vet = null;
  const deps = { sistema: {}, compendio: {}, lector: {}, foros: { 'foro.example': { veterania: { registro: '/t500-registro' } } }, memoria: memoria(), alVeterania: v => { vet = v; } };
  const r = await Promise.race([leerMiPj(agente, deps), espera(1000).then(() => 'se quedó esperando')]);
  assert.equal(r.estado, 'ok');
  assert.equal(vet, null);
  soltar(); for (let i = 0; i < 100 && !vet; i++) await espera(20);
  assert.equal(vet.cobradas, N);
});

/* ---------------- 2.5.7 · «sigo viendo 16 grageas» ---------------- */
// El código de verdad del mensaje del 24/12 de la bóveda de Hana: debajo del formulario, un spoiler cerrado explica la
// cuenta («Actuales: 16 + 60 = 76») y se leía el 16 como saldo final.
test('bóveda: una cuenta escrita entera («16 + 60 = 76») vale por su resultado', async () => {
  const { leerPaginaTema } = await import('../../js/lectores/LectorTema.js');
  const { leerSaldos } = await import('../../js/lectores/LectorBoveda.js');
  const fila = (a, b) => `<div class="bvu-row"><span>${a}</span><span>${b}</span></div><br>`;
  const html = `<div class="bvu"><div class="bvu-in">${fila('Grageas iniciales', 16)}${fila('Retratos septiembre 2025', '+30')}${fila('Retratos septiembre 2026', '+30')}${fila('Se añaden/quitan', '+60')}${fila('Grageas actuales', 76)}${fila('Grageas totales', '29.155')}</div></div>
    <dl class="codebox spoiler"><dt class="spoiler_title">¿Por qué me agrego estas 60 grageas?:</dt><dd><div class="spoiler_content" hidden="until-found"><strong>Total:</strong> 30 + 30 = 60 grageas.<br>Actuales: 16 + 60 = 76 | Totales: 29.095 + 60 = 29.155</div></dd></dl>
    <div class="bvu"><div class="bvu-in">${fila('Puntos legendarios iniciales', 2)}${fila('Se añaden/quitan', -2)}${fila('Puntos legendarios actuales', 0)}${fila('Puntos legendarios totales', 15)}</div></div>`;
  const doc = new JSDOM(`<div class="post" id="p9"><p class="author">por <strong>Hana Park</strong> x</p><div class="content">${html}</div></div>`).window.document;
  assert.deepEqual(leerSaldos(leerPaginaTema(doc).posts[0].texto), { gr: { ini: 16, fin: 76, tot: 29155, delta: 60 }, pl: { ini: 2, fin: 0, tot: 15, delta: -2 } });
  assert.equal(leerSaldos('Grageas actuales: 1.200 - 200 = 1.000').gr.fin, 1000);
  assert.equal(leerSaldos('Grageas actuales: 100\n+50 grageas por un rol\nGrageas restantes: 150').gr.fin, 150, 'sin «=» nada cambia');
});
