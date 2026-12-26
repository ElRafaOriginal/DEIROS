// DEIROS Fleet · Datos y clientes (PR 5 de la división de index.html).
// Solo movido desde index.html, en el mismo orden, sin cambiar nada: configuración, constantes, Firebase, clientes, selector de clientes, cobros y fianzas, datos de empresa, comisión, guardado en la nube, archivado, estado, utilidades, cálculos de Negocio e IVA.
// Se carga justo después del aviso de errores (window.onerror) y antes de js/fotos.js y del <script> principal.
const firebaseConfig={
  apiKey:"AIzaSyC8jcf92xWid5XBwYNIMajampXUl-LneNg",
  authDomain:"waygo-fleet.firebaseapp.com",
  projectId:"waygo-fleet",
  storageBucket:"waygo-fleet.firebasestorage.app",
  messagingSenderId:"544358894957",
  appId:"1:544358894957:web:04488dc0cdf0d3b4ab5e64"
};
if(typeof firebase==='undefined'){
  document.addEventListener('DOMContentLoaded',()=>{
    const ls=document.getElementById('loadingScreen');
    if(ls)ls.innerHTML='<div class="d-gate-in"><svg class="ico big" width="40" height="40" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 9.5v5"/><rect x="11.1" y="16.2" width="1.8" height="1.8" fill="currentColor" stroke="none"/></svg><span class="q ac">DEIROS Fleet</span><h1>No se pudo conectar con <em>Firebase.</em></h1><p>Abre el archivo desde <b>GitHub Pages o Netlify</b>, no directamente desde el disco.</p></div>';
  });
  throw new Error('Firebase no disponible en este entorno');
}
firebase.initializeApp(firebaseConfig);
const auth=firebase.auth();
const db=firebase.firestore();
let _uid=null;
let _saveTimer=null;
// true solo si la lectura inicial terminó bien, o si el documento aún no existe (usuario nuevo).
let _loadedOK=false;
// rev del documento cuando se cargó. Los documentos antiguos, sin rev, valen 0.
let _loadedRev=0;
// Correcciones hechas solo en memoria. Mientras sea true no se sube, para no borrar el documento de la nube.
let _normFixes=0;
let _holdCloudWrite=false;
// Recuento de la última carga o guardado correcto. Sirve para no pisar la nube con un estado vacío.
let _cloudCounts={vehicles:0,movements:0};
let _saveInFlight=false;
let _saveQueued=null;
let _saveBlocked=false;
let _sizeWarned=false;
let _saveStatusTimer=null;
// Guardados fallidos (F1): marca de «cambios sin subir», contador de cambios y reintento con espera creciente.
let _dirty=false;
let _dirtySeq=0;
let _saveFailed=false;
let _retryN=0;
let _retryTimer=null;
let _unsToast=false;
let _pendCur=null; // copia local que enseña la hoja «Hay cambios sin subir» y que aún no se ha elegido qué hacer con ella
let _saveGen=0; // generación de sesión: un guardado de una sesión anterior que acaba tarde no toca el estado de la nueva
let _ownLate=[]; // guardados que vencieron por tiempo y pueden haber llegado a la nube: {rev,at}. No son un conflicto con otro dispositivo
let _saveWhy=''; // motivo del último fallo: red, timeout, perm, size, conflict
let _dropOk=false; // el aviso de «estado a cero» ya se aceptó: no se repite en cada reintento
// PR 18 (I5): escucha en tiempo real de data/main para enterarse enseguida de lo que guarda otro dispositivo.
let _mainUnsub=null,_mainListenGen=0,_mainListenUid=null,_remoteBusy=false,_remoteAgain=null,_remoteConflictRev=null;
const _PEND_OLD='deiros_pend_v1'; // clave única antigua (31c0991)
function _pendKey(u){return 'deiros_pend_v1_'+u;} // una copia local por cuenta (no es un dato de Firestore ni de la copia v4)
function _pendAnt(u){return _pendKey(u)+'_ant';} // copia anterior sin decidir, apartada cuando una edición más reciente va encima

// Caché offline (enablePersistence) NO activada: en este SDK la caché del
// navegador no queda aislada por usuario, así que una lectura vieja podría
// darse por buena. Sin red la carga falla y no se entra en la app: no se
// guarda un estado vacío encima de los datos reales.


