// @ts-check
// Arranque del panel «Mi PJ» dentro del foro (el agente lo muestra en un iframe sin marco).
import { ClienteAgente } from '../../servicios/agente/ClienteAgente.js?v=2.5.7';
import { PROTOCOLO } from '../../servicios/agente/protocolo.js?v=2.5.7';
import { cargarSistema, cargarCompendio, cargarForos, cargarCierresOficial, cargarDatosTabla, cargarEmpleosForo } from '../../datos/cargar.js?v=2.5.7';
import { LectorFicha } from '../../lectores/LectorFicha.js?v=2.5.7';
import { leerMiPj, aDatosMiPj } from '../../servicios/MiPj.js?v=2.5.7';
import { crearPanelMiPj } from './MiPjPanel.js?v=2.5.7';
import { temaDeRuta } from '../../reglas/RevisorBoveda.js?v=2.5.7';
import { crearActividad } from '../../servicios/ActividadDelForo.js?v=2.5.7';
import { crearLectorBiblioteca } from '../../servicios/BibliotecaDelForo.js?v=2.5.7';
import { CLAVES_BIBLIOTECA } from './BibliotecaPanel.js?v=2.5.7';
import { ES_OFICIAL, barraDeOficial, marcarCuarto } from '../../reglas/Oficiales.js?v=2.5.7';
import { crearCanjesDelForo } from '../../servicios/CanjesDelForo.js?v=2.5.7';
import { crearTarjetaCanjes } from './CanjesPanel.js?v=2.5.7';
import { crearCanjesEnRegistro } from './CanjesEnRegistro.js?v=2.5.7';
import { crearRevision } from '../../inspector/Revision.js?v=2.5.7';
import { crearInspectorUI } from '../../inspector/InspectorUI.js?v=2.5.7';
import { crearInspector } from '../../inspector/Inspector.js?v=2.5.7';
import { normNombre } from '../../core/texto.js?v=2.5.7';
import { crearColoreadorDelForo } from '../../servicios/ColoreadorDelForo.js?v=2.5.7';
import { crearConfigDelForo } from '../../servicios/ConfigMiPjDelForo.js?v=2.5.7';
import { atenderEditor } from '../../servicios/EditorDelForo.js?v=2.5.7';
import { activo as estaActivo } from '../../reglas/ConfigMiPj.js?v=2.5.7';
import { crearSueldoDelForo } from '../../servicios/SueldoDelForo.js?v=2.5.7';
import { crearSueldoPanel } from './SueldoPanel.js?v=2.5.7';
import { DIV } from '../registro/datos.js?v=2.5.7';
import { crearLectorTema } from '../../pam/TemaAlForo.js?v=2.5.7';

const root = /** @type {HTMLElement} */ (document.getElementById('mipj'));

