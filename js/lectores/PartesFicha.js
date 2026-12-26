// @ts-check
// Qué mensajes de un tema de ficha son la ficha VIGENTE y cuáles son historial (auditoría F01 y F05).
//
// Regla (comprobada con la ficha real de Irvin Giles, cinco partes con el sello de revisión en medio):
//   · las partes son los mensajes del dueño que parecen ficha, en orden desde el principio del tema;
//   · los mensajes de otras personas entre medio (sello, revisión, un consejo) no cortan la ficha;
//   · la ficha termina en el primer mensaje del dueño que no parece ficha o que es una actualización
//     («Ficha actualizada…», enlace al Registro de Canjes o a la bóveda). Desde ahí, lo del dueño es historial,
//     aunque sea largo y tenga líneas que parecen trasfondos («● Biblioteca I: Cultura Muggle»).
// Antes, Mi PJ leía solo el primer mensaje y el Inspector cogía cualquier mensaje del dueño de más de 800 caracteres.
import { mismoAutor } from './LectorTema.js?v=2.7.1';

// Marcas típicas de una parte de ficha: etiquetas «▋ Algo:», flechas «→ Vigor:», o secciones conocidas.
const MARCAS = /▋|→\s*[A-ZÁÉÍÓÚ][^:\n]{1,40}:|\b(?:Nombre y Apellido|Atributos|Habilidades|HECHIZOS|POCIONES|RITUALES|TRASFONDOS|Trasfondos|BIBLIOTECA|INFORMANTES|INFLUENCIA|SEGUIDORES|VENTAJAS|IDIOMAS|Idiomas|TALENTOS|Talentos|RAZA)\b/;
// Un aviso de actualización empieza así. (Los enlaces al Registro de Canjes NO sirven de señal: la parte
// «Otros» de una ficha también los tiene, para justificar talentos y vínculos.)
const ACTUALIZACION = /^\W*(?:(?:ficha\s+)?actualizada\b|ficha\s+corregida\b|actualizaci[oó]n\b|canjes?\s*:|canjes?\s+(?:iniciales|realizados|aprobados)\b)/i;
// 2.6.0: una parte también se reconoce por dos o más títulos solos en su renglón, con el adorno que sea («✧ Hechizos»)
const TITULO = /^[^\p{L}\p{N}\n]*(?:magia|hechizos|pociones|rituales|objetos(?:\s*(?:\/|y)\s*armas)?|atributos|stats|habilidades|idiomas|trasfondos|ventajas|especializaciones|talentos|t[ií]tulos\s+acad[eé]micos|dom[eé]sticos|b[aá]sic[oa]s|intermedi[oa]s|avanzad[oa]s)[^\p{L}\p{N}\n]*(?:\d+\s*\p{L}*)?$/gimu;
// …o por varias Habilidades con su nivel, aunque estén en cajas pegadas («AtletismoCompetente+2»)
const HABILIDAD = /\b(?:Atletismo|Pelea|Latrocinio|Sigilo|Oratoria|Estilo|Frialdad|Alerta|Consciencia|Callejeo|Herbolog[ií]a|Medicina|Duelo|Rituales)[^\p{L}\n]*(?:Desentrenad|Novat|Competente|Expert|Maestr|Legendari)/gu;
const pareceFicha = t => MARCAS.test(t) || new Set((t.match(TITULO) || []).map(x => x.toLowerCase().replace(/[^\p{L}]/gu, ''))).size >= 2 || (t.match(HABILIDAD) || []).length >= 4;

/** @param {import('./LectorTema.js').Mensaje} p */
export function esActualizacion(p) {
  const primera = (p.texto || '').split('\n').find(l => /[a-záéíóúñ]/i.test(l)) ?? ''; // 2.6.0: sin adornos («更新» encima de «Ficha actualizada»)
  return ACTUALIZACION.test(primera);
}

/**
 * @param {import('./LectorTema.js').Mensaje[]} posts mensajes del tema en orden
 * @returns {{ dueno: {id: number|null, nombre: string} | null, partes: import('./LectorTema.js').Mensaje[], historial: import('./LectorTema.js').Mensaje[] }}
 */
export function partesVigentes(posts) {
  if (!posts.length) return { dueno: null, partes: [], historial: [] };
  const primero = posts[0];
  const delDueno = posts.filter(p => mismoAutor(p, primero));
  const partes = [primero];
  let i = 1;
  for (; i < delDueno.length; i++) {
    const p = delDueno[i];
    if (esActualizacion(p) || !pareceFicha(p.texto || p.html)) break;
    partes.push(p);
  }
  return { dueno: { id: primero.autorId, nombre: primero.autor }, partes, historial: delDueno.slice(i) };
}