// ═══════════════════════════════════════════════════════════ CONSTANTS
const COLOR_OWN='#8B5CF6';const COLOR_MAN='#14B8A6';const COLORS=[COLOR_OWN,COLOR_MAN];
// ── Iconos propios DEIROS (simbología): 24×24, trazo 1,75, puntas rectas, color heredado (currentColor).
// ICONS guarda solo el interior del <svg>; ico(nombre, tamaño?, clase?) devuelve el <svg> en línea (por defecto 1.2em: sigue al tamaño del texto).
// En datos y constantes se guarda el NOMBRE del icono (p. ej. VTYPES[].icon='car'), nunca el SVG. Nombre desconocido → ''.
const ICONS={
// ── Vehículos
car:'<path d="M5 16.5H3V12.6l2.6-1.1L8 7.5h7.4l3.4 4L21 12.6v3.9h-2"/><path d="M9 16.5h6M5.6 11.5h13.2M12 7.5v4"/><circle cx="7" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/>',
van:'<path d="M5 17H3V7h11.5l3.3 4.5 3.2 1V17h-2"/><path d="M9 17h6M14.5 7v4.5H21"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
'van-xl':'<path d="M4.5 18H2.5V5h13.5l3 5.2 2.5.8v7h-2"/><path d="M8.5 18h7M15.5 5v5.5h6M2.5 14h4"/><circle cx="6.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>',
truck:'<path d="M2.5 16V4.5h11.5V16"/><path d="M14 8.5h4.2l2.8 3.8V18h-1.2M2.5 18h1.7M8.7 18h6.6"/><circle cx="6.5" cy="18" r="1.9"/><circle cx="17.5" cy="18" r="1.9"/>',
// ── Navegación y secciones
chart:'<path d="M3.5 3.5v17h17"/><path d="M8 17v-4.5M12 17V7.5M16 17v-7"/><rect class="f" x="15.1" y="5" width="1.8" height="1.8"/>',
key:'<circle cx="8" cy="15.5" r="4"/><path d="M10.9 12.6L19.5 4M16.2 7.3l2.6 2.6M13.6 9.9l1.9 1.9"/><circle class="f" cx="8" cy="15.5" r="1.1"/>',
doc:'<path d="M5.5 3h9l4 4v14h-13z"/><path d="M14.5 3v4h4M8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
quote:'<path d="M11 21H5.5V3h9l4 4v3.5"/><path d="M14.5 3v4h4M8.5 11h5M8.5 14.5h3"/><path d="M19.6 13.4l1.6 1.6-6 6H13.6v-1.6z"/>',
briefcase:'<rect x="3" y="7.5" width="18" height="12.5" rx="1.5"/><path d="M8.5 7.5V4.5h7v3M3 12.5h18"/><rect x="10.5" y="11" width="3" height="3"/>',
user:'<circle cx="12" cy="7.8" r="3.8"/><path d="M4.5 20.5l1.3-4.4c.4-1.3 1.5-2.1 2.8-2.1h6.8c1.3 0 2.4.8 2.8 2.1l1.3 4.4"/>',
users:'<circle cx="9" cy="8" r="3.3"/><path d="M2.5 20l1.1-3.8c.4-1.3 1.4-2 2.6-2h5.6c1.2 0 2.2.7 2.6 2l1.1 3.8"/><path d="M15.2 4.9a3.1 3.1 0 0 1 0 6.1M17.5 14.2c1.1.1 2 .8 2.4 1.9l1.1 3.9"/>',
calendar:'<rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><rect class="f" x="13.5" y="13.5" width="3.5" height="3.5"/>',
'trend-up':'<path d="M3.5 17.5l5.5-5.5 3.5 3.5 8-8"/><path d="M14.5 7.5h6v6"/>',
'trend-down':'<path d="M3.5 6.5l5.5 5.5 3.5-3.5 8 8"/><path d="M14.5 16.5h6v-6"/>',
lock:'<rect x="4.5" y="10.5" width="15" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14v3"/>',
box:'<path d="M3 4.5h18v4H3z"/><path d="M4.5 8.5v12h15v-12M9.5 12.5h5"/>',
repeat:'<path d="M19.5 10A7.8 7.8 0 0 0 5.6 7"/><path d="M4.5 3.5V8H9"/><path d="M4.5 14a7.8 7.8 0 0 0 13.9 3"/><path d="M19.5 20.5V16H15"/>',
moon:'<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>',
save:'<path d="M4 3.5h12.5L20 7v13.5H4z"/><path d="M8 3.5V8h7V3.5M7.5 20.5v-6.5h9v6.5"/>',
logout:'<path d="M13.5 3.5H4.5v17h9"/><path d="M9.5 12h11M17 8.5l3.5 3.5-3.5 3.5"/>',
search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3l5.2 5.2M7.5 10.5a3 3 0 0 1 3-3"/>',
menu:'<path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h11"/>',
filter:'<path d="M3.5 5h17l-6.5 7.5v6l-4 2.5v-8.5z"/>',
'arrow-left':'<path d="M20.5 12H4.5M10.5 6l-6 6 6 6"/>',
chevron:'<path d="M9 5.5l6.5 6.5L9 18.5"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 10.5v6.5"/><rect class="f" x="11.1" y="6.8" width="1.8" height="1.8"/>',
// ── Acciones
edit:'<path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z"/><path d="M12.5 7l4.5 4.5"/>',
trash:'<path d="M3.5 6.5h17M9 6.5V3.5h6v3M5.8 6.5l1 14h10.4l1-14M10 10.5v6M14 10.5v6"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
check:'<path d="M4.5 12.5l5 5 10-10.5"/>',
'check-circle':'<circle cx="12" cy="12" r="9"/><path d="M7.8 12.2l3 3 5.4-5.9"/>',
ban:'<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
undo:'<path d="M9 4.5L4.5 9 9 13.5"/><path d="M4.5 9H14a5.5 5.5 0 0 1 0 11h-3.5"/>',
download:'<path d="M12 3.5v11.5M7 10l5 5 5-5M4 20.5h16"/>',
upload:'<path d="M12 15V3.5M7 8.5l5-5 5 5M4 20.5h16"/>',
eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
'eye-off':'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>',
camera:'<path d="M3 7.5h4.2L9 4.5h6l1.8 3H21v12.5H3z"/><circle cx="12" cy="13.5" r="3.6"/><rect class="f" x="17" y="9.5" width="1.8" height="1.8"/>',
unlink:'<path d="M10 7.5H6.5a4.5 4.5 0 0 0 0 9H10M14 7.5h3.5a4.5 4.5 0 0 1 0 9H14"/><path d="M12 3.5v3M12 17.5v3M8.5 12h1.5M14 12h1.5"/>',
play:'<path d="M7 4.5v15l12-7.5z"/>',
pause:'<path d="M8 4.5v15M16 4.5v15"/>',
// ── Estados
alert:'<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 9.5v5"/><rect class="f" x="11.1" y="16.2" width="1.8" height="1.8"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.8 2.3"/>',
hourglass:'<path d="M6 3.5h12M6 20.5h12M7.5 3.5V7l4.5 5 4.5-5V3.5M7.5 20.5V17l4.5-5 4.5 5v3.5"/>',
sparkle:'<path d="M11 3l1.9 6.1L19 11l-6.1 1.9L11 19l-1.9-6.1L3 11l6.1-1.9z"/><path d="M19 15v6M16 18h6"/>',
star:'<path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6.1L12 16.8l-5.4 3 1.2-6.1-4.5-4.2 6.1-.7z"/>',
// ── Dinero
coins:'<ellipse cx="9.5" cy="6.5" rx="6" ry="2.5"/><path d="M3.5 6.5v4.5c0 1.4 2.7 2.5 6 2.5M3.5 11v4.5c0 1.4 2.7 2.5 6 2.5"/><circle cx="16.5" cy="15.5" r="4.5"/><path d="M16.5 13.5v4"/>',
euro:'<path d="M18 6.3A7 7 0 1 0 18 17.7"/><path d="M4 10.3h9.5M4 13.7h9.5"/>',
card:'<path d="M2.5 5.5h16l3 3v10h-19z"/><path d="M2.5 10h19M6 15h4.5"/>',
bank:'<path d="M3 9.5L12 4.5l9 5z"/><path d="M5.5 9.5v8M10 9.5v8M14 9.5v8M18.5 9.5v8M3 20.5h18"/>',
receipt:'<path d="M5.5 3h10l3 3v15l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.1-1.5-2.2 1.5z"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',
// ── Personas, contacto y lugares
'id-card':'<path d="M2.5 5h16l3 3v11h-19z"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5 16.5c.5-1.5 1.8-2.3 3.5-2.3s3 .8 3.5 2.3M14.5 10.5h4M14.5 14h3"/>',
phone:'<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M10.5 18.5h3M6.5 5.5h11"/>',
call:'<path d="M5 3.5h4l2 5-2.5 1.5a11 11 0 0 0 5.5 5.5L15.5 13l5 2v4a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2z"/>',
chat:'<path d="M4 20l1.5-4.2A8 8 0 1 1 9 19z"/><path d="M8.5 10.5h7M8.5 13.5h4.5"/>',
send:'<path d="M21 3L2.5 10.2l7.3 3.9 3.9 7.4z"/><path d="M21 3L9.8 14.1"/>',
close:'<path d="M6 6l12 12M18 6L6 18"/>',
mail:'<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3.5 6.5l8.5 7 8.5-7"/>',
pin:'<path d="M12 21s-6.5-6.2-6.5-11.5a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
building:'<path d="M4.5 20.5v-16h9.5v16M14 9h5.5v11.5M2.5 20.5h19"/><path d="M7.5 8h1.5M10.5 8H12M7.5 11.5h1.5M10.5 11.5H12M7.5 15h1.5M10.5 15H12M16.5 12.5H18M16.5 16H18"/>',
home:'<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 9.5v11h13v-11M10 20.5v-6h4v6"/>',
clipboard:'<path d="M8.5 4.5H5v16h14v-16h-3.5"/><path d="M8.5 3h7v3.5h-7zM8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
tag:'<path d="M3.5 3.5h8l9 9-8 8-9-9z"/><circle class="f" cx="8" cy="8" r="1.5"/>',
handshake:'<g transform="translate(12 12.6) scale(.84) translate(-12 -12)"><path d="M2.5 11.5L8 6l3 1.8L13.5 6h2.5l5.5 5.5-8.3 8.3a1.5 1.5 0 0 1-2.1 0z"/><path d="M13.5 6l-4.2 4.2a1.4 1.4 0 0 0 2 2L14 9.5l4.3 4.3M10 15l2 2M12.2 12.8l2 2"/></g><path d="M1.5 10.2L5.6 6.1M22.5 10.2l-4.1-4.1"/>',
// ── Técnico / flota
wrench:'<g transform="rotate(-45 12 12)"><path d="M15.19 10.4H-.5a1.6 1.6 0 0 0 0 3.2h15.69a4.6 4.6 0 0 0 8.62 0H19.5v-3.2h4.31a4.6 4.6 0 0 0-8.62 0z"/></g>',
itv:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><path d="M12 3v1.8M21 12h-1.8M12 21v-1.8M3 12h1.8M9.8 12l1.6 1.6 2.9-3.1"/>',
shield:'<path d="M12 3l8 3v5.5c0 5-3.4 8.4-8 9.5-4.6-1.1-8-4.5-8-9.5V6z"/><path d="M12 3v18"/>',
odometer:'<path d="M3.5 17a8.5 8.5 0 1 1 17 0"/><path d="M12 17l4.2-5.2M6.2 12.4l1.2.8M12 8.5v1.4M17.8 12.4l-1.2.8M3.5 20.5h17"/><circle class="f" cx="12" cy="17" r="1.3"/>',
fuel:'<path d="M4.5 20.5V5.2c0-.9.8-1.7 1.7-1.7h6.6c.9 0 1.7.8 1.7 1.7v15.3M2.5 20.5h14"/><path d="M7 6.5h5v4H7z"/><path d="M14.5 9.5h1.6c.8 0 1.4.6 1.4 1.4v6a1.3 1.3 0 0 0 2.6 0V8.3L17.6 5.8"/>',
road:'<path d="M8.5 3.5l-4.5 17M15.5 3.5l4.5 17"/><path d="M12 4v3M12 10.5v3M12 17v3.5"/>',
bolt:'<path d="M13.5 2.5L5 13.5h6.2L9.8 21.5l9.2-11.5h-6.4z"/>',
// ── Extras y packs
plug:'<path d="M9 3v4.5M15 3v4.5M6.5 7.5h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.5v5"/>',
map:'<path d="M3 6l6-2.2 6 2.2 6-2.2v14.4L15 20.4l-6-2.2-6 2.2z"/><path d="M9 3.8v14.4M15 6v14.4"/>',
globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M4.5 7.2h15M4.5 16.8h15M12 3c-3.2 3.4-3.2 14.6 0 18M12 3c3.2 3.4 3.2 14.6 0 18"/>',
plane:'<path d="M12 2.5c.9 0 1.5.8 1.5 2v5l7.5 4.2V16l-7.5-2.2v4l2.5 2V21.5L12 20.5l-4 1v-1.7l2.5-2v-4L3 16v-2.3l7.5-4.2v-5c0-1.2.6-2 1.5-2z"/>',
broom:'<path d="M17.5 2.5l-4.3 8.2"/><path d="M8.6 10l7.6 3.4-1.5 7.6H4.5z"/><path d="M8.2 21l1.8-4.3M11.8 21l1-3.2"/>',
'child-seat':'<path d="M7.5 3h4.2l1.6 9.5h5.2l1.5 5.5H9.2z"/><path d="M5 21h15.5M12 15.2h4"/>',
snow:'<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.3 4.3L12 6.5l2.7-2.2M9.3 19.7L12 17.5l2.7 2.2"/>',
racket:'<path d="M12 2.5a6.5 6.5 0 0 1 6.5 6.5c0 3.8-2.9 6.5-6.5 6.5S5.5 12.8 5.5 9A6.5 6.5 0 0 1 12 2.5z"/><path d="M10.5 15.3v6h3v-6"/><circle class="f" cx="10" cy="7" r="1"/><circle class="f" cx="14" cy="7" r="1"/><circle class="f" cx="12" cy="10.5" r="1"/>',
tent:'<path d="M2 20.5h20M3.5 20.5L12 4l8.5 16.5"/><path d="M9 20.5l3-6.3 3 6.3M10.5 4.5L12 2M13.5 4.5L12 2"/>',
paw:'<path d="M12 12.8c-2.7 0-5 2.6-5 4.8 0 1.7 1.2 2.6 2.8 2.6h4.4c1.6 0 2.8-.9 2.8-2.6 0-2.2-2.3-4.8-5-4.8z"/><circle cx="5.6" cy="10.5" r="1.8"/><circle cx="9.4" cy="6.2" r="1.8"/><circle cx="14.6" cy="6.2" r="1.8"/><circle cx="18.4" cy="10.5" r="1.8"/>',
infinity:'<path d="M12 12c-1.8-2.4-3.2-4-5.2-4a4 4 0 0 0 0 8c2 0 3.4-1.6 5.2-4s3.2-4 5.2-4a4 4 0 0 1 0 8c-2 0-3.4-1.6-5.2-4z"/>'
};
function ico(n,s,c){const p=ICONS[n];if(!p)return '';s=s||'1.2em';return '<svg class="ico'+(c?' '+c:'')+'" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
// Iconos de posición de las fotos (#123): coche visto desde arriba (morro arriba, retrovisores delante) con el punto desde el que se hace la foto; interior: asientos
(function(){
  const B='<path d="M10 4.5h4l2 2.3v11.4L15 19.5H9L8 18.2V6.8z"/><path d="M8.6 9.6h6.8M9.2 16.6h5.6M8 10.2H6.6M16 10.2h1.4"/>';
  const P=(x,y,l)=>B+(l?'<path d="'+l+'"/>':'')+'<circle class="f" cx="'+x+'" cy="'+y+'" r="1.7"/>';
  const S='<rect class="f" x="6" y="3" width="3" height="2.5"/><path d="M4.5 6.5h6l-.6 9H5.1zM3.8 15.5h7.4v4H3.8z"/><rect class="f" x="15" y="3" width="3" height="2.5"/><path d="M13.5 6.5h6l-.6 9h-4.8zM12.8 15.5h7.4v4h-7.4z"/>';
  const T='<rect class="f" x="4.5" y="3" width="3" height="2.5"/><rect class="f" x="10.5" y="3" width="3" height="2.5"/><rect class="f" x="16.5" y="3" width="3" height="2.5"/><path d="M3 6.5h18l-.6 9H3.6zM9 6.5v9M15 6.5v9M2.5 15.5h19v4h-19zM9 15.5v4M15 15.5v4"/>';
  Object.assign(ICONS,{'vx-di':P(3.8,3.3,'M5.2 4.7l2 2'),'vx-dd':P(20.2,3.3,'M18.8 4.7l-2 2'),'vx-li':P(2.8,12,'M4.6 12h1.8'),'vx-ld':P(21.2,12,'M19.4 12h-1.8'),
    'vx-ti':P(3.8,20.7,'M5.2 19.3l2-2'),'vx-td':P(20.2,20.7,'M18.8 19.3l-2-2'),'vx-fr':P(12,2.2,''),'vx-tr':P(12,21.8,''),'vx-id':S,'vx-it':T});
})();
// Iconos del HTML estático: <i data-ico="nombre"></i> → <svg> (el HTML está antes de este script)
document.querySelectorAll('[data-ico]').forEach(e=>{e.outerHTML=ico(e.dataset.ico);});
const VTYPES=[
  {id:'turismo',   label:'Turismo',  icon:'car', desc:''},
  {id:'l1h1',      label:'L1H1',     icon:'van', desc:'Reparto urbano, paquetería ligera'},
  {id:'l2h1',      label:'L2H1',     icon:'van', desc:'Polivalente, el más alquilado'},
  {id:'l2h2',      label:'L2H2',     icon:'van', desc:'Polivalente, el más alquilado'},
  {id:'l3h2',      label:'L3H2',     icon:'van-xl', desc:'Mudanzas, construcción, logística'},
  {id:'l3h3',      label:'L3H3',     icon:'van-xl', desc:'Mudanzas, construcción, logística'},
  {id:'l4h2',      label:'L4H2',     icon:'truck', desc:'Grandes volúmenes, carga paletizada'},
  {id:'l4h3',      label:'L4H3',     icon:'truck', desc:'Grandes volúmenes, carga paletizada'},
];
function vtypeLabel(id){const t=VTYPES.find(t=>t.id===id);return t?t.label:'Turismo';}
function vtypeIcon(id){const t=VTYPES.find(t=>t.id===id);return ico(t?t.icon:'car');}
// ── Configuración de kilometraje incluido (logarítmica decreciente) ──────────
// kmDia(d) = base - b * ln(d)  — d = nº de día del alquiler (empieza en 1)
// b se calculó para que Σ_{d=1}^{30} kmDia(d) = total30 para cada tipo
const KM_RATE_CFG={
  turismo:  {base:200, b:40.18, kmPre:0.15, kmExtra:0.19, total30:3000},
  furgoneta:{base:200, b:40.18, kmPre:0.15, kmExtra:0.19, total30:3000},
};

// ── PR 21 · Paquetes de km extra (decisión de Rafael, 26/12/2026). Precios con IVA incluido. ──
// Km contratados por adelantado: TODO el paquete al precio del tramo en el que cae el total (no marginal). Por encima del último tramo no hay precio: se ofrecen ilimitados.
// Km ilimitados: precio cerrado por alquiler, solo desde «minDays» días. Exceso al devolver: «excess» €/km sobre los km incluidos + contratados; 0 con ilimitados.
// Configuración: settings.kmPacks (campo opcional dentro de settings, que ya existe en Firestore data/main y en la copia v4). Solo se guarda si no es la de por defecto,
// así sin cambios la copia v4 y data/main tienen exactamente las claves y los valores de siempre. La leen la app y todos los PDF (nunca valores fijos duplicados).
const KM_PACK_DEF={tiers:[{to:499,price:0.15},{to:1499,price:0.14},{to:3000,price:0.13}],excess:0.20,quick:[100,200,300,500,750,1000,1500,2000,3000],unl:420,minDays:7};
const KM_OLD_IDS=['exBolsa200','exBolsa500','exBolsa1000','exKmPrepago']; // packs antiguos: ya no se ofrecen; se conservan en alquileres y presupuestos antiguos
function _kmCfgNorm(c){
  if(!c||typeof c!=='object'||Array.isArray(c))return null;
  const num=(x,a,b)=>typeof x==='number'&&isFinite(x)&&x>=a&&x<=b;
  if(!Array.isArray(c.tiers)||!c.tiers.length||c.tiers.length>10)return null;
  let prev=0;const tiers=[];
  for(const t of c.tiers){if(!t||typeof t!=='object'||!Number.isInteger(t.to)||t.to<=prev||t.to>100000||!num(t.price,0,100))return null;tiers.push({to:t.to,price:Math.round(t.price*1000)/1000});prev=t.to;}
  if(!num(c.excess,0,100)||!num(c.unl,0,100000)||!Number.isInteger(c.minDays)||c.minDays<1||c.minDays>365)return null;
  if(!Array.isArray(c.quick)||!c.quick.length||c.quick.length>15||!c.quick.every(k=>Number.isInteger(k)&&k>=1&&k<=prev))return null;
  return {tiers,excess:Math.round(c.excess*1000)/1000,quick:[...new Set(c.quick)].sort((a,b)=>a-b),unl:Math.round(c.unl*100)/100,minDays:c.minDays};
}
function _kmCfgErr(c){return _kmCfgNorm(c)?null:'«settings · kmPacks» no es una configuración de paquetes de km válida.';}
function _kmCfg(){const c=_kmCfgNorm(typeof AJ!=='undefined'&&AJ&&AJ.kmPacks);return c||JSON.parse(JSON.stringify(KM_PACK_DEF));}
function _kmCfgIsDef(c){return JSON.stringify(_kmCfgNorm(c))===JSON.stringify(_kmCfgNorm(KM_PACK_DEF));}
function _kmMax(c){c=c||_kmCfg();return c.tiers[c.tiers.length-1].to;}
// Precio de un paquete de km: null si no es válido o pasa del último tramo
function _kmPackPrice(km,c){c=c||_kmCfg();km=Math.round(Number(km)||0);if(!(km>=1)||km>_kmMax(c))return null;const t=c.tiers.find(t=>km<=t.to);return {km,rate:t.price,amt:Math.round(km*t.price*100)/100};}
function _kmEur(n){return (Math.round((Number(n)||0)*100)/100).toFixed(2).replace('.',',');}
function _kmRateTxt(n){n=Math.round((Number(n)||0)*1000)/1000;return (Math.round(n*1000)%10===0?n.toFixed(2):String(n)).replace('.',',');} // 0,2 → «0,20»; 0,155 → «0,155»
function _kmNumTxt(n){return String(Math.round(Number(n)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');}
// Línea explicativa: «575 km × 0,14 €/km = 80,50 €»
function _kmPackLine(km,c){const p=_kmPackPrice(km,c);return p?_kmNumTxt(p.km)+' km × '+_kmRateTxt(p.rate)+' €/km = '+_kmEur(p.amt)+' €':'';}
function _kmPackLabel(km,c){const p=_kmPackPrice(km,c);return p?'Paquete '+_kmNumTxt(p.km)+' km ('+_kmPackLine(km,c).replace(/ = .*$/,'').replace(' €/km','€/km')+')':'Paquete '+_kmNumTxt(km)+' km';}
// Km de un paquete nuevo guardado: del campo km (presupuestos) o de la etiqueta «Paquete 1.500 km (…)»
function _kmPackOf(x){
  const ex=((x&&x.extras)||[]).find(e=>e&&e.id==='exKmPack');if(!ex)return 0;
  if(Number(ex.km)>0)return Math.round(Number(ex.km));
  const m=/Paquete\s+([\d.]+)\s*km/.exec(ex.label||'');if(m)return parseInt(m[1].replace(/\./g,''))||0;
  const f=((x&&x.finance)||[]).find(f=>f&&f._autoExtra&&/^Paquete\s+[\d.]+\s*km/.test(f.concept||''));const m2=f&&/Paquete\s+([\d.]+)\s*km/.exec(f.concept);return m2?parseInt(m2[1].replace(/\./g,''))||0:0;
}
// Alquiler con las reglas nuevas: creado o convertido desde esta versión (campo opcional kmV:2) o con un paquete nuevo
function _kmNewRules(b){return !!b&&(b.kmV===2||(Array.isArray(b.extras)&&b.extras.some(e=>e&&e.id==='exKmPack')));}
function _kmExcessRate(b){return _kmNewRules(b)?_kmCfg().excess:null;} // null = tarifa antigua (KM_RATE_CFG)
// ── Tarifa por tramos de la calculadora de deiros.net (Rafael, 18/12/2026). IVA incluido. Constante de código, no es un dato guardado ──
// Precio por defecto del alquiler y del presupuesto si no se escribe a mano un precio/día ni un total (_tarifa). d = desde cuántos días vale el tramo;
// pd = € por día de TODOS los días (7 días de turismo = 7 × 25 = 175 €); s = precio de la semana que se enseña (furgoneta: 200/7 €/día, redondeo a
// céntimos solo en el total); mes = cada bloque de 30 días. Turismo: vehicle_type 'turismo'; furgoneta: los que empiezan por «l».
const TARIFA={
  turismo:  {mes:450, tramos:[{d:1,pd:29,n:'diaria'},{d:7,pd:25,n:'semanal'},{d:14,pd:20,n:'2 semanas'},{d:21,pd:17,n:'3 semanas'}]},
  furgoneta:{mes:550, tramos:[{d:1,pd:35,n:'diaria'},{d:7,pd:200/7,s:200,n:'semanal'},{d:14,pd:24,n:'2 semanas'},{d:21,pd:21,n:'3 semanas'}]},
};
// Texto que marca, en q.basePriceBreakdown (campo de texto de siempre), un presupuesto con el total del alquiler escrito a mano (#tarifa)
const Q_MANO='Importe a mano';
// ── PR 16 · Tarifas por temporada y por coche (A8; Rafael autorizó los datos nuevos el 24/12/2026) ──
// Temporadas: RS (rateSeasons), lista de nivel superior que viaja en Firestore (users/{uid}/data/main → rateSeasons) y en la copia v4,
// igual que fines (PR 9). Cada temporada: {id, name, from:'AAAA-MM-DD', to:'AAAA-MM-DD' (incluidos), pct} · pct = ajuste en % sobre la
// tarifa (−90 a +300; +25 = recargo del 25 %, −10 = descuento del 10 %). Sin temporadas, nada cambia.
// Tarifa propia de un coche: campo opcional v.tariff = {pd:[€/día 1–6 días, 7–13, 14–20, 21–29], mes: €/30 días}, los mismos tramos que la
// TARIFA general. Sin v.tariff (o vacía), el coche usa la tarifa general de su tipo.
let RS=[];
const RS_MIN=-90,RS_MAX=300;
function _rsDateOk(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&safeDate(s)===s;}
function _rsOk(s){
  return !!s&&typeof s==='object'&&!Array.isArray(s)&&typeof s.name==='string'&&!!s.name.trim()&&_rsDateOk(s.from)&&_rsDateOk(s.to)&&s.to>=s.from
    &&typeof s.pct==='number'&&isFinite(s.pct)&&s.pct>=RS_MIN&&s.pct<=RS_MAX;
}
// Lista limpia: solo temporadas bien formadas (las mal formadas de datos antiguos se ignoran en el cálculo), ordenadas por fecha de inicio
function _rsNorm(L){
  if(!Array.isArray(L))return [];
  return L.filter(_rsOk).map(s=>({id:typeof s.id==='string'&&s.id?s.id:uid(),name:s.name.trim().slice(0,60),from:s.from,to:s.to,pct:s.pct}))
    .sort((a,b)=>a.from<b.from?-1:a.from>b.from?1:0);
}
function _rsList(){return Array.isArray(RS)?RS.filter(_rsOk):[];}
function _rsLen(s){let n=1,k=s.from,g=0;while(k<s.to&&g<4000){n++;k=addDays(k,1);g++;}return n;}
// Temporada de un día. Si varias se solapan: la de mayor ajuste (más recargo); empate: la de rango más corto (más específica);
// otro empate: la que empieza antes; y si no, la primera de la lista.
function _rsOn(date){
  const d=safeDate(date);if(!d)return null;
  let best=null;
  _rsList().forEach(s=>{
    if(!(s.from<=d&&d<=s.to))return;
    if(!best){best=s;return;}
    if(s.pct!==best.pct){if(s.pct>best.pct)best=s;return;}
    if(_rsLen(s)<_rsLen(best))best=s;
    else if(_rsLen(s)===_rsLen(best)&&s.from<best.from)best=s;
  });
  return best;
}
// Tarifa propia válida de un coche, con la forma de TARIFA; null = usa la general
function _vehTar(v){
  const t=v&&v.tariff;
  if(!t||typeof t!=='object'||Array.isArray(t)||!Array.isArray(t.pd)||t.pd.length!==4)return null;
  const pd=t.pd.map(Number);
  if(t.pd.some(x=>typeof x!=='number'||!isFinite(x)||x<0)||typeof t.mes!=='number'||!isFinite(t.mes)||t.mes<0)return null;
  const n=['diaria','semanal','2 semanas','3 semanas'],ds=[1,7,14,21];
  return {mes:t.mes,tramos:pd.map((p,i)=>({d:ds[i],pd:p,n:n[i]}))};
}
const MON_ES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const MON_S=['En','Fe','Ma','Ab','My','Jn','Jl','Ag','Se','Oc','No','Di'];
const INC_CATS=['Alquiler','Venta','Seguro','Extra km','Limpieza','Otros ingresos'];
const EXP_CATS=['Combustible','Mantenimiento periódico','Mantenimiento','Seguro','ITV','Reparación','Daño cliente','Franquicia','Lavado','Limpieza','Plataforma','Parking','Suscripción','Multa','Amortización','Otros gastos'];
// Cláusula Quinta (5.2): gastos que paga directamente EL PROPIETARIO (incluye los recurrentes Seguro, Impuesto y Mantenimiento). Neumáticos y frenos → Mantenimiento. Franquicia y Daño cliente: categorías propias que no se cargan al propietario (las paga el cliente).
const OWNER_PAID_CATS=['Seguro','Mantenimiento','Mantenimiento periódico','Reparación','ITV','Impuesto'];
// Cláusula Quinta (5.3): LISTA PERMITIDA de gastos que se descuentan al propietario. El resto no se le descuenta. Peajes → Parking
const OWNER_DEDUCT_CATS=['Combustible','Lavado','Limpieza','Plataforma','Parking','Suscripción'];
// Clave de categoría sin mayúsculas, acentos ni espacios sobrantes (solo para comparar; no cambia lo guardado)
// Ingreso antiguo con categoría (o, sin categoría, concepto) «Depósito»: la fianza no es facturación (5.1); no suma.
function _isDepositInc(e){return !!e&&e.type==='income'&&_catKey(e.category||e.concept||e.description)==='deposito';}
function _depNoSuma(e){return _isDepositInc(e)?' (no suma)':'';}
function _catKey(c){return String(c||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();}
const OWNER_DEDUCT_KEYS=OWNER_DEDUCT_CATS.map(_catKey);
// Cláusula Quinta (#90): desde este mes (incluido) la comisión de los coches con propietario va sobre (facturado − gastos 5.3); los meses anteriores siguen con la regla antigua (sobre lo facturado). No es retroactivo. Constante de código, no es un dato guardado.
const COMM_RULE_FROM='2026-11';
// ── IVA en Negocio (Rafael, 09/12/2026) ── los precios nunca suman IVA: lo cobrado ya es el total. IVA incluido = importe × 21/121.
const IVA_PCT=21;
// Método de cobro (campo opcional `payMethod`, vacío = sin indicar = sin IVA) del alquiler (b.payMethod), de cada extra (b.extras[i].payMethod) y de cada ampliación (b.finance[i].payMethod)
const IVA_METODOS=[['efectivo','Efectivo'],['bizum','Bizum'],['transferencia','Transferencia'],['tarjeta','Tarjeta'],['plataforma','Plataforma']];
// AJUSTE 1 · métodos cuyo cobro lleva IVA: Bizum, transferencia y tarjeta (Rafael, 09/12/2026). Para cambiarlo basta esta lista
const IVA_CON_IVA=['bizum','transferencia','tarjeta'];
// AJUSTE 2 · coches en gestión: 'alquiler' = IVA sobre el alquiler completo cobrado al cliente (Rafael, 09/12/2026); 'comision' = solo sobre la parte que es comisión del negocio
const IVA_GESTION='alquiler';
// AJUSTE 3 · Analítica, «sin IVA (aprox.)» (Rafael, 10/12/2026; lista por validar): categorías que NO llevan IVA y no se dividen entre 1,21 (el resto, sí).
// Se comparan sin tildes ni mayúsculas y sin el « — coche» que Negocio añade a los gastos de cada coche. Solo cálculo de pantalla: no se guarda nada.
const AN_EXP_SIN_IVA=['Seguro','Seguros generales','Impuesto','Impuestos','Multa','Sueldos','Préstamo','Amortización','Franquicia','Penalización cancelación (DEIROS)','Penalización cancelación Amovens','Cuota de autónomo','Tasas'].map(_catKey);
const AN_INC_SIN_IVA=['Fianza retenida','Penalización cancelación (cliente)','Subvención','Reembolso','Seguro'].map(_catKey);
const BIZ_INC=['Subvención','Consultoría','Servicio','Comisión','Reembolso','Otros ingresos'];
const BIZ_EXP=['Oficina','Software','Marketing','Gestoría/Asesoría','Seguros generales','Sueldos','Impuestos','Alquiler local','Teléfono/Internet','Material','Préstamo','Formación','Otros gastos'];
const PLATS={amovens:{label:'Amovens',icon:'<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:var(--plat-amovens);flex-shrink:0"></span>',cls:'plat-amovens'},getaround:{label:'Getaround',icon:'<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:var(--plat-getaround);flex-shrink:0"></span>',cls:'plat-getaround'},sinapp:{label:'Sin app',icon:ico('handshake'),cls:'plat-sinapp'}};
const PLAT_QUICK=['amovens','getaround','sinapp']; // quick chips; custom = free text
Object.defineProperty(PLATS,'direct',{value:PLATS.sinapp,enumerable:false}); // #136: los alquileres creados desde un presupuesto con 'direct' se muestran como «Sin app» (no enumerable: no sale como botón)
const _platK=p=>p==='direct'?'sinapp':p; // #136: clave para agrupar y colorear por plataforma ('direct' cuenta como «Sin app»); los datos guardados no cambian
const MAN_ST={maintenance:{label:'Mantenimiento',color:'var(--bg3)',border:'var(--text2)',text:'var(--text2)'},blocked:{label:'Bloqueado',color:'var(--bg3)',border:'var(--st-3)',text:'var(--st-3)'}};
const ALERT_FIELDS=[['itv_date','ITV','itv'],['insurance_date','Seguro','shield']]; // [campo, texto, icono]

// ═══════════════════════════════════════════════════════════ CLIENTS
let _searchClients='';
let _clientsMode='extended'; // 'extended'|'compact'|'grid'
let _clientDetail=null;

function _clientsMergeBookings(){
  // Ficha única: los alquileres ya enlazados a una ficha (bookingIds) no se vuelven a repartir por nombre
  const _enl=new Set();CL.forEach(c=>(c.bookingIds||[]).forEach(id=>_enl.add(id)));
  V.forEach(v=>(v.bookings||[]).forEach(b=>{
    if(b.id&&_enl.has(b.id))return;
    if(b.clientDni||b.clientName){
      if(!_clKey(b.clientDni)&&_clIsAnonName(b.clientName))return;
      const key=(b.clientDni||b.clientName||'').trim().toUpperCase();
      let cl=CL.find(c=>(c.dni&&c.dni.toUpperCase()===key)||(c.name&&c.name.toUpperCase()===(b.clientName||'').toUpperCase()&&!b.clientDni));
      if(!cl){cl={id:uid(),name:b.clientName||'',dni:b.clientDni||'',phone:b.clientPhone||'',email:'',notes:'',rating:0,bookingIds:[]};CL.push(cl);}
      if(!cl.bookingIds)cl.bookingIds=[];
      if(b.id&&!cl.bookingIds.includes(b.id))cl.bookingIds.push(b.id);
    }
  }));
}
function _clActiveBkIds(){const s=new Set();V.forEach(v=>(v.bookings||[]).forEach(b=>{if(!b.cancelled&&!b.cancellation)s.add(b.id);}));return s;} // ids de los alquileres no cancelados (como #100)
function _clNBk(cl,act){act=act||_clActiveBkIds();let n=0;new Set(cl.bookingIds||[]).forEach(id=>{if(act.has(id))n++;});return n;} // nº de alquileres de la ficha sin los cancelados
function _clientsGetBks(cl){
  const ids=new Set(cl.bookingIds||[]);const bks=[];
  V.forEach(v=>(v.bookings||[]).forEach(b=>{if(ids.has(b.id))bks.push({...b,vname:v.name,vcolor:v.color});}));
  return bks.sort((a,b)=>b.startDate.localeCompare(a.startDate));
}
// ── Ficha única de cliente ──────────────────────────────────────────────────
// Una persona = una ficha en CL. Busca sin mezclar homónimos, crea o completa la ficha al guardar
// (pregunta UNA vez si cambia algún dato guardado) y enlaza el alquiler por bookingIds. No añade campos.
function _clKey(s){return String(s==null?'':s).replace(/[\s.\-]/g,'').toUpperCase();}
function _clTel(s){let t=String(s==null?'':s).replace(/\D/g,'').replace(/^00/,'');if(t.length===11&&t.startsWith('34'))t=t.slice(2);return t;}
function _clName(s){return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim().toUpperCase();}
const _CL_ANON='Cliente anonimizado';
function _clIsAnonName(s){return _clName(s)===_clName(_CL_ANON);}
// A11 (auditoría 13/12/2026): la supresión también limpia los textos libres. _clAnonFn(ficha) → {t,l}:
//  t(texto): el nombre → «Cliente anonimizado»; DNI/NIE, teléfono (con o sin +34) y email → «(dato anonimizado)»; el domicilio → «Lugar anonimizado».
//  Sin distinguir mayúsculas, acentos ni separadores (espacios, puntos, guiones, comas, barras) y solo palabras enteras.
//  l(lugar): «Lugar anonimizado» si el lugar es su domicilio, lo contiene o es su principio (calle y número); si no, t(lugar).
//  No se buscan: nombre de menos de 3 letras, DNI de menos de 5 caracteres, teléfono de menos de 6 cifras, domicilio de menos de 6.
const _CL_ANON_DATO='(dato anonimizado)',_CL_ANON_LUGAR='Lugar anonimizado';
function _clAnonFn(cl){
  cl=cl||{};
  const W='0-9a-zà-öø-ÿ',X=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const acc=ch=>({a:'[aáàâä]',e:'[eéèêë]',i:'[iíìîï]',o:'[oóòôö]',u:'[uúùûü]',n:'[nñ]',c:'[cç]'})[ch]||X(ch);
  const al=s=>_clName(s).toLowerCase().replace(/[^0-9a-z]/g,''); // solo letras y cifras, sin acentos
  const rx=core=>new RegExp('(^|[^'+W+'])('+core+')(?=[^'+W+']|$)','gi');
  const R=[],ad=al(cl.address),nm=_clName(cl.name).toLowerCase().split(/[^0-9a-z]+/).filter(Boolean),dn=_clKey(cl.dni).toLowerCase(),tl=_clTel(cl.phone),em=String(cl.email||'').trim().toLowerCase();
  if(ad.length>=6)R.push([rx(ad.split('').map(acc).join('[^'+W+']*')),_CL_ANON_LUGAR]);
  if(nm.join('').length>=3)R.push([rx(nm.map(w=>w.split('').map(acc).join('')).join('[^'+W+']+')),_CL_ANON]);
  if(dn.length>=5)R.push([rx(dn.split('').map(X).join('[\\s.\\-]*')),_CL_ANON_DATO]);
  if(tl.length>=6)R.push([rx('(?:(?:\\+|00)\\s*34[\\s.\\-]*)?'+tl.split('').join('[\\s.\\-]*')),_CL_ANON_DATO]);
  if(/^[^\s@]+@[^\s@]+$/.test(em))R.push([rx(X(em)),_CL_ANON_DATO]);
  const t=s=>{let r=String(s==null?'':s);if(!r)return r;R.forEach(([re,v])=>{r=r.replace(re,(m,p)=>p+v);});return r;};
  const l=s=>{const k=al(s);if(ad.length>=6&&k&&(k.includes(ad)||(k.length>=6&&ad.startsWith(k))))return _CL_ANON_LUGAR;return t(s);};
  return {t:t,l:l};
}
function _clSame(k,a,b){return k==='phone'?_clTel(a)===_clTel(b):(k==='name'||k==='address'||k==='nationality')?_clName(a)===_clName(b):_clKey(a)===_clKey(b);}
// Orden: ficha elegida (d.id) → ficha que ya tiene este alquiler (si no es claramente otra persona) → DNI → teléfono →
// nombre (solo si hay UNA ficha con ese nombre y no tiene otro DNI ni otro teléfono). Sin coincidencia: null.
function _clFind(d,bId){
  d=d||{};
  if(d.id){const c=CL.find(x=>x.id===d.id);if(c)return c;}
  const k=_clKey(d.dni),t=_clTel(d.phone),n=_clName(d.name);
  const otroDni=x=>!!(k&&_clKey(x.dni)&&_clKey(x.dni)!==k);
  if(bId){
    const c=CL.find(x=>Array.isArray(x.bookingIds)&&x.bookingIds.includes(bId));
    if(c&&!otroDni(c)&&!(n&&_clName(c.name)&&_clName(c.name)!==n&&!(k&&_clKey(c.dni)===k)&&!(t&&_clTel(c.phone)===t)))return c;
  }
  if(k){const c=CL.find(x=>_clKey(x.dni)===k);if(c)return c;}
  if(t.length>=6){const c=CL.find(x=>_clTel(x.phone)===t&&!otroDni(x));if(c)return c;}
  if(n){
    const cs=CL.filter(x=>_clName(x.name)===n);
    if(cs.length===1&&!(k&&_clKey(cs[0].dni))&&!(t&&_clTel(cs[0].phone)&&_clTel(cs[0].phone)!==t))return cs[0];
  }
  return null;
}
const _CL_F=[['name','Nombre'],['dni','DNI/NIE'],['phone','Teléfono'],['email','Email'],['address','Domicilio'],['birthdate','Nacimiento'],['nationality','Nacionalidad'],['license','Nº permiso'],['licenseExp','Caducidad permiso']];
// Crea la ficha si no existe (con nombre o DNI) o la completa: huecos sin preguntar; datos distintos, UNA pregunta con la lista
// de cambios (si dice que no, la ficha no se toca). Nunca borra con vacío. opt.bId: enlaza ese alquiler solo a esta ficha.
async function _clUpsert(d,opt){
  d=d||{};opt=opt||{};
  const nv=k=>{const s=String(d[k]==null?'':d[k]).trim();return (k==='dni'||k==='license')?s.toUpperCase():s;};
  if(!d.id&&!nv('name')&&!nv('dni')&&!nv('phone'))return null; // sin cliente escrito: nada que buscar ni enlazar
  if(!d.id&&!nv('dni')&&!nv('phone')&&_clIsAnonName(nv('name')))return null;
  let cl=_clFind({id:d.id,name:nv('name'),dni:nv('dni'),phone:nv('phone')},opt.bId);
  if(!cl){
    if(!nv('name')&&!nv('dni'))return null;
    cl={id:uid(),name:'',dni:'',phone:'',email:'',notes:'',rating:0,bookingIds:[]};CL.push(cl);
  }
  const dif=[];
  (opt.linkOnly?[]:_CL_F).forEach(([k,lbl])=>{
    const n=nv(k);if(!n)return;
    const o=String(cl[k]==null?'':cl[k]).trim();
    if(!o)cl[k]=n;else if(!_clSame(k,o,n))dif.push([k,lbl,o,n]);
  });
  if(dif.length){
    const f=(k,s)=>(k==='birthdate'||k==='licenseExp')?String(s).slice(0,10).split('-').reverse().join('/'):s;
    if(await uiConfirm('Actualizar la ficha de '+(cl.name||'este cliente')+':\n\n'+dif.map(x=>x[1]+': '+f(x[0],x[2])+' → '+f(x[0],x[3])).join('\n')+'\n\nAceptar: guardar estos cambios en la ficha.\nCancelar: la ficha no cambia (el alquiler y el documento usan lo escrito).'))
      dif.forEach(x=>{cl[x[0]]=x[3];});
  }
  if(opt.bId){
    CL.forEach(c=>{if(c!==cl&&Array.isArray(c.bookingIds)&&c.bookingIds.includes(opt.bId))c.bookingIds=c.bookingIds.filter(x=>x!==opt.bId);});
    if(!Array.isArray(cl.bookingIds))cl.bookingIds=[];
    if(!cl.bookingIds.includes(opt.bId))cl.bookingIds.push(opt.bId);
  }
  return cl;
}
// Cambio de DNI: nunca dos fichas con el mismo DNI. {ok:true,other:null} sin conflicto; {ok:true,other:ficha} aceptó usar la otra
// (enlazada con linkOnly si hay opt.bId); {ok:false} canceló, a la ficha destino le falta el nacimiento o es menor de 26 y no se confirmó (opt.startDate): no se escribe nada.
function _clOtherByDni(dni,exceptId){
  const k=_clKey(dni);if(!k)return null;
  return CL.find(x=>x.id!==exceptId&&_clKey(x.dni)===k)||null;
}
async function _clDniChange(curId,nuevoDni,opt){
  opt=opt||{};
  const other=_clOtherByDni(nuevoDni,curId);
  if(!other)return {ok:true,other:null};
  const msg='Ese DNI ya es de la ficha «'+(other.name||'sin nombre')+'». Aceptar: usar esa ficha'+(opt.bId?' y enlazar este alquiler a ella (no se cambiarán su nombre ni su teléfono)':' (no se guardará ese DNI en esta ficha)')+'. Cancelar: corrige el DNI.';
  if(!await uiConfirm(msg))return {ok:false};
  if(opt.startDate){
    const e=_clAge(other.birthdate,opt.startDate);
    if(e==null&&opt.requireBirth!==false){uiAlert('La ficha elegida no tiene fecha de nacimiento: es obligatoria para comprobar la edad mínima (26 años). Complétala en la ficha del cliente.');return {ok:false};}
    if(!await _clAgeAsk(other.birthdate,opt.startDate,'La ficha elegida («'+(other.name||'sin nombre')+'»)'))return {ok:false}; // #193: menor de 26 = aviso con confirmación
  }
  if(opt.bId)await _clUpsert({id:other.id},{bId:opt.bId,linkOnly:true});
  return {ok:true,other};
}
// Avisos (no bloquean): 26 años cumplidos el día de inicio; carnet en vigor hasta la devolución
// Sin fecha de nacimiento: texto de error (bloquea el alta). Menor de 26: texto informativo («Antes de entregar»); al guardar se pregunta con _clAgeAsk (#193). '' si tiene 26 cumplidos
function _clAgeGate(nac,sd,extra){const e=_clAge(nac,sd);if(e==null)return extra?'Conductor adicional: falta la fecha de nacimiento (obligatoria para comprobar la edad mínima).':'Falta la fecha de nacimiento del cliente: es obligatoria para comprobar la edad mínima (26 años).';if(e<26)return (extra?'Conductor adicional: menor':'Menor')+' de 26 en la fecha de inicio ('+e+' años): excepción a la edad mínima';return '';}
// #193 (Rafael, 04/12/2026): menor de 26 (titular o conductor adicional) = aviso con confirmación, no bloqueo. true = seguir (26 o más, sin fecha válida o confirmado).
// Lo confirmado vale solo en memoria hasta que se abre otro formulario (_clAgeOkReset): no se pregunta dos veces en el mismo flujo y no se guarda nada.
const _clAgeOk=new Set();
function _clAgeOkReset(){_clAgeOk.clear();}
async function _clAgeAsk(nac,sd,quien,acc){
  const e=_clAge(nac,sd);if(e==null||e>=26)return true;
  const k=String(nac).slice(0,10)+'|'+String(sd).slice(0,10);if(_clAgeOk.has(k))return true;
  if(!await uiConfirm((quien||'El conductor')+' tiene '+e+' años en la fecha de inicio (menos de 26).\n\n¿Continuar igualmente?\n\n'+(acc||'Aceptar: continuar. Cancelar: volver.')))return false;
  _clAgeOk.add(k);return true;
}
function _clAge(nac,dia){const a=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(nac||'')),b=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(dia||''));if(!a||!b)return null;let e=+b[1]-+a[1];if(b[2]+b[3]<a[2]+a[3])e--;return e;}
function _clWarn(d,sd,ed){
  const w=[];const e=_clAge(d.birthdate,sd);
  if(e!=null&&e<26)w.push('Menor de 26 en la fecha de inicio ('+e+' años): necesitas confirmar para alquilar');
  const c=String(d.licenseExp||'').slice(0,10);
  if(/^\d{4}-\d{2}-\d{2}$/.test(c)&&ed&&c<String(ed).slice(0,10))w.push('El carnet caduca antes de la devolución');
  return w;
}
const _CL_NEED=[['dni','DNI/NIE'],['phone','teléfono'],['address','domicilio'],['birthdate','nacimiento'],['license','carnet'],['licenseExp','caducidad del carnet']];
function _clStatusHtml(d,sd,ed,warnOnly){
  const row=(c,i,t)=>'<div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;line-height:1.4;margin-top:4px;color:'+c+'">'+ico(i)+'<span>'+esc(t)+'</span></div>';
  let h='';
  if(!warnOnly){const miss=_CL_NEED.filter(x=>!String(d[x[0]]||'').trim()).map(x=>x[1]);h+=miss.length?row('var(--color-warn)','id-card','Faltan: '+miss.join(', ')):row('var(--color-ok)','id-card','Ficha completa');}
  _clWarn(d,sd,ed).forEach(t=>{h+=row(/^Menor de 26/.test(t)?'var(--color-warn)':'var(--red)','alert',(warnOnly||'')+(warnOnly?t.replace(/^Menor/,'menor'):t));}); // #193: menor de 26 en ámbar (avisa, no bloquea)
  return h;
}
// Formularios con buscador de clientes: campo de cada dato (f), copias ocultas (mirror) y línea de estado (st)
const _CL_FORMS={
  rClientPicker:{f:{name:'rClientPicker',phone:'rCPvis',dni:'rCDNIvis',email:'rClEmail',address:'rClAddr',birthdate:'rClBirth',nationality:'rClNat',license:'rClLic',licenseExp:'rClLicExp'},mirror:{name:'rCN',phone:'rCP',dni:'rCDNI'},st:'rClStatus'},
  ctClPick:{f:{name:'ctClNombre',dni:'ctClNif',phone:'ctClTel',address:'ctClDir',birthdate:'ctClNac',nationality:'ctClNacionalidad',license:'ctClLic',licenseExp:'ctClLicExp'},st:'ctClStatus',clear:true},
  ctEx2Pick:{f:{name:'ctEx2Nombre',dni:'ctEx2Nif',license:'ctEx2Lic',licenseExp:'ctEx2LicExp',birthdate:'ctEx2Birth'},st:'ctEx2Status',clear:true,warnOnly:'Conductor adicional: '},
  qClient:{f:{name:'qClient'}}
};
function _clFormVals(form){const m=_CL_FORMS[form]||{f:{}};const o={};Object.keys(m.f).forEach(k=>{o[k]=(document.getElementById(m.f[k])?.value||'').trim();});return o;}
function _clStatusUpd(form){
  const m=_CL_FORMS[form];const el=m&&m.st&&document.getElementById(m.st);if(!el)return;
  const d=_clFormVals(form);
  const sd=(el.dataset&&el.dataset.sd)||document.getElementById('rSD')?.value||'',ed=(el.dataset&&el.dataset.ed)||document.getElementById('rED')?.value||'';
  el.innerHTML=(d.name||d.dni||d.phone)?_clStatusHtml(d,sd,ed,m.warnOnly):'';
}
// Rellena el formulario con la ficha elegida; nuevo=true: solo el nombre escrito (y vacía lo que venía de otra ficha)
function _clFill(form,cl,nuevo){
  const m=_CL_FORMS[form];if(!m)return;
  const inp=document.getElementById(form);
  const vaciar=!!(m.clear||(inp&&inp.dataset&&inp.dataset.filled==='1'));
  Object.keys(m.f).forEach(k=>{
    if(nuevo&&k!=='name'&&!vaciar)return;
    const v=(k==='birthdate'||k==='licenseExp')?safeDate(cl[k]||''):String(cl[k]||'');
    [m.f[k],(m.mirror||{})[k]].forEach(id=>{const e=id&&document.getElementById(id);if(e)e.value=v;});
  });
  if(inp&&inp.dataset)inp.dataset.filled=nuevo?'':'1';
  if(form==='ctClPick'){
    const c=document.getElementById('ctClCard');if(c)c.innerHTML=_ctClCardHtml(nuevo?null:cl);
    const bx=document.getElementById('ctClPickBox');if(bx)bx.style.display='none';
  }
  _clStatusUpd(form);
}
function _clMoreToggle(pre){const e=document.getElementById(pre+'More');if(e)e.style.display=e.style.display==='none'?'':'none';}
// Bloque plegable «Más datos (para el contrato)»: se guarda en la ficha, nunca en el alquiler
function _clMoreHtml(cl,pre,sinEmail){
  pre=pre||'rCl';const v=k=>esc(cl&&cl[k]?cl[k]:'');
  return '<button type="button" class="btn-sec tap44" style="width:100%;min-height:44px;margin-bottom:10px" onclick="_clMoreToggle(\''+pre+'\')">'+ico('id-card')+' Más datos (para el contrato)</button>'
    +'<div id="'+pre+'More" style="display:none">'
    +'<div class="fg"><label class="lbl">DOMICILIO</label><input id="'+pre+'Addr" value="'+v('address')+'" autocomplete="off" data-adr="dom"/></div>'
    +'<div class="r2"><div class="fg"><label class="lbl">FECHA DE NACIMIENTO</label><input id="'+pre+'Birth" type="date" value="'+esc(safeDate(cl&&cl.birthdate||''))+'"/></div>'
    +'<div class="fg"><label class="lbl">NACIONALIDAD</label><input id="'+pre+'Nat" value="'+v('nationality')+'" autocomplete="off"/></div></div>'
    +(sinEmail?'':'<div class="fg"><label class="lbl">EMAIL</label><input id="'+pre+'Email" type="email" inputmode="email" value="'+v('email')+'"/></div>')
    +'<div class="r2"><div class="fg"><label class="lbl">Nº PERMISO</label><input id="'+pre+'Lic" value="'+v('license')+'" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>'
    +'<div class="fg"><label class="lbl">CADUCIDAD PERMISO</label><input id="'+pre+'LicExp" type="date" value="'+esc(safeDate(cl&&cl.licenseExp||''))+'"/></div></div>'
    +'</div>';
}
function _ctClCardHtml(cl){
  if(!cl)return ico('user')+' Sin ficha: se creará al generar el contrato';
  const n=_clNBk(cl);
  return ico('user')+' Ficha: <b>'+esc(cl.name||'Sin nombre')+'</b>'+(n?' · '+n+' alquiler'+(n!==1?'es':''):'');
}
function _ctClPickToggle(){
  const bx=document.getElementById('ctClPickBox');if(!bx)return;
  const open=bx.style.display==='none';bx.style.display=open?'':'none';
  if(open){const i=document.getElementById('ctClPick');if(i){i.value='';i.focus();_clPickerFilter('ctClPick');}}
}
// ── fin ficha única de cliente ──
// Datos personales ocultos (15/12/2026): en fichas y listas se ven con máscara; el ojo de la ficha los muestra hasta salir de ella o de la app.
// Solo cambia lo que se VE: Llamar/WhatsApp, PDF, mensajes, búsquedas, formularios, Excel y la copia usan el dato real. No se guarda nada.
function _sxM(k,v){
  const s=String(v==null?'':v).trim();if(!s)return '';
  if(k==='dni'){const t=s.replace(/[\s.\-]/g,'').toUpperCase();if(t.length<6)return '•'.repeat(Math.max(1,t.length-1))+t.slice(-1);return (/^[A-Z]/.test(t)?t[0]:'•')+'•'.repeat(t.length-5)+t.slice(-4);}
  if(k==='tel'){const raw=s.replace(/[^\d+]/g,'');let t=s.replace(/\D/g,'').replace(/^00/,'');let pre='';if(t.length===11&&t.startsWith('34')){pre='+34 ';t=t.slice(2);}else if(/^(\+|00)/.test(raw))pre='+•• ';if(t.length<4)return '•••';const l=t.slice(-4);return pre+'••• •• '+l.slice(0,2)+' '+l.slice(2);}
  if(k==='email'){const i=s.indexOf('@');return s[0]+'•••'+(i>0?s.slice(i):'');}
  if(k==='dir'){const p=s.split(',').map(x=>x.trim()).filter(Boolean);const w=(p[0]||'').split(/\s+/)[0];const tipo=/^(C\/|C\.|Calle|Avda\.?|Av\.?|Avenida|Pza\.?|Plaza|Pº|Paseo|Ctra\.?|Camino|Ronda|Urb\.?)$/i.test(w)?w+' ':'';const _cp=p.slice(1).find(x=>/\b\d{5}\b/.test(x)),city=_cp?_cp.replace(/\b\d{5}\b/g,'').trim():p.length>1?p[p.length-1].replace(/\b\d{5}\b/g,'').trim():''; /* formato único: el municipio va con el CP */return tipo+'•••'+(city?', '+city:'');}
  if(k==='iban'){const t=s.replace(/\s/g,'').toUpperCase();return t.length<8?'••••':t.slice(0,2)+'•• •••• … '+t.slice(-4);}
  if(k==='fecha'){ // en vez de la fecha se ve la edad («36 años»); si la fecha no vale, «••/••/••••»
    const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if(m){const d=+m[1],mo=+m[2],y=+m[3],n=new Date(),dt=new Date(y,mo-1,d);
      if(dt.getFullYear()===y&&dt.getMonth()===mo-1&&dt.getDate()===d&&dt<=n){let a=n.getFullYear()-y;if(n.getMonth()+1<mo||(n.getMonth()+1===mo&&n.getDate()<d))a--;return a+(a===1?' año':' años');}}
    return '••/••/••••';
  }
  return '•••';
}
let _sxN=0;const _sxR=new Map(); // id del hueco → [tipo, dato real] (solo en memoria; los 200 últimos)
function _sx(k,v){const s=String(v==null?'':v).trim();if(!s)return '';const id='sx'+(++_sxN);_sxR.set(id,[k,s]);if(_sxR.size>200){for(const x of _sxR.keys()){if(+x.slice(2)>_sxN-200)break;_sxR.delete(x);}}return '<span class="sx" data-sx="'+id+'">'+esc(_sxM(k,s))+'</span>';}
function _sxEye(has){return has?'<button type="button" class="sx-eye" onclick="event.stopPropagation();_sxToggle(this)" aria-pressed="false" aria-label="Mostrar datos personales">'+ico('eye-off')+'</button>':'';}
function _sxSet(box,on){
  box.querySelectorAll('[data-sx]').forEach(e=>{const r=_sxR.get(e.dataset.sx);if(r)e.textContent=on?r[1]:_sxM(r[0],r[1]);});
  box.querySelectorAll('.sx-eye').forEach(b=>{b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',on?'Ocultar datos personales':'Mostrar datos personales');b.innerHTML=ico(on?'eye':'eye-off');});
}
function _sxToggle(btn){const box=btn.closest('#SC')||document.getElementById('PC');if(box)_sxSet(box,btn.getAttribute('aria-pressed')!=='true');}
function _sxHideAll(){['SC','PC'].forEach(i=>{const b=document.getElementById(i);if(b&&b.querySelector('.sx-eye[aria-pressed="true"]'))_sxSet(b,false);});}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')_sxHideAll();}); // al salir de la app, se vuelven a ocultar
function renderClientsBody(){
  const res=document.getElementById('clients-results');if(!res)return;
  // Modo de vista: el activo con aria-pressed (antes colores en línea); mismos modos y onclick
  ['extended','compact','grid'].forEach(m=>{
    const el=document.getElementById('ctog-'+m);
    if(el)el.setAttribute('aria-pressed',String(m===_clientsMode));
  });
  _clientsMergeBookings();
  const q=_searchClients.toLowerCase();
  const filtered=CL.filter(c=>!q||c.name.toLowerCase().includes(q)||(c.dni||'').toLowerCase().includes(q)||(c.phone||'').includes(q));
  const _act=_clActiveBkIds(),_nb=new Map(filtered.map(c=>[c,_clNBk(c,_act)]));filtered.sort((a,b)=>_nb.get(b)-_nb.get(a)); // «Por alquileres»: sin cancelados
  if(!filtered.length){res.innerHTML=`<div class="d-empty cl-e">${ico(CL.length?'search':'user')}<h3>${CL.length?'Sin resultados':'Sin clientes aún'}</h3><p>${CL.length?'Prueba con otro nombre, DNI o teléfono':'Los clientes se crean automáticamente al añadir alquileres con DNI o nombre'}</p></div>`;return;}
  const open=(cl)=>`_clientDetail='${escJs(cl.id)}';renderClientDetail(document.getElementById('PC'))`;
  const stars=(cl)=>(cl.rating?'<span class="cl-rt">'+ico('star',null,'ico-fill')+' '+esc(cl.rating)+'</span>':'');
  let h=`<div class="d-sh cl-sh"><span class="q">Por alquileres</span><span class="q">${String(filtered.length).padStart(2,'0')}</span></div>`;
  if(_clientsMode==='grid'){
    // Cuadrícula: tarjetas compactas con ficha técnica de 2 datos
    h+=`<div class="cl-g">`;
    filtered.forEach(cl=>{
      const bks=_clientsGetBks(cl);const total=bks.reduce((s,b)=>s+(b.cancelled||b.cancellation?_bookingRealTotal(b):Number(b.amount)||0),0);const nBk=bks.filter(b=>!b.cancelled&&!b.cancellation).length; // cancelado: no cuenta como alquiler; suma su penalización neta (_bookingRealTotal), como el informe PDF
      h+=`<button type="button" class="as-btn d-card s cl-gc" onclick="${open(cl)}">
        <div><div class="cl-gn">${esc(cl.name||'Sin nombre')}</div><div class="d-meta cl-gm">${esc(cl.dni?_sxM('dni',cl.dni):cl.phone?_sxM('tel',cl.phone):'Sin datos')}</div></div>
        <div class="spec cl-gs"><div>Total<b class="cl-in">${fmt(total)}</b></div><div>Alq.<b>${nBk}</b></div></div>
        <div class="cl-gr">${ico('star',null,'ico-fill').repeat(cl.rating||0)+ico('star').repeat(5-(cl.rating||0))}</div>
      </button>`;
    });
    h+=`</div>`;
  } else {
    // Lista técnica (como el FAQ de la web): «01» · nombre / DNI y teléfono / último alquiler · total y nº de alquileres
    h+=`<div class="d-list cl-l">`;
    filtered.forEach((cl,i)=>{
      const bks=_clientsGetBks(cl);const total=bks.reduce((s,b)=>s+(b.cancelled||b.cancellation?_bookingRealTotal(b):Number(b.amount)||0),0);const nBk=bks.filter(b=>!b.cancelled&&!b.cancellation).length; // cancelado: no cuenta como alquiler; suma su penalización neta (_bookingRealTotal), como el informe PDF
      const ids=[_sxM('dni',cl.dni),_sxM('tel',cl.phone)].filter(Boolean).map(x=>esc(x)).join(' · ');const ult=bks.find(b=>!b.cancelled&&!b.cancellation); // «Último»: el último no cancelado
      h+=`<button type="button" class="as-btn d-row cl-r${_clientsMode==='compact'?' cl-rc':''}" onclick="${open(cl)}">
        <span class="q">${String(i+1).padStart(2,'0')}</span>
        <div class="al-b"><div class="t ell">${esc(cl.name||'Sin nombre')}</div><div class="s ell">${ids||'Sin datos'}${_clientsMode==='compact'?'':' '+stars(cl)}</div>${_clientsMode!=='compact'&&ult?`<div class="s ell">Último ${esc(fmtDMY(ult.startDate))} · ${esc(ult.vname)}</div>`:''}${_clientsMode!=='compact'&&cl.notes?`<div class="cl-nt">${esc(cl.notes)}</div>`:''}</div>
        <div class="r"><b class="cl-in">${fmt(total)}</b><span class="mono2">${nBk} ${_clientsMode==='compact'?'alq.':'alquiler'+(nBk!==1?'es':'')}</span></div>
      </button>`;
    });
    h+=`</div>`;
  }
  res.innerHTML=h;
}
function renderClients(el){
  if(!document.getElementById('clients-results')){
    el.innerHTML=`<div class="anim">
    <div class="cl-bar">
      <label class="cl-se">${ico('search')}<input type="text" id="searchClientsInput" placeholder="Buscar nombre, DNI…"
          oninput="_searchClients=this.value;renderClientsBody()"/></label>
      <div class="d-seg cl-mode" role="group" aria-label="Vista">
        <button type="button" class="tap44" id="ctog-extended" onclick="_clientsMode='extended';renderClientsBody()" aria-pressed="true" aria-label="Lista">${ico('menu')}</button>
        <button type="button" class="tap44" id="ctog-compact" onclick="_clientsMode='compact';renderClientsBody()" aria-pressed="false" aria-label="Compacta">≡</button>
        <button type="button" class="tap44" id="ctog-grid" onclick="_clientsMode='grid';renderClientsBody()" aria-pressed="false" aria-label="Cuadrícula">⊞</button>
      </div>
    </div>
    <div id="clients-results"></div></div>`;
    document.getElementById('searchClientsInput').value=_searchClients;
  }
  renderClientsBody();
}

function renderClientDetail(el){
  const cl=CL.find(c=>c.id===_clientDetail);if(!cl){renderClients(el);return;}
  const ids=new Set(cl.bookingIds||[]);
  const bks=[];
  V.forEach(v=>(v.bookings||[]).forEach(b=>{if(ids.has(b.id))bks.push({...b,vname:v.name,vcolor:v.color,vid:v.id});}));
  bks.sort((a,b)=>b.startDate.localeCompare(a.startDate));
  const total=bks.reduce((s,b)=>s+(b.cancelled||b.cancellation?_bookingRealTotal(b):Number(b.amount)||0),0);const nBk=bks.filter(b=>!b.cancelled&&!b.cancellation).length; // cancelado: no cuenta como alquiler; suma su penalización neta (_bookingRealTotal), como el informe PDF
  const avgAmount=nBk?Math.round(total/nBk):0;
  const _tS=fmt(total).split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';
  const _sp=(l,v,w,k)=>v?`<div${w?' class="w2"':''}>${l}<b>${k?_sx(k,v):esc(v)}</b></div>`:'';

  // Ficha del cliente: tarjeta con rótulo, nombre, ficha técnica de sus datos, valoración y total facturado en Doto tras línea discontinua
  const _dD=_clDeuda(cl),_ddH=_clDeudaHtml(cl,_dD); // estado de cuenta (18/12/2026): con deuda, «Debe X €» arriba del todo; al día, debajo de la ficha
  let h=`<div class="anim cl-det">
  <button type="button" class="as-btn back" onclick="_clientDetail=null;renderClients(document.getElementById('PC'))"><span style="font-size:18px">${ico('arrow-left')}</span>Volver a clientes</button>
  ${_dD.rows.length?_ddH:''}
  <div class="d-card xl cl-c">
    <div class="d-ch"><span class="q ac">Cliente</span><span class="sx-r">${_sxEye(cl.dni||cl.phone||cl.email||cl.address||cl.birthdate)}<button class="btn-sec cl-ed" onclick="openEditClient('${escJs(cl.id)}')">${ico('edit')} Editar</button></span></div>
    <div class="d-ct al-ct">${esc(cl.name||'Sin nombre')}</div>
    <div class="spec cl-sp">
      ${_sp('DNI / NIE',cl.dni,0,'dni')}${_sp('Teléfono',cl.phone,0,'tel')}${_sp('Email',cl.email,1,'email')}${_sp('Domicilio',cl.address,1,'dir')}
      ${_sp('Nacimiento',cl.birthdate?fmtDMY(cl.birthdate):'',0,'fecha')}${_sp('Carnet caduca',cl.licenseExp?fmtDMY(cl.licenseExp):'')}
      ${!cl.dni&&!cl.phone&&!cl.email?'<div class="w2">Datos<b>Sin datos de contacto</b></div>':''}
    </div>
    ${_waBtns(cl.phone,'c',cl.id)}
    <div class="wa-two cl-nw"><button type="button" class="btn-pri" onclick="openNewRentalPicker('${escJs(cl.id)}')">${ico('key')} Nuevo alquiler</button><button type="button" class="btn-sec" onclick="openNewQuote();_clPickerSelect('qClient','${escJs(cl.id)}')">${ico('quote')} Presupuesto</button></div>
    <div class="cl-rate"><span class="q">Valoración</span><div class="cl-stars">${[1,2,3,4,5].map(i=>`<button type="button" class="as-btn as-btn-in tap44" onclick="setClientRating('${escJs(cl.id)}',${i})">${i<=(cl.rating||0)?ico('star',null,'ico-fill'):ico('star')}</button>`).join('')}</div></div>
    ${cl.notes?`<p class="d-note">${esc(cl.notes)}</p>`:''}
    <div class="d-tot"><span class="q">Total facturado</span><div class="d-n n2">${esc(_tE)}<small>${esc(_tD)}</small></div><p>${nBk} alquiler${nBk!==1?'es':''} · IVA incluido</p></div>
  </div>
  ${_dD.rows.length?'':_ddH}
  <div class="d-kpi cl-k"><div><b>${nBk}</b><span>Alquileres</span></div><div><b>${fmt(avgAmount)}</b><span>Ticket medio</span></div><div><b>${cl.rating||0}/5</b><span>Valoración</span></div></div>
  <div class="d-sh al-sh"><h2>Historial</h2><span class="q">${String(nBk).padStart(2,'0')}</span></div>`;

  if(!bks.length){h+=`<div class="d-empty cl-e">${ico('calendar')}<h3>Sin alquileres</h3><p>Aparecerán aquí al asignarle un alquiler</p></div>`;}
  else{
    h+='<div class="d-list">';
    bks.forEach(b=>{
      const p=PLATS[b.platform];
      const pc={amovens:'var(--plat-amovens)',getaround:'var(--plat-getaround)',sinapp:'var(--plat-sinapp)'}[_platK(b.platform)]||'var(--plat-otra)';
      h+=`<button type="button" class="as-btn d-row cl-h" onclick="openV('${escJs(b.vid)}')">
        <i class="dh-dot"${b.vcolor?' style="background:'+safeColor(b.vcolor)+'"':''}></i>
        <div class="al-b"><div class="t ell">${esc(b.vname)}</div><div class="s">${esc(fmtDMY(b.startDate))} → ${esc(fmtDMY(b.endDate))}${b.cancelled||b.cancellation?' · Cancelado':''}</div>${b.notes?`<div class="s ell">${esc(b.notes)}</div>`:''}</div>
        <div class="r"><b class="cl-in">${fmt((b.cancelled||b.cancellation?_bookingRealTotal(b):Number(b.amount)||0))}</b><span class="chip cl-pl" style="--pc:${pc}">${esc(p?p.label:b.platform)}</span></div>
      </button>`;
    });
    h+='</div>';
  }

  h+=`<div class="al-dz"><button onclick="deleteClient('${escJs(cl.id)}')" class="btn-txt err">${ico('trash')} Eliminar cliente</button></div>
  </div>`;
  el.innerHTML=h;
}

function setClientRating(id,rating){
  const cl=CL.find(c=>c.id===id);if(!cl)return;
  cl.rating=cl.rating===rating?0:rating;
  save();renderClientDetail(document.getElementById('PC'));
}

function openAddClient(){
  openSheet(`<div class="stitle">Nuevo cliente</div><div class="ssub">Datos de contacto; el resto, en «Más datos» o al hacer el contrato</div>
    <div class="d-f"><label class="q" for="clN">Nombre</label><input id="clN" placeholder="Nombre completo" autocomplete="off"/><span class="d-hint">Obligatorio</span></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="clDni">DNI / NIE</label><input id="clDni" class="d-in m" placeholder="12345678A" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="clPhone">Teléfono</label><input id="clPhone" type="tel" placeholder="600 000 000" inputmode="tel"/></div>
    </div>
    <div class="d-f"><label class="q" for="clEmail">Email</label><input id="clEmail" type="email" placeholder="email@ejemplo.com" inputmode="email"/></div>
    ${_clMoreHtml(null,'ncl',true)}
    <div class="d-f"><label class="q" for="clNotes">Notas</label><input id="clNotes" placeholder="Opcional" autocomplete="off"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitAddClient()">${ico('user')} Crear cliente</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

function submitAddClient(){
  const name=(document.getElementById('clN')?.value||'').trim();
  if(!name){uiAlert('El nombre es obligatorio');return;}
  const _g=id=>(document.getElementById(id)?.value||'').trim();
  {const _o=_clOtherByDni(_g('clDni'),'');if(_o){uiAlert('Ese DNI ya es de la ficha «'+(_o.name||'sin nombre')+'». Corrige el DNI.');return;}}
  CL.push({id:uid(),name,dni:_g('clDni').toUpperCase(),phone:_g('clPhone'),email:_g('clEmail'),notes:_g('clNotes'),rating:0,bookingIds:[],address:_g('nclAddr'),birthdate:_g('nclBirth'),nationality:_g('nclNat'),license:_g('nclLic').toUpperCase(),licenseExp:_g('nclLicExp')});
  save();closeSheet();renderClientsBody();
}

function openEditClient(id){
  const cl=CL.find(c=>c.id===id);if(!cl)return;
  openSheet(`<div class="stitle">Editar cliente</div><div class="ssub">${esc(cl.name||'Sin nombre')}</div>
    <div class="al-h al-h0"><h3>Datos personales</h3></div>
    <div class="d-f"><label class="q" for="eclN">Nombre completo</label><input id="eclN" value="${esc(cl.name)}" autocomplete="off"/></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="eclDni">DNI / NIE</label><input id="eclDni" class="d-in m" value="${esc(cl.dni||'')}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="eclNationality">Nacionalidad</label><input id="eclNationality" value="${esc(cl.nationality||'')}" autocomplete="off"/></div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="eclPhone">Teléfono</label><input id="eclPhone" type="tel" value="${esc(cl.phone||'')}" inputmode="tel"/></div>
      <div class="d-f"><label class="q" for="eclEmail">Email</label><input id="eclEmail" type="email" value="${esc(cl.email||'')}" inputmode="email"/></div>
    </div>
    <div class="d-f"><label class="q" for="eclAddress">Domicilio</label><input id="eclAddress" value="${esc(cl.address||'')}" autocomplete="off" data-adr="dom"/></div>
    <div class="d-f"><label class="q" for="eclBirthdate">Nacimiento</label><input id="eclBirthdate" type="date" value="${esc(safeDate(cl.birthdate||''))}"/><span class="d-hint">Edad mínima para alquilar: 26 años cumplidos</span></div>
    <div class="al-h"><h3>Permiso de conducir</h3></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="eclLicense">Nº permiso</label><input id="eclLicense" class="d-in m" value="${esc(cl.license||'')}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="eclLicenseExp">Caducidad</label><input id="eclLicenseExp" type="date" value="${esc(safeDate(cl.licenseExp||''))}"/></div>
    </div>
    <div class="d-f al-mt"><label class="q" for="eclNotes">Notas</label><input id="eclNotes" value="${esc(cl.notes||'')}" autocomplete="off"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitEditClient('${escJs(id)}')">${ico('save')} Guardar</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

function submitEditClient(id){
  const cl=CL.find(c=>c.id===id);if(!cl)return;
  {const _dn=(document.getElementById('eclDni')?.value||'').trim();const _o=_clOtherByDni(_dn,id);if(_o){uiAlert('Ese DNI ya es de la ficha «'+(_o.name||'sin nombre')+'». Corrige el DNI.');return;}}
  cl.name=(document.getElementById('eclN')?.value||cl.name).trim();
  cl.dni=(document.getElementById('eclDni')?.value||'').trim();
  cl.nationality=(document.getElementById('eclNationality')?.value||'').trim();
  cl.phone=(document.getElementById('eclPhone')?.value||'').trim();
  cl.email=(document.getElementById('eclEmail')?.value||'').trim();
  cl.address=(document.getElementById('eclAddress')?.value||'').trim();
  cl.birthdate=(document.getElementById('eclBirthdate')?.value||'').trim();
  cl.license=(document.getElementById('eclLicense')?.value||'').trim();
  cl.licenseExp=(document.getElementById('eclLicenseExp')?.value||'').trim();
  cl.notes=(document.getElementById('eclNotes')?.value||'').trim();
  save();closeSheet();renderClientDetail(document.getElementById('PC'));
}

// Anonimiza la ficha cl en un estado {vehicles,quotes,bizFinances,clients} (la memoria o una copia local sin subir), sin quitar la ficha.
// Alquileres de los que es titular: nombre, teléfono y DNI fuera (como siempre) y sus datos quitados de las notas, los lugares de entrega
// y devolución, el motivo de la fianza y los movimientos del alquiler (descripción, referencia y notas). Si es el conductor adicional: sus
// datos de conductor (como siempre) y los mismos textos. Presupuestos suyos: nombre (como siempre) y notas. Devuelve los ids de los alquileres tocados.
function _clAnonData(d,cl){
  const id=cl.id,A=_clAnonFn(cl),CC=d.clients||[];
  const ids=new Set(cl.bookingIds||[]);
  const dni=_clKey(cl.dni),tel=_clTel(cl.phone),nom=_clName(cl.name);
  const otherIds=new Set();
  CC.forEach(c=>{if(c&&c.id!==id)(c.bookingIds||[]).forEach(x=>otherIds.add(x));});
  const esTitular=b=>ids.has(b.id)||!otherIds.has(b.id)&&((dni&&_clKey(b.clientDni)===dni)||(tel.length>=6&&_clTel(b.clientPhone)===tel&&(!dni||!_clKey(b.clientDni)||_clKey(b.clientDni)===dni))||(!dni&&!_clKey(b.clientDni)&&nom&&!_clIsAnonName(b.clientName)&&_clName(b.clientName)===nom));
  const esExtra=b=>(b.extraDriverId&&b.extraDriverId===id)||(dni&&_clKey(b.extraDriverDni)===dni);
  const anonT=(o,ks,f)=>ks.forEach(k=>{if(typeof o[k]==='string'&&o[k])o[k]=f(o[k]);});
  const anonE=e=>{if(e)anonT(e,['description','_bookingRef','notes'],A.t);};
  const anonFin=(list,bId)=>(list||[]).forEach(e=>{if(!e)return;const bid=e._bookingId||e.bookingId;if(bid&&bid!==bId)return;anonE(e);});
  const anonExtra=b=>{b.extraDriverName=_CL_ANON;b.extraDriverDni='';b.extraDriverLicense='';b.extraDriverLicenseExp='';b.extraDriverBirth='';b.extraDriverId='';};
  const anonB=b=>{anonT(b,['notes','fianzaRetainedReason'],A.t);anonT(b,['deliveryPlace','returnPlace'],A.l);};
  const titIds=new Set(),todos=new Set();
  (d.vehicles||[]).forEach(v=>((v&&v.bookings)||[]).forEach(b=>{
    if(!b)return;
    if(esTitular(b)){
      titIds.add(b.id);todos.add(b.id);
      b.clientName=_CL_ANON;b.clientPhone='';b.clientDni='';
      if(esExtra(b))anonExtra(b);
      anonB(b);anonFin(b.finance,b.id);anonFin(b.finances,b.id);
    }else if(esExtra(b)){todos.add(b.id);anonExtra(b);anonB(b);}
  }));
  (d.vehicles||[]).forEach(v=>((v&&v.finances)||[]).forEach(e=>{const bid=e&&(e._bookingId||e.bookingId);if(bid&&titIds.has(bid))anonE(e);}));
  (d.bizFinances||[]).forEach(e=>{const bid=e&&(e._bookingId||e.bookingId);if(bid&&titIds.has(bid))anonE(e);});
  (d.quotes||[]).forEach(q=>{
    if(!q)return;
    if(q.clientId===id||(!q.clientId&&nom&&_clName(q.clientName)===nom&&!CC.some(c=>c&&c.id!==id&&_clName(c.name)===nom))){q.clientName=_CL_ANON;q.clientId='';anonT(q,['notes'],A.t);}
  });
  return todos;
}
// Copias locales de cambios sin subir de esta cuenta (deiros_pend_v1_<uid> y _ant, también su historial archivado): se anonimizan igual y
// sin la ficha, conservando su fecha (la hoja «Hay cambios sin subir» las sigue ofreciendo). Es lo único que no se rehace al guardar.
function _clAnonPend(cl){
  if(!_uid)return;
  [_pendKey(_uid),_pendAnt(_uid)].forEach(k=>{try{
    const o=_pendParse(localStorage.getItem(k),_uid);if(!o)return;
    const p=o.payload;
    _clAnonData(p,cl);
    if(o.arch&&typeof o.arch==='object')Object.keys(o.arch).forEach(y=>{const a=o.arch[y];if(a&&typeof a==='object')_clAnonData({vehicles:a.vehicles,quotes:a.quotes,bizFinances:a.bizFinances,clients:p.clients},cl);});
    if(Array.isArray(p.clients))p.clients=p.clients.filter(c=>!(c&&c.id===cl.id));
    localStorage.setItem(k,JSON.stringify(o));
    if(_pendCur&&_pendCur.uid===_uid&&_pendCur.at===o.at)_pendCur=o; // la hoja recupera o descarga la copia ya anonimizada
  }catch(e){}});
}
// Actas de entrega y devolución de esos alquileres (users/{uid}/actas): lugar, nota y notas de las fotos, con las mismas reglas.
// Se reescribe el acta de siempre con _fxSaveActa (cola del móvil; sube sola). Manda la copia del móvil si tiene cambios sin subir;
// si no, la de la nube. Sin conexión (no se puede leer la nube) se avisa: esas actas conservan su lugar y su nota.
async function _clAnonActas(bids,A){
  if(!_uid||!bids.length)return;
  const ids=[],L={};let n=0,fail=false;
  bids.forEach(b=>['entrega','devolucion'].forEach(f=>ids.push(_fxAid(b,f))));
  for(const id of ids){try{if(await _fxGet('q',_uid+'|a:'+id)){const a=_fx.A[id]||await _fxGet('acta',_uid+'|'+id);if(a)L[id]=a;}}catch(e){}}
  const nube=ids.filter(id=>!L[id]);
  for(let i=0;i<nube.length;i+=30){
    try{const s=await _fxT(db.collection('users').doc(_uid).collection('actas').where(firebase.firestore.FieldPath.documentId(),'in',nube.slice(i,i+30)).get(),20000);s.docs.forEach(x=>{L[x.id]=x.data()||null;});}
    catch(e){_fxErr(e);fail=true;}
  }
  for(const id of Object.keys(L)){
    const a=L[id];if(!a||!a.bid||!a.fase)continue;
    let ch=0;
    const f1=(o,k,f)=>{if(o&&typeof o[k]==='string'&&o[k]){const r=f(o[k]);if(r!==o[k]){o[k]=r;ch++;}}};
    f1(a,'lugar',A.l);f1(a,'nota',A.t);
    if(!Array.isArray(a.fotos))a.fotos=[];
    a.fotos.forEach(f=>f1(f,'nota',A.t));
    if(ch){try{await _fxSaveActa(a);n++;}catch(e){fail=true;}}
  }
  if(n){_fxKick(true);_fxRepaint();}
  if(fail)_saveToast('No se han podido revisar todas las actas de entrega y devolución de ese cliente (sin conexión). Las que faltan conservan su lugar y su nota.','w');
}
async function deleteClient(id){
  const off=navigator.onLine===false;
  if(!await uiConfirm('¿Eliminar este cliente? Sus alquileres y cifras no se borrarán. Se anonimizarán sus datos personales (nombre, DNI, teléfono, email, domicilio y, si corresponde, el conductor adicional) en esos alquileres y presupuestos, también en las notas, los lugares de entrega y devolución y las actas de entrega y devolución, y la ficha no reaparecerá.'+(off?'\n\nSin conexión: las actas de entrega y devolución que no se puedan leer de la nube no se anonimizarán y conservarán su lugar y su nota.':'')))return;
  const cl=CL.find(c=>c.id===id);if(!cl)return;
  const bids=_clAnonData({vehicles:V,quotes:QT,bizFinances:BF,clients:CL},cl);
  CL=CL.filter(c=>c.id!==id);
  _clAnonPend(cl);
  save();renderClientsBody();
  _clAnonActas([...bids],_clAnonFn(cl)).catch(e=>console.warn('[clientes]',e));
}

// ═══════════════════════════════════════════════════════ CLIENT PICKER
// Lightweight inline autocomplete for client selection in booking forms
function _clPickerHtml(inputId, currentName, clId){
  return `<div style="position:relative">
    <input id="${esc(inputId)}" type="text" value="${esc(currentName||'')}" data-cl-id="${esc(clId||'')}"
      placeholder="Buscar o escribir nombre del cliente..."
      autocomplete="off"
      oninput="this.dataset.clId='';_clPickerFilter('${inputId}')"
      onfocus="_clPickerFilter('${inputId}')"
      onblur="setTimeout(()=>_clPickerClose('${inputId}'),200)"
      style="width:100%"/>
    <div id="${inputId}_list" style="display:none;position:absolute;z-index:9999;top:calc(100% + 2px);left:0;right:0;background:var(--bg2);border:1.5px solid var(--amber);border-radius:var(--rsm);max-height:180px;overflow-y:auto;box-shadow:0 8px 20px #00000070"></div>
  </div>`;
}
function _clPickerFilter(inputId){
  const inp=document.getElementById(inputId);
  const list=document.getElementById(inputId+'_list');
  if(!inp||!list)return;
  const q=(inp.value||'').toLowerCase();
  const _act=_clActiveBkIds(),_nb=new Map(CL.map(c=>[c,_clNBk(c,_act)]));const items=[...CL].sort((a,b)=>_nb.get(b)-_nb.get(a)); // más alquileres (sin cancelados) primero
  const filtered=q?items.filter(c=>c.name.toLowerCase().includes(q)||(c.dni||'').toLowerCase().includes(q)||(c.phone||'').includes(q)):items;
  if(!filtered.length&&!q){list.style.display='none';return;}
  let html='';
  filtered.slice(0,20).forEach(cl=>{
    html+=`<div onmousedown="event.preventDefault();_clPickerSelect('${escJs(inputId)}','${escJs(cl.id)}')"
      style="padding:10px 14px;cursor:pointer;border-bottom:1px solid var(--border)"
      onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background=''">
      <div style="font-size:14px;font-weight:600">${esc(cl.name||'Sin nombre')}</div>
      ${cl.dni||cl.phone?`<div style="font-size:12px;color:var(--text3);margin-top:2px">${esc([_sxM('dni',cl.dni),_sxM('tel',cl.phone)].filter(Boolean).join(' · '))}</div>`:''}
    </div>`;
  });
  // Option to use typed name as new client
  if(q&&!filtered.find(c=>c.name.toLowerCase()===q)){
    html+=`<div onmousedown="event.preventDefault();_clPickerNew('${inputId}')"
      style="padding:10px 14px;cursor:pointer;color:var(--amber);font-size:13px;font-weight:700"
      onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background=''">
      ＋ Usar "${esc(inp.value.trim())}" como nuevo cliente
    </div>`;
  }
  list.innerHTML=html;
  list.style.display='block';
}
function _clPickerSelect(inputId, clId){
  const cl=CL.find(c=>c.id===clId);if(!cl)return;
  const inp=document.getElementById(inputId);
  if(inp){inp.value=cl.name||'';inp.dataset.clId=cl.id;}
  _clFill(inputId,cl); // teléfono, DNI y «Más datos» visibles (y copias ocultas)
  _clPickerClose(inputId);
}
function _clPickerNew(inputId){
  const inp=document.getElementById(inputId);if(!inp)return;
  inp.dataset.clId='';
  _clFill(inputId,{name:inp.value.trim()},true);
  _clPickerClose(inputId);
}
function _clPickerClose(inputId){
  const list=document.getElementById(inputId+'_list');
  if(list)list.style.display='none';
}
function _clPickerClear(inputId){
  const inp=document.getElementById(inputId);
  if(inp){inp.value='';inp.dataset.clId='';}
  const nEl=document.getElementById('rCN');const pEl=document.getElementById('rCP');const dEl=document.getElementById('rCDNI');
  if(nEl)nEl.value='';if(pEl)pEl.value='';if(dEl)dEl.value='';
  _clPickerClose(inputId);
}


// #137 Cobro de un alquiler: una sola fuente, la cantidad recibida (b.abonoReserva), frente al total del cliente (_bookingClientTotal, el «Total» de la ficha;
// cancelado: su penalización neta, si es a favor). «Cobrado» = lo recibido cubre el alquiler; la fianza va aparte (no cuenta para «Cobrado» ni para «Por cobrar»).
// Antiguo marcado cobrado (o paid) sin cantidad: sigue cobrado. plat: Amovens/Getaround (cobra la plataforma; no entra en «Por cobrar»).
// st: cob (cobrado), par (parcial), pen (pendiente), nada (sin importe que cobrar). Solo lee: no cambia datos.
// Ampliación con la diferencia sin cobrar (fallo 04/12/2026): si al ampliar lo recibido ya incluía fianza, la nota de la ampliación lleva _AMP_SC
// (texto de la nota de siempre; sin campos nuevos) hasta que se vuelve a apuntar lo recibido (_bkSetRec). Mientras, la fianza incluida no paga esa diferencia.
const _AMP_SC=' · Diferencia sin cobrar';
function _bkAmpSC(b){return Math.round((Array.isArray(b&&b.finance)?b.finance:[]).filter(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci')&&String(f.notes||'').indexOf(_AMP_SC)>=0).reduce((s,f)=>s+(Number(f.amount)||0),0)*100)/100;}
// Lo recibido que cubre el alquiler: primero el alquiler y luego la fianza (#137), salvo las ampliaciones sin cobrar (ep); como fianza nunca más que la fianza (fz).
// Sin ampliaciones sin cobrar (ep = 0) es min(rec, alq), lo de siempre.
function _bkCub(rec,alq,ep,fz){return Math.max(0,Math.round(Math.min(rec,alq,Math.max(alq-ep,rec-fz))*100)/100);}
function _bkCobro(b){
  const canc=!!(b.cancelled||b.cancellation);
  const alq=Math.max(0,Math.round(((Number(_bookingClientTotal(b))||0)-_fzRetInc(b))*100)/100); // #195: «Fianza retenida» la paga la fianza: ni «Por cobrar» ni «Cobrado»
  const fz=canc?0:Math.max(0,Number(b.fianza)||0);
  const rec=Math.max(0,Number(b.abonoReserva)||0);
  const old=!!(b.cobrado||b.paid)&&!(rec>0);
  const ep=canc||old?0:_bkAmpSC(b); // ampliaciones con la diferencia sin cobrar
  const _fzx=!old&&fz>0&&_fianzaStatus(b)==='returned'?_fzCalc({rec:rec,alq0:Math.max(0,Math.round((alq-_fzRc(b))*100)/100),ep:ep,fz:fz,C:_fzRc(b),st:'returned'}):null; // A1: fianza devuelta: la que estaba en lo recibido ya no paga km ni combustible
  const cub=old?alq:_fzx?Math.min(alq,_fzx.cub):_bkCub(rec,alq,ep,fz); // lo recibido que cubre el alquiler
  const falta=old?0:Math.max(0,Math.round((alq-cub)*100)/100);
  const pk=_platK(b.platform),plat=(pk==='amovens'||pk==='getaround')?PLATS[pk].label:'';
  const st=(old||(rec>0&&falta===0))?'cob':rec>0?'par':alq>0?'pen':'nada';
  return {canc:canc,alq:alq,fz:fz,rec:rec,old:old,falta:falta,plat:plat,st:st,ep:ep,cub:cub,fzIn:_fzx?_fzx.fzIn:null}; // fzIn (A10, solo fianza devuelta): la fianza que consta en lo recibido
}
// ── Cobros sueltos (#218, Rafael 16/12/2026) ── campo opcional b.cobros = [{a:importe > 0, m:forma (IVA_METODOS o '' = sin forma), d:'AAAA-MM-DD' o ''}], en el orden
// en que se apuntan. Es el DETALLE de lo recibido: b.abonoReserva sigue siendo la cantidad recibida y la única que leen _bkCobro, «Por cobrar», recibo,
// fianza, Negocio, informes y Excel. Lo que no explica la lista (alquileres de antes, o lo que ajusta la fianza) sale como una fila sin detalle
// (_cbRows: D = recibido − suma de la lista), sin reescribir datos. Sin lista = como siempre.
function _cbDate(d){d=String(d==null?'':d).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)&&d<=todayStr()?d:todayStr();}
function _cbOk(a){
  if(!Array.isArray(a))return null;
  const r=[];
  a.forEach(x=>{if(!x||typeof x!=='object'||typeof x.a!=='number'||!isFinite(x.a))return;const n=Math.round(x.a*100)/100;if(!(n>0))return;
    r.push({a:n,m:_ivaPayOk(x.m),d:/^\d{4}-\d{2}-\d{2}$/.test(String(x.d||''))?String(x.d):''});});
  return r.length?r:null;
}
function _cbRows(b){
  const L=_cbOk(b&&b.cobros)||[],rec=Math.max(0,Number(b&&b.abonoReserva)||0);
  const D=Math.round((rec-L.reduce((s,x)=>s+x.a,0))*100)/100;
  return {L:L,D:Math.abs(D)<0.005?0:D,rec:rec};
}
// Forma propuesta en la ficha: la del último cobro con forma; si no, la del alquiler (Método de pago); si no, ninguna (hay que elegirla)
function _cbDefM(b){const L=_cbOk(b&&b.cobros)||[];for(let i=L.length-1;i>=0;i--)if(L[i].m)return L[i].m;return _ivaPayOk(b&&b.payMethod);}
// Lo que falta: alq = del alquiler; todo = alquiler + la fianza pendiente que aún no está en lo recibido. Antiguo «cobrado» sin cantidad: entero, como antes.
function _cbFalta(b){
  const c=_bkCobro(b),r2=x=>Math.round(x*100)/100;
  if(c.old)return {alq:c.alq,todo:r2(c.alq+c.fz)};
  const fq=c.fz>0&&_fianzaStatus(b)==='pending'?r2(c.fz-Math.max(0,Math.min(c.rec-c.cub,c.fz))):0;
  return {alq:c.falta,todo:r2(c.falta+fq)};
}
// IVA de los cobros: se recorre lo recibido en orden (primero la fila sin detalle, que es lo más antiguo, luego la lista); lo primero cubre el alquiler (cub)
// y el resto es fianza (#137). p = [{m:forma, mes:'AAAA-MM', u:importe}] de los cobros CON forma y fecha: su IVA va a su forma y al mes de su fecha.
// r = la parte de cub sin detalle (antiguo, sin forma o sin fecha): como siempre (prorrateo y Método de pago de cada concepto). Sin lista: r = 1.
function _cbIvaW(b,cub){
  const R=_cbRows(b),P=(R.D>0?[{a:R.D,m:'',d:''}]:[]).concat(R.L),p=[];
  let left=cub,s=0;
  if(cub>0)P.forEach(x=>{const u=Math.min(x.a,Math.max(0,left));left-=u;if(u>0&&x.m&&x.d){p.push({m:x.m,mes:x.d.slice(0,7),u:u});s+=u;}});
  return {p:p,r:cub>0?Math.max(0,1-s/cub):1};
}
// Formulario «Nuevo cobro» (ficha del alquiler y «Antes de entregar», pre = true): importe + Guardar, forma (desplegable) y fecha (hoy, sin futuras)
function _cbFormHtml(b,pre){
  const i=esc(b.id),j=escJs(b.id),dm=_cbDefM(b),hoy=todayStr(),sv=`setBookingAbono('${j}'${pre?',1':''})`,eo=`var e=document.getElementById('cbE_${j}');if(e)e.hidden=true`;
  return `<label class="q" for="abonoInput_${i}">Nuevo cobro</label>
          <div class="al-in"><div class="d-pre"><span>€</span><input id="abonoInput_${i}" type="number" min="0" step="0.01" inputmode="decimal" value="" placeholder="0,00" oninput="${eo}" onkeydown="if(event.key==='Enter'){event.preventDefault();${sv}}"/></div>
          <button type="button" class="tap44 btn-sec" onclick="${sv}">Guardar</button></div>
          <div class="cb-r"><div><label class="q" for="cbM_${i}">Forma de pago</label><select id="cbM_${i}" onchange="${eo}"><option value=""${dm?'':' selected'}>Elegir…</option>${IVA_METODOS.map(m=>`<option value="${m[0]}"${m[0]===dm?' selected':''}>${esc(m[1])}</option>`).join('')}</select></div>
          <div><label class="q" for="cbD_${i}">Fecha</label><input id="cbD_${i}" type="date" value="${hoy}" max="${hoy}"/></div></div>
          <p class="d-hint cb-e" id="cbE_${i}" role="alert" hidden></p>`;
}
function _cbListHtml(b){
  const R=_cbRows(b);if(!R.L.length&&!R.D)return '';
  const id=escJs(b.id),ML=m=>(IVA_METODOS.find(x=>x[0]===m)||['','Sin forma'])[1],pm=_ivaPayOk(b.payMethod);
  let h='<div class="cb-l"><span class="q al-q">Cobros recibidos</span>';
  if(R.D>0)h+='<div class="al-mv"><div class="t">'+(R.L.length?'Sin detalle':'Cobro anterior')+'<span>Sin fecha · '+(pm?'forma del alquiler: '+esc(ML(pm).toLowerCase()):'sin forma')+'</span></div><b>+'+fmtF(R.D)+'</b><button type="button" class="al-x cb-x" aria-label="Borrar el cobro sin detalle de '+esc(fmtF(R.D))+'" onclick="_cbDel(\''+id+'\',-1)">×</button></div>';
  if(R.D<0)h+='<div class="al-mv"><div class="t">Ajuste de lo recibido<span>Fianza devuelta o corregida</span></div><b class="adj">−'+fmtF(-R.D)+'</b><span></span></div>';
  R.L.forEach((x,i)=>{h+='<div class="al-mv"><div class="t">'+esc(ML(x.m))+'<span>'+(x.d?esc(fmtDMY(x.d)):'Sin fecha')+(IVA_CON_IVA.indexOf(x.m)>=0?' · lleva IVA':'')+'</span></div><b>+'+fmtF(x.a)+'</b><button type="button" class="al-x cb-x" aria-label="Borrar el cobro de '+esc(fmtF(x.a))+'" onclick="_cbDel(\''+id+'\','+i+')">×</button></div>';});
  return h+'</div>';
}
// «Todo» / «Solo alquiler», el botón principal «Cobrar X €», «Cobrar» de la lista del coche y de «Antes de entregar»: rellenan el importe con lo que falta;
// se guarda con Guardar, con su forma
function _cbFill(bookingId,mode){
  const pb=_fxVB(bookingId);if(!pb)return;
  const f=_cbFalta(pb.b),inp=document.getElementById('abonoInput_'+bookingId);if(!inp)return;
  const x=mode==='todo'?f.todo:f.alq;inp.value=x>0?String(x):'';
  const fx=inp.closest('#fxPreCb');(fx||inp.closest('.al-s')||inp).scrollIntoView({block:fx?'center':'start'});
}
// × de un cobro (i = posición en la lista; -1 = la fila sin detalle): lo recibido baja ese importe, con una sola confirmación
async function _cbDel(bookingId,i){
  const pb=_fxVB(bookingId);if(!pb)return;const b=pb.b,R=_cbRows(b),x=i>=0?R.L[i]:null,a=x?x.a:(i<0?R.D:0);
  if(!(a>0))return;
  const n=Math.max(0,Math.round((R.rec-a)*100)/100);
  if(!await uiConfirm('¿Borrar el cobro de '+fmtF(a)+'?\n\nLo recibido pasará de '+fmtF(R.rec)+' a '+fmtF(n)+'.'))return;
  if(x){R.L.splice(i,1);if(R.L.length)b.cobros=R.L;else delete b.cobros;}
  await _bkSetRec(bookingId,n,{ok:true});_bkRepaint(bookingId);
}
// Única escritura del cobro: la cantidad recibida, con cobrado y paid (campo antiguo) coherentes (cobrado = lo recibido cubre el alquiler) para todo lo que ya los lee.
// Quitar «Cobrado» o poner a 0 lo recibido pide confirmación (como #136); si se cancela devuelve false y no cambia nada.
// cb (cobros sueltos): {m, d} = si lo recibido sube, la diferencia se apunta como un cobro con esa forma y esa fecha (hoy si no vale);
// {ok:true} = ya confirmado (× de la lista). Lo recibido a 0 borra la lista.
async function _bkSetRec(bookingId,amt,cb){
  const _pb=_fxVB(bookingId);if(!_pb)return false;
  const b=_pb.b;amt=Math.round(Number(amt)*100)/100;
  if(!isFinite(amt)||amt<0){uiAlert('Importe no válido');return false;}
  const c=_bkCobro(b),cob=amt>=c.alq;
  if(!(cb&&cb.ok)&&((c.st==='cob'&&!cob)||(amt===0&&c.rec>0))){
    const msg=amt===0?('¿Quitar el cobro?\n\n'+(c.rec>0?'La cantidad recibida ('+fmtF(c.rec)+') pasará a 0 € y el alquiler':'El alquiler')+' volverá a «Por cobrar».')
      :('¿Quitar «Cobrado»?\n\nLo recibido pasará de '+(c.rec>0?fmtF(c.rec):'«Cobrado» sin cantidad')+' a '+fmtF(amt)+' y faltarán '+fmtF(c.alq-amt)+' del alquiler.');
    if(!await uiConfirm(msg))return false;
  }
  b.abonoReserva=amt;b.cobrado=cob;b.paid=cob;
  if(amt===0)delete b.cobros;
  else if(cb&&typeof cb.m==='string'&&amt>c.rec){const L=_cbOk(b.cobros)||[];L.push({a:Math.round((amt-c.rec)*100)/100,m:_ivaPayOk(cb.m),d:_cbDate(cb.d)});b.cobros=L;}
  (Array.isArray(b.finance)?b.finance:[]).forEach(f=>{if(f&&String(f.concept||'').startsWith('Ampliaci')&&typeof f.notes==='string'&&f.notes.indexOf(_AMP_SC)>=0)f.notes=f.notes.split(_AMP_SC).join('');}); // manda lo apuntado
  save();return true;
}
// Botón «Cobrar / Cobrado» de la lista de alquileres del coche. «Cobrar» (#218): abre la ficha del alquiler en «Cobros y fianza» con lo que falta del alquiler
// en el importe (se elige la forma y se pulsa Guardar). «Cobrado»: quitar el cobro, con confirmación (como siempre).
async function togglePayStatus(bookingId){
  const _pb=_fxVB(bookingId);if(!_pb)return false;
  const c=_bkCobro(_pb.b);
  if(c.st==='cob')return await _bkSetRec(bookingId,0);
  showBookingById(bookingId);_cbFill(bookingId,'alq');return false;
}
// Ficha del alquiler: «Todo» (alquiler + fianza), «Solo alquiler» y «Quitar cobro» guardan al momento y la ficha sigue abierta
async function _bkCobrar(bookingId,mode){
  const _pb=_fxVB(bookingId);if(!_pb)return;
  const c=_bkCobro(_pb.b);
  await _bkSetRec(bookingId,mode==='todo'?c.alq+c.fz:mode==='alq'?c.alq:0);
  _bkRepaint(bookingId);
}
// Guardar (cobros sueltos, #218): SUMA un cobro (importe + forma + fecha) a lo recibido; se repinta con el campo vacío. pre: desde «Antes de entregar»
async function setBookingAbono(bookingId,pre){
  const inp=document.getElementById('abonoInput_'+bookingId);
  if(!inp)return;
  const amt=Math.round((parseFloat(inp.value||'0')||0)*100)/100;
  const er=t=>{const e=document.getElementById('cbE_'+bookingId);if(e){e.textContent=t;e.hidden=false;}};
  if(!(amt>0)){er('Escribe el importe recibido.');inp.focus();return;}
  const m=_ivaPayOk(document.getElementById('cbM_'+bookingId)?.value);
  if(!m){er('Elige la forma de pago.');return;}
  const pb=_fxVB(bookingId);if(!pb)return;
  const ok=await _bkSetRec(bookingId,_bkCobro(pb.b).rec+amt,{m:m,d:document.getElementById('cbD_'+bookingId)?.value});
  if(pre){if(ok)_fxPreDone(bookingId);}else _bkRepaint(bookingId);
}
// Repinta lo que hay detrás (ficha del coche o Inicio) y vuelve a abrir la ficha del alquiler
function _bkRepaint(bookingId){
  const pc=document.getElementById('PC');
  if(pc&&pc.querySelector('.fl-tabs'))renderDetail(pc);else if(pc&&CV==='dashboard')renderDash(pc);
  showBookingById(bookingId);
}

// ─── CONTROL DE FIANZAS ───────────────────────────────────────────────────
function _fianzaStatus(b){
  if(!(Number(b&&b.fianza)>0))return '';
  const s=b.fianzaStatus;
  return (s==='returned'||s==='retained'||s==='partial')?s:'pending';
}
// #193 (Rafael, 04/12/2026): el motivo de la retención ya no es obligatorio. Si falta, se avisa y se puede seguir: se guarda vacío
// (fianzaRetainedReason = '') y la ficha, el recibo, el WhatsApp «Fianza devuelta» y el acta de devolución omiten la línea del motivo.
// #195 (Rafael, 04/12/2026): lo retenido de la fianza es ingreso del alquiler, «Fianza retenida».
// Un solo movimiento de ingreso en b.finance con la estructura de siempre (id, type, concept, amount, date, notes; sin campos nuevos), reconocido por el concepto;
// id fijo 'fzr_' + id del alquiler (el mismo en todos los móviles). Importe = retenido − cargos de la devolución ya apuntados como ingreso
// (_returnCharge: la fianza los paga primero), nunca negativo; 0 = sin movimiento. Se rehace al cambiar la fianza (estado, importe retenido, fianza
// del alquiler) o la devolución (registrar, deshacer). Fecha: hoy al crearlo o al cambiar su importe (la migración usa la de la retención).
// No cuenta en «Por cobrar» ni para «Cobrado» (_bkCobro): lo paga la fianza. Coches en gestión: ver _fzCompFins.
function _isFzRetInc(f){return !!f&&f.type==='income'&&_catKey(f.concept)==='fianza retenida';}
function _fzRetInc(b){if(!b||b.cancelled||!Array.isArray(b.finance))return 0;return Math.round(b.finance.filter(_isFzRetInc).reduce((s,f)=>s+(Number(f.amount)||0),0)*100)/100;}
function _fzRetSync(b,fecha,cc){ // true si ha cambiado algo · cc (A8): cargos de la devolución ya pagados con lo recibido, que la fianza no paga (sin cc: 0, como siempre)
  if(!b)return false;
  const r2=x=>Math.round(x*100)/100,fz=Math.max(0,Number(b.fianza)||0),st=_fianzaStatus(b),fin=Array.isArray(b.finance)?b.finance:[];
  const R=b.cancelled?0:st==='retained'?r2(fz):st==='partial'?r2(Math.min(fz,Math.max(0,Number(b.fianzaRetainedAmount)||0))):0;
  const C=r2(fin.filter(f=>f&&f._returnCharge&&f.type==='income').reduce((s,f)=>s+(Number(f.amount)||0),0));
  const Cn=r2(Math.max(0,C-Math.max(0,Number(cc)||0))),D=r2(Math.max(0,R-Cn)),m=fin.find(_isFzRetInc);
  if(!(D>0)){if(m){b.finance=fin.filter(f=>!_isFzRetInc(f));return true;}return false;}
  const notes=('Retenido '+fmtF(R)+' de la fianza'+(Cn>0?' menos '+fmtF(Cn)+' de cargos de la devolución':'')).replace(/[\u00a0\u202f]/g,' '),dt=safeDate(fecha)||todayStr();
  if(!m){b.finance=fin.concat([{id:'fzr_'+b.id,type:'income',concept:'Fianza retenida',amount:D,date:dt,notes:notes}]);return true;}
  const n0=fin.length;b.finance=fin.filter(f=>f===m||!_isFzRetInc(f)); // un solo movimiento
  let ch=b.finance.length!==n0;
  if(r2(Number(m.amount)||0)!==D){m.amount=D;m.date=dt;m.notes=notes;ch=true;}
  return ch;
}
// ── A1 / A8 (Rafael, 13/12/2026): cerrar la fianza, desde la ficha o desde «Registrar devolución», con el mismo cálculo ──
// Cargos de la devolución (km y combustible, _returnCharge) del alquiler
function _fzRc(b){return Math.round((Array.isArray(b&&b.finance)?b.finance:[]).filter(f=>f&&f._returnCharge&&f.type==='income').reduce((s,f)=>s+(Number(f.amount)||0),0)*100)/100;}
// Reparto de lo recibido (rec) entre alquiler sin cargos (alq0), cargos (C) y fianza (fz). rp = lo que paga el alquiler (_bkCub, con las ampliaciones sin cobrar ep).
// Lo que sobra (ex): si llega a la fianza entera, es la fianza y lo que pase de ella paga cargos; si no llega, paga primero los cargos (Cc) y el resto es parte
// de la fianza. nuevos: los cargos son de esta misma devolución (aún no se han podido pagar): lo que sobra es fianza hasta la fianza entera.
// st: estado de la fianza al que se va. Retenida (R): paga los cargos sin cubrir (Rk) y «Fianza retenida» = R − Rk (A8); lo recibido pasa a rp + Cc + Rk
// (la fianza sale de lo recibido). Devuelta: lo recibido no cambia y la fianza que había en él no paga nada (cub = rp + Cc). Pendiente: como siempre (_bkCub).
// fzIn = la fianza que consta en lo recibido. fT = lo que quedará por cobrar del alquiler. Solo calcula: no cambia datos.
function _fzCalc(o){
  const r2=x=>Math.round(x*100)/100,fz=Math.max(0,Number(o.fz)||0),C=Math.max(0,Number(o.C)||0),rec=Math.max(0,Number(o.rec)||0),alq0=Math.max(0,Number(o.alq0)||0);
  const rp=_bkCub(rec,alq0,o.ep||0,fz),ex=Math.max(0,r2(rec-rp));
  const Cc=r2(Math.min(C,o.nuevos?Math.max(0,ex-fz):ex<fz?ex:ex-fz)),Cu=r2(C-Cc),fzIn=r2(Math.max(0,Math.min(fz,ex-Cc)));
  const ret=o.st==='retained'||o.st==='partial',R=ret?r2(Math.min(fz,Math.max(0,Number(o.R)||0))):0,Rk=r2(Math.min(Cu,R));
  const nrec=ret?r2(rp+Cc+Rk):rec,cub=ret?nrec:o.st==='returned'?r2(rp+Cc):_bkCub(rec,alq0+C,o.ep||0,fz);
  return {rp:rp,ex:ex,Cc:Cc,Cu:Cu,fzIn:fzIn,R:R,Rk:Rk,fzr:r2(R-Rk),rec:nrec,cub:cub,fT:Math.max(0,r2(alq0+C-cub))};
}
// Cambio de estado de la fianza (st, retenido R): lo recibido nuevo (rec; null = no cambia) y los cargos ya pagados (cc, para _fzRetSync).
// Si la fianza estaba retenida, antes se deshace su cierre: lo que pagó de cargos (retenido − «Fianza retenida») sale de lo recibido y la fianza vuelve a él,
// salvo que lo recibido ya la tenga dentro (cierres anteriores a este cambio, que no la sacaban).
function _fzCambio(b,st,R,nuevos){
  const r2=x=>Math.round(x*100)/100,c=_bkCobro(b),fz=c.fz,C=_fzRc(b),alq0=Math.max(0,r2(c.alq-C)),st0=_fianzaStatus(b);
  let rec=c.rec;
  if((st0==='retained'||st0==='partial')&&!c.plat&&!c.old&&!c.canc){
    const R0=st0==='retained'?fz:Math.min(fz,Math.max(0,Number(b.fianzaRetainedAmount)||0)),rp0=_bkCub(rec,alq0,c.ep,fz);
    if(r2(rec-rp0)<fz)rec=r2(rec-Math.min(C,Math.max(0,R0-_fzRetInc(b)),Math.max(0,r2(rec-rp0)))+fz); // fix1b: no más de lo que hay en lo recibido por encima del alquiler
  }
  const x=_fzCalc({rec:rec,alq0:alq0,ep:c.ep,fz:fz,C:C,st:st,R:R,nuevos:!!nuevos});
  return {rec:(c.plat||c.old||c.canc||x.rec===c.rec)?null:x.rec,cc:x.Cc,x:x};
}
// fix1b: cargos de la devolución pagados con lo recibido (no por la fianza) en una fianza ya retenida: C − (retenido − «Fianza retenida»). 0 si no está retenida.
function _fzCc(b){const st=_fianzaStatus(b);if(st!=='retained'&&st!=='partial')return 0;const fz=Math.max(0,Number(b.fianza)||0),R=st==='retained'?fz:Math.min(fz,Math.max(0,Number(b.fianzaRetainedAmount)||0)),C=_fzRc(b);
  return Math.round(Math.max(0,C-Math.min(C,Math.max(0,R-_fzRetInc(b))))*100)/100;}
// Fecha de una retención ya hecha (migración): el día en Madrid de fianzaReturnedAt (se escribe al cerrar la fianza); si falta, el de la devolución
// (returnedAt) y, si tampoco, el fin del alquiler.
function _fzRetFecha(b){
  for(const t of [b&&b.fianzaReturnedAt,b&&b.returnedAt]){const d=t?new Date(t):null;if(!d||isNaN(d))continue;
    try{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d),g=k=>(p.find(x=>x.type===k)||{}).value,s=g('year')+'-'+g('month')+'-'+g('day');if(safeDate(s)===s)return s;}catch(e){}}
  return safeDate(b&&b.endDate)||todayStr();
}
// Migración (Rafael, 04/12/2026): las fianzas retenidas antes de #195 reciben su «Fianza retenida» con la fecha de la retención (cambia meses ya
// liquidados, también octubre: aceptado). Sin marcas: solo los alquileres retenidos SIN ese movimiento (la marca es el propio movimiento, con id fijo).
// Devuelve cuántos alquileres ha cambiado. Al abrir la app va en el mismo guardado que el rechazo de presupuestos (_qtAutoRejectBoot) y al restaurar una copia.
function _fzRetMigrate(){
  let n=0;
  (V||[]).forEach(v=>(v.bookings||[]).forEach(b=>{
    if(!b||b.cancelled)return;const st=_fianzaStatus(b);if(st!=='retained'&&st!=='partial')return;
    if(Array.isArray(b.finance)&&b.finance.some(_isFzRetInc))return;
    if(_fzRetSync(b,_fzRetFecha(b)))n++;
  }));
  if(n){try{_invalidateRsCache();}catch(e){}}
  return n;
}
// Coches en gestión con propietario (Rafael, 04/12/2026): el daño lo paga el cliente. La parte de «Fianza retenida» que cubre gastos «Daño cliente» o
// «Franquicia» apuntados en ESE alquiler (b.finance) se compensa con ellos: no es facturado del propietario ni lleva comisión. El resto de lo retenido
// cuenta como cualquier ingreso. Solo para la liquidación: devuelve copias en memoria (_fzComp evita compensar dos veces); los datos no cambian.
function _fzCompFins(v,fins){
  if(!(v&&v.vtype==='managed'&&v.ownerId)||!Array.isArray(fins))return fins;
  const bk={};(v.bookings||[]).forEach(b=>{if(b&&b.id)bk[b.id]=b;});
  const out=[];
  fins.forEach(e=>{
    const b=e&&!e._fzComp&&e.type==='income'&&_isFzRetInc({type:'income',concept:e.category||e.concept})?bk[e.bookingId||e._bookingId]:null;
    if(!b){out.push(e);return;}
    const dmg=(b.finance||[]).filter(f=>f&&f.type==='expense'&&['dano cliente','franquicia'].includes(_catKey(f.concept))).reduce((s,f)=>s+(Number(f.amount)||0),0)
      +_muDepFianza(b); // PR 9: multas descontadas de la fianza del cliente (coches en gestión: nunca son del propietario)
    const a=Math.round(Math.max(0,(Number(e.amount)||0)-dmg)*100)/100;
    if(a>0)out.push(Object.assign({},e,{amount:a,_fzComp:true}));
  });
  return out;
}
async function _fzSinMotivoOk(){return await uiConfirm('No has escrito el motivo de la retención. ¿Continuar sin motivo?\n\nAceptar: guardar sin motivo (el recibo, el WhatsApp y el acta no dirán por qué se retiene). Cancelar: volver para escribirlo.');}
async function setBookingFianzaStatus(bookingId,status,amount,reason,sinMotivoOk,nuevos){ // nuevos: desde «Registrar devolución» (_retFzApply)
  let _bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId)_bb=b;});});
  if(!_bb)return;
  const fz=Number(_bb.fianza)||0;
  if(!(fz>0))return;
  if(['pending','returned','retained','partial'].indexOf(status)<0)return;
  reason=String(reason||'').trim().slice(0,300);
  if(status==='retained')amount=fz;
  if(status==='partial'){
    amount=Number(amount);
    if(!(amount>0)||amount>fz){uiAlert('El importe retenido debe ser mayor que 0 y no superar la fianza ('+fmtF(fz)+')');return;}
  }
  if((status==='retained'||status==='partial')&&!reason&&!sinMotivoOk&&!await _fzSinMotivoOk())return; // #193: aviso, no bloqueo
  // A1: lo recibido se ajusta igual que en «Registrar devolución» (_fzCambio), con la confirmación de siempre (_bkSetRec); desde la ficha, si se cancela, la fianza no cambia
  const _pl=_fzCambio(_bb,status,amount,nuevos);
  if(_pl.rec!=null&&!await _bkSetRec(bookingId,_pl.rec)&&!nuevos)return;
  _bb.fianzaStatus=status;
  if(status==='retained'||status==='partial'){_bb.fianzaRetainedAmount=amount;_bb.fianzaRetainedReason=reason;}
  else{delete _bb.fianzaRetainedAmount;delete _bb.fianzaRetainedReason;}
  if(status==='pending')delete _bb.fianzaReturnedAt;
  else _bb.fianzaReturnedAt=new Date().toISOString();
  _fzRetSync(_bb,'',_pl.cc); // #195 · A8: sin los cargos que ya pagó lo recibido
  {const _c=_bkCobro(_bb);if(_c.rec>0){_bb.cobrado=_c.falta===0;_bb.paid=_bb.cobrado;}} // «Cobrado» coherente con el nuevo estado de la fianza
  if(_pl.rec!=null){const _pc=document.getElementById('PC');if(_pc&&_pc.querySelector('.fl-tabs'))renderDetail(_pc);}
  save();showBookingById(bookingId);
}
async function retainFianzaFull(bookingId){
  const r=await uiPrompt('Motivo de la retención de la fianza:');
  if(r===null)return;
  await setBookingFianzaStatus(bookingId,'retained',null,r);
}
async function retainFianzaPart(bookingId){
  const a=document.getElementById('fzAmt_'+bookingId),r=document.getElementById('fzRsn_'+bookingId);
  if(!a||!r)return;
  await setBookingFianzaStatus(bookingId,'partial',parseFloat(a.value),r.value);
}
function _coRaw(){try{const o=JSON.parse(localStorage.getItem('deiros_company')||'{}');return (o&&typeof o==='object'&&!Array.isArray(o))?o:{};}catch(e){return{};}}
function _coRawIfMine(){const o=_coRaw();if(!o||(o._coUid&&o._coUid!==_uid))return{};return o;}
function _coLegacyRaw(){try{const o=JSON.parse(localStorage.getItem('deiros_company_legacy')||'{}');return (o&&typeof o==='object'&&!Array.isArray(o))?o:{};}catch(e){return{};}}
function _coLegacyWrite(o){try{localStorage.setItem('deiros_company_legacy',JSON.stringify(o&&typeof o==='object'?o:{}));}catch(e){}}
function _coLegacyClear(){try{localStorage.removeItem('deiros_company_legacy');localStorage.removeItem('deiros_company_legacy_pending');}catch(e){}_coLegacyPending=false;}
function _coSetLegacyPending(v){_coLegacyPending=!!v;try{if(v)localStorage.setItem('deiros_company_legacy_pending','1');else localStorage.removeItem('deiros_company_legacy_pending');}catch(e){}}
function _coParkLegacy(){
  // Datos heredados de main: se guardan en una clave propia, independiente de la cuenta.
  const L=_coRaw();
  if(!_coHas(L)||L._coUid)return;
  if(!_coHas(_coLegacyRaw()))_coLegacyWrite(L);
  try{localStorage.removeItem('deiros_company');}catch(e){}
}
function getCompanyData(){
  // Sin sesión o si los datos son de otra cuenta, no se muestran; no se borran (F1, F2).
  if(!_uid)return{};
  const o=_coRaw(),p=_coPendGet(_uid),other=_coPendOther(_uid);
  if(o._coUid&&o._coUid!==_uid)return{};
  if(!o._coUid&&other&&!p&&!_coAdopted)return{};
  if(!_coAdopted&&!o._coUid&&!p)return{};
  return o;
}
// Datos de empresa en la nube (#177/#187): documento users/{uid}/data/company, aparte de data/main. localStorage es la caché.
const _CO_PUT_MS=8000;
let _coWarned=false,_coDirty=false,_coRetry=0,_coInFlight=null,_coSyncP=null,_coUnread=false,_coAdopted=false,_coWriting=0,_coWriteTok=0,_coSigningOut=false,_coDeclined=false,_coGen=0,_coLegacyPending=false;
function _coRef(uid){return db.collection('users').doc(uid||_uid).collection('data').doc('company');}
function _coMeta(k){return k==='resenasUrl'||k==='updatedAt'||k==='fieldsAt'||k==='_coUid';}
function _coBiz(o){const r={};if(o&&typeof o==='object')Object.keys(o).forEach(k=>{if(!_coMeta(k)&&typeof o[k]==='string')r[k]=o[k];});return r;}
function _coHas(o){return Object.values(_coBiz(o)).some(v=>String(v).trim()!=='');}
function _coSame(a,b){const x=_coBiz(a),y=_coBiz(b),ks=new Set(Object.keys(x).concat(Object.keys(y)));return Array.from(ks).every(k=>Object.prototype.hasOwnProperty.call(x,k)===Object.prototype.hasOwnProperty.call(y,k)&&x[k]===y[k]);}
function _coFieldAt(o,k){
  // N3: sin fecha propia en fieldsAt cuenta como 0, nunca la del documento.
  const fa=o&&o.fieldsAt;
  if(fa&&typeof fa==='object'&&typeof fa[k]==='string'&&fa[k]){const n=Date.parse(fa[k]);if(!isNaN(n))return n;}
  return 0;
}
function _coFieldIso(o,k){
  const fa=o&&o.fieldsAt;if(fa&&typeof fa==='object'&&typeof fa[k]==='string'&&fa[k])return fa[k];
  return '';
}
function _coMerge(L,C){
  const lb=_coBiz(L),cb=_coBiz(C),M={},fa={};
  new Set(Object.keys(lb).concat(Object.keys(cb))).forEach(k=>{
    const lH=Object.prototype.hasOwnProperty.call(lb,k),cH=Object.prototype.hasOwnProperty.call(cb,k);
    const lt=_coFieldAt(L,k),ct=_coFieldAt(C,k);
    let iso='';
    if(lH&&cH){if(ct>lt){M[k]=cb[k];iso=_coFieldIso(C,k);}else{M[k]=lb[k];iso=_coFieldIso(L,k);}}
    else if(lH){M[k]=lb[k];iso=_coFieldIso(L,k);}
    else{M[k]=cb[k];iso=_coFieldIso(C,k);}
    if(iso)fa[k]=iso;
  });
  return {biz:M,fieldsAt:fa};
}
function _coWriteLocal(src){
  const n=Object.assign({},_coBiz(src));
  if(src&&src.updatedAt)n.updatedAt=src.updatedAt;
  if(src&&src.fieldsAt&&typeof src.fieldsAt==='object')n.fieldsAt=src.fieldsAt;
  if(_uid)n._coUid=_uid;else if(src&&src._coUid)n._coUid=src._coUid;
  const cur=_coRaw();if(cur&&typeof cur.resenasUrl==='string'&&cur.resenasUrl)n.resenasUrl=cur.resenasUrl;
  try{localStorage.setItem('deiros_company',JSON.stringify(n));}catch(e){}
}
function _coPendAll(){
  try{
    const p=JSON.parse(localStorage.getItem('deiros_company_pend')||'null');
    if(!p||typeof p!=='object')return{};
    if(typeof p.uid==='string'&&p.company&&typeof p.company==='object'){const o={};o[p.uid]=p.company;return o;}
    const out={};Object.keys(p).forEach(k=>{if(p[k]&&typeof p[k]==='object'&&typeof p[k].uid!=='string')out[k]=p[k];});
    return out;
  }catch(e){return{};}
}
function _coPendGet(uid){if(!uid)return null;const c=_coPendAll()[uid];return c?{uid:uid,company:c}:null;}
function _coPendOther(uid){return Object.keys(_coPendAll()).some(k=>k!==uid);}
function _coPendRead(uid){return uid?_coPendGet(uid):(function(){const a=_coPendAll(),ks=Object.keys(a);return ks.length===1?{uid:ks[0],company:a[ks[0]]}:null;})();}
function _coPendWrite(uid,co){
  if(!uid||!co)return;
  const all=_coPendAll();all[uid]=co;
  try{
    const ks=Object.keys(all),payload=ks.length===1?{uid:ks[0],company:all[ks[0]]}:all;
    localStorage.setItem('deiros_company_pend',JSON.stringify(payload));
  }catch(e){}
}
function _coPendClearIf(uid){
  if(!uid)return; // F1: nunca borrar el pendiente de todas las cuentas
  const all=_coPendAll();if(!(uid in all))return;delete all[uid];
  try{
    const ks=Object.keys(all);
    if(!ks.length)localStorage.removeItem('deiros_company_pend');
    else if(ks.length===1)localStorage.setItem('deiros_company_pend',JSON.stringify({uid:ks[0],company:all[ks[0]]}));
    else localStorage.setItem('deiros_company_pend',JSON.stringify(all));
  }catch(e){}
}
function _coAdoptPend(){
  if(!_uid)return;
  const p=_coPendGet(_uid),L=_coRaw();
  if(L._coUid&&L._coUid!==_uid){
    if(_coHas(L))_coPendWrite(L._coUid,L);
    try{localStorage.removeItem('deiros_company');}catch(e){}
  }
  if(p&&p.company){
    const cur=_coRaw();
    if(!_coHas(cur)||cur._coUid!==_uid)_coWriteLocal(p.company);
    _coDirty=true;_coAdopted=true;return;
  }
  const R=_coRaw();
  if(R._coUid===_uid)_coAdopted=true;
  try{_coLegacyPending=localStorage.getItem('deiros_company_legacy_pending')==='1';}catch(e){}
}
function _coMetaOf(o){return {updatedAt:(o&&o.updatedAt)||new Date().toISOString(),fieldsAt:(o&&o.fieldsAt)||{}};}
function _coStampAll(biz,now){const fa={};Object.keys(_coBiz(biz)).forEach(k=>fa[k]=now);return {updatedAt:now,fieldsAt:fa};}
function _coTombstones(biz,from,now,fa){
  const b=Object.assign({},biz),f=Object.assign({},fa||{});
  Object.keys(_coBiz(from)).forEach(k=>{
    if(!Object.prototype.hasOwnProperty.call(b,k)){b[k]='';f[k]=now;}
  });
  return {biz:b,fieldsAt:f};
}
function _coApplyResult(payload,uid,startedGen,late){
  if(_uid!==uid)return;
  if(payload){
    const m=_coMerge(_coRaw(),payload);
    const out=Object.assign({},m.biz,{fieldsAt:m.fieldsAt,updatedAt:(startedGen!==_coGen||late)?new Date().toISOString():(payload.updatedAt||new Date().toISOString())});
    _coWriteLocal(out);
  }
  const newer=startedGen!==_coGen||(payload&&!_coSame(_coRaw(),payload));
  if(newer){
    _coDirty=true;
    if(!late&&!_coSigningOut&&_uid===uid&&!_coWriting)_coPut(_coBiz(_coRaw()),_coMetaOf(_coRaw()),uid);
  }else{
    _coDirty=false;_coUnread=false;_coPendClearIf(uid);
    if(_coLegacyPending){_coLegacyClear();_coSetLegacyPending(false);}
  }
  if(late&&newer&&!_coSigningOut&&_uid===uid&&!_coWriting)_coPut(_coBiz(_coRaw()),_coMetaOf(_coRaw()),uid);
}
function _coClearFailToast(){
  const el=document.getElementById('deirosSaveToast');
  if(el&&(el.textContent||'').indexOf('No se han podido subir los datos de empresa')>=0)el.remove();
  _coWarned=false;
}
function _coAbortErr(){return Object.assign(new Error('co-abort'),{code:'co-abort'});}
function _coTxStale(uid,startedGen){
  if(_uid!==uid)return true;
  const cur=_coRaw();
  if(cur&&cur._coUid&&cur._coUid!==uid)return true;
  if(startedGen!==_coGen)return true;
  return false;
}
async function _coPut(biz,meta,uid,opts){
  opts=opts||{};meta=meta||{};uid=uid||_uid;if(!uid)return false;
  // Si hay una escritura en curso, no se pisa el payload: se marca sucio y, al terminar, se relanza.
  if(_coWriting){_coDirty=true;return _coInFlight||Promise.resolve(false);}
  const startedGen=_coGen,tok=++_coWriteTok,startedRaw=Object.assign({},_coRaw());
  _coWriting=tok;
  const txp=db.runTransaction(async tx=>{
    // R4-1: no leer ni escribir datos en vivo de otra cuenta; se fusiona lo capturado al empezar.
    if(_coTxStale(uid,startedGen))throw _coAbortErr();
    const snap=await tx.get(_coRef(uid));
    if(_coTxStale(uid,startedGen))throw _coAbortErr();
    const C=snap.exists?(snap.data()||{}):{};
    const now=meta.updatedAt||new Date().toISOString();
    let payload;
    if(opts.replace){
      const t=_coTombstones(biz,C,now,meta.fieldsAt||{});
      payload=Object.assign({},t.biz,{updatedAt:now,fieldsAt:t.fieldsAt});
    }else{
      const L=Object.assign({},_coBiz(startedRaw),{fieldsAt:startedRaw.fieldsAt||meta.fieldsAt||{},updatedAt:startedRaw.updatedAt||meta.updatedAt});
      const m=_coMerge(L,C);
      payload=Object.assign({},m.biz,{updatedAt:now,fieldsAt:m.fieldsAt});
    }
    // O1: no reescribir si lo fusionado ya es lo que hay en la nube.
    if(!opts.replace&&C&&C.updatedAt&&_coSame(payload,C)&&_coSameFieldsAt(payload,C))return payload;
    if(_coTxStale(uid,startedGen))throw _coAbortErr();
    tx.set(_coRef(uid),payload);
    return payload;
  });
  let settled=false;
  const take=()=>{if(settled)return false;settled=true;if(_coWriting===tok)_coWriting=0;return true;};
  const fail=()=>{if(_uid===uid){_coDirty=true;if(!_coWarned){_coWarned=true;_saveToast('No se han podido subir los datos de empresa');}}};
  const aborted=e=>e&&e.code==='co-abort';
  const onAbort=()=>{if(!take())return;if(_uid===uid&&!_coSigningOut){_coDirty=true;if(!_coWriting)_coPut(_coBiz(_coRaw()),_coMetaOf(_coRaw()),uid);}};
  txp.then(payload=>{
    _coClearFailToast();
    if(take())_coApplyResult(payload,uid,startedGen,false);
    else _coApplyResult(payload,uid,startedGen,true);
  }).catch(e=>{if(aborted(e))onAbort();else if(take())fail();});
  const run=(async()=>{
    try{
      const payload=await Promise.race([txp,new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),_CO_PUT_MS))]);
      _coClearFailToast();
      if(take())_coApplyResult(payload,uid,startedGen,false);
      return !_coDirty;
    }catch(e){
      if(aborted(e)){onAbort();return _uid===uid&&!_coDirty;}
      if(take())fail();
      return false;
    }
  })();
  _coInFlight=run;return run;
}
async function _coAwaitCap(pr,ms){
  if(!pr)return;
  const cap=ms==null?_CO_PUT_MS:ms;if(cap<=0)return;
  try{await Promise.race([pr,new Promise(r=>setTimeout(r,cap))]);}catch(e){}
}
async function _coFlushOnLogout(){
  const t0=Date.now(),left=()=>Math.max(0,_CO_PUT_MS-(Date.now()-t0));
  const uid=_uid;
  const pending=!!(_coDirty||_coUnread||_coPendGet(uid)||_coWriting);
  if(pending)_saveToast('Subiendo datos de empresa…','w');
  await _coAwaitCap(_coSyncP,left());
  await _coAwaitCap(_coInFlight,left());
  if(_coWriting)_coWriting=0; // R3-4: el tope libera el bloqueo aunque la transacción no termine
  const L=_coRaw();
  const need=uid&&(_coDirty||_coUnread||_coPendGet(uid))&&(_coHas(L)||_coPendGet(uid));
  if(!need)return !_coDirty&&!_coUnread;
  if(left()<100)return false;
  return await Promise.race([_coPut(_coBiz(L),_coMetaOf(L),uid),new Promise(r=>setTimeout(()=>r(false),left()))]);
}
async function _coThenSignOut(){
  if(_coSigningOut)return;_coSigningOut=true;
  try{await _coFlushOnLogout();}catch(e){}
  try{return await auth.signOut();}finally{_coSigningOut=false;}
}
function _coOnOnline(){
  if(!_uid||!_loadedOK)return;
  if(_coWriting)return;
  const p=_coPendGet(_uid),L=_coRaw();
  const src=(p&&p.company)||(L._coUid===_uid?L:null);
  if(!src||!(_coDirty||p||_coUnread))return;
  _coPut(_coBiz(src),_coMetaOf(src),_uid);
}
window.addEventListener('online',_coOnOnline);
function saveCompanyData(d,opts){
  opts=opts||{};
  const o=(d&&typeof d==='object'&&!Array.isArray(d))?Object.assign({},d):{};
  const prev=_coRaw(),now=new Date().toISOString();
  const pb=_coBiz(prev),nb=_coBiz(o),fa=Object.assign({},prev.fieldsAt||{});
  let changed=!!opts.replace;
  new Set(Object.keys(pb).concat(Object.keys(nb))).forEach(k=>{
    const aH=Object.prototype.hasOwnProperty.call(pb,k),bH=Object.prototype.hasOwnProperty.call(nb,k);
    if(aH!==bH||pb[k]!==nb[k]){
      changed=true;
      if(bH)fa[k]=now;
      else if(opts.replace){o[k]='';fa[k]=now;}
    }
  });
  if(changed){_coGen++;o.updatedAt=now;o.fieldsAt=fa;}
  else{if(!o.updatedAt&&prev.updatedAt)o.updatedAt=prev.updatedAt;if(!o.fieldsAt&&prev.fieldsAt)o.fieldsAt=prev.fieldsAt;}
  if(_uid)o._coUid=_uid;else if(prev._coUid)o._coUid=prev._coUid;
  if(!opts.dropResenasUrl&&prev.resenasUrl&&!o.resenasUrl)o.resenasUrl=prev.resenasUrl;
  try{localStorage.setItem('deiros_company',JSON.stringify(o));}catch(e){}
  if(_uid&&!_coAdopted){_coAdopted=true;}
  if(_uid&&_loadedOK&&(changed||_coDirty||opts.replace)){
    const meta=_coMetaOf(o);
    _coPut(_coBiz(o),meta,_uid,opts.replace?{replace:true}:undefined);
  }
}
// Al entrar: lee data/company y reparte entre la nube y la caché (nada se pierde; ver #177). Nunca bloquea ni muestra error de carga.
async function _coSync(){
  const uid=_uid;if(!uid)return;
  const run=(async()=>{
  try{
    const doc=await Promise.race([_coRef().get(),new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),12000))]);
    if(_uid!==uid)return;
    const C=doc.exists?(doc.data()||{}):{},now=new Date().toISOString();
    // Tras conocer la nube: lo heredado de main no se mezcla nunca con una cuenta que ya tiene empresa.
    const untagged=_coHas(_coRaw())&&!_coRaw()._coUid;
    if(untagged){
      if(_coHas(C)){_coParkLegacy();}
      // si la nube está vacía, se adoptan más abajo (opción B: sin preguntar)
    }
    const L=_coRaw()||{},hc=_coHas(C),hl=_coHas(L)&&((L._coUid===uid)||_coAdopted);
    if(!hc&&!hl&&!untagged&&!_coHas(_coLegacyRaw())){_coAdopted=true;_coUnread=false;return;}
    if(!hc){
      const leg=_coLegacyRaw();
      const hasLeg=_coHas(leg);
      const hasMine=hl||(_coHas(L)&&L._coUid===uid);
      const src=(!hasMine&&hasLeg)?leg:(!hasMine&&untagged)?_coRaw():null;
      if(src){
        const st=_coStampAll(src,now),out=Object.assign({},_coBiz(src),st);
        _coSetLegacyPending(true);if(untagged)_coParkLegacy();_coWriteLocal(out);_coAdopted=true;
        const up=await _coPut(_coBiz(out),st,uid);
        if(up)_coLegacyClear();
        return;
      }
      if(!hasMine){_coAdopted=true;_coUnread=false;return;}
      const out=Object.assign({},_coBiz(L),_coMetaOf(L));if(!out.updatedAt)out.updatedAt=now;_coWriteLocal(out);_coAdopted=true;await _coPut(_coBiz(out),_coMetaOf(out),uid);if(_coLegacyPending&&!_coDirty)_coLegacyClear();return;
    }
    // La cuenta ya tiene empresa en la nube: nunca se fusiona lo heredado.
    if(untagged)_coParkLegacy();
    const L2=_coRaw()||{},hl2=_coHas(L2)&&(L2._coUid===uid||_coAdopted);
    if(!hl2){_coWriteLocal(C);_coAdopted=true;_coUnread=false;return;}
    if(!_coAdopted&&L2._coUid&&L2._coUid!==uid){_coWriteLocal(C);_coAdopted=true;_coUnread=false;return;}
    const m=_coMerge(L2,C),out=Object.assign({},m.biz,{fieldsAt:m.fieldsAt,updatedAt:now});
    if(_coSame(C,L2)&&C.updatedAt&&_coSameFieldsAt(C,L2)){_coWriteLocal(Object.assign({},_coBiz(C),_coMetaOf(C)));_coAdopted=true;_coUnread=false;return;}
    _coWriteLocal(out);_coAdopted=true;await _coPut(m.biz,{updatedAt:now,fieldsAt:m.fieldsAt},uid);return;
  }catch(e){
    console.warn('[DEIROS] Datos de empresa: se usa la caché local',e&&e.message);
    if(_coHas(_coRaw())){_coDirty=true;_coUnread=true;} // F4: al salir, la caché se trata como pendiente
    if(_coRetry++<3)setTimeout(()=>{if(_uid===uid)_coSync();},30000);
  }
  })();
  _coSyncP=run;return run;
}
function _coSameFieldsAt(a,b){
  const x=(a&&a.fieldsAt)||{},y=(b&&b.fieldsAt)||{},ks=new Set(Object.keys(x).concat(Object.keys(y)));
  return Array.from(ks).every(k=>(x[k]||'')===(y[k]||''));
}
// Fianza por defecto: 200 €. «300» era el valor por defecto antiguo del formulario: se trata como no elegido.
function _fianzaDefault(){const f=String(getCompanyData().fianza||'').trim();return(f===''||f==='300')?'200':f;}