async function arrancar() {
  const agente = ClienteAgente.enPanel();
  if (!agente) { root.replaceChildren(); root.textContent = 'Este panel lo muestra el script de PAM dentro del foro.'; return; }
  // La revisión de la bóveda del editor del foro (la barra de debajo y «Antes de publicar»).
  // Funciona desde el principio: sin datos todavía, revisa las cuentas sin compararlas con la bóveda.
  /** @type {any} */ let panel = null;
  // 2.1.0: con la revisión va también lo del botón «Colorear diálogos» (cuántos diálogos hay; el agente lo enseña si hay alguno)
  /** @type {string|null} */ let miNombre = null;
  const coloreador = crearColoreadorDelForo(agente, { cuenta: () => miNombre });
  // 2.2.0: «Configurar Mi PJ» (lo que se puede apagar). Se relee sin esperar: un cambio en PAM llega en unos segundos.
  const config = crearConfigDelForo(agente, { cada: 1500 });
  const on = (g, id) => estaActivo(config.actual(), g, id);
  // 2.2.2: al cambiar, todo al momento (el panel, el cartel del oficial y el Inspector); lo pone `alCambiarConfig` más abajo
  let alCambiarConfig = () => { if (panel) panel.pintar(); };
  const releerConfig = (forzar = false) => config.refrescar(forzar).then(cambio => { if (cambio) alCambiarConfig(); }, () => {});
  atenderEditor(agente, { coloreador, boveda: () => panel?.datos?.boveda ?? null, on, alPedir: releerConfig });
  const hola = await agente.hola();
  miNombre = hola.cuenta?.nombre ?? null;
  if (hola.protocolo !== PROTOCOLO) { root.textContent = 'Hay una versión nueva del script de PAM: actualizalo en Tampermonkey.'; await agente.tamano(420, 80).catch(() => {}); return; }
  if (!hola.cuenta) { await agente.tamano(1, 1); return; } // sin sesión, Mi PJ no se mostraba

  // lo que guardaba el «Mi PJ» antiguo (mismo script en Tampermonkey), la primera vez: el tema, los roles ocultos,
  // qué foros son de rol, las marcas de «segundo oficial» y la Biblioteca de oficiales (último escaneo, caché y ★)
  let guardado = null; try { guardado = window.localStorage; } catch { /* sin almacenamiento */ }
  try {
    const L = await agente.legado();
    for (const k of ['mipj.tema', 'mipj.ocultos.' + hola.cuenta.id, 'mipj.forosRol', 'mipj.of.cuarto', 'mipj.of.abierta', CLAVES_BIBLIOTECA.ultimo, CLAVES_BIBLIOTECA.favs, CLAVES_BIBLIOTECA.cache]) {
      if (L[k] == null || L[k] === '' || !guardado || guardado.getItem(k) != null) continue;
      guardado.setItem(k, typeof L[k] === 'string' ? L[k] : JSON.stringify(L[k]));
    }
  } catch { /* sin datos antiguos */ }
  const memoria = {
    gv: (k, d) => { try { const v = guardado?.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    sv: (k, v) => { try { guardado?.setItem(k, JSON.stringify(v)); } catch { /* sin espacio */ } }
  };

  const [sistema, compendio, foros, cierres] = await Promise.all([cargarSistema(), cargarCompendio(), cargarForos(), cargarCierresOficial(), config.refrescar(true).catch(() => false)]);
  const lector = new LectorFicha(sistema, compendio);
  const cfg = foros[hola.foro ?? ''];
  // en el tema de un oficial: la barra con las cuentas, arriba de los mensajes (como Mi PJ, antes de pintar el panel)
  // 2.2.2: si se apaga en «Configurar Mi PJ» se quita, y si se vuelve a encender se lee otra vez
  const enTemaOficial = !!(cfg?.actividad && ES_OFICIAL.test(hola.titulo || '') && /^\/t\d+/.test(hola.ruta || ''));
  let vueltaOficial = 0, oficialPuesto = false;
  const ponerOficial = () => {
    if (!enTemaOficial || !cfg?.actividad) return;
    if (on('foro', 'oficial') && !oficialPuesto) {
      oficialPuesto = true; const mia = ++vueltaOficial;
      barraOficial(agente, crearActividad(agente, { yo: hola.cuenta.nombre, uid: hola.cuenta.id, origen: 'https://' + hola.foro, cfg: cfg.actividad, memoria, cierres }), hola.ruta, memoria, () => mia === vueltaOficial && oficialPuesto);
    } else if (!on('foro', 'oficial') && oficialPuesto) {
      oficialPuesto = false; vueltaOficial++;
      agente.oficial({ estado: 'quitar', abierta: true }).catch(() => {});
    }
  };
  ponerOficial();
  // los canjes en el foro: la petición que preparó PAM, publicarla y la respuesta del Inspector (solo si el foro tiene registro)
  const servicioCanjes = cfg?.registroCanjes ? crearCanjesDelForo(agente, { foroHost: hola.foro || '', cuenta: hola.cuenta, cfg, memoria, ficha: { sistema, compendio, lector } }) : null;
  if (servicioCanjes) await traerPeticionesAntiguas(agente, servicioCanjes.clave, 'cuentas.' + hola.foro + '.' + hola.cuenta.id);
  /** @type {any} */ let enRegistro = null; // la barra del Registro de Canjes (más abajo)
  const canjes = servicioCanjes ? crearTarjetaCanjes({
    documento: document, servicio: servicioCanjes, datos: () => panel?.datos,
    actualizar: () => panel.actualizar(), abrirPanel: () => panel.abrir(), irA: ruta => agente.ir(ruta),
    puerta: accion => agente.puerta(accion), enviarAPam: op => panel.enviarAPam(op),
    alCambiar: () => { if (enRegistro) enRegistro.refrescar(); }
  }) : null;
  // el modo Inspector: en el Registro de Canjes, para los Inspectores de Canjes y los desarrolladores (en el foro de pruebas, todos)
  // 2.5.0 · en la tarjeta del sueldo: «Pedir el sueldo con este rol» (en un rol cerrado) y «Aplicar a la bóveda»
  const sueldo = cfg?.actividad?.sueldos ? crearSueldoPanel({
    documento: document, agente, ruta: hola.ruta || '', foro: hola.foro || '', cuenta: hola.cuenta, memoria,
    servicio: crearSueldoDelForo(agente, { origen: 'https://' + hola.foro, cuenta: hola.cuenta, cfg: cfg.actividad, memoria }),
    canjes: servicioCanjes, catalogo: () => cargarEmpleosForo(), tabla: (sistema.datos.empleos && sistema.datos.empleos.sueldos) || {},
    divisor: () => DIV[document.documentElement.dataset.mipjSkin || ''] || '✦', // el de la Bóveda de PAM con ese tema
    datos: () => panel?.datos, actualizar: () => panel.actualizar()
  }) : null;
  const inspector = modoInspector(agente, { hola, cfg, servicioCanjes, memoria, repintar: () => panel && panel.pintar(), permitido: () => on('foro', 'inspector') });
  panel = crearPanelMiPj({
    root, documento: document, guardado, agente, ventana: hola.ventana, cuenta: hola.cuenta, foroHost: hola.foro || '', canjes, inspector, sueldo,
    config: () => config.actual(),
    pamUrl: new URL('index.html', location.href).href,
    biblioteca: cfg?.actividad?.biblioteca ? (() => {
      const origen = 'https://' + hola.foro;
      const lectorBib = crearLectorBiblioteca(agente, { origen, cfg: cfg.actividad.biblioteca, store: { get: () => memoria.gv(CLAVES_BIBLIOTECA.cache, { ediciones: {}, roles: {} }), set: v => memoria.sv(CLAVES_BIBLIOTECA.cache, v) } });
      return { origen, escanear: lectorBib.escanear, guardarEnAgente: (k, v) => agente.guardarDato(k, v) };
    })() : null,
    // como Mi PJ: al leer el foro también se busca la respuesta de los Inspectores a tus peticiones
    // 2.5.6: la veteranía llega aparte, cuando termina de contarse
    cargar: async () => {
      const [r] = await Promise.all([leerMiPj(agente, { sistema, compendio, lector, foros, memoria, cierres, alVeterania: v => panel.ponerVeterania(v) }), servicioCanjes ? servicioCanjes.actualizarAprobaciones().catch(() => {}) : null]);
      if (canjes) canjes.recargar();
      return aDatosMiPj(r, sistema);
    }
  });
  if (canjes) canjes.recargar();
  inspector.comprobar();
  // 2.3.0 · en el Registro de Canjes, bajo tus peticiones aprobadas: «Llevar a PAM» y «Aplicar cambio a la ficha»
  // (2.3.1: el mismo camino que la tarjeta «⚖ Canjes»: sus botones «Aplicar» y «Terminar en PAM» son los de la tarjeta)
  enRegistro = crearCanjesEnRegistro({
    agente, hola, cfg, servicio: servicioCanjes, tarjeta: canjes, memoria,
    cargarDatos: f => cargarDatosTabla(f), permitido: () => on('foro', 'canjes')
  });
  enRegistro.iniciar();
  agente.atender('ventana.cambio', v => { panel.ventana(v); return {}; });
  // «Terminar en PAM»: la pestaña de PAM terminó de cerrar el canje; ahora se le mandan los datos nuevos del foro
  agente.atender('pam.cierre', () => { panel.alCierrePam(); enRegistro.alCierrePam(); return {}; });
  // 2.2.1: un cambio en PAM llega en 2 s, y enseguida al volver a la pestaña del foro (antes, hasta 15 s)
  alCambiarConfig = () => { panel.pintar(); ponerOficial(); inspector.revisar(); enRegistro.revisar(); };
  // 2.5.2: el tema de PAM (`pam.tema`, js/pam/TemaAlForo.js), con la configuración: al cargar, cada 2 s y al volver a la
  // pestaña. Antes solo llegaba con «Enviar a PAM». Solo se repinta si es otro que el que ya tiene el panel.
  const releerTema = crearLectorTema(agente, { actual: () => memoria.gv('mipj.tema', {}), poner: t => panel.ponerTema(t) });
  releerTema();
  setInterval(() => { releerConfig(); releerTema(); }, 2000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { releerConfig(true); releerTema(); } });
  // como Mi PJ: si lo leído tiene más de media hora, se vuelve a leer al abrir (2.2.0: el rato se elige en «Configurar Mi PJ»; 0: solo con «Actualizar»)
  const d = panel.datos, cadaMin = config.actual().lectura.cada;
  const viejo = !d || d.v !== 2 || (cadaMin > 0 && Date.now() - new Date(d.leido).getTime() > cadaMin * 60000) || (d.pendientes || []).includes('roles'); // leído por la 0.3.2, sin roles
  // como Mi PJ: escribiendo en la propia bóveda, se relee si lo leído tiene más de 2 minutos (para comparar con lo último)
  const enMiBoveda = !!(config.actual().lectura.boveda && d?.boveda && hola.editor && (d.boveda.tema ?? d.boveda.tid) === temaDeRuta(hola.ruta) && Date.now() - new Date(d.leido).getTime() > 2 * 60000);
  // llegada desde PAM con «Ir al foro a publicar la petición»: se abre sola la puerta
  if (canjes && hola.hash === '#escriba-publicar') canjes.alCargarForo(hola.cuenta.nombre);
  else if (viejo || enMiBoveda) panel.actualizar();
}

/**
 * El modo Inspector (antes, el script «PAM · Inspector de Canjes»). Se puede activar si la cuenta está en el grupo de
 * Inspectores de Canjes o en «desarrolladores» (data/foros.json); en el foro de pruebas, siempre. Activo y en una
 * página del Registro de Canjes, cada pedido tiene su barra «Revisar canje».
 */
function modoInspector(agente, { hola, cfg, servicioCanjes, memoria, repintar, permitido = () => true }) {
  const CLAVE = 'mipj.inspector';
  const tema = String(cfg?.registroCanjes || '').match(/\/t(\d+)/)?.[1];
  const enRegistro = !!(tema && new RegExp('^/t' + tema + '(p\\d+)?-').test(hola.ruta || ''));
  let disponible = false, insp = null;
  const activo = () => !!memoria.gv(CLAVE, false);
  agente.atender('inspector.accion', d => (insp ? insp.accion(d) : {}));
  async function arrancar() {
    if (!enRegistro || insp || !permitido()) return; // 2.2.0: apagado en «Configurar Mi PJ»
    const R = crearRevision({ leer: r => agente.leer(r) });
    insp = crearInspector({ agente, R, ui: crearInspectorUI(document.implementation.createHTMLDocument(''), R), cargarDatos: f => cargarDatosTabla(f), ruta: hola.ruta });
    try { await insp.iniciar(); } catch (e) { console.warn('[Mi PJ] Inspector', e); }
  }
  return {
    disponible: () => disponible,
    activo,
    /** 2.2.2: «Configurar Mi PJ» cambió: si ya no está permitido se quita; si vuelve a estarlo y estaba activo, se pone. */
    revisar() {
      if (!permitido() && insp) { insp.quitar(); insp = null; }
      else if (permitido() && disponible && activo()) arrancar();
    },
    cambiar() {
      const on = !activo();
      memoria.sv(CLAVE, on);
      if (on) arrancar();
      else if (insp) { insp.quitar(); insp = null; }
    },
    /** ¿Puede esta cuenta usar el modo Inspector? (el grupo se lee una vez al día) */
    async comprobar() {
      if (!cfg || !servicioCanjes) return;
      const yo = normNombre(hola.cuenta.nombre);
      const desarrollador = (cfg.desarrolladores?.cuentas || []).some(n => normNombre(n) === yo);
      let delGrupo = false;
      if (!cfg.pruebas && !desarrollador) {
        try { const g = await servicioCanjes.leerGruposRevisores(false); delGrupo = (g?.grupos?.canjes || []).some(m => m.id === hola.cuenta.id); } catch { /* sin grupo */ }
      }
      disponible = !!(cfg.pruebas || desarrollador || delGrupo);
      if (!disponible) return;
      repintar();
      if (activo()) arrancar();
    }
  };
}

/** Las peticiones de canje que guardaba el «Mi PJ» antiguo («cuentas.<foro>.<id>»), la primera vez. */
async function traerPeticionesAntiguas(agente, clave, claveAntigua) {
  try {
    if (await agente.leerDato(clave)) return;
    const L = await agente.legado();
    const viejas = L && L[claveAntigua] && L[claveAntigua].peticiones;
    if (Array.isArray(viejas) && viejas.length) await agente.guardarDato(clave, { peticiones: viejas });
  } catch { /* sin datos antiguos */ }
}

/** La barra del oficial: «leyendo…» al tener la primera página, y luego las cuentas; las marcas de «segundo oficial» se guardan aquí. */
async function barraOficial(agente, act, ruta, memoria, vigente = () => true) {
  const abierta = () => memoria.gv('mipj.of.abierta', true);
  let O = null;
  const pintar = () => ({ estado: 'ok', abierta: abierta(), barra: barraDeOficial(O, memoria.gv('mipj.of.cuarto', {})) });
  agente.atender('oficial.abierta', d => { memoria.sv('mipj.of.abierta', !!d.abierta); return {}; });
  agente.atender('oficial.cuarto', d => {
    if (!O) throw new Error('Todavía leyendo el tema');
    memoria.sv('mipj.of.cuarto', marcarCuarto(memoria.gv('mipj.of.cuarto', {}), d.tid, String(d.autor), !!d.si));
    return pintar();
  });
  try {
    O = await act.leerOficialDeRuta(ruta.split('?')[0].split('#')[0], () => { if (vigente()) agente.oficial({ estado: 'leyendo', abierta: abierta() }).catch(() => {}); });
    if (vigente()) await agente.oficial(pintar()); // (si mientras tanto se apagó, no se pinta)
  } catch (e) {
    if (vigente()) agente.oficial({ estado: 'error', abierta: abierta(), error: e instanceof Error ? e.message : String(e) }).catch(() => {});
  }
}

arrancar().catch(e => {
  // la pastilla de siempre, con el motivo al pasar el ratón (el agente la muestra aunque el panel no le pida tamaño)
  const p = root.querySelector('.pill');
  if (p) p.setAttribute('title', 'Mi PJ no pudo arrancar: ' + (e instanceof Error ? e.message : String(e)));
  console.error('[Mi PJ]', e);
});
