// @ts-check
// Arranque de lo nuevo dentro de PAM (index.html lo carga con una sola línea). Si el script de PAM (el agente) no
// está instalado, no hace nada y PAM funciona como siempre.
import { ClienteAgente } from '../servicios/agente/ClienteAgente.js?v=2.5.5';
import { PROTOCOLO } from '../servicios/agente/protocolo.js?v=2.5.5';
import { crearPamActual } from './PamActual.js?v=2.5.5';
import { crearControladorForo } from './ControladorForo.js?v=2.5.5';
import { cargarForos } from '../datos/cargar.js?v=2.5.5';
import { publicarColoreador } from './ColoreadorAlForo.js?v=2.5.5';
import { publicarConfigMiPj } from './ConfigMiPjAlForo.js?v=2.5.5';
import { publicarTema } from './TemaAlForo.js?v=2.5.5';
import { crearLlevarCanjePam } from './LlevarCanjePam.js?v=2.5.5';
import { crearSueldoPam } from './SueldoPam.js?v=2.5.5';

const esperar = ms => new Promise(r => setTimeout(r, ms));

async function arrancar() {
  const agente = ClienteAgente.enPagina();
  // el agente se carga cuando la página ya está lista: se le pregunta unas veces
  let hola = null;
  for (const pausa of [0, 1500, 4000]) {
    await esperar(pausa);
    try { hola = await agente.hola(); break; } catch (e) { /* todavía no está */ }
  }
  if (!hola || hola.protocolo !== PROTOCOLO) return;
  let foros = {}; try { foros = await cargarForos(); } catch (e) { /* sin nombres de foro */ }
  const ctl = crearControladorForo({ agente, pam: crearPamActual(window), doc: document, foros });
  // como hacía Mi PJ: al abrir PAM y cada vez que se vuelve a su pestaña
  setTimeout(ctl.revisarOficiales, 2500);
  window.addEventListener('focus', () => setTimeout(ctl.revisarOficiales, 600));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(ctl.revisarOficiales, 600); });
  // canjes: la pastilla «Mi PJ» y el cierre que llega del foro («Llevar a la calculadora» tras importar la ficha es,
  // desde la 2.5.2, una casilla de «Datos del foro → PAM»)
  // 2.1.0: la configuración del Coloreador, para el botón «Colorear diálogos» de Mi PJ en el foro
  publicarColoreador(agente, window);
  // «Configurar Mi PJ»: qué hace Mi PJ en el foro (la página dice además que el script está instalado)
  publicarConfigMiPj(agente, window, hola);
  // 2.5.2: el tema de PAM, para que Mi PJ lo tome al recargar el foro (antes solo con «Enviar a PAM»)
  publicarTema(agente, window);
  ctl.canjes.revisarPendientes();
  window.addEventListener('focus', () => ctl.canjes.revisarPendientes());
  window.addEventListener('hashchange', () => ctl.canjes.revisarPendientes());
  // 2.3.0 · «Llevar a PAM» desde el Registro de Canjes: si el foro dejó un canje aprobado, se abre sola su puerta
  const llevar = crearLlevarCanjePam({ agente, pam: crearPamActual(window), doc: document });
  const revisarLlevar = () => setTimeout(() => { llevar.revisar().catch(e => console.warn('[PAM] llevar el canje:', e)); }, 700);
  revisarLlevar();
  window.addEventListener('focus', revisarLlevar);
  window.addEventListener('hashchange', revisarLlevar);
  // 2.5.0 · «Terminar en PAM» del sueldo: si el foro dejó un sueldo aplicado, se abre sola su puerta
  const sueldo = crearSueldoPam({ agente, pam: crearPamActual(window), doc: document });
  const revisarSueldo = () => setTimeout(() => { sueldo.revisar().catch(e => console.warn('[PAM] el sueldo:', e)); }, 900);
  revisarSueldo();
  window.addEventListener('focus', revisarSueldo);
  window.addEventListener('hashchange', revisarSueldo);
}

arrancar().catch(e => console.warn('[PAM] puente con el foro:', e));