// % de comisión con decimales (PR 1, auditoría I1): se lee con coma o punto («27,5» o «27.5»). Devuelve NaN si no es un número.
function _commParse(raw){
  if(typeof raw==='number')return raw;
  const t=String(raw==null?'':raw).trim().replace(/\s|%/g,'').replace(',','.');
  return /^\d*\.?\d+$/.test(t)?parseFloat(t):NaN;
}
// Texto del % para pantallas y PDF: sin «.0» y con coma decimal (30 → «30», 27.5 → «27,5»).
function _fmtPct(n){const x=Math.round((Number(n)||0)*100)/100;return String(x).replace('.',',');}
function _mgPct(raw){if(raw==null||String(raw).trim()==='')return 30;const n=_commParse(raw);return Number.isFinite(n)?Math.min(100,Math.max(0,n)):30;}
function _docRef(){return db.collection('users').doc(_uid).collection('data').doc('main');}

// Photos too large for Firestore — kept in localStorage per device
function _savePhoto(id,data){if(data){try{localStorage.setItem('wg_photo_'+id,data);}catch(e){}}else{localStorage.removeItem('wg_photo_'+id);}}
function _loadPhoto(id){try{return localStorage.getItem('wg_photo_'+id)||null;}catch{return null;}}
function _stripPhotos(vehicles){
  return vehicles.map(v=>{
    const vv={...v};
    if(vv.photo){_savePhoto(vv.id,vv.photo);delete vv.photo;}
    return vv;
  });
}
function _mergePhotos(vehicles){
  return vehicles.map(v=>({...v,photo:_loadPhoto(v.id)||null}));
}

