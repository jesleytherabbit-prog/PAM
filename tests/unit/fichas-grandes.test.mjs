// 2.7.1 · Fichas muy avanzadas, repartidas en varios mensajes (formato de una ficha real; el personaje, inventado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cargarSistema, cargarCompendio } from '../../js/datos/cargar.js';
import { LectorFicha } from '../../js/lectores/LectorFicha.js';
import { esActualizacion } from '../../js/lectores/PartesFicha.js';
import { EditorFicha } from '../../js/bbcode/EditorFicha.js';

const lj = async u => JSON.parse(readFileSync(new URL(u), 'utf8'));
const S = await cargarSistema(lj), C = await cargarCompendio(lj), L = new LectorFicha(S, C);
const PIE = '\nFICHA DISEÑADA EXCLUSIVAMENTE PARA AVADA KEDAVRA';
const partes = [
  '▋ Nombre y Apellido: Lian Fenn.\n▋ Edad: 31 años.\n▋ Mascota: Una lechuza.' + PIE,
  '{Atributos»\n→ Vigor: 6\n→ Destreza: 8\n{Habilidades»\nVIGOR (T):\n→ Pelea: Maestro (+7).\nVOLUNTAD (T):\n→ Artesanía (Cocina): Experto (+4).\n▋ Puntos de Destino: 18\n▋ Pérdida de Puntos de Destino: -' + PIE,
  '{Trasfondos»\n• Sociedad:\n→ Informantes III: Lian conoce a muchísima gente. Más de la que recuerda.\n→ Informantes IV: Deportes. Tiene amigos en el mundillo.\n• Ventajas:\n→ Orden de Merlín, 2ª clase: Por su valor.' + PIE,
  '{Otros»\n▋ IDIOMAS MUGGLES:\n→ Latín: nivel intermedio. Lo estudia.\n▋ TALENTOS:\n● Talentos Generales:\n• Acción coordinada. Eres capaz de apoyar a tus compañeros de equipo (si te ven) y mejorar sus opciones: +2.\n• Maestría en [Animal o Bestia Mágica]: Dementor, Dragón. A efectos prácticos, +2.\n● Talentos de Arcanos:\n● Hechizo Raudo: Expecto Patronum.\n● Talentos de Combate:\n● Desarme: Eres capaz de golpear.\n▋ TÍTULOS ACADÉMICOS:\n● TIMOs: Extraordinario.\n▋ PROEZAS:\n● Destreza:\n→ Esquiva: Eres capaz de adelantarte.' + PIE
].map((bbcode, i) => ({ post: i + 1, bbcode }));

test('ficha grande: talentos, ventajas, títulos y proezas, cada cosa en su sitio', () => {
  const f = L.leer(partes).ficha;
  assert.equal(f.descripcion.mascota, 'Una lechuza.');
  assert.deepEqual([f.atributos.Destreza, f.presentacion.pd, f.presentacion.pdPerdida], [8, 18, '']);
  assert.deepEqual(f.talentos.map(t => t.nombre), ['Acción coordinada', 'Maestría en [Animal o Bestia Mágica]', 'Hechizo Raudo', 'Desarme']);
  assert.equal(f.ventajas['Orden de Merlín'], 2);
  assert.deepEqual(f.trasfondos.map(t => [t.categoria, t.especifico, t.nivel]), [['Sociedad', '', 3], ['Sociedad', 'Deportes', 4]]);
  assert.deepEqual(f.titulos.filter(Boolean), ['● TIMOs: Extraordinario.']);
  assert.match(f.otros, /^PROEZAS\n● Destreza:\n→ Esquiva/);
});

test('ficha grande: editar «Artesanía (Cocina)» y «nivel intermedio»', () => {
  const a = L.leer(partes).ficha, d = L.leer(partes).ficha;
  d.artes[0].nivel = 4; d.idiomas[0].nivel = 'Alto';
  const r = new EditorFicha(S, C, L).aplicar(a, d);
  assert.deepEqual(r.manual, []);
  assert.ok(r.partes[1].despues.includes('→ Artesanía (Cocina): Maestro (+7)'));
  assert.ok(/→ Latín: nivel alto\. Lo estudia\./i.test(r.partes[3].despues));
});

test('«Actualizada con los canjes…» y «Ficha corregida» son avisos, no partes', () => {
  for (const texto of ['Actualizada con los canjes iniciales', 'Ficha corregida con las observaciones', 'Ficha actualizada con nuevos canjes']) assert.ok(esActualizacion(/** @type {any} */ ({ texto })), texto);
  assert.ok(!esActualizacion(/** @type {any} */ ({ texto: '{Trasfondos»\n• Bibliotecas:' })));
});
