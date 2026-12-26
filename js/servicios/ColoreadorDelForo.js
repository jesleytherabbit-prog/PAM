// @ts-check
// 2.1.0: el botón «Colorear diálogos» de Mi PJ en el editor del foro. Usa la configuración del Coloreador de PAM que
// PAM deja en el almacén del agente (`pam.coloreador`, js/pam/ColoreadorAlForo.js): la del personaje que tiene el
// nombre de la cuenta con la que se escribe y, si no tiene, la general.
import { colorearConConfig, descolorear, quitarColores } from '../bbcode/Dialogos.js?v=2.5.6';
import { normNombre } from '../core/texto.js?v=2.5.6';

/** Solo para contar diálogos cuando PAM todavía no pasó ninguna configuración. */
const POR_DEFECTO = { tag: '#ffffff', names: [], marks: [], dlgf: {}, opts: { raya: true, guion: true, comillas: true } };

/**
 * @param {{ leerDato: (k: string) => Promise<any> }} agente
 * @param {{ cuenta: () => (string|null) }} op el nombre de la cuenta del foro (puede llegar después)
 */
export function crearColoreadorDelForo(agente, { cuenta }) {
  let copia = null, leida = 0;
  async function guardado() {
    if (Date.now() - leida > 5000) { // PAM puede haber cambiado algo en otra pestaña
      try { copia = await agente.leerDato('pam.coloreador'); } catch { /* sin almacén */ }
      leida = Date.now();
    }
    return copia && copia.v === 1 ? copia : null;
  }

  /** La configuración que toca: la del personaje con el nombre de la cuenta, o la general. */
  function elegir(g) {
    const yo = normNombre(cuenta() || '');
    const pj = yo ? (g.pjs || []).find(p => normNombre(p.nombre) === yo) : null;
    if (pj) return { config: pj.config, quien: String(pj.nombre).trim().replace(/[.]+$/, '') };
    return { config: g.general, quien: null };
  }

  return {
    /**
     * Para la barra del editor: cuántos tramos de diálogo hay y si ya está coloreado con esta configuración.
     * @param {string} texto
     */
    async contar(texto) {
      const g = await guardado();
      const { config, quien } = g ? elegir(g) : { config: POR_DEFECTO, quien: null };
      const t = String(texto).replace(/\r\n?/g, '\n'); // el foro lo devuelve con \r\n al previsualizar
      const limpio = descolorear(t, config);
      const r = colorearConConfig(limpio, config);
      // 2.1.4: los dos botones pueden salir a la vez. colores: hay algún [color] (sale «Quitar colores», que los quita
      // todos); cambiaria: «Colorear» pintaría algo (lo coloreado a mano se respeta).
      // 2.5.1: «algo» es un diálogo, un nombre o una marca: un mensaje sin diálogos pero con nombres también se colorea.
      // 2.5.5: y el AyM, que va entero de su color
      const tramos = r.count + r.names + r.marks + (r.aym || 0);
      return { dialogos: r.count, nombres: r.names, marcas: r.marks, aym: r.aym || 0, colores: /\[color=/i.test(t), cambiaria: tramos > 0 && r.code.toLowerCase() !== t.toLowerCase(), sinConfig: !g, quien };
    },
    /**
     * «Quitar colores» (2.1.4): todos los [color] del texto, los del Coloreador (con sus formatos) y los puestos a mano.
     * @param {string} texto
     */
    async descolorear(texto) {
      const g = await guardado();
      const { config } = g ? elegir(g) : { config: POR_DEFECTO };
      return { texto: quitarColores(String(texto).replace(/\r\n?/g, '\n'), config) };
    },
    /**
     * El texto coloreado (sin pintar dos veces lo que ya estaba coloreado con esta configuración).
     * @param {string} texto
     */
    async colorear(texto) {
      const g = await guardado();
      if (!g) return { sinConfig: true, texto, tramos: 0, quien: null };
      const { config, quien } = elegir(g);
      const r = colorearConConfig(descolorear(texto, config), config);
      return { sinConfig: false, texto: r.code, tramos: r.count, nombres: r.names, quien };
    }
  };
}