function _countMovements(){
  let n=(BF||[]).length;
  (V||[]).forEach(v=>{n+=(v.bookings||[]).length+(v.finances||[]).length;});
  return n;
}
function _snapshotCounts(){_cloudCounts={vehicles:(V||[]).length,movements:_countMovements()};}
function _emptyCloudState(){
  V=[];BF=[];OW=[];CL=[];RR=[];QT=[];AJ=_ajNorm(); // #139
  FN=[]; // PR 9
  OC={}; // PR 12
  RS=[]; // PR 16
  _invalidateRsCache();
}
function _saveToast(text,bg,act){
  const prev=document.getElementById('deirosSaveToast');if(prev)prev.remove();
  const toast=document.createElement('div');
  // Aviso de cristal: error (rojo) o, si se pasa color, advertencia (acento)
  toast.id='deirosSaveToast';
  toast.className='d-toast d-fl '+(bg==='ok'?'ok':bg?'warn':'err');
  toast.setAttribute('role','alert');
  toast.innerHTML=ico(bg==='ok'?'check-circle':'alert','20');
  const _tx=document.createElement('span');_tx.className='grow';_tx.textContent=text;toast.appendChild(_tx);
  if(act&&act.t){const _a=document.createElement('div');_a.className='acts';const _b=document.createElement('button');_b.type='button';_b.className='btn-sec';_b.textContent=act.t;_b.onclick=function(){toast.remove();act.fn();};_a.appendChild(_b);toast.appendChild(_a);} // A5b
  document.body.appendChild(toast);
  setTimeout(()=>{if(toast.parentNode)toast.remove();},act?12000:6000);
}
function _showLoadError(){
  const ls=document.getElementById('loadingScreen');
  if(!ls)return;
  ls.style.display='flex';
  ls.innerHTML='<div class="d-gate-in">'
    +ico('alert','40','big')
    +'<span class="q err">Error de carga</span>'
    +'<h1>No se han podido cargar los <em>datos.</em></h1>'
    +'<p>No se entra en la aplicación, para no guardar un estado vacío encima de los datos reales.</p>'
    +'<button class="btn-pri" onclick="location.reload()">Reintentar</button>'
    +'</div>';
}

// ── A5b: historial archivado en users/{uid}/data/archive_YYYY (fuera de data/main; aprobado por Rafael el 03/12/2026).
// Lo archivado se mezcla en memoria (V, BF, QT) para que informes, liquidaciones, Excel y la copia v4 lo sigan viendo, y se apunta
// en mapas aparte por id (sin campos nuevos en los objetos): el formato de data/main y el de la copia v4 no cambian.
// Se escribe en la MISMA transacción que data/main (_saveToCloudBody): o se guardan archivo y main recortado, o nada.
let _ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()},_archSaved={},_archDocs={},_archOrph={},_archState='ok';
// F1: guardados con años de archivo que vencieron por tiempo ({rev,at,ys}). Si uno llega tarde a la nube (main con ese rev y esa hora),
// el siguiente guardado lo detecta y reescribe esos años con lo que hay en memoria en la misma transacción: ni duplicados ni resucitados.
let _archLate=[];
function _archReset(){_ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archSaved={};_archDocs={};_archOrph={};_archState='ok';_archLate=[];}
function _archRef(u,y){return db.collection('users').doc(u).collection('data').doc('archive_'+y);}
function _archClosed(b){return !!(b&&(b.returned||b.cancelled));}
function _archLinked(f,b){return !!(f&&b&&(f.bookingId===b.id||f._bookingId===b.id||(Array.isArray(b.financeIds)&&b.financeIds.indexOf(f.id)>=0)||(b.financeId&&b.financeId===f.id)));}
function _archDate(s){s=String(s||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';}
function _archSer(d){d=d||{};return JSON.stringify({vehicles:d.vehicles||[],bizFinances:d.bizFinances||[],quotes:d.quotes||[]});}
function _archCount(){return _ARCH.b.size+_ARCH.f.size+_ARCH.bf.size+_ARCH.q.size;}
// Reapertura y borrados: un alquiler archivado que ya no está devuelto ni cancelado vuelve a main con sus movimientos;
// un presupuesto que vuelve a «pendiente», también. Lo que ya no existe sale del mapa. Un movimiento nuevo ligado a un alquiler archivado va con él.
function _archNorm(){
  if(!_archCount())return;
  const live={b:new Set(),f:new Set(),bf:new Set(),q:new Set()};
  (V||[]).forEach(v=>{
    const fin=Array.isArray(v&&v.finances)?v.finances:[];
    fin.forEach(f=>{if(f)live.f.add(f.id);});
    (Array.isArray(v&&v.bookings)?v.bookings:[]).forEach(b=>{
      if(!b)return;live.b.add(b.id);
      if(!_ARCH.b.has(b.id))return;
      const y=_ARCH.b.get(b.id);
      if(!_archClosed(b)){_ARCH.b.delete(b.id);fin.forEach(f=>{if(_archLinked(f,b))_ARCH.f.delete(f.id);});}
      else fin.forEach(f=>{if(_archLinked(f,b)&&!_ARCH.f.has(f.id))_ARCH.f.set(f.id,y);});
    });
  });
  (BF||[]).forEach(e=>{if(e)live.bf.add(e.id);});
  (QT||[]).forEach(q=>{if(!q)return;live.q.add(q.id);if(q.status==='pendiente')_ARCH.q.delete(q.id);});
  ['b','f','bf','q'].forEach(k=>{[..._ARCH[k].keys()].forEach(id=>{if(!live[k].has(id))_ARCH[k].delete(id);});});
}
// PR 19 (M2): al eliminar definitivamente un coche se quita también su historial archivado (huérfanos de _archOrph).
// El siguiente guardado reescribe esos archive_YYYY en la misma transacción que main. No toca otros coches.
function _archDropVehicle(id){
  if(!id||typeof _archOrph==='undefined'||!_archOrph)return 0;
  let n=0;
  Object.keys(_archOrph).forEach(y=>{
    const L=_archOrph[y]||[],k=L.filter(o=>!(o&&o.id===id));
    n+=L.length-k.length;
    if(k.length)_archOrph[y]=k;else delete _archOrph[y];
  });
  return n;
}
// PR 19 (M2): historial archivado de coches que ya no están (huérfanos anteriores) para que la copia v4 no lo pierda invisible.
// Se añade como coche archivado (archived:true, en el Archivo, no en la Flota), sin campos nuevos de formato. Si no hay huérfanos, [].
function _archOrphExport(){
  const out=[],by={};
  if(typeof _archOrph==='undefined'||!_archOrph)return out;
  const live=new Set((V||[]).filter(v=>v).map(v=>v.id));
  Object.keys(_archOrph).sort().forEach(y=>{
    (_archOrph[y]||[]).forEach(ve=>{
      if(!ve||!ve.id||live.has(ve.id))return;
      let o=by[ve.id];
      if(!o){o=by[ve.id]=JSON.parse(JSON.stringify(ve));o.bookings=[];o.finances=[];o.archived=true;if(!o.archiveReason)o.archiveReason='deleted';out.push(o);}
      const hb=new Set(o.bookings.map(b=>b&&b.id)),hf=new Set(o.finances.map(f=>f&&f.id));
      (Array.isArray(ve.bookings)?ve.bookings:[]).forEach(b=>{if(b&&!hb.has(b.id)){hb.add(b.id);o.bookings.push(JSON.parse(JSON.stringify(b)));}});
      (Array.isArray(ve.finances)?ve.finances:[]).forEach(f=>{if(f&&!hf.has(f.id)){hf.add(f.id);o.finances.push(JSON.parse(JSON.stringify(f)));}});
    });
  });
  return out;
}
// Documentos de archivo tal y como deben quedar según lo que hay en memoria ({año: {year,vehicles,bizFinances,quotes}})
function _archBuild(){
  const out={},vm={};
  const Y=y=>out[y]||(out[y]={year:Number(y),vehicles:[],bizFinances:[],quotes:[]});
  const VE=(y,v)=>{const k=y+'|'+v.id;if(!vm[k]){vm[k]={id:v.id,name:v.name||'',plate:v.plate||'',bookings:[],finances:[]};Y(y).vehicles.push(vm[k]);}return vm[k];};
  (V||[]).forEach(v=>{
    if(!v)return;
    (Array.isArray(v.bookings)?v.bookings:[]).forEach(b=>{const y=b&&_ARCH.b.get(b.id);if(y)VE(y,v).bookings.push(b);});
    (Array.isArray(v.finances)?v.finances:[]).forEach(f=>{const y=f&&_ARCH.f.get(f.id);if(y)VE(y,v).finances.push(f);});
  });
  (BF||[]).forEach(e=>{const y=e&&_ARCH.bf.get(e.id);if(y)Y(y).bizFinances.push(e);});
  (QT||[]).forEach(q=>{const y=q&&_ARCH.q.get(q.id);if(y)Y(y).quotes.push(q);});
  Object.keys(_archOrph).forEach(y=>{(_archOrph[y]||[]).forEach(o=>Y(y).vehicles.push(o));}); // coches que ya no están en main: se conservan tal cual
  return out;
}
// Años de archivo que hay que escribir (cambiados desde lo último leído o guardado). Nunca si el archivo no se pudo cargar.
function _archDirty(){
  if(_archState!=='ok')return {};
  _archNorm();
  const b=_archBuild(),out={};
  new Set(Object.keys(_archSaved).concat(Object.keys(b))).forEach(y=>{
    const d=b[y]||{year:Number(y),vehicles:[],bizFinances:[],quotes:[]},s=_archSer(d);
    if(s!==_archSaved[y])out[y]=s;
  });
  return out;
}
// Mezcla documentos de archivo en memoria. Id repetido: gana el que ya está (main). setSaved: son lo que hay en la nube.
function _archMerge(docs,setSaved){
  const ids={b:new Set(),f:new Set(),bf:new Set(),q:new Set()};
  (V||[]).forEach(v=>{if(!v)return;(v.bookings||[]).forEach(b=>b&&ids.b.add(b.id));(v.finances||[]).forEach(f=>f&&ids.f.add(f.id));});
  (BF||[]).forEach(e=>e&&ids.bf.add(e.id));(QT||[]).forEach(q=>q&&ids.q.add(q.id));
  const L=x=>Array.isArray(x)?x:[],P=(arr,x)=>arr.push(x);
  Object.keys(docs||{}).sort().forEach(y=>{
    const d=docs[y]||{};
    if(setSaved){_archSaved[y]=_archSer(d);_archDocs[y]=d;}
    L(d.vehicles).forEach(ve=>{
      if(!ve)return;
      const v=(V||[]).find(x=>x&&x.id===ve.id);
      if(!v){(_archOrph[y]||(_archOrph[y]=[])).push(ve);return;}
      if(!Array.isArray(v.bookings))v.bookings=[];
      if(!Array.isArray(v.finances))v.finances=[];
      L(ve.bookings).forEach(b=>{if(!b||ids.b.has(b.id))return;ids.b.add(b.id);P(v.bookings,b);_ARCH.b.set(b.id,y);});
      L(ve.finances).forEach(f=>{if(!f||ids.f.has(f.id))return;ids.f.add(f.id);P(v.finances,f);_ARCH.f.set(f.id,y);});
    });
    L(d.bizFinances).forEach(e=>{if(!e||ids.bf.has(e.id))return;ids.bf.add(e.id);P(BF,e);_ARCH.bf.set(e.id,y);});
    L(d.quotes).forEach(q=>{if(!q||ids.q.has(q.id))return;ids.q.add(q.id);P(QT,q);_ARCH.q.set(q.id,y);});
  });
  // id repetido en main y archivo: gana main y el año se reescribe sin él en el siguiente guardado
}
// F3: importar una copia que no trae nada de lo archivado (p. ej. hecha con una versión sin archivado) no borra el archivo: se conserva y se avisa
function _archImportKeep(data){
  if(_archState!=='ok'||!_archCount())return null;
  const ids=new Set(),A=(x=>Array.isArray(x)?x:[]);
  A(data.vehicles).forEach(v=>{if(!v)return;A(v.bookings).forEach(x=>x&&ids.add(x.id));A(v.finances).forEach(x=>x&&ids.add(x.id));});
  A(data.bizFinances).forEach(x=>x&&ids.add(x.id));A(data.quotes).forEach(x=>x&&ids.add(x.id));
  if([..._ARCH.b.keys(),..._ARCH.f.keys(),..._ARCH.bf.keys(),..._ARCH.q.keys()].some(id=>ids.has(id)))return null; // la copia trae lo archivado: lo sustituye
  return _archBuild();
}
function _archImportAfter(k){
  if(!k)return;
  const bf=new Set(),q=new Set();Object.keys(k).forEach(y=>{k[y].bizFinances.forEach(x=>bf.add(x.id));k[y].quotes.forEach(x=>q.add(x.id));});
  BF=(BF||[]).filter(x=>!(x&&bf.has(x.id)));QT=(QT||[]).filter(x=>!(x&&q.has(x.id)));
  _ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={};_archMerge(k,false);
  _saveToast('La copia no trae el historial archivado: se conserva el que ya había en la nube.','w');
}
// Al cargar: se listan los documentos archive_YYYY de esta cuenta (8 s como mucho). Si falla, la app entra con main y no se escribe ningún archivo.
async function _archLoad(u){
  let snap;
  try{snap=await Promise.race([db.collection('users').doc(u).collection('data').get(),new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),8000))]);}
  catch(e){
    if(u!==_uid)return;
    _archState='error';console.warn('[archivo] no cargado:',e&&e.message);
    _saveToast('No se ha podido cargar el historial archivado. Los informes de años archivados pueden salir incompletos.','w');
    return;
  }
  if(u!==_uid)return;
  const docs={};
  (snap.docs||[]).forEach(x=>{const m=/^archive_(\d{4})$/.exec(x.id);if(m)docs[m[1]]=x.data()||{};});
  _archState='ok'; // PR 7: si se reintenta tras un fallo (buscador) y ahora carga, el archivo vuelve a estar disponible
  _archMerge(docs,true);
}
// JSON importable (claves de la copia v4) con lo archivado de docs recolocado en su sitio
function _archInline(payload,docs){
  const o=JSON.parse(JSON.stringify(payload||{}));
  if(!Array.isArray(o.vehicles))o.vehicles=[];if(!Array.isArray(o.bizFinances))o.bizFinances=[];if(!Array.isArray(o.quotes))o.quotes=[];
  const has=(arr,id)=>arr.some(x=>x&&x.id===id);
  Object.keys(docs||{}).sort().forEach(y=>{
    const d=docs[y]||{};
    (d.vehicles||[]).forEach(ve=>{
      const v=o.vehicles.find(x=>x&&x.id===ve.id);if(!v)return;
      if(!Array.isArray(v.bookings))v.bookings=[];if(!Array.isArray(v.finances))v.finances=[];
      (ve.bookings||[]).forEach(b=>{if(b&&!has(v.bookings,b.id))v.bookings.push(b);});
      (ve.finances||[]).forEach(f=>{if(f&&!has(v.finances,f.id))v.finances.push(f);});
    });
    (d.bizFinances||[]).forEach(e=>{if(e&&!has(o.bizFinances,e.id))o.bizFinances.push(e);});
    (d.quotes||[]).forEach(q=>{if(q&&!has(o.quotes,q.id))o.quotes.push(q);});
  });
  return o;
}
async function _archExportOk(){return _archState==='ok'||await uiConfirm('No se ha podido cargar el historial archivado: esta exportación no lo incluye. ¿Exportar de todos modos?');}
function _archMainBytes(){return _jsonBytes(_cloudPayload((_loadedRev||0)+1));}
// Qué se movería: lo cerrado con más de 12 meses y, si main sigue en 600 KB o más, meses enteros (del más antiguo) sin tocar los últimos 6 meses.
// Alquileres devueltos o cancelados (con sus movimientos ligados), movimientos sueltos y del negocio, presupuestos no pendientes.
function _archCandidates(){
  _archNorm();
  const hoy=todayStr(),c12=_addMonths(hoy,-12),c6=_addMonths(hoy,-6),items=[];
  (V||[]).forEach(v=>{
    if(!v)return;
    const fin=Array.isArray(v.finances)?v.finances:[],linked=new Set();
    (Array.isArray(v.bookings)?v.bookings:[]).forEach(b=>{
      if(!b)return;
      const lf=fin.filter(f=>_archLinked(f,b));lf.forEach(f=>linked.add(f.id));
      if(_ARCH.b.has(b.id)||!_archClosed(b))return;
      const d=_archDate(b.endDate);if(!d)return;
      items.push({d:d,ids:[['b',b.id]].concat(lf.filter(f=>!_ARCH.f.has(f.id)).map(f=>['f',f.id]))});
    });
    fin.forEach(f=>{if(!f||linked.has(f.id)||_ARCH.f.has(f.id))return;const d=_archDate(f.date);if(d)items.push({d:d,ids:[['f',f.id]]});});
  });
  (BF||[]).forEach(e=>{if(!e||_ARCH.bf.has(e.id))return;const d=_archDate(e.date);if(d)items.push({d:d,ids:[['bf',e.id]]});});
  (QT||[]).forEach(q=>{if(!q||_ARCH.q.has(q.id)||q.status==='pendiente')return;const d=_archDate(q.endDate||q.createdAt||q.startDate);if(d)items.push({d:d,ids:[['q',q.id]]});});
  // cada año de archivo es un documento de 1 MB como mucho: se elige lo más antiguo que cabe (con margen)
  const yb={},_ab=_archBuild(),YMAX=950*1024,fits=i=>{const y=i.d.slice(0,4);if(yb[y]===undefined)yb[y]=_ab[y]?_jsonBytes(_ab[y]):200;if(yb[y]+i.sz>YMAX)return false;yb[y]+=i.sz;return true;};
  items.forEach(i=>{i.sz=i.ids.reduce((n,p)=>n+_archObjBytes(p),0);});items.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  const before=_archMainBytes(),sel=items.filter(i=>i.d<c12&&fits(i)),TARGET=600*1024;
  _archTag(sel);
  let after=_archMainBytes();
  if(after>=TARGET){
    const months=[...new Set(items.filter(i=>i.d>=c12).map(i=>i.d.slice(0,7)))].filter(m=>_addMonths(m+'-01',1)<=c6).sort();
    for(const m of months){
      if(after<TARGET)break;
      const add=items.filter(i=>i.d>=c12&&i.d.slice(0,7)===m&&fits(i));
      _archTag(add);sel.push(...add);after=_archMainBytes();
    }
  }
  _archUntag(sel);
  const years={};
  sel.forEach(i=>{const y=i.d.slice(0,4),t=years[y]||(years[y]={b:0,f:0,bf:0,q:0});i.ids.forEach(p=>{t[p[0]]++;});});
  return {sel:sel,years:years,before:before,after:sel.length?after:before};
}
function _archObjBytes(p){
  const k=p[0],id=p[1],F=a=>(a||[]).find(x=>x&&x.id===id);let o=null;
  if(k==='bf')o=F(BF);else if(k==='q')o=F(QT);else (V||[]).some(v=>v&&(o=F(k==='b'?v.bookings:v.finances)));
  return o?_jsonBytes(o)+1:0;
}
function _archTag(sel){(sel||[]).forEach(i=>{const y=i.d.slice(0,4);i.ids.forEach(p=>_ARCH[p[0]].set(p[1],y));});}
function _archUntag(sel){(sel||[]).forEach(i=>{i.ids.forEach(p=>_ARCH[p[0]].delete(p[1]));});}
function _archBlockWhy(){
  if(_archState!=='ok')return 'No se ha podido cargar el historial archivado: ahora no se puede archivar.';
  if(!_uid||!_loadedOK)return 'Los datos aún no están cargados.';
  if(_holdCloudWrite)return 'Hay correcciones de datos sin subir: revísalas antes de archivar.';
  if(_saveBlocked||_saveWhy==='conflict')return 'Hay cambios hechos desde otro dispositivo: recarga la app antes de archivar.';
  if(_saveInFlight)return 'Se están guardando cambios: espera unos segundos.';
  return '';
}
// Archivar (solo a mano, tras confirmar): se apunta lo elegido y se guarda por el camino de siempre (una transacción: archivo + main recortado).
// Si no sube, se deshace en memoria y la copia local vuelve a ser la completa: en la nube no ha cambiado nada.
async function _archRun(){
  const why=_archBlockWhy();if(why){_saveToast(why,'w');return false;}
  const c=_archCandidates();
  if(!c.sel.length){_saveToast('No hay nada que archivar todavía.','w');return false;}
  const ys=Object.keys(c.years);
  _archTag(c.sel);_invalidateRsCache();
  clearTimeout(_saveTimer);_saveTimer=null; // los cambios pendientes suben en este mismo guardado (F2)
  _dirty=true;_dirtySeq++;
  try{await _saveToCloud({skipDropCheck:true});}catch(e){}
  const left=_archDirty();
  if(ys.some(y=>left[y]!==undefined)){
    _archUntag(c.sel);_invalidateRsCache();
    if(_dirty)_pendWrite();
    _saveToast(_saveWhy==='conflict'?'No se ha archivado nada: hay cambios hechos desde otro dispositivo. Recarga la app antes de archivar.':_saveWhy==='size'?'No se ha archivado nada: aun archivando, los datos pasarían de 1 MB.':'No se ha archivado nada: no se ha podido guardar en la nube. Inténtalo de nuevo con conexión.');
    return false;
  }
  const n=c.sel.reduce((s,i)=>s+i.ids.length,0);
  _saveToast('Historial archivado: '+n+(n===1?' elemento':' elementos')+' ('+ys.sort().join(', ')+'). Los datos del negocio ocupan ahora '+Math.round(_archMainBytes()/1024)+' KB.','ok');
  return true;
}
function _cloudPayload(rev){
  _archNorm();
  const A=_ARCH,has=_archCount()>0; // A5b: lo archivado no va en data/main (mismas claves y campos de siempre)
  const vs=has?(V||[]).map(v=>{if(!v)return v;const o=Object.assign({},v);if(Array.isArray(v.bookings))o.bookings=v.bookings.filter(b=>!(b&&A.b.has(b.id)));if(Array.isArray(v.finances))o.finances=v.finances.filter(f=>!(f&&A.f.has(f.id)));return o;}):V;
  const clean=_stripPhotos(JSON.parse(JSON.stringify(vs)));
  const _safeJSON=x=>JSON.parse(JSON.stringify(x??[]));
  const bf=has?(BF||[]).filter(e=>!(e&&A.bf.has(e.id))):BF,qt=has?(QT||[]).filter(q=>!(q&&A.q.has(q.id))):QT;
  return {vehicles:clean,bizFinances:_safeJSON(bf),owners:_safeJSON(OW),clients:_safeJSON(CL),recurring:_safeJSON(RR),quotes:_safeJSON(qt),settings:_ajNorm(AJ),fines:_safeJSON(FN),ownerClosings:JSON.parse(JSON.stringify(_cmNorm(OC))),rateSeasons:JSON.parse(JSON.stringify(_rsNorm(RS))),rev:rev, // PR 9: siempre (si se borran todas, no quedan las antiguas por el merge)
    updatedAt:new Date().toISOString()};
}
function _jsonBytes(obj){return new Blob([JSON.stringify(obj)]).size;}
function _setSaveStatus(state,msg){
  let el=document.getElementById('saveStatus');
  if(!el){
    el=document.createElement('div');
    el.id='saveStatus';
    el.className='d-stat';
    document.body.appendChild(el);
  }
  clearTimeout(_saveStatusTimer);
  if(state==='saving'){el.className='d-stat';el.style.display='flex';el.textContent='Guardando…';}
  else if(state==='saved'){el.className='d-stat ok';el.style.display='flex';el.textContent='Guardado';_saveStatusTimer=setTimeout(function(){el.style.display='none';},1800);}
  else if(state==='error'){el.className='d-stat err';el.style.display='flex';el.textContent=msg||'Error al guardar';}
  else if(state==='unsaved'){el.className='d-stat err';el.style.display='flex';el.textContent=msg||'Sin subir · reintentando';} // no se oculta solo
  else el.style.display='none';
}
function _showCloudConflict(){
  if(document.getElementById('cloudConflict'))return;
  _saveBlocked=true;
  const d=document.createElement('div');
  d.id='cloudConflict';
  d.className='d-dlg';
  d.innerHTML='<div role="alertdialog" aria-modal="true">'
    +'<h3>Hay cambios hechos desde otro dispositivo</h3>'
    +'<p>Hay cambios hechos desde otro dispositivo. Recarga para no perderlos. Los cambios de esta pantalla no se han subido.</p>'
    +'<button id="cfReload" class="btn-pri">Recargar</button>'
    +'<button id="cfDownload" class="btn-sec">Descargar copia de mis cambios locales</button>'
    +'</div>';
  document.body.appendChild(d);
  d.querySelector('#cfReload').onclick=function(){location.reload();};
  d.querySelector('#cfDownload').onclick=async function(){await exportData();};
  _setSaveStatus('error','Hay cambios en otro dispositivo');
}
async function _saveToCloud(opts){
  opts=opts||{};
  if(_saveBlocked)return;
  if(_saveInFlight){_saveQueued=opts;return;}
  const g=_saveGen;
  _saveInFlight=true;
  try{return await _saveToCloudBody(opts);}
  finally{
    if(g!==_saveGen)return; // la sesión cambió mientras tanto: _saveReset ya dejó todo a cero
    _saveInFlight=false;
    if(_saveQueued&&!_saveBlocked){const q=_saveQueued;_saveQueued=null;_saveToCloud(q);}
    else _saveQueued=null;
    if(_remoteAgain){const sn=_remoteAgain;_remoteAgain=null;_mainRemoteSnap(sn);} // PR 18: cambio remoto visto mientras se guardaba
  }
}
async function _saveToCloudBody(opts){
  opts=opts||{};
  if(_holdCloudWrite&&!opts.force){console.warn('[save] Correcciones solo en memoria — no se sube a la nube');_setSaveStatus('error','No subido: correcciones solo en local');return;}
  if(!_uid){console.warn('[save] No UID — no guardado');return;}
  if(!_loadedOK){console.warn('[save] Carga no completada — no se guarda');return;}
  if(_saveBlocked)return;
  const vCount=(V||[]).length;
  const mCount=_countMovements();
  const wipedV=_cloudCounts.vehicles>0&&vCount===0;
  const wipedM=_cloudCounts.movements>0&&mCount===0;
  if(wipedV||wipedM){
    if(opts.fromHide){console.warn('[save] No se guarda al cerrar: el estado vacía vehículos o movimientos');return;}
    if(!opts.skipDropCheck&&!_dropOk){
      const parts=[];
      if(wipedV)parts.push('vehículos (había '+_cloudCounts.vehicles+', ahora 0)');
      if(wipedM)parts.push('movimientos (había '+_cloudCounts.movements+', ahora 0)');
      const ok=await uiConfirm('El estado a guardar deja a cero: '+parts.join(' y ')+'. Eso puede borrar datos en la nube. ¿Guardar de todos modos?');
      if(!ok){if(_saveFailed){_saveFailed=false;_setSaveStatus('hide');}return;}
      _dropOk=true; // los reintentos automáticos no lo vuelven a preguntar
    }
  }
  const seq0=_dirtySeq; // cambios nuevos mientras se guarda no pueden quitar la marca _dirty
  // N1/N2: cada guardado captura al empezar su sesión, su documento (con el uid) y su rev de partida. El callback de la
  // transacción (que el SDK puede repetir tarde) nunca lee _uid, _docRef() ni _loadedRev «en vivo»: si el intento venció o la sesión cambió, aborta sin escribir.
  const gen=_saveGen,uid0=_uid,ref=_docRef(),baseRev=Number(_loadedRev)||0,att={dead:false};
  const stale=function(){return att.dead||gen!==_saveGen||_uid!==uid0;};
  const staleErr=function(){const er=new Error('stale');er.code='stale';return er;}; // no cuenta como fallo ni como conflicto
  const nextRev=(Number(_loadedRev)||0)+1;
  let payload;
  try{payload=_cloudPayload(nextRev);}
  catch(e){_setSaveStatus('error','Error al guardar');_saveToast('Error al guardar: '+(e&&e.message?e.message:e));return;}
  const bytes=_jsonBytes(payload);
  const WARN=800*1024, BLOCK=1000*1024;
  const _rv=_archState==='ok'?{t:'Revisar historial',fn:openArchiveSheet}:null; // A5b: se propone archivar, nunca se archiva solo
  if(bytes>=BLOCK){
    _setSaveStatus('error','Demasiado grande');_saveWhy='size';
    _saveToast('No se ha guardado: los datos ocupan '+Math.round(bytes/1024)+' KB y el límite del documento es 1 MB. Exporta una copia y reduce el historial antes de seguir.',undefined,_rv);
    return;
  }
  if(bytes>=WARN){
    if(!_sizeWarned){_sizeWarned=true;_saveToast('Aviso: los datos ocupan '+Math.round(bytes/1024)+' KB. El límite es 1 MB; conviene exportar una copia y revisar el historial.','warn',_rv);}
  }else _sizeWarned=false;
  // A5b: años de archivo cambiados, en la misma transacción que main (ref con el uid de este guardado)
  const _aw=_archDirty(),_aSet=Object.keys(_aw).map(y=>{const d=JSON.parse(_aw[y]);d.year=Number(y);d.archivedAt=new Date().toISOString();return {y:y,s:_aw[y],d:d,ref:_archRef(uid0,y)};});
  const _aL={};if(_archLate.length&&_archState==='ok'){const b=_archBuild();_archLate.forEach(w=>w.ys.forEach(y=>{_aL[y]=b[y]||{year:Number(y),vehicles:[],bizFinances:[],quotes:[]};}));}
  let _lateHit=null;
  if(_aSet.some(a=>_jsonBytes(a.d)>=BLOCK)){
    _setSaveStatus('error','Demasiado grande');_saveWhy='size';
    _saveToast('No se ha guardado: un año del historial archivado pasa de 1 MB.');
    return;
  }
  try{
    _setSaveStatus('saving');
    let usedRev=nextRev,_to;
    const _lim=new Promise(function(_,rej){_to=setTimeout(function(){const er=new Error('timeout');er.code='timeout';rej(er);},15000);}); // F2: con mala cobertura la transacción puede colgarse
    try{
      await Promise.race([db.runTransaction(async function(tx){
        if(stale())throw staleErr();
        const snap=await tx.get(ref);
        if(stale())throw staleErr();
        const cd=snap.exists?(snap.data()||{}):{};
        const cloudRev=Number(cd.rev)||0;
        if(cloudRev>baseRev){
          // si lo que hay en la nube es un guardado nuestro que venció por tiempo pero llegó, no es otro dispositivo
          if(!_ownLate.some(function(w){return w.rev===cloudRev&&w.at===cd.updatedAt;})){const err=new Error('CONFLICT');err.code='conflict';throw err;}
          usedRev=cloudRev+1;
        }else usedRev=nextRev;
        _aSet.forEach(a=>tx.set(a.ref,a.d)); // A5b: primero el archivo (completo); en la misma transacción que main
        _lateHit=_archLate.find(w=>w.rev===cloudRev&&w.at===cd.updatedAt)||null; // F1: llegó tarde un archivado nuestro
        if(_lateHit)_lateHit.ys.forEach(y=>{if(!_aSet.some(a=>a.y===y))tx.set(_archRef(uid0,y),Object.assign({},_aL[y],{year:Number(y),archivedAt:new Date().toISOString()}));});
        // merge para no borrar campos del documento que esta versión no conoce
        tx.set(ref,usedRev===nextRev?payload:Object.assign({},payload,{rev:usedRev}),{merge:true});
      }),_lim]);
    }catch(e){
      if(e&&e.code==='timeout')att.dead=true; // vencido: si el SDK repite el callback, aborta
      if(e&&e.code==='timeout')_ownLate=_ownLate.concat([{rev:nextRev,at:payload.updatedAt}]).slice(-5);
      if(e&&e.code==='timeout'&&gen===_saveGen&&_aSet.length)_archLate=_archLate.concat([{rev:nextRev,at:payload.updatedAt,ys:_aSet.map(a=>a.y)}]).slice(-5); // F1: puede llegar tarde
      throw e;
    }finally{clearTimeout(_to);}
    if(gen!==_saveGen)return; // sesión distinta: no se toca el estado de la nueva
    _loadedRev=usedRev;_ownLate=[];_saveWhy='';_dropOk=false;
    _aSet.forEach(a=>{_archSaved[a.y]=a.s;_archDocs[a.y]=a.d;});
    if(_lateHit){_lateHit.ys.forEach(y=>{if(!_aSet.some(a=>a.y===y)){_archSaved[y]=_archSer(_aL[y]);_archDocs[y]=_aL[y];}});_archLate=_archLate.filter(w=>w!==_lateHit);}
    _rvDropLocal(); // #139 la nube ya tiene el enlace de reseñas: fuera la copia local antigua (migración)
    _snapshotCounts();
    _saveFailed=false;_unsToast=false;_retryN=0;clearTimeout(_retryTimer);_retryTimer=null;
    if(_dirtySeq===seq0){_dirty=false;_pendClear();}
    _setSaveStatus('saved');
    console.log('[save] OK — vehículos:',V.length,'rev:',usedRev);
  }catch(e){
    if(gen!==_saveGen||(e&&e.code==='stale'))return;
    if(e&&(e.code==='conflict'||e.message==='CONFLICT')){ // conflicto de rev: no se reintenta (no se arregla solo)
      if(opts.auto){_setSaveStatus('hide');return 'conflict';} // auto: rechazo automático de presupuestos (lo resuelve _qtAutoRejectBoot)
      _dirty=true;_saveWhy='conflict';_pendWrite();_showCloudConflict();return;
    }
    console.error('[save] ERROR:',e);
    _dirty=true;_saveFailed=true;
    const why=_saveErrWhy(e);_saveWhy=why;
    _pendWrite();
    _setSaveStatus('unsaved',why==='perm'?'Sin subir · sin permiso':'');
    if(!_unsToast){_unsToast=true;_saveToast(why==='perm'?'No tienes permiso para guardar en la nube. Los cambios quedan en este móvil: cierra sesión y vuelve a entrar.':'No se ha podido guardar ('+(why==='timeout'?'la nube no responde':why==='red'?'sin conexión o conexión inestable':(e&&e.message?e.message:e))+'). Los cambios quedan sin subir y se reintentará solo.');}
    if(why!=='perm')_scheduleRetry(); // permission-denied / unauthenticated no se arreglan solos: sin reintento
  }
}
function _saveErrWhy(e){
  const c=String((e&&e.code)||'').replace('firestore/','');
  if(c==='timeout')return 'timeout';
  if(c==='permission-denied'||c==='unauthenticated')return 'perm';
  return 'red';
}
// ── PR 18 (I5): protección al usar la app en dos dispositivos ──
// Se escucha users/{uid}/data/main. Si otro dispositivo guarda (rev mayor que el local):
//  · sin cambios locales pendientes: se cargan los datos nuevos y se avisa «Datos actualizados desde otro dispositivo»;
//  · con cambios sin guardar: sale al momento el aviso de conflicto (recargar o descargar copia), sin pisar lo local.
function _mainListenStop(){
  _mainListenGen++;_remoteAgain=null;_remoteConflictRev=null;
  const u=_mainUnsub;_mainUnsub=null;_mainListenUid=null;
  if(typeof u==='function'){try{u();}catch(e){console.warn('[sync] unsubscribe',e&&e.message);}}
}
function _mainListenStart(){
  _mainListenStop(); // nunca dos escuchas a la vez
  if(!_uid||!_loadedOK)return;
  let ref=null;
  try{ref=_docRef();}catch(e){return;}
  if(!ref||typeof ref.onSnapshot!=='function')return; // entorno sin escucha en tiempo real: sigue el control de rev al guardar
  const gen=_mainListenGen,uid0=_uid;
  _mainListenUid=uid0;
  try{
    const un=ref.onSnapshot(function(snap){
      if(gen!==_mainListenGen||uid0!==_uid)return; // escucha de una sesión anterior
      try{_mainRemoteSnap(snap);}catch(e){console.warn('[sync]',e&&e.message);}
    },function(err){
      if(gen!==_mainListenGen)return;
      console.warn('[sync] escucha de la nube detenida:',err&&(err.code||err.message));
      _mainUnsub=null;
    });
    if(gen===_mainListenGen)_mainUnsub=typeof un==='function'?un:null;
    else if(typeof un==='function'){try{un();}catch(e){}}
  }catch(e){console.warn('[sync] no se pudo escuchar la nube:',e&&e.message);_mainUnsub=null;}
}
function _mainRemoteSnap(snap){
  if(!snap||!_uid||!_loadedOK)return;
  if(snap.metadata&&snap.metadata.hasPendingWrites)return; // eco local de una escritura nuestra aún sin confirmar
  if(typeof snap.exists==='function'?!snap.exists():snap.exists===false)return; // documento borrado: no se vacía nada aquí
  let d=null;try{d=snap.data()||{};}catch(e){return;}
  const remoteRev=Number(d.rev)||0,localRev=Number(_loadedRev)||0;
  if(!(remoteRev>localRev))return; // mismo rev (eco de nuestro guardado), menor o sin rev: nada nuevo
  if(_ownLate.some(function(w){return w.rev===remoteRev&&w.at===d.updatedAt;}))return; // guardado nuestro que venció por tiempo y llegó tarde
  if(_saveInFlight||_remoteBusy){_remoteAgain=snap;return;} // nuestro guardado en curso: se revisa al terminar
  if(_dirty||_saveBlocked||_saveTimer){
    if(document.getElementById('cloudConflict'))return;
    if(_remoteConflictRev===remoteRev&&_saveBlocked)return;
    _remoteConflictRev=remoteRev;
    _pendWrite(); // los cambios locales quedan a salvo en este móvil
    _showCloudConflict();
    return;
  }
  _mainRemoteApply(d,remoteRev);
}
async function _mainRemoteApply(d,remoteRev){
  const gen=_saveGen,uid0=_uid,seq0=_dirtySeq;
  _remoteBusy=true;
  try{
    // mismo camino que la carga inicial (_loadFromCloud), sin tocar la pantalla de carga
    const nV=_mergePhotos(Array.isArray(d.vehicles)?d.vehicles:[]);
    _archReset();await _archLoad(uid0);
    if(gen!==_saveGen||uid0!==_uid||!_loadedOK)return;
    if(_dirty||_dirtySeq!==seq0||_saveInFlight||_saveTimer){ // el usuario cambió algo mientras tanto: no se pisa
      if(_dirty&&!document.getElementById('cloudConflict')){_remoteConflictRev=remoteRev;_pendWrite();_showCloudConflict();}
      else _remoteAgain={exists:true,data:function(){return d;}};
      return;
    }
    if(!(remoteRev>(Number(_loadedRev)||0)))return;
    V=nV;_invalidateRsCache();
    BF=Array.isArray(d.bizFinances)?d.bizFinances:[];
    OW=Array.isArray(d.owners)?d.owners:[];
    CL=Array.isArray(d.clients)?d.clients:[];
    RR=Array.isArray(d.recurring)?d.recurring:[];
    QT=Array.isArray(d.quotes)?d.quotes:[];
    AJ=_ajNorm(d.settings);
    FN=_muNorm(d.fines);
    OC=_cmNorm(d.ownerClosings);
    RS=_rsNorm(d.rateSeasons);
    _invalidateRsCache();
    _normalizeState();
    if(_normFixes){_holdCloudWrite=true;_showNormNotice(_normFixes,'local');}
    _loadedRev=remoteRev;
    _snapshotCounts();
    _remoteConflictRev=null;
    try{if(AV&&!(V||[]).some(function(v){return v&&v.id===AV;}))AV=null;if(document.getElementById('PC')&&typeof render==='function')render();}catch(e){console.warn('[sync] repintar',e&&e.message);}
    _saveToast('Datos actualizados desde otro dispositivo','ok');
    console.log('[sync] Datos actualizados desde otro dispositivo — rev:',remoteRev);
  }catch(e){console.warn('[sync]',e&&e.message);}
  finally{
    _remoteBusy=false;
    if(_remoteAgain&&!_saveInFlight){const sn=_remoteAgain;_remoteAgain=null;try{_mainRemoteSnap(sn);}catch(e){}}
  }
}
// Sesión nueva o cerrada: se olvida todo lo de guardados de la anterior (un guardado colgado ya no bloquea ni escribe)
function _saveReset(){
  _saveGen++;_saveInFlight=false;_saveQueued=null;_ownLate=[];_saveWhy='';_dropOk=false;_pendCur=null;
  _archReset(); // A5b: nada del archivo de una cuenta pasa a otra
  clearTimeout(_retryTimer);_retryTimer=null;
}
// Copia local del último estado no subido (se recupera al volver a abrir la app con la misma cuenta). Una clave por cuenta.
function _pendWrite(){
  if(!_uid||!_loadedOK||_pendDrop)return; // A12: «Borrar copia y cerrar» en curso
  try{
    const k=_pendKey(_uid);
    // F1: si hay una copia anterior sin decidir (hoja cerrada sin elegir), se aparta y la edición nueva, más reciente, va encima
    if(_pendCur&&_pendCur.uid===_uid){const raw=localStorage.getItem(k);if(raw&&!localStorage.getItem(_pendAnt(_uid))){let o=null;try{o=JSON.parse(raw);}catch(e){}if(o&&o.at===_pendCur.at)localStorage.setItem(_pendAnt(_uid),raw);}}
    const _o={uid:_uid,baseRev:_loadedRev,at:new Date().toISOString(),payload:_cloudPayload((Number(_loadedRev)||0)+1)};
    const _aw=_archDirty();if(Object.keys(_aw).length){_o.arch={};Object.keys(_aw).forEach(y=>{_o.arch[y]=JSON.parse(_aw[y]);});} // A5b: años de archivo sin subir
    localStorage.setItem(k,JSON.stringify(_o));
  }catch(e){_saveToast('No se ha podido guardar una copia local','w');}
}
function _pendParse(raw,u){try{const o=JSON.parse(raw||'null');return o&&typeof o==='object'&&o.uid===u&&o.payload&&typeof o.payload==='object'?o:null;}catch(e){return null;}}
function _pendRead(u){u=u||_uid;if(!u)return null;return _pendParse(localStorage.getItem(_pendAnt(u)),u)||_pendParse(localStorage.getItem(_pendKey(u)),u);}
// Copias locales de esta cuenta que hay que ofrecer: primero la más antigua (_ant) y después la actual. Las que ya están en la nube se borran en silencio.
function _pendPrepare(){
  _pendCur=null;
  if(!_uid)return null;
  let cl='';
  const sx=function(o){const c=Object.assign({},o);delete c.rev;delete c.updatedAt;return JSON.stringify(c);};
  try{cl=sx(_cloudPayload(0));}catch(e){}
  const archEq=function(o){return !o.arch||Object.keys(o.arch).every(function(y){return _archSer(o.arch[y])===_archSaved[y];});}; // A5b
  const rd=function(k){try{const o=_pendParse(localStorage.getItem(k),_uid);if(o&&cl&&sx(o.payload)===cl&&archEq(o)){localStorage.removeItem(k);return null;}return o;}catch(e){return null;}};
  const ant=rd(_pendAnt(_uid)),cur=rd(_pendKey(_uid));
  const p=ant||cur;
  if(!p)return null;
  _pendCur=p;
  return {p:p,ant:!!ant,solo:!(ant&&cur),match:Number(p.baseRev)===(Number(_loadedRev)||0)};
}
function _pendMigrate(u){ // clave única antigua → clave de esta cuenta, solo si es de esta cuenta
  try{
    const raw=localStorage.getItem(_PEND_OLD);if(!raw)return;
    const o=_pendParse(raw,u);
    if(o){if(!localStorage.getItem(_pendKey(u)))localStorage.setItem(_pendKey(u),raw);localStorage.removeItem(_PEND_OLD);}
  }catch(e){}
}
function _pendClear(){
  if(_dirty||!_uid)return;
  try{
    const k=_pendKey(_uid);
    const o=_pendParse(localStorage.getItem(k),_uid);
    if(_pendCur&&o&&o.at===_pendCur.at)return; // es la copia que aún no se ha decidido: no se borra al subir otra cosa
    localStorage.removeItem(k);
  }catch(e){}
}
// Al reabrir: hoja «Hay cambios sin subir». La copia local no se borra hasta que se elige o el guardado termina bien.
function _pendSheet(o){
  const p=o.p,match=o.match&&o.solo; // con dos copias, ninguna se recupera sola: se decide una a una y la otra no se pierde
  const at=(function(){try{return new Date(p.at).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return '';}})();
  const t=!o.solo
    ?'Hay dos copias de cambios sin subir. Esta es la más antigua ('+at+'). No se pueden recuperar las dos a la vez: descárgala (se puede importar con «Importar copia») o descártala, y después te enseño la más reciente.'
    :match
    ?'Al cerrar la app quedaron cambios sin subir a la nube (copia del '+at+'). Nadie ha guardado desde otro dispositivo, así que puedes recuperarlos y subirlos.'
    :'Al cerrar la app quedaron cambios sin subir a la nube (copia del '+at+'), pero desde otro dispositivo se ha guardado después. No se recuperan solos para no pisar lo del otro dispositivo: descárgalos y revísalos.';
  openSheet('<div class="stitle">Hay cambios sin subir</div>'
    +'<div style="font-size:13px;color:var(--text2);line-height:1.6;margin-bottom:20px">'+t+'</div>'
    +(match?'<button id="pdRec" class="btn-pri" onclick="_pendRecover()" style="margin-bottom:10px">Recuperar y subir</button>':'')
    +'<button id="pdDl" class="btn-sec" onclick="_pendDownload()" style="margin-bottom:10px;width:100%">'+(match?'Descargar copia':'Descargar cambios sin subir')+'</button>'
    +'<button id="pdDis" class="btn-dang" onclick="_pendDiscard()">Descartar</button>');
}
function _pendDownload(){const p=_pendCur||_pendRead();if(p)_downloadBackup(_archInline(p.payload,Object.assign({},_archDocs,p.arch||{})),'deiros_cambios_sin_subir_'+String(p.at||'').slice(0,10)+'.json');} // A5b: con lo archivado recolocado
async function _pendDiscard(){
  if(!await uiConfirm('¿Descartar los cambios sin subir? No se podrán recuperar.'))return;
  const p=_pendCur;
  try{ // se borra solo la copia que enseñó la hoja (la otra, si hay, se queda y se ofrece después)
    [_pendAnt(_uid),_pendKey(_uid)].forEach(function(k){const o=_pendParse(localStorage.getItem(k),_uid);if(!p||(o&&o.at===p.at))localStorage.removeItem(k);});
  }catch(e){}
  const n=_pendPrepare(); // ¿queda otra copia que ofrecer?
  if(n)_pendSheet(n);else closeSheet();
}
function _pendRecover(){
  const p=_pendCur;if(!p||p.uid!==_uid)return;
  if(_dirty||(_pendParse(localStorage.getItem(_pendAnt(_uid)),_uid)&&_pendParse(localStorage.getItem(_pendKey(_uid)),_uid))){_saveToast('Hay otros cambios sin subir: descarga esta copia o descártala.','w');return;}
  const d=p.payload;
  V=_mergePhotos(d.vehicles||[]);_invalidateRsCache();
  BF=d.bizFinances||[];OW=d.owners||[];CL=d.clients||[];RR=d.recurring||[];QT=d.quotes||[];
  AJ=_ajNorm(d.settings);
  FN=_muNorm(d.fines); // PR 9
  OC=_cmNorm(d.ownerClosings); // PR 12
  RS=_rsNorm(d.rateSeasons); // PR 16
  if(_archState==='ok'){const _sv=_archSaved;_ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={};_archMerge(Object.assign({},_archDocs,p.arch||{}),false);_archSaved=_sv;} // A5b: lo archivado (y lo archivado sin subir de esta copia)
  _normalizeState();
  try{if(_pendParse(localStorage.getItem(_pendAnt(_uid)),_uid))localStorage.removeItem(_pendAnt(_uid));}catch(e){} // era la única copia: ya está en memoria y se vuelve a copiar si falla
  _pendCur=null;
  closeSheet();
  save(); // flujo normal: la copia local se borra solo cuando sube bien (_pendClear)
  nav('dashboard');
}
// Reintento: 5 s, 15 s, 30 s, 60 s y después cada 2 min. Un solo temporizador a la vez; usa _saveInFlight vía _saveToCloud.
function _scheduleRetry(){
  if(_retryTimer||_saveBlocked)return;
  const W=[5,15,30,60,120],s=W[Math.min(_retryN,W.length-1)]*1000;
  _retryN++;
  _retryTimer=setTimeout(function(){_retryTimer=null;_retryNow();},s);
}
function _retryNow(){
  if(!_saveFailed||!_dirty||_saveBlocked||!_uid||_saveWhy==='perm')return;
  if(_saveInFlight||_saveTimer)return; // ya hay un guardado en curso o a punto de salir: si falla, él mismo programa el reintento (una sola escritura)
  _saveToCloud({retry:true});
}
function _retryKick(){
  if(!_saveFailed||_saveWhy==='perm')return;
  clearTimeout(_retryTimer);_retryTimer=null;
  _retryNow();
}
window.addEventListener('online',_retryKick);
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')_retryKick();else if(_dirty)_pendWrite();});
window.addEventListener('pagehide',function(){if(_dirty)_pendWrite();});
function _flushPendingSave(){
  if(!_saveTimer)return;
  clearTimeout(_saveTimer);
  _saveTimer=null;
  _saveToCloud({fromHide:true});
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')_flushPendingSave();});
window.addEventListener('pagehide',_flushPendingSave);

function save(){
  _invalidateRsCache();
  _dirty=true;_dirtySeq++;
  clearTimeout(_saveTimer);
  _saveTimer=setTimeout(()=>{_saveTimer=null;_saveToCloud();},800);
}
function saveBiz(){
  _dirty=true;_dirtySeq++;
  clearTimeout(_saveTimer);
  _saveTimer=setTimeout(()=>{_saveTimer=null;_saveToCloud();},800);
}

async function _loadFromCloud(){
  _loadedOK=false;
  _holdCloudWrite=false;
  try{
    const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error('timeout')),12000));
    const doc=await Promise.race([_docRef().get(),timeout]);
    if(doc.exists){
      const d=doc.data()||{};
      V=_mergePhotos(d.vehicles||[]);_invalidateRsCache();
      BF=d.bizFinances||[];
      OW=d.owners||[];
      CL=d.clients||[];
      RR=d.recurring||[];
      QT=d.quotes||[];
      AJ=_ajNorm(d.settings); // #139
      FN=_muNorm(d.fines); // PR 9: multas (campo opcional)
      OC=_cmNorm(d.ownerClosings); // PR 12: cierre de mes con propietarios (campo opcional)
      RS=_rsNorm(d.rateSeasons); // PR 16: temporadas (campo opcional)
      _archReset();await _archLoad(_uid);_invalidateRsCache(); // A5b: historial archivado (archive_YYYY) mezclado en memoria
      _normalizeState();
      if(_normFixes){_holdCloudWrite=true;_showNormNotice(_normFixes,'local');}
      _loadedRev=Number(d.rev)||0;
      _snapshotCounts();
      _loadedOK=true;
      console.log('[DEIROS] Datos cargados — vehículos:',V.length,'BF:',BF.length,'propietarios:',OW.length);
      return 'ok';
    }
    // El documento no existe: usuario nuevo. Estado vacío legítimo, se puede guardar.
    _emptyCloudState();_archReset();
    _loadedRev=0;
    _snapshotCounts();
    _loadedOK=true;
    console.warn('[DEIROS] Documento no encontrado (usuario nuevo). UID:',_uid);
    return 'empty';
  }catch(e){
    console.error('[DEIROS] Load error:',e&&e.message);
    _emptyCloudState();
    _loadedRev=0;
    _loadedOK=false;
    _showLoadError();
    return 'error';
  }
}


// ═══════════════════════════════════════════════════════════ DATA
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
const _fmtEUR=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2});
const _fmtEURs=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
function fmt(n){return _fmtEUR.format(n||0);}
function fmtF(n){return _fmtEURs.format(n||0);}
function fmtMY(s){const t=String(s==null?'':s);const m=/^(\d{4})-(\d{2})$/.exec(t);return m?m[2]+'/'+m[1]:t;}
function fmtDMY(s){const t=String(s==null?'':s).slice(0,10);const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(t);return m?m[3]+'/'+m[2]+'/'+m[1]:(t||'—');}
function dStr(s){const t=safeDate(s);if(!t)return '';const p=t.split('-');return p[2]+'/'+p[1];}
function daysBetween(s,e){return Math.max(1,Math.round((new Date(e)-new Date(s))/864e5));}

let V=[];
let BF=[];
let OW=[];
let QT=[]; // Owners / Propietarios
let CL=[]; // Clients
let RR=[]; // Recurring expenses
let AJ={resenasUrl:''}; // #139 ajustes sincronizados entre dispositivos: Firestore data/main → settings (y copia v4 → settings)

// ── PR 9 · Gestión de multas (A1 de las propuestas del 23/12/2026; Rafael aprobó el 24/12/2026 el campo nuevo opcional) ──
// Las multas se guardan en una lista propia de nivel superior, FN, que viaja en Firestore (users/{uid}/data/main → fines) y en la
// copia v4 (→ fines), igual que settings (#139). Cada multa: {id, vehicleId, plate, date:'AAAA-MM-DD', time:'HH:MM'|'', amount,
// expediente, organismo, notes, status:'pendiente'|'identificado'|'cerrada', bookingId, bookingArch (año si el alquiler está en
// archive_YYYY, '' si no), clientName, dep:{amount,at}|null (descontada de la fianza), createdAt, updatedAt}.
// Se escribe siempre «fines» (lista, vacía si no hay multas) para que borrar todas las multas no deje las antiguas en la nube (guardado con merge).
let FN=[];
const MU_ESTADOS=['pendiente','identificado','cerrada'];
function _muNorm(a){
  if(!Array.isArray(a))return [];
  const out=[],seen=new Set(),S=(x,n)=>typeof x==='string'?x.slice(0,n):'';
  a.forEach(f=>{
    if(!f||typeof f!=='object'||Array.isArray(f))return;
    const id=S(f.id,60);if(!id||seen.has(id))return;
    const date=safeDate(f.date);if(!date||date!==String(f.date).slice(0,10))return;
    seen.add(id);
    const amt=Math.round((Number(f.amount)||0)*100)/100,dep=f.dep&&typeof f.dep==='object'&&Number(f.dep.amount)>0?{amount:Math.round(Number(f.dep.amount)*100)/100,at:S(f.dep.at,40)}:null;
    out.push({id:id,vehicleId:S(f.vehicleId,60),plate:S(f.plate,20),date:date,time:/^\d{2}:\d{2}$/.test(f.time||'')?f.time:'',amount:amt>0?amt:0,
      expediente:S(f.expediente,120),organismo:S(f.organismo,120),notes:S(f.notes,2000),status:MU_ESTADOS.includes(f.status)?f.status:'pendiente',
      bookingId:S(f.bookingId,60),bookingArch:/^\d{4}$/.test(f.bookingArch||'')?f.bookingArch:'',clientName:S(f.clientName,200),dep:dep,
      createdAt:S(f.createdAt,40),updatedAt:S(f.updatedAt,40)});
  });
  return out;
}
// Importe de las multas descontadas de la fianza de un alquiler (para que, en coches en gestión, no cuente como facturado del propietario)
function _muDepFianza(b){if(!b||!b.id)return 0;return Math.round((FN||[]).filter(f=>f&&f.dep&&f.bookingId===b.id).reduce((s,f)=>s+(Number(f.dep.amount)||0),0)*100)/100;}

// ═══════════════════════════════════════════════════════════ STATE
let CV='dashboard',AV=null,AT='calendar';
let calY=new Date().getFullYear(),calM=new Date().getMonth(),calSel='maintenance';
let finFilter='all',finMonth='',chartYear=new Date().getFullYear();
let bizFilter='all',bizMonth='',bizChartYear=new Date().getFullYear();
let agY=new Date().getFullYear(),agM=new Date().getMonth(),agMobStart='';
let dashChartYear=new Date().getFullYear(),dashFinMonth='';
let _vtype='own',_plat='amovens',_etype='expense',_bizEtype='expense';
let _filterVtype='',_agFilterVtype='';
let _filterOwnership='',_agFilterOwnership='';
let _analyticsVtype='',_analyticsOwnership='',_analyticsPer=(()=>{try{const p=localStorage.getItem('deiros_anPer');return ['mes','ano','todo'].includes(p)?p:'mes';}catch(e){return 'mes';}})(); // #anB
let _flotaFiltersOpen=false,_agFiltersOpen=false;
let _dashPlatPeriod='monthly'; // 'monthly'|'quarterly'|'annual'
let _enterAnim=true; // entrada animada solo al abrir la app o cambiar de pantalla (nav), no al repintar por datos
let _vListMode='compact'; // 'extended'|'compact'|'grid' — se recuerda la última vista elegida en este dispositivo
try{const _m=localStorage.getItem('deiros_flotaView');if(['extended','compact','grid'].includes(_m))_vListMode=_m;}catch(e){}
let _ctWizStep=1,_ctWizVid=null,_ctWizBid=null; // contract wizard state
let _contractsTab='presupuestos'; // 'presupuestos'|'finanzas'
let _searchFlota='',_searchOwners='',_searchArchive='';
let _vOwnersMode='extended'; // 'extended'|'compact'|'grid'

// ═══════════════════════════════════════════════════════════ HELPERS
function gV(){return V.find(v=>v.id===AV);}
function ymd(d){
  if(!(d instanceof Date)||isNaN(d.getTime()))return '';
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function todayStr(){return ymd(new Date());}
function addDays(str,n){
  const p=String(str||'').split('-');
  const y=Number(p[0]),m=Number(p[1]),day=Number(p[2]);
  if(!y||!m||!day)return String(str||'');
  const d=new Date(y,m-1,day);
  d.setDate(d.getDate()+(Number(n)||0));
  return ymd(d);
}
function _eachDate(start,end){
  const ds=[];
  const a=safeDate(start),b=safeDate(end);
  if(!a||!b||a>b)return ds;
  let k=a,g=0;
  while(k<=b&&g<1200){
    ds.push(k);
    const n=addDays(k,1);
    if(!n||n===k)break;
    k=n;g++;
  }
  return ds;
}
function esc(s){
  return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
// Id dentro de onclick="fn('...')": las entidades HTML se decodifican antes de ejecutar el JS, así que la comilla simple se escapa con barra.
function escJs(s){
  return String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\r/g,'\\r').replace(/\n/g,'\\n');
}
// Color de datos dentro de style="…". Si no cuadra con un color, uno neutro: un punto y coma o una comilla no pueden salir del atributo.
// Color de TEXTO por estado de agenda (paleta neutra: tinta, tinta 2 y tercer tono)
// Color de plataforma mezclado con negro (f = parte de color que se conserva), en hex opaco: oscurece los stops del degradado
function _uiDarkMix(hex,f){
  const m=/^#([0-9a-f]{6})/i.exec(String(hex||''));if(!m)return '#1A1E22';
  const n=parseInt(m[1],16);
  const h=c=>('0'+Math.round(c*f).toString(16)).slice(-2);
  return '#'+h((n>>16)&255)+h((n>>8)&255)+h(n&255);
}
function _uiStatusCol(kind){
  if(kind==='rented')return 'var(--text)';
  if(kind==='maintenance')return 'var(--text2)';
  return 'var(--st-3)';
}
// Etiqueta "nombre + matrícula": recorta solo el nombre; matrícula y sufijo siempre completos
function _vehLbl(name,plate,sep,suffix,max){
  const tail=sep+String(plate||'')+(suffix||'');
  const n=String(name||'');
  const room=Math.max(4,max-tail.length);
  return (n.length>room?n.substring(0,room-1).trimEnd()+'.':n)+tail;
}
// Etiqueta "nombre + matrícula" recortada por ANCHO (mm): solo se recorta el nombre, con «...» ASCII
function _vehLblW(doc,name,plate,sep,suffix,maxW,bold){
  const tail=sep+String(plate||'')+(suffix||'');
  const n=String(name||'');
  doc.setFontSize(7.5);doc.setFont('helvetica',bold?'bold':'normal');
  if(doc.getTextWidth(n+tail)<=maxW)return n+tail;
  let r=n;
  while(r.length>1&&doc.getTextWidth(r.trimEnd()+'…'+tail)>maxW)r=r.slice(0,-1);
  return r.trimEnd()+'…'+tail;
}
// Color de TEXTO de plataforma: neutro (el nombre distingue la plataforma)
function _uiPlatTxt(plat,dot){return 'var(--text)';}
function safeColor(c){
  const s=String(c==null?'':c).trim();
  if(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s))return s;
  let m=/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(s);
  if(m&&[+m[1],+m[2],+m[3]].every(n=>n<=255))return s;
  m=/^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+)\s*\)$/.exec(s);
  if(m&&[+m[1],+m[2],+m[3]].every(n=>n<=255))return s;
  if(/^hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)$/.test(s))return s;
  if(/^[a-zA-Z]+$/.test(s))return s;
  if(/^var\(--[a-zA-Z0-9_-]+\)$/.test(s))return s;
  return '#6B7280';
}
// Texto de matrícula: los colores guardados (propio / gestión) se pintan con un tono legible en cada modo
function plateColor(c){const s=safeColor(c).toUpperCase();return s===COLOR_OWN?'var(--c-own)':s===COLOR_MAN?'var(--c-man)':safeColor(c);}
function safeDate(s){
  let t=String(s==null?'':s).trim();
  if(/^\d{4}-\d{2}-\d{2}[T ]/.test(t))t=t.slice(0,10);
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if(!m)return '';
  const y=+m[1],mo=+m[2],d=+m[3];
  if(mo<1||mo>12||d<1||d>31)return '';
  const dt=new Date(y,mo-1,d);
  if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d)return '';
  return t;
}
function safeTime(s){
  const t=String(s==null?'':s).trim();
  const m=/^(\d{2}):(\d{2})$/.exec(t);
  if(!m)return '';
  if(+m[1]>23||+m[2]>59)return '';
  return t;
}
function safeMonth(s){
  const t=String(s==null?'':s).trim();
  const m=/^(\d{4})-(\d{2})$/.exec(t);
  if(!m||+m[2]<1||+m[2]>12)return '';
  return t;
}
function _normBump(obj,key,next){
  if(obj[key]!==next){_normFixes++;obj[key]=next;}
}
function _normNum(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  if(typeof v==='number'&&Number.isFinite(v))return;
  if(typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))){obj[key]=Number(v);return;}
  _normBump(obj,key,null);
}
function _normDate(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  _normBump(obj,key,safeDate(v));
}
// Un recurrente puede guardar el mes como AAAA-MM (el input type=month) o como AAAA-MM-DD. Los dos son válidos.
function _normMonthOrDate(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  if(typeof v==='string'&&(safeDate(v)===v||safeMonth(v)===v))return;
  _normBump(obj,key,safeDate(v)||safeMonth(v)||'');
}
function _normTime(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  _normBump(obj,key,safeTime(v));
}
function _normColor(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  _normBump(obj,key,safeColor(v));
}
function _normEnum(obj,key,allowed,fallback){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  if(allowed.indexOf(v)>=0)return;
  _normBump(obj,key,fallback);
}
function _normBool(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  const v=obj[key];
  if(v==null||v==='')return;
  if(typeof v==='boolean')return;
  if(v===1||v==='true'){obj[key]=true;return;}
  if(v===0||v==='false'){obj[key]=false;return;}
  _normBump(obj,key,false);
}
function _normList(obj,key){
  if(!obj||!Object.prototype.hasOwnProperty.call(obj,key))return;
  if(obj[key]==null)return;
  if(!Array.isArray(obj[key]))_normBump(obj,key,[]);
}
function _normEntry(e){
  if(!e||typeof e!=='object')return;
  _normDate(e,'date');
  _normNum(e,'amount');
  _normEnum(e,'type',['income','expense'],'expense');
}
function _normBooking(b){
  if(!b||typeof b!=='object')return;
  if(b.startDate==null)b.startDate='';if(b.endDate==null)b.endDate='';
  _normDate(b,'startDate');_normDate(b,'endDate');
  _normTime(b,'startTime');_normTime(b,'endTime');
  ['amount','priceDay','fianza','kmStart','kmEnd','kmContracted','deposit','abono'].forEach(k=>_normNum(b,k));
  ['cancelled','delivered','returned','cobrado','paid','kmIlimitados'].forEach(k=>_normBool(b,k));
  ['deliveredFuelLevel','returnedFuelLevel'].forEach(k=>{if(k in b&&typeof b[k]!=='string')b[k]=b[k]==null?'':String(b[k]);});
  _normEnum(b,'fianzaStatus',['pending','returned','retained','partial'],'');
  _normNum(b,'fianzaRetainedAmount');
  _normBool(b,'hasExtraDriver');_normDate(b,'extraDriverBirth');_normDate(b,'extraDriverLicenseExp');
  ['fianzaRetainedReason','fianzaReturnedAt','deliveryPlace','returnPlace'].forEach(k=>{if(b[k]!=null&&typeof b[k]!=='string')_normBump(b,k,'');});
  _normList(b,'finances');_normList(b,'extras');
  (b.finances||[]).forEach(_normEntry);
  _normEnum(b,'payMethod',IVA_METODOS.map(m=>m[0]),'');
  const _pm=x=>{if(x&&typeof x==='object'&&'payParts' in x){const r=_ivaPartsOk(x.payParts);if(r)x.payParts=r;else{delete x.payParts;_normFixes++;}}};_pm(b);
  if('cobros' in b){const o=b.cobros,r=_cbOk(o);if(!r){delete b.cobros;_normFixes++;}else{if(r.length!==o.length||r.some((x,i)=>x.a!==o[i].a||x.m!==o[i].m||x.d!==o[i].d))_normFixes++;b.cobros=r;}} // cobros sueltos (#218): fuera lo inválido; lo recibido no cambia
  (b.finance||[]).forEach(x=>{if(x&&typeof x==='object'){_normEnum(x,'payMethod',IVA_METODOS.map(m=>m[0]),'');_pm(x);}});
  (b.extras||[]).forEach(x=>{if(x&&typeof x==='object'){_normNum(x,'amount');_normEnum(x,'payMethod',IVA_METODOS.map(m=>m[0]),'');_pm(x);}});
}
function _normalizeState(){
  _normFixes=0;
  const vtypes=VTYPES.map(t=>t.id);
  const fuels=['Gasolina','Diésel','Híbrido','Eléctrico','GLP'];
  (V||[]).forEach(v=>{
    if(!v||typeof v!=='object')return;
    _normColor(v,'color');
    _normEnum(v,'vtype',['own','managed'],'own');
    _normEnum(v,'vehicle_type',vtypes,'turismo');
    _normEnum(v,'fuel',fuels,'');
    ['year','km','purchase_price','purchase_year','commission','maint_km','tankL'].forEach(k=>_normNum(v,k));
    ['itv_date','insurance_date','maint_date','archivedDate'].forEach(k=>_normDate(v,k));
    ['active','archived'].forEach(k=>_normBool(v,k));
    _alSnzNorm(v); // PR 11: alertas pospuestas (campo opcional)
    _normList(v,'bookings');_normList(v,'finances');
    (v.bookings||[]).forEach(_normBooking);
    (v.finances||[]).forEach(_normEntry);
    if(v.calendar&&typeof v.calendar==='object'){
      Object.keys(v.calendar).forEach(k=>{
        if(['maintenance','blocked','available'].indexOf(v.calendar[k])<0){_normFixes++;v.calendar[k]='available';}
      });
    }
  });
  (BF||[]).forEach(_normEntry);
  (RR||[]).forEach(r=>{
    if(!r||typeof r!=='object')return;
    _normNum(r,'amount');
    _normMonthOrDate(r,'startDate');_normMonthOrDate(r,'lastApplied');
    _normEnum(r,'freq',['monthly','quarterly','yearly'],'monthly');
    _normBool(r,'active');
  });
  (QT||[]).forEach(q=>{
    if(!q||typeof q!=='object')return;
    _normDate(q,'startDate');_normDate(q,'endDate');
    _normTime(q,'startTime');_normTime(q,'endTime');
    ['dur','customRate','discount','dailyRate','baseAmount','totalAmount'].forEach(k=>_normNum(q,k));
    _normEnum(q,'status',['pendiente','aceptado','rechazado','convertido'],'pendiente');
    _normList(q,'extras');
    (q.extras||[]).forEach(x=>{if(x&&typeof x==='object')_normNum(x,'amount');});
  });
  (CL||[]).forEach(c=>{
    if(!c||typeof c!=='object')return;
    _normNum(c,'rating');
    _normDate(c,'birthdate');_normDate(c,'licenseExp');
    _normList(c,'bookingIds');
  });
  (OW||[]).forEach(o=>{
    if(!o||typeof o!=='object')return;
    _normList(o,'vehicleIds');
  });
  return _normFixes;
}
function _showNormNotice(n,mode){
  const old=document.getElementById('normNotice');if(old)old.remove();
  if(!n)return;
  const el=document.createElement('div');
  el.id='normNotice';
  el.className='d-toast d-fl warn';
  el.setAttribute('role','alert');
  el.innerHTML=ico('alert','20');
  const t=document.createElement('div');
  t.className='grow';
  t.textContent=mode==='import'
    ?'Se han corregido '+n+' valores no válidos del fichero importado.'
    :'Se han corregido '+n+' valores no válidos en la copia local. El documento en la nube no se ha modificado.';
  el.appendChild(t);
  if(mode!=='import'){
    const row=document.createElement('div');
    row.className='acts';
    const keep=document.createElement('button');
    keep.textContent='Dejar la nube como está';
    keep.className='btn-sec';
    keep.onclick=function(){el.remove();};
    const up=document.createElement('button');
    up.textContent='Subir la copia corregida';
    up.className='btn-pri';
    up.onclick=function(){_holdCloudWrite=false;el.remove();save();};
    row.appendChild(keep);row.appendChild(up);el.appendChild(row);
  }
  document.body.appendChild(el);
}
function _daysInBooking(b){return _eachDate(b&&b.startDate,b&&b.endDate);}
let _rsCache=new Map();
function _invalidateRsCache(){_rsCache.clear();}
function rentedSet(v){
  if(_rsCache.has(v.id))return _rsCache.get(v.id);
  const s=new Set((v.bookings||[]).filter(b=>!b.returned&&!b.cancelled&&!b.cancellation).flatMap(_daysInBooking));
  _rsCache.set(v.id,s);
  return s;
}
function dayStatus(v,k){if(rentedSet(v).has(k))return'rented';return v.calendar?.[k]||'available';}
function bookingForDay(v,k){return(v.bookings||[]).find(b=>!b.returned&&k>=b.startDate&&k<=b.endDate);}
function tInc(v){return _getVehicleAllFinances(v).filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);}
function tExp(v){return _plFins(v,_getVehicleAllFinances(v)).filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);}
// Gasto pagado por el propietario: SOLO coches en gestión con propietario asignado. Coches propios o sin propietario: sin cambios.
function _isOwnerPaid(v,e){return !!(v&&v.vtype==='managed'&&v.ownerId&&e&&e.type==='expense'&&OWNER_PAID_CATS.includes(e.category));}
// Movimientos que cuentan para la rentabilidad (P&L): quita los gastos pagados por el propietario
function _plFins(v,fins){return fins.filter(e=>!_isOwnerPaid(v,e));}
// Gasto que se descuenta en la liquidación. Coches en gestión con propietario: solo OWNER_DEDUCT_CATS (5.3). Resto: como antes.
function _isOwnerDeduct(v,e){if(!e||e.type!=='expense')return false;if(v&&v.vtype==='managed'&&v.ownerId)return OWNER_DEDUCT_KEYS.includes(_catKey(e.category));return !_isOwnerPaid(v,e);}
// Liquidación de UN mes (cláusulas 5.3-5.5). fins = movimientos de ese mes del coche; ym = 'AAAA-MM' de ese mes (si no se pasa, se toma de las fechas de fins).
// Comisión: con propietario y ym >= COMM_RULE_FROM (#90), max(0, facturado − gastos 5.3) × %; antes (o sin propietario), facturado × %.
// toOwner = max(0, facturado − comisión − gastos 5.3); si saldría negativo, el déficit lo asume el gestor: mgr = comisión − déficit.
function _ownerSettle(v,fins,ym){
  fins=_fzCompFins(v,fins); // #195: «Fianza retenida» que cubre «Daño cliente»/«Franquicia» del mismo alquiler: ni facturado ni comisión
  const sum=a=>a.reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tI=sum(fins.filter(e=>e.type==='income'&&!_isDepositInc(e)));
  const paid=sum(fins.filter(e=>_isOwnerPaid(v,e)));
  const tE=sum(fins.filter(e=>_isOwnerDeduct(v,e)));
  const other=sum(fins.filter(e=>e.type==='expense'&&!_isOwnerPaid(v,e)&&!_isOwnerDeduct(v,e))); // no se descuentan al propietario
  if(!ym){const d=fins.find(e=>typeof e.date==='string');ym=d?d.date.slice(0,7):'';}
  const net53=!!(v.ownerId&&(!ym||ym>=COMM_RULE_FROM)); // regla de #90 en este mes
  const comm=(v.commission==null||v.commission===''?30:Number(v.commission)),base=net53?Math.max(0,tI-tE):tI,commAmt=base*comm/100,raw=tI-commAmt-tE;
  const deficit=(v.ownerId&&raw<0)?-raw:0;
  return{tI,tE,paid,other,tP:tI-tE,comm,base,net53,commAmt,toOwner:raw+deficit,deficit,mgr:commAmt-deficit};
}
// Suma mes a mes de _ownerSettle (para acumulados y periodos de varios meses)
function _settleTotals(v,fins){
  const by={};fins.forEach(e=>{if(typeof e.date!=='string')return;const m=e.date.slice(0,7);(by[m]=by[m]||[]).push(e);});
  const t={tI:0,tE:0,paid:0,other:0,tP:0,commAmt:0,toOwner:0,deficit:0,mgr:0,comm:(v.commission==null||v.commission===''?30:Number(v.commission))};
  Object.entries(by).forEach(([m,f])=>{const x=_ownerSettle(v,f,m);['tI','tE','paid','other','tP','commAmt','toOwner','deficit','mgr'].forEach(k=>{t[k]+=x[k];});});
  return t;
}
function tDays(v){return new Set((v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).flatMap(_daysInBooking)).size;}
// #anA · Amortización de un coche propio. Ritmo = beneficio medio por mes de calendario de los últimos 6 meses (hasta el mes actual incluido;
// si el coche tiene menos historia, entre sus meses). Mismos movimientos que tInc/tExp. _amortMeses: meses que faltan para cubrir la compra, o null.
function _amortRitmo(v){
  const cur=todayStr().slice(0,7),ym=d=>String(d||'').slice(0,7),ok=m=>/^\d{4}-\d{2}$/.test(m)&&m<=cur;
  const fins=_plFins(v,_getVehicleAllFinances(v)).filter(e=>ok(ym(e.date)));
  const ms=fins.map(e=>ym(e.date)).concat((v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).map(b=>ym(b.startDate))).filter(ok).sort();
  if(!ms.length)return 0;
  const [y0,m0]=ms[0].split('-').map(Number),[y1,m1]=cur.split('-').map(Number);
  const n=Math.max(1,Math.min(6,(y1-y0)*12+(m1-m0)+1));
  const d0=new Date(y1,m1-n,1),from=d0.getFullYear()+'-'+String(d0.getMonth()+1).padStart(2,'0');
  return fins.filter(e=>ym(e.date)>=from).reduce((s,e)=>s+(e.type==='income'&&!_isDepositInc(e)?1:e.type==='expense'?-1:0)*(Number(e.amount)||0),0)/n;
}
function _amortMeses(v,pp,profit){const r=_amortRitmo(v),f=(Number(pp)||0)-(Number(profit)||0);return f>0&&r>0?Math.ceil(f/r):null;}
function bizContrib(v){
  if(v.vtype!=='managed')return{inc:tInc(v),exp:tExp(v)};
  const comm=((v.commission==null||v.commission===''?30:Number(v.commission)))/100;
  const share=_settleTotals(v,_getVehicleAllFinances(v)).mgr; // comisión − déficit asumido (cláusula 5.5)
  return{inc:share,exp:0};
}
function getAlerts(){
  const now=new Date();
  const dateAlerts=V.filter(v=>!v.archived).flatMap(v=>
    [...ALERT_FIELDS,['maint_date','Revisión','wrench']].map(([f,l,ic])=>{
      if(!v[f])return null;
      const days=_daysUntil(v[f]);
      if(days>60)return null;
      if(_alSnzHasta(v,_alKey(f)))return null; // PR 11: pospuesta («Recordármelo en una semana»)
      return{vid:v.id,vname:v.name,label:l,ico:ic,days,urgent:days<=30,expired:days<0,key:_alKey(f)};
    }).filter(Boolean)
  );
  // KM-based maintenance alert
  const kmAlerts=V.filter(v=>!v.archived).flatMap(v=>{
    const curKm=Number(v.km)||0;
    const maintKm=Number(v.maint_km)||0;
    if(!curKm||!maintKm)return[];
    const diff=curKm-maintKm;
    if(diff<AL_KM_AVISO)return[];// warn from 8000 km
    if(_alSnzHasta(v,'km'))return[]; // PR 11: pospuesta
    const label='Mantenimiento km ('+(diff>=10000?'¡'+diff.toLocaleString('es-ES')+' km!':diff.toLocaleString('es-ES')+' km desde último')+')';
    return[{vid:v.id,vname:v.name,label,ico:'wrench',days:diff>=10000?-1:0,urgent:diff>=9000,expired:diff>=10000,kmAlert:true,kmDiff:diff,key:'km'}];
  });
  return [...dateAlerts,...kmAlerts].sort((a,b)=>a.days-b.days);
}

// ── PR 11 · Mantenimiento más claro (M2 y M3 de las propuestas del 23/12/2026) ──
// Alertas pospuestas: campo nuevo y OPCIONAL en cada coche, v.alertSnooze = {itv|seguro|revision|km: 'AAAA-MM-DD'}.
// El valor es el día en que la alerta vuelve a salir («Recordármelo en una semana» = hoy + 7). Viaja dentro del coche en
// Firestore (data/main) y en la copia v4; los coches y las copias antiguas sin él siguen igual. Al cargar se quita lo mal formado.
const AL_SNZ_KEYS=['itv','seguro','revision','km'];
const AL_SNZ_LBL={itv:'ITV',seguro:'Seguro',revision:'Revisión',km:'Mantenimiento por km'};
const AL_KM_AVISO=8000,AL_KM_LIMITE=10000; // aviso por km desde 8.000 km desde el último mantenimiento; límite a 10.000 km
function _alKey(f){return f==='itv_date'?'itv':f==='insurance_date'?'seguro':'revision';}
function _alSnzOk(o){ // objeto válido: solo claves conocidas con fecha AAAA-MM-DD real
  if(!o||typeof o!=='object'||Array.isArray(o))return false;
  return Object.keys(o).every(k=>AL_SNZ_KEYS.includes(k)&&(o[k]===''||o[k]==null||(typeof o[k]==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(o[k])&&safeDate(o[k])===o[k])));
}
function _alSnzNorm(v){
  if(!v||typeof v!=='object'||!('alertSnooze' in v))return;
  const o=v.alertSnooze;
  if(!o||typeof o!=='object'||Array.isArray(o)){delete v.alertSnooze;_normFixes++;return;}
  const r={};
  Object.keys(o).forEach(k=>{const d=o[k];if(AL_SNZ_KEYS.includes(k)&&typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&safeDate(d)===d)r[k]=d;else _normFixes++;});
  if(Object.keys(r).length)v.alertSnooze=r;else delete v.alertSnooze;
}
function _alSnzHasta(v,key){const o=v&&v.alertSnooze;const d=o&&typeof o==='object'?o[key]:null;return (typeof d==='string'&&d>todayStr())?d:null;}
function _alSnzClear(v,key){if(!v||!v.alertSnooze||typeof v.alertSnooze!=='object')return;delete v.alertSnooze[key];if(!Object.keys(v.alertSnooze).length)delete v.alertSnooze;}
// Texto del chip de una alerta: por km, los km que faltan o que se han pasado (nunca «En 0d»); por fecha, como siempre
function _alKmTxt(n){return String(Math.round(Math.abs(Number(n)||0))).replace(/\B(?=(\d{3})+(?!\d))/g,'.');} // miles con punto siempre (es-ES no separa los millares de 4 cifras)
function _alChip(a){
  if(a&&a.kmAlert){
    const lim=AL_KM_LIMITE-(Number(a.kmDiff)||0);
    if(lim>0)return 'Faltan '+_alKmTxt(lim)+' km';
    if(lim===0)return 'Límite alcanzado';
    return 'Pasado por '+_alKmTxt(-lim)+' km';
  }
  return a.expired?'Vencido':'En '+a.days+'d';
}
// Agrupa las alertas por coche, en el orden en que aparece cada coche (la alerta más urgente primero)
function _alGrupos(alerts){
  const g=[],ix={};
  (alerts||[]).forEach(a=>{if(!(a.vid in ix)){ix[a.vid]=g.length;g.push({vid:a.vid,vname:a.vname,items:[]});}g[ix[a.vid]].items.push(a);});
  return g;
}
// Alertas pospuestas de un coche que siguen vigentes (para verlas y reactivarlas en su ficha)
function _alSnzLista(v){
  if(!v||!v.alertSnooze||typeof v.alertSnooze!=='object')return [];
  return AL_SNZ_KEYS.filter(k=>_alSnzHasta(v,k)).map(k=>({key:k,label:AL_SNZ_LBL[k],hasta:v.alertSnooze[k]}));
}

function _getBrutoEntries(){
  // Dashboard bruto: fuente única = v.finances (todos) + BF (todos)
  // v.finances ya contiene los ingresos de alquileres (creados por proRataEntries)
  // y todos los gastos registrados. Es la fuente de verdad del vehículo.
  const entries=[...BF];
  V.filter(v=>!v.archived).forEach(v=>{
    (v.finances||[]).forEach(e=>entries.push({...e,id:'bruto_'+e.id}));
  });
  return entries;
}

function _getBizEntries(){
  const entries=[...BF];
  V.filter(v=>!v.archived&&v.vtype!=='managed').forEach(v=>{
    // Exclude _bfEntry (extension entries already counted in proRata) — same logic as buildGlobalChart
    _getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry).forEach(e=>{
      entries.push({
        id:'biz_own_'+e.id,
        type:e.type,
        date:e.date,
        category:e.category+(e.type==='expense'?' — '+v.name:''),
        amount:Number(e.amount)||0,
        description:e.description||'',
        _auto:true,_vname:v.name,_vid:v.id,
        _bookingId:e.bookingId||null,
        _bfEntry:false,
        _bookingRef:e._bookingRef||null
      });
    });
  });
  return entries;
}

// Returns static commission summary per managed vehicle (live, always current)
function _getManagedCommissions(){
  return V.filter(v=>!v.archived&&v.vtype==='managed').map(v=>{
    const comm=((v.commission==null||v.commission===''?30:Number(v.commission)))/100;
    const t=_settleTotals(v,_getVehicleAllFinances(v));
    return{v,comm,vI:t.tI,vE:t.tE,net:t.tP,commAmt:t.mgr,toOwner:t.toOwner}; // commAmt = comisión − déficit asumido
  });
}

// ═══════════════════════════════════════════════════════════ IVA (Negocio)
// Reglas (Rafael, 09/12/2026). Los precios nunca suman IVA: si se cobran 400 €, son 400 € con o sin IVA. IVA incluido = importe × 21/121.
// · Solo cuenta lo COBRADO (_bkCobro: cantidad recibida que cubre el alquiler, sin fianza). Las fianzas, también la retenida, no llevan IVA.
// · Reparto de lo cobrado: la cantidad cobrada se reparte entre TODOS los conceptos del alquiler (base, ampliaciones, extras y otros cargos) en la misma
//   proporción (cobrado ÷ total del alquiler), así cada concepto lleva su propio método. Sin cobrar nada, no hay IVA; cobrado del todo, todo el importe.
// · Meses: cada concepto va al mismo mes que su ingreso en Negocio (prorrateo del alquiler y de cada ampliación; extras en el mes de inicio; otros cargos en su fecha).
// · Método: alquiler = b.payMethod; ampliación y extra = el suyo; otros cargos del alquiler (km, combustible, ingresos adicionales, penalización de un
//   cancelado) = el del alquiler. Sin método (o «efectivo»/«plataforma») no lleva IVA; los métodos de IVA_CON_IVA, sí.
// · Coches en gestión: Negocio solo cuenta la comisión, pero el IVA se calcula sobre el alquiler completo cobrado al cliente (IVA_GESTION) y se resta entero.
function _ivaPayOk(x){x=String(x==null?'':x);return IVA_METODOS.some(m=>m[0]===x)?x:'';}
function _ivaOpts(sel){return '<option value="">Sin indicar</option>'+IVA_METODOS.map(m=>'<option value="'+m[0]+'"'+(m[0]===sel?' selected':'')+'>'+m[1]+'</option>').join('');}
function _ivaInc(x){return x*IVA_PCT/(100+IVA_PCT);}
function _ivaLabels(){return IVA_CON_IVA.map(k=>(IVA_METODOS.find(m=>m[0]===k)||[k,k])[1].toLowerCase()).join(', ').replace(/, ([^,]*)$/,' y $1');}
// Pago dividido (campo opcional payParts = [{m:'efectivo',a:100},{m:'transferencia',a:200}], solo con 2 líneas o más; payMethod guarda el método de la primera).
// _ivaPartsOk devuelve las líneas válidas (método conocido e importe ≥ 0, suma > 0) o null: con null manda payMethod, como siempre.
function _ivaPartsOk(a){
  if(!Array.isArray(a)||a.length<2)return null;
  const r=[];
  for(const x of a){if(!x||typeof x!=='object'||!IVA_METODOS.some(m=>m[0]===x.m)||typeof x.a!=='number'||!isFinite(x.a)||x.a<0)return null;r.push({m:x.m,a:Math.round(x.a*100)/100});}
  return r.reduce((s,x)=>s+x.a,0)>0?r:null;
}
// Líneas de un concepto (alquiler, ampliación o extra) con su peso: sin división, una sola línea con su payMethod
function _ivaLines(o){const pp=_ivaPartsOk(o&&o.payParts);return pp||[{m:_ivaPayOk(o&&o.payMethod),a:1}];}
// Partes cobradas de un alquiler: [{m:'AAAA-MM', amt:importe cobrado de ese concepto en ese mes, pay:método}]. Un concepto con pago dividido da una parte por línea:
// cobrado atribuido al concepto × (importe de la línea ÷ suma de las líneas); el IVA de la línea es de esa parte, solo si su método lleva IVA.
let _IVA_TRI_TAG=false; // PR 8: solo mientras calcula el resumen trimestral, cada parte lleva además k (concepto) y f (fecha); la tarjeta mensual no cambia
function _ivaBkParts(v,b){
  const out=[];if(!b)return out;
  const cb=_bkCobro(b),f=cb.alq>0?Math.min(1,cb.cub/cb.alq):0;
  if(!(f>0))return out;
  const fin=Array.isArray(b.finance)?b.finance.filter(Boolean):[];
  // #218 cobros sueltos: los cobros con forma y fecha van con su forma al mes de su fecha (W.p); lo demás (W.r) se reparte como siempre. Sin lista: W.r = 1
  const W=_cbIvaW(b,cb.cub),fr=f*W.r,_cbEnd=()=>{W.p.forEach(x=>out.push(_tg({m:x.mes,amt:x.u,pay:x.m},'Cobro suelto','')));return out;};
  const _tg=(x,k,date)=>{if(_IVA_TRI_TAG){x.k=k;x.f=String(date||'').slice(0,10);}return x;}; // PR 8
  let _k='Alquiler';
  const push=(date,amt,o)=>{const m=String(date||'').slice(0,7),a=Number(amt)||0;if(!(/^\d{4}-\d{2}$/.test(m)&&a>0&&fr>0))return;
    const L=_ivaLines(o),t=L.reduce((s,x)=>s+x.a,0);L.forEach(x=>{if(x.a>0)out.push(_tg({m:m,amt:a*fr*x.a/t,pay:x.m},_k,date));});};
  if(b.cancelled){_k='Penalización por cancelación';fin.filter(x=>x._cancellation&&x.type==='income').forEach(x=>push(x.date||b.startDate,x.amount,b));return _cbEnd();}
  const isAmp=x=>String(x.concept||'').startsWith('Ampliaci');
  // base del alquiler (prorrateo mensual de v.finances)
  const base=(v.finances||[]).filter(e=>e&&e.bookingId===b.id&&e.autoFromBooking&&!e._extension);
  _k='Alquiler';if(base.length)base.forEach(e=>push(e.date,e.amount,b));else push(b.startDate,b.amount,b);
  // ampliaciones: su prorrateo (_extension) va a la ampliación cuyo rango contiene la fecha
  const exts=fin.filter(x=>x.type==='income'&&isAmp(x)).map(x=>{const m=String(x.concept||'').match(/\((\d{4}-\d{2}-\d{2})\s*\S+\s*(\d{4}-\d{2}-\d{2})\)/);return{f:x,a:m?m[1]:'',z:m?m[2]:'',n:0};});
  // Las copias del antiguo «Sincronizar ampliaciones» (_syncedFromBookingFinance, botón quitado el 13/12/2026) no cuentan, igual que en
  // _getVehicleAllFinances: los datos guardados no se tocan
  (v.finances||[]).filter(e=>e&&e.bookingId===b.id&&e._extension&&!e._syncedFromBookingFinance).forEach(e=>{
    const x=exts.find(t=>t.a&&String(e.date)>t.a&&String(e.date)<=t.z);
    if(x)x.n++;_k='Ampliación';push(e.date,e.amount,x?x.f:b);
  });
  _k='Ampliación';exts.filter(t=>!t.n).forEach(t=>push(t.f.date||b.startDate,t.f.amount,t.f)); // ampliación sin prorrateo: en su fecha
  // extras del contrato (b.extras; en alquileres antiguos, su copia _autoExtra)
  if((b.extras||[]).reduce((s,e)=>s+Number(e&&e.amount||0),0)>0)b.extras.forEach(e=>{if(e)_k='Extra: '+(e.label||e.name||'extra');if(e)push(b.startDate,e.amount,e);});
  else fin.filter(x=>x._autoExtra&&x.type==='income').forEach(x=>{_k='Extra: '+(x.concept||'extra');push(b.startDate,x.amount,x);});
  // otros cargos del alquiler (km, combustible, ingresos adicionales): como el alquiler; la fianza retenida no lleva IVA
  fin.filter(x=>x.type==='income'&&!x._autoExtra&&!x._cancellation&&!isAmp(x)&&!_isFzRetInc(x)).forEach(x=>{_k='Otros cargos'+(x.concept?' ('+String(x.concept).slice(0,40)+')':'');push(x.date||b.startDate,x.amount,b);});
  return _cbEnd();
}
// IVA incluido de un mes (AAAA-MM): all = de todos los cobros; mix = solo los de IVA_CON_IVA (a declarar); gest = parte de mix de coches en gestión
function _ivaMes(m){
  let all=0,mix=0,gest=0;
  V.filter(v=>!v.archived).forEach(v=>{
    let a=0,x=0;
    (v.bookings||[]).forEach(b=>_ivaBkParts(v,b).forEach(p=>{if(p.m!==m)return;const i=_ivaInc(p.amt);a+=i;if(IVA_CON_IVA.indexOf(p.pay)>=0)x+=i;}));
    const mg=v.vtype==='managed';
    if(mg&&IVA_GESTION==='comision'){ // solo la parte que es comisión del negocio ese mes
      const st=_ownerSettle(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===m),m);
      const r=st.tI>0?Math.min(1,Math.max(0,st.mgr)/st.tI):0;a*=r;x*=r;
    }
    all+=a;mix+=x;if(mg)gest+=x;
  });
  const R=n=>Math.round(n*100)/100;
  return{all:R(all),mix:R(mix),gest:R(gest)};
}
// Tarjeta «IVA» de Negocio: el mismo mes que la cabecera (el elegido, o el actual) y los mismos movimientos del beneficio
function _ivaCardHtml(){
  const now=new Date(),sk=bizMonth||(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'));
  const [sy,sm]=sk.split('-');
  const ent=_getBizEntriesWithMgmt().filter(e=>typeof e.date==='string'&&e.date.slice(0,7)===sk);
  const p=ent.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0)-ent.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  const x=_ivaMes(sk);
  const rows=[['Beneficio total','sin restar IVA',p],['Si todo llevara IVA','resta el IVA de todos los cobros',p-x.all],['Beneficio mixto (real)','resta solo el IVA de '+_ivaLabels(),p-x.mix]];
  const nota=x.gest>=0.005?(IVA_GESTION==='alquiler'
    ?'Incluye '+fmtF(x.gest)+' de IVA de coches en gestión: se calcula sobre el alquiler completo cobrado al cliente y se resta entero del beneficio, aunque Negocio solo cuente la comisión como ingreso.'
    :'Incluye '+fmtF(x.gest)+' de IVA de coches en gestión, calculado solo sobre la parte que es comisión del negocio.'):'';
  return `<div class="dh-card nb-iva" id="nbIva">
    <div class="dh-h"><span class="q ac">IVA · ${esc((MON_ES[parseInt(sm)-1]||'')+' '+sy)}</span><div class="dh-mg"><span>A DECLARAR</span><b>${fmtF(x.mix)}</b></div></div>
    <div class="nb-ivl">${rows.map(r=>`<div><span class="t">${esc(r[0])}<small>${esc(r[1])}</small></span><b style="color:${r[2]>0?'var(--color-ok)':r[2]<0?'var(--red)':'var(--text)'}">${fmtF(r[2])}</b></div>`).join('')}</div>
    ${nota?`<p class="d-hint nb-ivn">${esc(nota)}</p>`:''}
    ${_ivaTriHtml()}
  </div>`;
}
// Ficha del alquiler: método de cobro del alquiler, de cada ampliación y de cada extra (se guarda al elegir). Con «+ dividir pago», varias líneas método + importe.
function _ivaRows(b){
  const r=[];
  if(b.cancelled){
    const pen=(b.finance||[]).filter(x=>x&&x._cancellation&&x.type==='income').reduce((s,x)=>s+(Number(x.amount)||0),0);
    if(pen>0)r.push({k:'b0',label:'Penalización',amt:pen,o:b});
    return r;
  }
  r.push({k:'b0',label:'Alquiler',amt:Number(b.amount)||0,o:b});
  (b.finance||[]).forEach((x,i)=>{if(x&&x.type==='income'&&String(x.concept||'').startsWith('Ampliaci')){const m=String(x.concept).match(/\((\d{4}-\d{2}-\d{2})\s*\S+\s*(\d{4}-\d{2}-\d{2})\)/);r.push({k:'a'+i,label:m?'Ampliación hasta '+fmtDMY(m[2]):'Ampliación',amt:Number(x.amount)||0,o:x});}});
  (b.extras||[]).forEach((e,i)=>{if(e)r.push({k:'e'+i,label:e.label||'Extra',amt:Number(e.amount)||0,o:e});});
  return r;
}
function _ivaRowHtml(bid,w){
  const id=escJs(bid),k=w.k,o=w.o,pp=_ivaPartsOk(o.payParts);
  const lab=`<label${pp?'':` for="ivaP_${k}"`}><span class="q">${esc(w.label)}</span><b>${fmtF(w.amt)}</b></label>`;
  if(!pp)return `<div class="d-f iva-r" id="ivaR_${k}">${lab}<select id="ivaP_${k}" aria-label="Método de pago: ${esc(w.label)}" onchange="_ivaSetPay('${id}','${k[0]}',${parseInt(k.slice(1))||0},this.value)">${_ivaOpts(_ivaPayOk(o.payMethod))}</select><button type="button" class="btn-txt iva-sp" onclick="_ivaAct('${id}','${k}','add')">+ dividir pago</button></div>`;
  const sum=Math.round(pp.reduce((s,x)=>s+x.a,0)*100)/100,dif=Math.round((w.amt-sum)*100)/100;
  const lines=pp.map((x,i)=>`<div class="iva-ln"><select id="ivaS_${k}_${i}" aria-label="Método de la línea ${i+1}: ${esc(w.label)}" onchange="_ivaAct('${id}','${k}','chg')">${IVA_METODOS.map(m=>'<option value="'+m[0]+'"'+(m[0]===x.m?' selected':'')+'>'+m[1]+'</option>').join('')}</select><div class="d-pre"><span>€</span><input id="ivaA_${k}_${i}" type="number" min="0" step="0.01" inputmode="decimal" aria-label="Importe de la línea ${i+1}: ${esc(w.label)}" value="${esc(x.a)}" onchange="_ivaAct('${id}','${k}','chg')"/></div><button type="button" class="iva-x" aria-label="Quitar la línea ${i+1}" onclick="_ivaAct('${id}','${k}','del',${i})">×</button></div>`).join('');
  return `<div class="d-f iva-r iva-s" id="ivaR_${k}">${lab}${lines}<button type="button" class="btn-txt iva-sp" onclick="_ivaAct('${id}','${k}','add')">+ añadir línea</button>${Math.abs(dif)>=0.005?`<p class="d-hint iva-w" role="alert">${ico('alert')} Las líneas suman ${esc(fmtF(sum))} y el importe es ${esc(fmtF(w.amt))} (${dif>0?'faltan ':'sobran '}${esc(fmtF(Math.abs(dif)))}). Se guarda igualmente; el IVA se reparte según las líneas.</p>`:''}</div>`;
}
function _ivaFichaHtml(b){
  const rows=_ivaRows(b);if(!rows.length)return '';
  {const c=_bkCobro(b);if(c.cub>0&&_cbOk(b.cobros)&&_cbIvaW(b,c.cub).r<1e-9)return '';} // #218: todo lo cobrado tiene forma y fecha → el IVA sale de cada cobro
  return `<section class="al-s"><div class="al-h"><h3>Método de pago</h3></div>${rows.map(w=>_ivaRowHtml(b.id,w)).join('')}<p class="d-hint">Llevan IVA: ${esc(_ivaLabels())}. Sin indicar, efectivo y plataforma: sin IVA. Para cobros en dos formas, «+ dividir pago».</p></section>`;
}
function _ivaObj(b,kind,idx){return kind==='b'?b:kind==='e'?(b.extras||[])[idx]:(b.finance||[])[idx];}
function _ivaSetPay(bid,kind,idx,val){
  const pb=_fxVB(bid);if(!pb)return;const b=pb.b;
  const o=_ivaObj(b,kind,idx);
  if(!o||typeof o!=='object')return;
  val=_ivaPayOk(val);if(val)o.payMethod=val;else delete o.payMethod;
  save();
}
// Escribe las líneas: con 2 o más, payParts y payMethod = la primera; con 1, solo payMethod (se borra payParts)
function _ivaWrite(o,ps){
  ps=ps.map(x=>({m:IVA_METODOS.some(m=>m[0]===x.m)?x.m:'efectivo',a:Math.max(0,Math.round((Number(x.a)||0)*100)/100)}));
  if(ps.length>=2){o.payParts=ps;o.payMethod=ps[0].m;}
  else{delete o.payParts;if(ps.length)o.payMethod=ps[0].m;else delete o.payMethod;}
}
// «+ dividir pago» / «+ añadir línea» / quitar línea / cambiar método o importe de una línea (k = 'b0', 'a<i>' o 'e<i>')
function _ivaAct(bid,k,act,i){
  const pb=_fxVB(bid);if(!pb)return;const b=pb.b;
  const w=_ivaRows(b).find(r=>r.k===k);if(!w||!w.o||typeof w.o!=='object')return;
  const o=w.o;let ps=_ivaPartsOk(o.payParts)?[0,1,2,3,4,5,6,7,8,9,10,11].map(n=>{const m=document.getElementById('ivaS_'+k+'_'+n),a=document.getElementById('ivaA_'+k+'_'+n);return m&&a?{m:m.value,a:parseFloat(a.value)}:null;}).filter(Boolean):null;
  if(ps&&ps.length<2)ps=null;
  if(act==='add'){
    if(!ps){const m0=_ivaPayOk(o.payMethod)||'efectivo';ps=[{m:m0,a:w.amt},{m:m0==='efectivo'?'transferencia':'efectivo',a:0}];}
    else{const t=ps.reduce((s,x)=>s+(Number(x.a)||0),0);ps.push({m:'efectivo',a:Math.max(0,Math.round((w.amt-t)*100)/100)});}
  }else if(act==='del'&&ps){ps.splice(i,1);}
  if(!ps)return;
  _ivaWrite(o,ps);save();
  const el=document.getElementById('ivaR_'+k);
  if(el){const t=document.createElement('div');t.innerHTML=_ivaRowHtml(bid,w);el.replaceWith(t.firstElementChild);}
}

// ═══════════════════════════════════════════════════════════ PR 8: resumen trimestral de IVA para la gestoría
// Mismas reglas que la tarjeta «IVA» de Negocio (_ivaMes): se reutilizan _ivaBkParts (cobrado repartido entre conceptos, payParts, cobros sueltos,
// fianzas fuera, cancelados solo con penalización cobrada), IVA_CON_IVA y IVA_GESTION. Criterio de redondeo: cada mes se redondea al céntimo como la
// tarjeta (IVA a declarar del mes = _ivaMes(mes).mix) y el total del trimestre es la SUMA de los 3 meses ya redondeados, así coincide al céntimo con
// la suma de las 3 tarjetas mensuales. Base imponible = cobrado con IVA − IVA, de modo que base + IVA = cobrado con IVA.
let _ivaTriSel=null; // {q:1..4, y:año} elegido en la tarjeta; null = el trimestre y el año del mes que se ve en Negocio
const _IVA_TRI_MET=[['bizum','Bizum'],['transferencia','Transferencia'],['tarjeta','Tarjeta'],['efectivo','Efectivo'],['plataforma','Plataforma'],['','Sin indicar']];
function _ivaTriDef(){
  const now=new Date(),sk=/^\d{4}-\d{2}$/.test(String(bizMonth||''))?bizMonth:(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'));
  return {q:Math.floor((parseInt(sk.slice(5,7),10)-1)/3)+1,y:parseInt(sk.slice(0,4),10)};
}
function _ivaTriCur(){const d=_ivaTriDef(),s=_ivaTriSel;return s&&s.q>=1&&s.q<=4&&s.y>=2000?{q:s.q,y:s.y}:d;}
function _ivaTriMeses(y,q){return [0,1,2].map(i=>y+'-'+String((q-1)*3+i+1).padStart(2,'0'));}
// Años con datos (main y archivados ya mezclados en memoria), años de archivo conocidos, el año en curso y el elegido
function _ivaTriYears(){
  const ys=new Set([new Date().getFullYear(),_ivaTriCur().y,_ivaTriDef().y]);
  const add=d=>{const m=/^(\d{4})-\d{2}/.exec(String(d||''));if(m&&+m[1]>=2000&&+m[1]<=2100)ys.add(+m[1]);};
  (V||[]).forEach(v=>{if(!v)return;(v.bookings||[]).forEach(b=>{if(b){add(b.startDate);add(b.endDate);}});
    try{_getVehicleAllFinancesDisplay(v).forEach(e=>e&&add(e.date));}catch(e){(v.finances||[]).forEach(f=>f&&add(f.date));}});
  (BF||[]).forEach(e=>e&&add(e.date));
  try{Object.keys(_archDocs||{}).forEach(y=>{if(/^\d{4}$/.test(y))ys.add(+y);});Object.keys(_archOrph||{}).forEach(y=>{if(/^\d{4}$/.test(y))ys.add(+y);});
    ['b','f','bf','q'].forEach(k=>{try{_ARCH[k].forEach(y=>{if(/^\d{4}$/.test(String(y)))ys.add(+y);});}catch(e){}});}catch(e){}
  return [...ys].sort((a,b)=>b-a);
}
function _ivaTriSet(k,val){
  const c=_ivaTriCur(),n=parseInt(val,10);
  if(k==='q'&&n>=1&&n<=4)c.q=n;else if(k==='y'&&n>=2000&&n<=2100)c.y=n;
  _ivaTriSel=c;_ivaTriRefresh();
}
function _ivaTriRefresh(){const el=document.getElementById('nbIvaT');if(!el)return;const t=document.createElement('div');t.innerHTML=_ivaTriHtml();el.replaceWith(t.firstElementChild);}
// Partes cobradas de un alquiler con su concepto, para el detalle: la misma función que usa la tarjeta, con una etiqueta por concepto
function _ivaTriParts(v,b){_IVA_TRI_TAG=true;try{return _ivaBkParts(v,b);}finally{_IVA_TRI_TAG=false;}}
// Cálculo del trimestre q (1..4) del año y
function _ivaTriCalc(y,q){
  y=parseInt(y,10);q=parseInt(q,10);
  const meses=_ivaTriMeses(y,q),R2=n=>Math.round(n*100)/100,cero=()=>{const o={};_IVA_TRI_MET.forEach(m=>o[m[0]]=0);return o;};
  const acc=meses.map(m=>({m:m,con:0,sin:0,met:cero()}));
  const det=new Map();
  V.filter(v=>!v.archived).forEach(v=>{
    const mg=v.vtype==='managed';
    (v.bookings||[]).forEach(b=>{
      const P=_ivaTriParts(v,b);
      meses.forEach((m,i)=>{
        const ps=P.filter(p=>p.m===m);if(!ps.length)return;
        let r=1;
        if(mg&&IVA_GESTION==='comision'){ // igual que _ivaMes: solo la parte que es comisión del negocio ese mes
          const st=_ownerSettle(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===m),m);
          r=st.tI>0?Math.min(1,Math.max(0,st.mgr)/st.tI):0;
        }
        ps.forEach(p=>{
          const a=(Number(p.amt)||0)*r;if(!(a>0))return;
          const pay=_IVA_TRI_MET.some(x=>x[0]===p.pay)?p.pay:'',con=IVA_CON_IVA.indexOf(pay)>=0,A=acc[i];
          A.met[pay]+=a;if(con)A.con+=a;else A.sin+=a;
          const kp=p.k||'Cobro',k=v.id+'|'+b.id+'|'+m+'|'+kp;
          let d=det.get(k);
          if(!d){d={mes:m,fecha:p.f||'',cliente:String(b.clientName||''),coche:String(v.name||v.model||''),matricula:String(v.plate||''),concepto:kp,gestion:mg,met:cero(),con:0,sin:0,orden:det.size};det.set(k,d);}
          if(p.f&&(!d.fecha||p.f<d.fecha))d.fecha=p.f;
          d.met[pay]+=a;if(con)d.con+=a;else d.sin+=a;
        });
      });
    });
  });
  const filas=meses.map((m,i)=>{
    const A=acc[i],x=_ivaMes(m); // IVA a declarar = exactamente el de la tarjeta del mes
    const con=R2(A.con),iva=x.mix,met={};_IVA_TRI_MET.forEach(k=>met[k[0]]=R2(A.met[k[0]]));
    return {m:m,nombre:MON_ES[parseInt(m.slice(5,7),10)-1],con:con,iva:iva,base:R2(con-iva),sin:R2(A.sin),met:met,gest:x.gest,ops:0};
  });
  const tot={con:0,iva:0,base:0,sin:0,gest:0,met:cero()};
  filas.forEach(f=>{tot.con+=f.con;tot.iva+=f.iva;tot.sin+=f.sin;tot.gest+=f.gest;_IVA_TRI_MET.forEach(k=>tot.met[k[0]]+=f.met[k[0]]);});
  tot.con=R2(tot.con);tot.iva=R2(tot.iva);tot.base=R2(tot.con-tot.iva);tot.sin=R2(tot.sin);tot.gest=R2(tot.gest);_IVA_TRI_MET.forEach(k=>tot.met[k[0]]=R2(tot.met[k[0]]));
  const detalle=[...det.values()].sort((a,b)=>a.mes.localeCompare(b.mes)||String(a.fecha).localeCompare(String(b.fecha))||a.orden-b.orden).map(d=>{
    const con=R2(d.con),iva=R2(_ivaInc(d.con)),usados=_IVA_TRI_MET.filter(k=>d.met[k[0]]>=0.005);
    const metodos=usados.map(k=>k[1]+(usados.length>1?' '+fmtF(R2(d.met[k[0]])):'')).join(' + ')||'Sin indicar';
    return {mes:d.mes,mesNombre:MON_ES[parseInt(d.mes.slice(5,7),10)-1],fecha:d.fecha,cliente:d.cliente,coche:d.coche,matricula:d.matricula,concepto:d.concepto,gestion:d.gestion,
      metodos:metodos,llevaIva:con>=0.005,con:con,iva:iva,base:R2(con-iva),sin:R2(d.sin)};
  });
  filas.forEach(f=>f.ops=detalle.filter(d=>d.mes===f.m).length);
  const metodos=_IVA_TRI_MET.map(k=>({k:k[0],nombre:k[1],iva:IVA_CON_IVA.indexOf(k[0])>=0,importe:tot.met[k[0]],meses:filas.map(f=>f.met[k[0]])}));
  const mn=i=>MON_ES[(q-1)*3+i].toLowerCase();
  return {y:y,q:q,etiqueta:q+'T '+y,rango:mn(0)+'–'+mn(2),meses:filas,total:tot,metodos:metodos,detalle:detalle,n:detalle.length,
    archivoMal:typeof _archState!=='undefined'&&_archState!=='ok'};
}
// Bloque «Resumen trimestral» dentro de la tarjeta «IVA» de Negocio
function _ivaTriHtml(){
  const c=_ivaTriCur(),T=_ivaTriCalc(c.y,c.q),ys=_ivaTriYears();
  const aviso=T.archivoMal?'<p class="d-hint err nb-ivtn">No se ha podido cargar el historial archivado: el resumen de años archivados puede salir incompleto.</p>':'';
  const vacio=T.n?'':'<p class="d-hint nb-ivtn">Sin cobros en este trimestre: el resumen saldrá a cero.</p>';
  return '<div class="nb-ivt" id="nbIvaT">'
    +'<div class="al-h nb-ivth"><h3>Resumen trimestral para la gestoría</h3></div>'
    +'<div class="nb-ivts">'
    +'<div><label class="q" for="ivaTriQ">Trimestre</label><select id="ivaTriQ" onchange="_ivaTriSet(\'q\',this.value)">'+[1,2,3,4].map(n=>'<option value="'+n+'"'+(n===c.q?' selected':'')+'>'+n+'T</option>').join('')+'</select></div>'
    +'<div><label class="q" for="ivaTriY">Año</label><select id="ivaTriY" onchange="_ivaTriSet(\'y\',this.value)">'+ys.map(n=>'<option value="'+n+'"'+(n===c.y?' selected':'')+'>'+n+'</option>').join('')+'</select></div>'
    +'</div>'
    +'<p class="d-hint nb-ivtr">'+esc(T.etiqueta+' ('+T.rango+')')+' · IVA a declarar: <b>'+fmtF(T.total.iva)+'</b></p>'
    +vacio+aviso
    +'<div class="nb-ivtb">'
    +'<button type="button" class="btn-sec" id="ivaTriPdf" onclick="dlIvaTrimestrePDF()">'+ico('doc')+' PDF</button>'
    +'<button type="button" class="btn-sec" id="ivaTriXls" onclick="dlIvaTrimestreExcel()">'+ico('chart')+' Excel</button>'
    +'</div>'
    +'</div>';
}
// ── PR 10 · Firma en pantalla del contrato y del acta (A3 de las propuestas del 23/12/2026; Rafael aprobó el 24/12/2026 los campos nuevos opcionales) ──
// Cada alquiler puede llevar el campo opcional b.firmas = {contrato:{…}, entrega:{…}, devolucion:{…}} (solo las que se hayan firmado).
// Cada firma: {at: fecha-hora ISO de la firma, r: proporción ancho/alto del lienzo (×1000), p: trazos}.
// Trazos vectoriales normalizados: cada trazo es una lista plana [x0,y0,x1,y1,…] de enteros 0..1000 (x respecto al ancho del lienzo,
// y respecto al alto), simplificada al guardar. Ocupa unos cientos de bytes o pocos KB y se dibuja nítida a cualquier tamaño (pantalla y PDF).
// Viaja dentro del alquiler: Firestore (data/main o archive_YYYY) y copia v4, sin cambiar su formato. Los alquileres sin firmas no cambian.
const FI_TIPOS=['contrato','entrega','devolucion'];
const FI_MAX={trazos:80,puntos:3000,bytes:20000}; // límites por firma (Firestore: 1 MiB por documento)
// ¿Firma bien formada? (misma regla en la copia v4, al leer de la nube y al dibujar)
function _fiOk(f){
  if(!f||typeof f!=='object'||Array.isArray(f))return false;
  if(typeof f.at!=='string'||!f.at||f.at.length>40||isNaN(Date.parse(f.at)))return false;
  if(typeof f.r!=='number'||!isFinite(f.r)||f.r<200||f.r>20000)return false;
  if(!Array.isArray(f.p)||!f.p.length||f.p.length>FI_MAX.trazos)return false;
  let n=0;
  for(const s of f.p){
    if(!Array.isArray(s)||s.length<2||s.length%2)return false;
    for(const c of s){if(typeof c!=='number'||!Number.isInteger(c)||c<0||c>1000)return false;}
    n+=s.length/2;
  }
  if(n>FI_MAX.puntos)return false;
  try{return JSON.stringify(f).length<=FI_MAX.bytes;}catch(e){return false;}
}
// Firma guardada de un tipo ('contrato'|'entrega'|'devolucion') o null
function _fiGet(b,tipo){const f=b&&b.firmas&&typeof b.firmas==='object'&&!Array.isArray(b.firmas)?b.firmas[tipo]:null;return _fiOk(f)?f:null;}
// ── PR 13 · «Antes de entregar»: comprobación manual de DNI/NIE y carnet (M5 de las propuestas del 23/12/2026) ──
// Campo opcional del alquiler b.preEntrega = {docs:true} (marcado). Sin el campo (o docs distinto de true) = sin comprobar.
// Viaja dentro del alquiler: Firestore (data/main) y copia v4, sin cambiar su formato. Los alquileres sin él no cambian.
function _peDocs(b){const p=b&&b.preEntrega;return !!(p&&typeof p==='object'&&!Array.isArray(p)&&p.docs===true);}
// Alquiler del historial archivado (archive_YYYY): solo lectura
function _fiArch(b){try{return !!(b&&b.id&&_ARCH&&_ARCH.b&&_ARCH.b.has(b.id));}catch(e){return false;}}
// «20/11/2026 10:00» en hora local
function _fiCuando(at){const d=new Date(at||'');if(isNaN(d))return '';const p=n=>String(n).padStart(2,'0');return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear()+' '+p(d.getHours())+':'+p(d.getMinutes());}
// ── PR 12 · Cierre de mes con propietarios (A4 de las propuestas del 23/12/2026; Rafael aprobó el 24/12/2026 el campo nuevo opcional) ──
// Estado del cierre mensual de cada coche en gestión: OC (ownerClosings), objeto de nivel superior que viaja en Firestore
// (users/{uid}/data/main → ownerClosings) y en la copia v4 (→ ownerClosings), igual que fines (PR 9).
// Clave determinista por coche y mes: «<id del coche>|<AAAA-MM>». Valor: {status:'generada'|'enviada'|'pagada', date:'AAAA-MM-DD', note}.
// Sin entrada = «pendiente» (no se guarda nada hasta que cambia el estado). Se escribe siempre el objeto (vacío si no hay cierres)
// para que volver todo a pendiente no deje estados antiguos en la nube (guardado con merge).
let OC={};
const CM_ESTADOS=['pendiente','generada','enviada','pagada'];
const CM_KEY_RE=/^([^|\s][^|]{0,79})\|(\d{4}-(?:0[1-9]|1[0-2]))$/;
function _cmNorm(o){
  const out={};
  if(!o||typeof o!=='object'||Array.isArray(o))return out;
  Object.keys(o).forEach(k=>{
    const e=o[k];
    if(!CM_KEY_RE.test(k)||!e||typeof e!=='object'||Array.isArray(e))return;
    if(!['generada','enviada','pagada'].includes(e.status))return; // «pendiente» = sin entrada
    const dt=typeof e.date==='string'&&safeDate(e.date)===e.date?e.date:'';
    out[k]={status:e.status,date:dt,note:typeof e.note==='string'?e.note.slice(0,500):''};
  });
  return out;
}
function _cmKey(vid,ym){return String(vid)+'|'+String(ym);}
function _cmGet(vid,ym){const e=OC&&OC[_cmKey(vid,ym)];return (e&&typeof e==='object'&&['generada','enviada','pagada'].includes(e.status))?e:{status:'pendiente',date:'',note:''};}
// Coches en gestión con propietario asignado (los propios y los archivados no entran en el cierre)
function _cmCars(){return (V||[]).filter(v=>v&&!v.archived&&v.vtype==='managed'&&v.ownerId&&(OW||[]).some(o=>o&&o.id===v.ownerId));}
// Importe a liquidar de UN coche en UN mes: exactamente el mismo cálculo que el informe/PDF de liquidación del propietario
function _cmSettle(v,ym){
  const fins=_fzCompFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===ym)); // #195
  return _ownerSettle(v,fins,ym);
}
function _cmRows(ym){
  return _cmCars().map(v=>{const o=OW.find(x=>x.id===v.ownerId);return {v:v,o:o,amount:_cmSettle(v,ym).toOwner,st:_cmGet(v.id,ym)};})
    .sort((a,b)=>String(a.o.name||'').localeCompare(String(b.o.name||''),'es')||String(a.v.name||'').localeCompare(String(b.v.name||''),'es'));
}
function _cmSummary(ym){
  const rows=_cmRows(ym),r2=n=>Math.round(n*100)/100;
  const pend=rows.filter(r=>r.st.status!=='pagada');
  return {total:rows.length,pagadas:rows.length-pend.length,faltan:pend.length,porPagar:r2(pend.reduce((s,r)=>s+r.amount,0)),importe:r2(rows.reduce((s,r)=>s+r.amount,0)),
    sinGenerar:rows.filter(r=>r.st.status==='pendiente').length};
}
// Al generar el PDF de liquidación de un mes: pendiente → generada (con la fecha). Si ya estaba generada, enviada o pagada, no se toca.
function _cmGenerated(vids,ym){
  ym=safeMonth(ym);if(!ym||!Array.isArray(vids))return false;
  let ch=false;
  vids.forEach(id=>{const v=(V||[]).find(x=>x&&x.id===id);if(!v||v.vtype!=='managed'||!v.ownerId)return;
    if(_cmGet(id,ym).status==='pendiente'){OC[_cmKey(id,ym)]={status:'generada',date:todayStr(),note:''};ch=true;}});
  if(ch){save();_cmRefresh();}
  return ch;
}
function _cmRefresh(){if(document.getElementById('cierreOv'))_cmRender();}

// ── PR 17 · Marcar daños en un dibujo del coche (A10 de las propuestas del 23/12/2026; Rafael aprobó el 24/12/2026 el campo nuevo opcional) ──
// Campo opcional del alquiler b.danos = {entrega:[{x,y,t,n?}], devolucion:[{x,y,t,n?}]} (solo las fases con alguna marca).
// Cada marca: x, y = posición en el dibujo cenital del coche, normalizada 0..1 (4 decimales); t = tipo de daño; n = nota breve opcional.
// Solo metadatos ligeros (unos 40 bytes por marca): nunca imágenes. Viaja dentro del alquiler: Firestore (data/main o archive_YYYY) y copia v4.
// Los alquileres sin marcas no llevan el campo y no cambian en nada.
const DN_TIPOS=['aranazo','golpe','abolladura','cristal','rueda','otro'];
const DN_NOM={aranazo:'Arañazo',golpe:'Golpe',abolladura:'Abolladura',cristal:'Cristal / luna',rueda:'Rueda / llanta',otro:'Otro'};
const DN_FASES=['entrega','devolucion'];
const DN_MAX={marcas:40,nota:140}; // límites por acta (entrega o devolución) y por nota
// ¿Parece un archivo incrustado (data URL o base64 largo)? No se admite en las notas.
function _dnB64(s){s=String(s||'');return /data\s*:/i.test(s)||/base64/i.test(s)||(/^[A-Za-z0-9+/=]{60,}$/.test(s.trim())&&/[+/=]/.test(s));}
// ¿Marca bien formada? (misma regla al leer, al dibujar y en la copia v4)
function _dnOk(m){
  if(!m||typeof m!=='object'||Array.isArray(m))return false;
  if(typeof m.x!=='number'||!isFinite(m.x)||m.x<0||m.x>1)return false;
  if(typeof m.y!=='number'||!isFinite(m.y)||m.y<0||m.y>1)return false;
  if(!DN_TIPOS.includes(m.t))return false;
  if('n' in m&&m.n!=null&&(typeof m.n!=='string'||m.n.length>DN_MAX.nota||_dnB64(m.n)))return false;
  return true;
}
// Marcas válidas de una fase ('entrega'|'devolucion'), en copia; [] si no hay
function _dnGet(b,fase){
  const d=b&&b.danos;if(!d||typeof d!=='object'||Array.isArray(d))return [];
  const L=d[fase];if(!Array.isArray(L))return [];
  return L.filter(_dnOk).slice(0,DN_MAX.marcas).map(m=>{const o={x:m.x,y:m.y,t:m.t};if(typeof m.n==='string'&&m.n.trim())o.n=m.n.trim();return o;});
}
// Guarda la lista de una fase; si una fase queda vacía se quita, y si no queda ninguna marca se quita b.danos entero
function _dnSet(b,fase,L){
  if(!b||!DN_FASES.includes(fase))return;
  const cur={entrega:_dnGet(b,'entrega'),devolucion:_dnGet(b,'devolucion')};
  cur[fase]=(Array.isArray(L)?L:[]).map(m=>{if(m&&typeof m==='object'&&typeof m.n==='string'&&m.n.length>DN_MAX.nota)m=Object.assign({},m,{n:m.n.slice(0,DN_MAX.nota)});return m;}).filter(_dnOk).slice(0,DN_MAX.marcas).map(m=>{
    const o={x:Math.round(m.x*10000)/10000,y:Math.round(m.y*10000)/10000,t:m.t};
    const n=typeof m.n==='string'?m.n.replace(/[\r\n\t]+/g,' ').trim().slice(0,DN_MAX.nota):'';if(n)o.n=n;return o;});
  const out={};DN_FASES.forEach(f=>{if(cur[f].length)out[f]=cur[f];});
  if(Object.keys(out).length)b.danos=out;else delete b.danos;
}
// Dibujo cenital del coche (SVG propio, sin dependencias): frontal arriba. Coordenadas en un lienzo de 300 × 480.
// Devuelve el contenido interior del SVG (lo usan la pantalla y, con las mismas formas, el PDF no: el PDF dibuja con jsPDF, ver _dnPdfCar).
function _dnCarSvg(){
  const S='stroke="#9A9890" stroke-width="2.2" stroke-linejoin="round"',G='stroke="#6E6C66" stroke-width="1.6"';
  return '<g aria-hidden="true">'
    // ruedas
    +'<rect x="50" y="92" width="26" height="62" rx="9" fill="#2B3036" '+S+'/><rect x="224" y="92" width="26" height="62" rx="9" fill="#2B3036" '+S+'/>'
    +'<rect x="50" y="326" width="26" height="62" rx="9" fill="#2B3036" '+S+'/><rect x="224" y="326" width="26" height="62" rx="9" fill="#2B3036" '+S+'/>'
    // retrovisores
    +'<path d="M70 176 L50 170 Q44 172 46 180 L68 188 Z" fill="#23282D" '+S+'/><path d="M230 176 L250 170 Q256 172 254 180 L232 188 Z" fill="#23282D" '+S+'/>'
    // carrocería
    +'<path d="M150 34 C104 34 76 50 72 92 L68 200 L68 330 C68 392 84 440 112 446 L188 446 C216 440 232 392 232 330 L232 200 L228 92 C224 50 196 34 150 34 Z" fill="#23282D" '+S+'/>'
    // capó y maletero
    +'<path d="M92 78 Q150 66 208 78" fill="none" '+G+'/><path d="M84 404 Q150 416 216 404" fill="none" '+G+'/>'
    // faros y pilotos
    +'<path d="M84 52 Q98 44 116 44 L112 58 Q98 58 88 64 Z" fill="#3A4148" '+G+'/><path d="M216 52 Q202 44 184 44 L188 58 Q202 58 212 64 Z" fill="#3A4148" '+G+'/>'
    +'<rect x="80" y="420" width="34" height="12" rx="4" fill="#3A4148" '+G+'/><rect x="186" y="420" width="34" height="12" rx="4" fill="#3A4148" '+G+'/>'
    // parabrisas, luneta y techo
    +'<path d="M84 150 Q150 134 216 150 L204 196 Q150 186 96 196 Z" fill="#2F3A45" '+S+'/>'
    +'<path d="M94 318 Q150 310 206 318 L214 356 Q150 368 86 356 Z" fill="#2F3A45" '+S+'/>'
    +'<rect x="92" y="206" width="116" height="102" rx="14" fill="#1F2429" '+S+'/>'
    // ventanillas laterales
    +'<path d="M78 160 L90 168 L90 306 L76 312 Z" fill="#2F3A45" '+G+'/><path d="M222 160 L210 168 L210 306 L224 312 Z" fill="#2F3A45" '+G+'/>'
    // orientación
    +'<g fill="#B4B2A9" font-size="17" font-family="sans-serif" text-anchor="middle"><text x="150" y="22">Frontal</text><text x="150" y="470">Trasera</text>'
    +'<text x="26" y="246" transform="rotate(-90 26 246)">Izq.</text><text x="274" y="246" transform="rotate(90 274 246)">Der.</text></g>'
    +'</g>';
}

// ── PR 19 (M11): comprobación SUAVE de la letra del DNI/NIE y del dígito de control del IBAN.
// Solo avisa en pantalla: nunca impide guardar. Vacío, o documento que no tiene formato de DNI/NIE español (pasaporte, extranjero), no avisa.
const _DNI_LETRAS='TRWAGMYFPDXBNJZSQVHLCKE';
function _dniNieAviso(s){
  const t=String(s==null?'':s).toUpperCase().replace(/[\s.\-]/g,'');
  if(!t)return '';
  let num,letra,nie=false;
  let m=/^(\d{8})([A-Z])$/.exec(t);
  if(m){num=+m[1];letra=m[2];}
  else{
    m=/^([XYZ])(\d{7})([A-Z])$/.exec(t);
    if(!m)return '';
    nie=true;num=+({'X':'0','Y':'1','Z':'2'}[m[1]]+m[2]);letra=m[3];
  }
  if(_DNI_LETRAS[num%23]===letra)return '';
  return 'La letra del '+(nie?'NIE':'DNI')+' no cuadra con el número: revísala (se puede guardar igual).';
}
// IBAN: ISO 13616, módulo 97 = 1. null si está vacío; true/false si hay algo escrito.
function _ibanCheck(s){
  const t=String(s==null?'':s).toUpperCase().replace(/[\s\-.]/g,'');
  if(!t)return null;
  if(!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t))return false;
  if(t.slice(0,2)==='ES'&&t.length!==24)return false;
  const r=t.slice(4)+t.slice(0,4);
  let rem=0;
  for(const c of r){const v=/\d/.test(c)?c:String(c.charCodeAt(0)-55);for(const dch of v)rem=(rem*10+(+dch))%97;}
  return rem===1;
}
const _DOC_IDS=['clDni','eclDni','owDNI','rCDNIvis','ctClNif','ctEx2Nif','qtConv_dni'];
function _docHint(inp){
  if(!inp||!inp.id)return;
  const esDoc=_DOC_IDS.indexOf(inp.id)>=0,esIban=inp.id==='owIBAN';
  if(!esDoc&&!esIban)return;
  const caja=inp.closest('.d-f')||inp.parentElement;if(!caja)return;
  let h=(caja.closest('#SC')||document).querySelector('.doc-hint[data-for="'+inp.id+'"]');
  let txt='',ok=false;
  if(esDoc){txt=_dniNieAviso(inp.value);}
  else{const c=_ibanCheck(inp.value);if(c===false)txt='El IBAN no cuadra (dígito de control o formato): revísalo (se puede guardar igual).';else if(c===true){txt='IBAN correcto';ok=true;}}
  if(!txt){if(h)h.remove();return;}
  if(!h){h=document.createElement('div');h.className='rv-st doc-hint';h.dataset.for=inp.id;h.setAttribute('role','status');const fila=caja.parentElement;if(fila&&fila.classList.contains('d-2'))fila.insertAdjacentElement('afterend',h);else caja.appendChild(h);} /* PR 19: en filas de dos columnas, el aviso va debajo a todo el ancho */
  h.className='rv-st doc-hint '+(ok?'ok':'w');
  h.innerHTML=ico(ok?'check-circle':'alert')+'<span>'+txt+'</span>';
}
function _docHintScan(root){
  try{(root||document).querySelectorAll(_DOC_IDS.concat(['owIBAN']).map(i=>'#'+i).join(',')).forEach(el=>{if(el.value)_docHint(el);});}catch(e){}
}
document.addEventListener('input',e=>{try{_docHint(e.target);}catch(x){}},true);
document.addEventListener('change',e=>{try{_docHint(e.target);}catch(x){}},true);
// ═══════════════════════════════════════════════════════════ PR 20 · Diálogos propios (sustituyen a alert/confirm/prompt del navegador)
// uiAlert(texto): aviso propio (toast con botón «Entendido»). uiConfirm(texto, opciones) → Promise<boolean>. uiPrompt(texto, valor, opciones) → Promise<string|null>.
// opciones: {titulo, ok, cancelar, peligro}. Los textos con saltos de línea (\n) se respetan igual que en los avisos nativos.
// En las pruebas automáticas (navegador controlado, navigator.webdriver) se usan los avisos nativos, que cada prueba sustituye o que Playwright cierra,
// salvo que la prueba active window.__uiDialogsReal para probar los diálogos propios.
var _uiNative={alert:window.alert,confirm:window.confirm,prompt:window.prompt};
function _uiTestNative(){return !!navigator.webdriver&&!window.__uiDialogsReal;}
function uiAlert(msg){
  msg=msg==null?'':String(msg);
  if(_uiTestNative())return window.alert(msg);
  const prev=document.getElementById('uiAlertToast');if(prev)prev.remove();
  const el=document.createElement('div');el.id='uiAlertToast';el.className='d-toast d-fl warn ui-alert';el.setAttribute('role','alert');
  try{el.innerHTML=ico('alert','20');}catch(e){}
  const tx=document.createElement('span');tx.className='grow';tx.textContent=msg;el.appendChild(tx);
  const acts=document.createElement('div');acts.className='acts';
  const b=document.createElement('button');b.type='button';b.className='btn-sec';b.textContent='Entendido';b.onclick=function(){el.remove();};
  acts.appendChild(b);el.appendChild(acts);
  document.body.appendChild(el);
  clearTimeout(el._t);el._t=setTimeout(()=>{if(el.parentNode)el.remove();},Math.min(20000,Math.max(8000,msg.length*70)));
}
var _uiDlgQ=[],_uiDlgOpen=null,_uiDlgSeq=0;
function uiConfirm(msg,opts){
  msg=msg==null?'':String(msg);
  if(_uiTestNative())return Promise.resolve(!!window.confirm(msg));
  return new Promise(res=>_uiDlgPush({kind:'confirm',text:msg,opts:opts||{},res:res}));
}
function uiPrompt(msg,def,opts){
  msg=msg==null?'':String(msg);
  if(_uiTestNative())return Promise.resolve(window.prompt(msg,def==null?'':String(def)));
  return new Promise(res=>_uiDlgPush({kind:'prompt',text:msg,def:def==null?'':String(def),opts:opts||{},res:res}));
}
function _uiDlgPush(it){_uiDlgQ.push(it);if(!_uiDlgOpen)_uiDlgNext();}
function _uiDanger(it){
  if(it.opts.peligro!=null)return !!it.opts.peligro;
  return /borra|elimin|descart|perder|deshacer|quitar/i.test(it.text);
}
function _uiDlgNext(){
  const it=_uiDlgQ.shift();if(!it){_uiDlgOpen=null;return;}
  _uiDlgOpen=it;
  const prev=document.activeElement;
  const id='uiDlg'+(_uiDlgSeq++);
  const danger=it.kind==='confirm'&&_uiDanger(it);
  const ov=document.createElement('div');ov.className='d-dlg ui-dlg';ov.id='uiDlg';
  const box=document.createElement('div');
  box.setAttribute('role',it.kind==='confirm'?'alertdialog':'dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby',id+'T');box.setAttribute('aria-describedby',id+'D');
  const h=document.createElement('h3');h.id=id+'T';h.textContent=it.opts.titulo||(it.kind==='prompt'?'Escribe el dato':'Confirmar');
  const p=document.createElement('p');p.id=id+'D';p.className='ui-dlg-txt';p.textContent=it.text;
  box.appendChild(h);box.appendChild(p);
  let inp=null;
  if(it.kind==='prompt'){inp=document.createElement('input');inp.type='text';inp.className='ui-dlg-in';inp.value=it.def;inp.setAttribute('aria-labelledby',id+'T');box.appendChild(inp);}
  const acts=document.createElement('div');acts.className='ui-dlg-acts';
  const bc=document.createElement('button');bc.type='button';bc.className='btn-sec';bc.textContent=it.opts.cancelar||'Cancelar';
  const bo=document.createElement('button');bo.type='button';bo.className=danger?'btn-dang':'btn-pri';bo.textContent=it.opts.ok||'Aceptar';
  if(danger)bo.setAttribute('data-peligro','1');
  acts.appendChild(bc);acts.appendChild(bo);box.appendChild(acts);ov.appendChild(box);
  let done=false;
  const fin=ok=>{
    if(done)return;done=true;
    document.removeEventListener('keydown',onKey,true);
    ov.remove();
    try{if(prev&&prev!==document.body&&document.contains(prev)&&typeof prev.focus==='function')prev.focus({preventScroll:true});}catch(e){}
    it.res(it.kind==='prompt'?(ok?inp.value:null):!!ok);
    _uiDlgOpen=null;_uiDlgNext();
  };
  const focables=()=>[...(inp?[inp]:[]),bc,bo];
  function onKey(e){
    if(!_uiDlgOpen||_uiDlgOpen!==it)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();fin(false);return;}
    if(e.key==='Tab'){
      const f=focables(),i=f.indexOf(document.activeElement);
      e.preventDefault();e.stopPropagation();
      const n=e.shiftKey?(i<=0?f.length-1:i-1):(i<0||i===f.length-1?0:i+1);
      f[n].focus();return;
    }
    if(e.key==='Enter'&&inp&&document.activeElement===inp){e.preventDefault();fin(true);return;}
  }
  bc.onclick=()=>fin(false);bo.onclick=()=>fin(true);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)e.preventDefault();}); // pulsar fuera no cierra (como el confirm nativo) ni quita el foco
  document.addEventListener('keydown',onKey,true);
  document.addEventListener('focusin',function fi(e){if(!ov.isConnected){document.removeEventListener('focusin',fi,true);return;}if(!ov.contains(e.target)){(danger?bc:(inp||bo)).focus();}},true);
  document.body.appendChild(ov);
  setTimeout(()=>{try{if(inp){inp.focus();inp.select();}else (danger?bc:bo).focus();}catch(e){}},0);
}
