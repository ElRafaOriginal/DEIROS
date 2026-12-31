// DEIROS Fleet · Copia de seguridad, ajustes, login y arranque (PR 5 de la división de index.html).
// Solo movido desde index.html, en el mismo orden, sin cambiar nada: copia de seguridad v4, notificaciones, ajustes, tema, login y arranque (auth.onAuthStateChanged).
// Se carga el último, después del <script> principal y de js/pdf_excel.js.
// ═══════════════════════════════════════════════════════════ BACKUP
// A5a: uso del documento data/main frente al límite de 1 MB (misma medida que el aviso/bloqueo al guardar; solo se muestra)
function _mainSizeNote(bytes){
  const kb=Math.round(bytes/1024),pct=Math.round(bytes/(1000*1024)*100);
  let h=`<p class="d-hint aj-h aj-ms">Datos del negocio en la nube: ${kb} KB de 1.000 KB (${pct} %). El límite del documento es 1 MB.</p>`;
  if(bytes>=1000*1024)h+=`<p class="d-hint err aj-h aj-ms">No se puede seguir guardando: los datos ocupan ${kb} KB y el límite del documento es 1 MB. Exporta una copia y reduce el historial antes de seguir.</p>`;
  else if(bytes>=800*1024)h+=`<p class="d-hint fl-wa aj-h aj-ms">Aviso: los datos ocupan ${kb} KB. El límite es 1 MB; conviene exportar una copia y revisar el historial.</p>`;
  else if(bytes>=600*1024)h+=`<p class="d-hint aj-h aj-ms">El documento se va llenando. Cuando se acerque a 800 KB convendrá revisar el historial. El límite es 1 MB.</p>`;
  return h;
}
// A5b: qué hay archivado (fuera del límite de 1 MB) y botón para archivar a mano
function _archNote(){
  if(_archState!=='ok')return `<p class="d-hint err aj-h ar-n">No se ha podido cargar el historial archivado. Los informes de años archivados pueden salir incompletos y ahora no se puede archivar.</p>`;
  const ys={};
  const T=y=>ys[y]||(ys[y]={b:0,f:0,q:0});
  _ARCH.b.forEach(y=>T(y).b++);_ARCH.f.forEach(y=>T(y).f++);_ARCH.bf.forEach(y=>T(y).f++);_ARCH.q.forEach(y=>T(y).q++);
  const L=Object.keys(ys).sort();
  let h=L.length?`<p class="d-hint aj-h ar-n">Historial archivado (no cuenta para el límite de 1 MB):</p>`+L.map(y=>`<p class="d-hint aj-h ar-n"><b>${y}</b>: ${ys[y].b} ${ys[y].b===1?'alquiler':'alquileres'}, ${ys[y].f} ${ys[y].f===1?'movimiento':'movimientos'}, ${ys[y].q} ${ys[y].q===1?'presupuesto':'presupuestos'}.</p>`).join('')
    :`<p class="d-hint aj-h ar-n">Nada archivado todavía. Se archiva a mano lo cerrado de hace más de 12 meses; nunca los últimos 6 meses.</p>`;
  const why=_archBlockWhy();
  h+=`<button class="btn-sec" id="arBtn" onclick="openArchiveSheet()"${why?' disabled':''}>${ico('archive')} Archivar historial…</button>`+(why?`<p class="d-hint aj-h ar-n">${esc(why)}</p>`:'');
  return h;
}
function openArchiveSheet(){
  const why=_archBlockWhy();if(why){_saveToast(why,'w');return;}
  const c=_archCandidates(),ys=Object.keys(c.years).sort();
  if(!c.sel.length){
    openSheet(`<div class="stitle">${ico('archive')} Archivar historial</div>
    <p class="d-hint aj-h ar-n">No hay nada que archivar todavía: solo se archivan alquileres cerrados, movimientos y presupuestos no pendientes de hace más de 12 meses (o meses enteros antiguos si hace falta sitio), y nunca los últimos 6 meses.</p>
    <button class="btn-sec" onclick="closeSheet()">Cerrar</button>`);
    return;
  }
  const P=(n,a,b)=>n+' '+(n===1?a:b);
  openSheet(`<div class="stitle">${ico('archive')} Archivar historial</div>
    <div class="ssub">Se moverá fuera de los datos principales lo cerrado más antiguo:</div>
    ${ys.map(y=>{const t=c.years[y];return `<p class="d-hint aj-h ar-n"><b>${y}</b>: ${P(t.b,'alquiler','alquileres')}, ${P(t.f+t.bf,'movimiento','movimientos')}, ${P(t.q,'presupuesto','presupuestos')}.</p>`;}).join('')}
    <p class="d-hint aj-h ar-n">Datos del negocio: de ${Math.round(c.before/1024)} KB a unos ${Math.round(c.after/1024)} KB.</p>
    <p class="d-hint aj-h ar-n">Lo archivado se sigue viendo en informes, liquidaciones y copias, y se puede editar. Si reabres un alquiler, vuelve a los datos principales.</p>
    <button class="btn-pri" id="arGo" onclick="_archGo(this)">${ico('archive')} Archivar</button>
    <button class="btn-sec" onclick="exportData()">${ico('download')} Descargar copia antes</button>
    <button class="btn-sec" onclick="closeSheet()">Cancelar</button>`);
}
async function _archGo(btn){if(btn)btn.disabled=true;const ok=await _archRun();closeSheet();if(ok)openBackup();}
function openBackup(){
  // Copia de seguridad: qué hay (ficha técnica) · exportar (principal) · importar · mantenimiento de datos; textos y onclick de siempre
  openSheet(`<div class="stitle">${ico('save')} Copia de seguridad</div>
    <div class="ssub">Tus datos se sincronizan automáticamente en la nube. El JSON es una copia de seguridad adicional.</div>
    <div class="d-card s aj-c">
      <div class="d-ch"><span class="q ac">En la copia</span><span class="q">${new Date().toLocaleDateString('es-ES')}</span></div>
      <div class="spec aj-sp">
        <div>Vehículos activos<b>${V.filter(v=>!v.archived).length}</b></div>
        <div>Coches archivados<b>${V.filter(v=>v.archived).length}</b></div>
        <div>Mov. negocio<b>${BF.length}</b></div>
        <div>Propietarios<b>${OW.length}</b></div>
        <div>Clientes<b>${CL.length}</b></div>
        <div>Presupuestos<b>${QT.length}</b></div>
      </div>
    </div>
    ${_mainSizeNote(_jsonBytes(_cloudPayload((_loadedRev||0)+1)))}
    ${_archNote()}
    <button class="btn-pri" onclick="exportData()">${ico('download')} Exportar copia completa (JSON)</button>
    <button class="btn-sec" onclick="exportDataConFotos(this)">${ico('download')} Exportar copia con fotos de actas y galería</button>
    <p class="d-hint aj-h">Además del JSON normal incluye las fotos de entrega y devolución y la galería de cada coche (unos 2,5 MB por coche con sus 8 fotos${_gxSizeTxt()}). Se descargan de la nube y el fichero puede pesar decenas de MB.</p>
    <p class="d-hint aj-h">La exportación incluye vehículos, finanzas, propietarios, clientes, gastos recurrentes, presupuestos, datos de empresa y fotos de este dispositivo.</p>
    ${_fxBackupNote()}
    <p class="d-hint aj-h fx-bk">${ico('camera')} <span>Las fotos de la galería de cada coche (hasta 8) están en la nube: no van en la copia completa, solo en la copia con fotos. La foto antigua del coche de este dispositivo va en las dos.</span></p>
    <div class="al-h"><h3>Importar</h3><span class="q">JSON</span></div>
    <label class="btn-sec aj-up">
      ${ico('upload')} Seleccionar fichero JSON
      <input type="file" accept=".json" onchange="importData(event)" style="display:none"/>
    </label>
    <p class="d-hint err aj-h">Un fichero completo sustituye todos esos datos (antes se descarga una copia del estado actual). Un fichero antiguo, solo con vehículos y finanzas, sustituye únicamente esos dos apartados y no borra el resto.</p>
    <div class="al-h"><h3>Mantenimiento</h3></div>
    <button class="btn-sec" onclick="recalcAllBookings();closeSheet();">${ico('repeat')} Recalcular prorrateo de todos los alquileres</button>
    <p class="d-hint aj-h">Usa esto si tienes alquileres que cruzan de un mes a otro y no aparecen bien en la gráfica.</p>
    <div class="d-acts al-end"><button class="btn-txt" onclick="closeSheet()">Cerrar</button></div>`);
}
function _isPlainObject(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}
function _collectPhotos(){
  const photos={};
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k&&k.startsWith('wg_photo_'))photos[k]=localStorage.getItem(k);
    }
  }catch(e){}
  (V||[]).forEach(v=>{if(v&&v.photo)photos['wg_photo_'+v.id]=v.photo;});
  return photos;
}
function _backupObject(){
  const photos=_collectPhotos();
  const vehicles=JSON.parse(JSON.stringify(V||[])).map(v=>{
    if(v&&v.photo){photos['wg_photo_'+v.id]=v.photo;delete v.photo;}
    return v;
  });
  try{if(typeof _archOrphExport==='function')_archOrphExport().forEach(v=>{if(v&&v.photo){photos['wg_photo_'+v.id]=v.photo;delete v.photo;}vehicles.push(v);});}catch(e){} // PR 19 (M2): huérfanos archivados
  const o={
    version:4,
    exportedAt:new Date().toISOString(),
    vehicles,
    bizFinances:JSON.parse(JSON.stringify(BF||[])),
    owners:JSON.parse(JSON.stringify(OW||[])),
    clients:JSON.parse(JSON.stringify(CL||[])),
    recurring:JSON.parse(JSON.stringify(RR||[])),
    quotes:JSON.parse(JSON.stringify(QT||[])),
    settings:_ajNorm(AJ), // #139 ajustes sincronizados (enlace de reseñas)
    fines:JSON.parse(JSON.stringify(FN||[])), // PR 9: multas (campo opcional al importar; las copias antiguas no lo traen)
    ownerClosings:JSON.parse(JSON.stringify(_cmNorm(OC))), // PR 12: cierre de mes con propietarios (campo opcional al importar)
    company:(function(){const c=Object.assign({},getCompanyData()||{});delete c._coUid;delete c.updatedAt;delete c.fieldsAt;return c;})(),
    photos
  };
  // PR 16: las temporadas solo van en la copia si hay alguna, así sin temporadas la copia v4 tiene exactamente las claves de siempre
  if(_rsNorm(RS).length)o.rateSeasons=JSON.parse(JSON.stringify(_rsNorm(RS)));
  return o;
}
function _downloadBackup(obj,name){
  const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download=name;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},1000);
}
function _listError(arr,label){
  if(!Array.isArray(arr))return '«'+label+'» tiene que ser una lista.';
  for(let i=0;i<arr.length;i++){
    if(!_isPlainObject(arr[i]))return '«'+label+'» nº '+(i+1)+' tiene que ser un objeto.';
  }
  return '';
}
function _expectStr(obj,key,label){
  if(!(key in obj)||obj[key]==null||obj[key]==='')return '';
  if(typeof obj[key]!=='string')return '«'+label+'» tiene que ser texto.';
  return '';
}
function _expectNum(obj,key,label){
  if(!(key in obj)||obj[key]==null||obj[key]==='')return '';
  if(typeof obj[key]!=='number'||!isFinite(obj[key]))return '«'+label+'» tiene que ser un número.';
  return '';
}
function _expectDate(obj,key,label){
  if(!(key in obj)||obj[key]==null||obj[key]==='')return '';
  if(typeof obj[key]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(obj[key]))return '«'+label+'» tiene que ser una fecha AAAA-MM-DD.';
  return '';
}
function _checkEntry(e,label){
  if(!_isPlainObject(e))return '«'+label+'» tiene que ser un objeto.';
  let err=_expectStr(e,'id',label+' · id')||_expectStr(e,'date',label+' · fecha')||_expectDate(e,'date',label+' · fecha')||_expectStr(e,'category',label+' · categoría')||_expectStr(e,'description',label+' · descripción')||_expectStr(e,'type',label+' · tipo')||_expectNum(e,'amount',label+' · importe');
  if(err)return err;
  if(e.type!=null&&e.type!==''&&e.type!=='income'&&e.type!=='expense')return '«'+label+' · tipo» tiene que ser ingreso o gasto.';
  return '';
}
// PR 10: firmas en pantalla (campo opcional b.firmas). Copias antiguas sin él: válidas. Si viene, tiene que estar bien formado y ser compacto.
function _checkFirmas(F,label){
  if(!_isPlainObject(F))return '«'+label+'» tiene que ser un objeto.';
  for(const t of Object.keys(F)){
    if(!FI_TIPOS.includes(t))return '«'+label+' · '+t+'» no es un documento firmable (contrato, entrega o devolución).';
    const f=F[t],l=label+' · '+t;
    if(f==null)continue;
    if(!_isPlainObject(f))return '«'+l+'» tiene que ser un objeto.';
    if(typeof f.at!=='string'||!f.at||f.at.length>40||isNaN(Date.parse(f.at)))return '«'+l+' · fecha de firma» tiene que ser una fecha y hora.';
    if(typeof f.r!=='number'||!isFinite(f.r)||f.r<200||f.r>20000)return '«'+l+' · proporción» tiene que ser un número válido.';
    if(!Array.isArray(f.p)||!f.p.length)return '«'+l+' · trazos» tiene que ser una lista con algún trazo.';
    if(f.p.length>FI_MAX.trazos)return '«'+l+' · trazos» tiene demasiados trazos.';
    let n=0;
    for(const st of f.p){
      if(!Array.isArray(st)||st.length<2||st.length%2)return '«'+l+' · trazos» tiene un trazo no válido.';
      for(const c of st){if(typeof c!=='number'||!Number.isInteger(c)||c<0||c>1000)return '«'+l+' · trazos» tiene coordenadas no válidas (enteros de 0 a 1000).';}
      n+=st.length/2;
    }
    if(n>FI_MAX.puntos)return '«'+l+' · trazos» tiene demasiados puntos.';
    if(JSON.stringify(f).length>FI_MAX.bytes)return '«'+l+'» ocupa demasiado.';
  }
  return '';
}
// PR 17: daños en el dibujo del coche (campo opcional b.danos = {entrega:[…], devolucion:[…]}).
function _checkDanos(D,label){
  if(!_isPlainObject(D))return '«'+label+'» tiene que ser un objeto.';
  for(const f of Object.keys(D)){
    if(!DN_FASES.includes(f))return '«'+label+' · '+f+'» no es una fase válida (entrega o devolución).';
    const L=D[f],l=label+' · '+f;
    if(L==null)continue;
    if(!Array.isArray(L))return '«'+l+'» tiene que ser una lista de marcas.';
    if(L.length>DN_MAX.marcas)return '«'+l+'» tiene demasiadas marcas (máximo '+DN_MAX.marcas+').';
    for(let i=0;i<L.length;i++){
      const m=L[i],lm=l+' · marca nº '+(i+1);
      if(!_isPlainObject(m))return '«'+lm+'» tiene que ser un objeto.';
      for(const k of ['x','y'])if(typeof m[k]!=='number'||!isFinite(m[k])||m[k]<0||m[k]>1)return '«'+lm+' · '+k+'» tiene que ser un número entre 0 y 1.';
      if(!DN_TIPOS.includes(m.t))return '«'+lm+' · tipo» no es un tipo de daño válido (arañazo, golpe, abolladura, cristal, rueda u otro).';
      if('n' in m&&m.n!=null){
        if(typeof m.n!=='string')return '«'+lm+' · nota» tiene que ser un texto.';
        if(m.n.length>DN_MAX.nota)return '«'+lm+' · nota» es demasiado larga (máximo '+DN_MAX.nota+' caracteres).';
        if(_dnB64(m.n))return '«'+lm+' · nota» no puede contener archivos ni imágenes.';
      }
      for(const k of Object.keys(m)){const v=m[k];if(typeof v==='string'&&(v.length>DN_MAX.nota||_dnB64(v)))return '«'+lm+'» contiene datos no permitidos (archivos o textos demasiado largos).';if(v&&typeof v==='object')return '«'+lm+'» contiene datos no permitidos.';}
    }
  }
  return '';
}
function _checkBooking(b,label){
  if(!_isPlainObject(b))return '«'+label+'» tiene que ser un objeto.';
  let err=_expectStr(b,'id',label+' · id')||_expectDate(b,'startDate',label+' · inicio')||_expectDate(b,'endDate',label+' · fin')||_expectStr(b,'clientName',label+' · cliente')||_expectStr(b,'clientPhone',label+' · teléfono')||_expectStr(b,'clientDni',label+' · DNI')||_expectStr(b,'notes',label+' · notas')||_expectStr(b,'deliveryPlace',label+' · lugar de entrega')||_expectStr(b,'returnPlace',label+' · lugar de devolución')||_expectStr(b,'payMethod',label+' · método de pago')||_expectStr(b,'platform',label+' · plataforma')||_expectNum(b,'amount',label+' · importe')||_expectStr(b,'extraDriverName',label+' · conductor adicional')||_expectStr(b,'extraDriverDni',label+' · DNI conductor adicional')||_expectStr(b,'extraDriverLicense',label+' · permiso conductor adicional')||_expectStr(b,'extraDriverId',label+' · ficha conductor adicional')||_expectDate(b,'extraDriverBirth',label+' · nacimiento conductor adicional')||_expectDate(b,'extraDriverLicenseExp',label+' · caducidad permiso conductor adicional');
  if(err)return err;
  if('finances' in b&&b.finances!=null){
    if(!Array.isArray(b.finances))return '«'+label+' · finances» tiene que ser una lista.';
    for(let i=0;i<b.finances.length;i++){err=_checkEntry(b.finances[i],label+' · finances nº '+(i+1));if(err)return err;}
  }
  if('adV' in b&&b.adV!=null&&b.adV!==2)return '«'+label+' · escala del conductor adicional» no es válida.'; // PR 24
  if('extras' in b&&b.extras!=null&&!Array.isArray(b.extras))return '«'+label+' · extras» tiene que ser una lista.';
  if('firmas' in b&&b.firmas!=null){err=_checkFirmas(b.firmas,label+' · firmas');if(err)return err;} // PR 10
  // PR 17: daños marcados en el dibujo del coche (campo opcional b.danos). Copias antiguas sin él: válidas. Si viene, tiene que estar bien formado.
  if('danos' in b&&b.danos!=null){err=_checkDanos(b.danos,label+' · daños');if(err)return err;}
  // PR 13: «Antes de entregar» (campo opcional b.preEntrega). Copias antiguas sin él: válidas. Si viene, objeto con «docs» verdadero o falso.
  if('preEntrega' in b&&b.preEntrega!=null){
    if(!_isPlainObject(b.preEntrega))return '«'+label+' · antes de entregar» tiene que ser un objeto.';
    if('docs' in b.preEntrega&&b.preEntrega.docs!=null&&typeof b.preEntrega.docs!=='boolean')return '«'+label+' · antes de entregar · documentos comprobados» tiene que ser verdadero o falso.';
  }
  return '';
}
function _checkVehicle(v,label){
  if(!_isPlainObject(v))return '«'+label+'» tiene que ser un objeto.';
  let err=_expectStr(v,'id',label+' · id')||_expectStr(v,'name',label+' · nombre')||_expectStr(v,'plate',label+' · matrícula')||_expectStr(v,'model',label+' · modelo')||_expectStr(v,'notes',label+' · notas')||_expectStr(v,'make',label+' · marca')||_expectStr(v,'fuel',label+' · combustible')||_expectNum(v,'tankL',label+' · depósito (litros)');
  if(err)return err;
  if('bookings' in v&&v.bookings!=null){
    if(!Array.isArray(v.bookings))return '«'+label+' · bookings» tiene que ser una lista.';
    for(let i=0;i<v.bookings.length;i++){err=_checkBooking(v.bookings[i],label+' · bookings nº '+(i+1));if(err)return err;}
  }
  if('finances' in v&&v.finances!=null){
    if(!Array.isArray(v.finances))return '«'+label+' · finances» tiene que ser una lista.';
    for(let i=0;i<v.finances.length;i++){err=_checkEntry(v.finances[i],label+' · finances nº '+(i+1));if(err)return err;}
  }
  if('calendar' in v&&v.calendar!=null&&!_isPlainObject(v.calendar))return '«'+label+' · calendar» tiene que ser un objeto.';
  // PR 11: alertas pospuestas (campo opcional v.alertSnooze). Copias antiguas sin él: válidas. Si viene, objeto con claves conocidas y fechas AAAA-MM-DD.
  if('alertSnooze' in v&&v.alertSnooze!=null){
    if(!_isPlainObject(v.alertSnooze))return '«'+label+' · alertas pospuestas» tiene que ser un objeto.';
    if(!_alSnzOk(v.alertSnooze))return '«'+label+' · alertas pospuestas» solo admite ITV, seguro, revisión o mantenimiento por km, con una fecha AAAA-MM-DD.';
  }
  // PR 15: documentos del coche (campo opcional v.docs: solo metadatos ligeros; los archivos van aparte en la nube).
  // Copias antiguas sin él: válidas. Si viene, lista de metadatos bien formados y sin archivos ni base64 dentro.
  if('docs' in v&&v.docs!=null){err=_checkDocs(v.docs,label+' · documentos');if(err)return err;}
  // PR 16: tarifa propia del coche (campo opcional v.tariff). Copias antiguas sin él: válidas.
  if('tariff' in v&&v.tariff!=null){err=_checkTariff(v.tariff,label+' · tarifa propia');if(err)return err;}
  return '';
}
const DC_TIPOS=['seguro','ficha','permiso','itv','otro'],DC_MIMES=['application/pdf','image/jpeg','image/png','image/webp'],DC_CAMPOS=['id','type','label','name','mime','size','updatedAt'];
function _checkDocs(L,label){
  if(!Array.isArray(L))return '«'+label+'» tiene que ser una lista.';
  if(L.length>40)return '«'+label+'» tiene demasiados documentos (máximo 40 por coche).';
  const ids=new Set();
  for(let i=0;i<L.length;i++){
    const d=L[i],l=label+' nº '+(i+1);
    if(!_isPlainObject(d))return '«'+l+'» tiene que ser un objeto.';
    for(const k of Object.keys(d))if(!DC_CAMPOS.includes(k))return '«'+l+'» tiene un dato no permitido («'+k+'»): los documentos solo guardan datos ligeros, no el archivo.';
    for(const k of ['id','type','label','name','mime','updatedAt']){
      if(k in d&&d[k]!=null&&typeof d[k]!=='string')return '«'+l+' · '+k+'» tiene que ser texto.';
      if(typeof d[k]==='string'&&(d[k].length>160||/^data:/i.test(d[k])||/base64/i.test(d[k])))return '«'+l+' · '+k+'» no es válido: los documentos solo guardan datos ligeros, no el archivo.';
    }
    if(!d.id||!/^[A-Za-z0-9_-]{1,40}$/.test(d.id))return '«'+l+' · id» no es válido.';
    if(ids.has(d.id))return '«'+l+' · id» está repetido.';
    ids.add(d.id);
    if(!DC_TIPOS.includes(d.type))return '«'+l+' · tipo» tiene que ser seguro, ficha, permiso, itv u otro.';
    if(!DC_MIMES.includes(d.mime))return '«'+l+' · formato» tiene que ser PDF, JPG, PNG o WebP.';
    if('size' in d&&d.size!=null&&(typeof d.size!=='number'||!isFinite(d.size)||d.size<0||d.size>5*1024*1024))return '«'+l+' · tamaño» tiene que ser un número entre 0 y 5 MB.';
    if(d.updatedAt&&isNaN(new Date(d.updatedAt)))return '«'+l+' · fecha» no es válida.';
  }
  return '';
}
function _checkFine(f,label){
  if(!_isPlainObject(f))return '«'+label+'» tiene que ser un objeto.';
  let err=_expectStr(f,'id',label+' · id')||_expectStr(f,'vehicleId',label+' · coche')||_expectStr(f,'plate',label+' · matrícula')||_expectDate(f,'date',label+' · fecha')||_expectStr(f,'time',label+' · hora')
    ||_expectNum(f,'amount',label+' · importe')||_expectStr(f,'expediente',label+' · expediente')||_expectStr(f,'organismo',label+' · organismo')||_expectStr(f,'notes',label+' · notas')||_expectStr(f,'status',label+' · estado')
    ||_expectStr(f,'bookingId',label+' · alquiler')||_expectStr(f,'bookingArch',label+' · año archivado')||_expectStr(f,'clientName',label+' · cliente');
  if(err)return err;
  if(!f.id)return '«'+label+' · id» no puede estar vacío.';
  if(!f.date)return '«'+label+' · fecha» no puede estar vacía.';
  if(f.time!=null&&f.time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.time))return '«'+label+' · hora» tiene que ser una hora HH:MM.';
  if(f.amount!=null&&f.amount!==''&&f.amount<0)return '«'+label+' · importe» no puede ser negativo.';
  if(f.status!=null&&f.status!==''&&!MU_ESTADOS.includes(f.status))return '«'+label+' · estado» tiene que ser pendiente, identificado o cerrada.';
  if('dep' in f&&f.dep!=null){
    if(!_isPlainObject(f.dep))return '«'+label+' · descuento de la fianza» tiene que ser un objeto.';
    err=_expectNum(f.dep,'amount',label+' · descuento de la fianza')||_expectStr(f.dep,'at',label+' · fecha del descuento');if(err)return err;
    if(!(f.dep.amount>0))return '«'+label+' · descuento de la fianza» tiene que ser mayor que 0.';
  }
  return '';
}
// PR 12: cierre de mes con propietarios (campo opcional ownerClosings). Objeto con claves «<id del coche>|<AAAA-MM>» y valores
// {status:'generada'|'enviada'|'pagada', date:'AAAA-MM-DD'|'', note}. «pendiente» no se guarda.
function _checkClosings(o){
  const L='cierre de mes con propietarios';
  if(!_isPlainObject(o))return '«'+L+'» tiene que ser un objeto.';
  for(const k of Object.keys(o)){
    const e=o[k];
    if(!CM_KEY_RE.test(k))return '«'+L+'» tiene una clave no válida («'+k+'»): tiene que ser «coche|AAAA-MM».';
    if(!_isPlainObject(e))return '«'+L+' · '+k+'» tiene que ser un objeto.';
    let err=_expectStr(e,'status',L+' · '+k+' · estado')||_expectStr(e,'date',L+' · '+k+' · fecha')||_expectStr(e,'note',L+' · '+k+' · nota');
    if(err)return err;
    if(!['generada','enviada','pagada'].includes(e.status))return '«'+L+' · '+k+' · estado» tiene que ser generada, enviada o pagada.';
    if(e.date!=null&&e.date!==''&&safeDate(e.date)!==e.date)return '«'+L+' · '+k+' · fecha» tiene que ser una fecha AAAA-MM-DD.';
  }
  return '';
}
// PR 16: tarifa propia del coche {pd:[4 números ≥ 0], mes: número ≥ 0}
function _checkTariff(t,label){
  if(!_isPlainObject(t))return '«'+label+'» tiene que ser un objeto.';
  if(!Array.isArray(t.pd)||t.pd.length!==4)return '«'+label+' · tramos» tiene que ser una lista de 4 precios (1–6, 7–13, 14–20 y 21–29 días).';
  for(let i=0;i<4;i++){const x=t.pd[i];if(typeof x!=='number'||!isFinite(x)||x<0||x>100000)return '«'+label+' · tramo '+(i+1)+'» tiene que ser un número entre 0 y 100000.';}
  if(typeof t.mes!=='number'||!isFinite(t.mes)||t.mes<0||t.mes>100000)return '«'+label+' · 30 días» tiene que ser un número entre 0 y 100000.';
  return '';
}
// PR 16: temporadas [{id, name, from, to, pct}]
function _checkSeasons(L){
  if(!Array.isArray(L))return '«rateSeasons» tiene que ser una lista.';
  if(L.length>200)return '«rateSeasons» tiene demasiadas temporadas (máximo 200).';
  for(let i=0;i<L.length;i++){
    const s=L[i],l='rateSeasons nº '+(i+1);
    if(!_isPlainObject(s))return '«'+l+'» tiene que ser un objeto.';
    if('id' in s&&s.id!=null&&typeof s.id!=='string')return '«'+l+' · id» tiene que ser texto.';
    if(typeof s.name!=='string'||!s.name.trim())return '«'+l+' · nombre» no puede estar vacío.';
    if(s.name.length>60)return '«'+l+' · nombre» es demasiado largo (máximo 60 caracteres).';
    if(!_rsDateOk(s.from))return '«'+l+' · desde» tiene que ser una fecha AAAA-MM-DD válida.';
    if(!_rsDateOk(s.to))return '«'+l+' · hasta» tiene que ser una fecha AAAA-MM-DD válida.';
    if(s.to<s.from)return '«'+l+'» tiene la fecha «hasta» anterior a «desde».';
    if(typeof s.pct!=='number'||!isFinite(s.pct))return '«'+l+' · ajuste» tiene que ser un número.';
    if(s.pct<RS_MIN||s.pct>RS_MAX)return '«'+l+' · ajuste» tiene que estar entre −90 % y +300 %.';
  }
  return '';
}
function _validateBackup(data){
  if(!_isPlainObject(data))return 'El fichero no es un objeto JSON.';
  if('version' in data&&data.version!=null&&typeof data.version!=='number')return '«version» tiene que ser un número.';
  let err=_listError(data.vehicles,'vehicles');
  if(err)return err;
  for(let i=0;i<data.vehicles.length;i++){err=_checkVehicle(data.vehicles[i],'vehicles nº '+(i+1));if(err)return err;}
  const lists={bizFinances:'bizFinances',owners:'owners',clients:'clients',recurring:'recurring',quotes:'quotes'};
  for(const k in lists){
    if(!(k in data)||data[k]==null)continue;
    err=_listError(data[k],k);
    if(err)return err;
  }
  if('fotosActas' in data&&data.fotosActas!=null&&!Array.isArray(data.fotosActas))return '«fotosActas» tiene que ser una lista.';
  if('fines' in data&&data.fines!=null){err=_listError(data.fines,'fines');if(err)return err;for(let i=0;i<data.fines.length;i++){err=_checkFine(data.fines[i],'fines nº '+(i+1));if(err)return err;}} // PR 9: copias antiguas sin «fines»: válidas
  if('ownerClosings' in data&&data.ownerClosings!=null){err=_checkClosings(data.ownerClosings);if(err)return err;} // PR 12: copias antiguas sin «ownerClosings»: válidas
  if('rateSeasons' in data&&data.rateSeasons!=null){err=_checkSeasons(data.rateSeasons);if(err)return err;} // PR 16: copias antiguas sin «rateSeasons»: válidas
  if('settings' in data&&data.settings!=null){if(!_isPlainObject(data.settings))return '«settings» tiene que ser un objeto.';err=_expectStr(data.settings,'resenasUrl','settings · enlace de reseñas');if(err)return err;}
  if(_isPlainObject(data.settings)&&'kmPacks' in data.settings&&data.settings.kmPacks!=null){err=_kmCfgErr(data.settings.kmPacks);if(err)return err;} // PR 21: copias sin «kmPacks»: válidas // #139 copias antiguas sin él: válidas
  if(Array.isArray(data.bizFinances)){
    for(let i=0;i<data.bizFinances.length;i++){err=_checkEntry(data.bizFinances[i],'bizFinances nº '+(i+1));if(err)return err;}
  }
  if(Array.isArray(data.owners)){
    for(let i=0;i<data.owners.length;i++){
      const o=data.owners[i];
      err=_expectStr(o,'id','owners nº '+(i+1)+' · id')||_expectStr(o,'name','owners nº '+(i+1)+' · nombre')||_expectStr(o,'dni','owners nº '+(i+1)+' · DNI')||_expectStr(o,'iban','owners nº '+(i+1)+' · IBAN')||_expectStr(o,'phone','owners nº '+(i+1)+' · teléfono')||_expectStr(o,'email','owners nº '+(i+1)+' · email')||_expectStr(o,'notes','owners nº '+(i+1)+' · notas')||_expectStr(o,'address','owners nº '+(i+1)+' · domicilio');
      if(err)return err;
    }
  }
  if(Array.isArray(data.clients)){
    for(let i=0;i<data.clients.length;i++){
      const c=data.clients[i];
      err=_expectStr(c,'id','clients nº '+(i+1)+' · id')||_expectStr(c,'name','clients nº '+(i+1)+' · nombre')||_expectStr(c,'dni','clients nº '+(i+1)+' · DNI')||_expectStr(c,'phone','clients nº '+(i+1)+' · teléfono')||_expectStr(c,'email','clients nº '+(i+1)+' · email')||_expectStr(c,'notes','clients nº '+(i+1)+' · notas')||_expectStr(c,'address','clients nº '+(i+1)+' · domicilio');
      if(err)return err;
      if('bookingIds' in c&&c.bookingIds!=null&&!Array.isArray(c.bookingIds))return '«clients nº '+(i+1)+' · bookingIds» tiene que ser una lista.';
    }
  }
  if(Array.isArray(data.recurring)){
    for(let i=0;i<data.recurring.length;i++){
      const r=data.recurring[i];
      err=_expectStr(r,'id','recurring nº '+(i+1)+' · id')||_expectStr(r,'name','recurring nº '+(i+1)+' · nombre')||_expectStr(r,'category','recurring nº '+(i+1)+' · categoría')||_expectStr(r,'notes','recurring nº '+(i+1)+' · notas')||_expectStr(r,'freq','recurring nº '+(i+1)+' · frecuencia')||_expectNum(r,'amount','recurring nº '+(i+1)+' · importe');
      if(err)return err;
    }
  }
  if(Array.isArray(data.quotes)){
    for(let i=0;i<data.quotes.length;i++){
      const q=data.quotes[i];
      err=_expectStr(q,'id','quotes nº '+(i+1)+' · id')||_expectStr(q,'clientName','quotes nº '+(i+1)+' · cliente')||_expectStr(q,'notes','quotes nº '+(i+1)+' · notas')||_expectStr(q,'num','quotes nº '+(i+1)+' · número')||_expectStr(q,'clientId','quotes nº '+(i+1)+' · ficha del cliente');
      if(err)return err;
      if('adV' in q&&q.adV!=null&&q.adV!==2)return '«quotes nº '+(i+1)+' · escala del conductor adicional» no es válida.'; // PR 24
      if('extras' in q&&q.extras!=null&&!Array.isArray(q.extras))return '«quotes nº '+(i+1)+' · extras» tiene que ser una lista.';
    }
  }
  if('company' in data&&data.company!=null&&!_isPlainObject(data.company))return '«company» tiene que ser un objeto.';
  if(_isPlainObject(data.company)){
    ['nombre','nif','direccion','telefono','email','ciudad','iban','bizum'].forEach(k=>{ // iban y bizum (#224): opcionales; las copias sin ellos valen
      if(!err)err=_expectStr(data.company,k,'company · '+k);
    });
    if(err)return err;
  }
  if('photos' in data&&data.photos!=null){
    if(!_isPlainObject(data.photos))return '«photos» tiene que ser un objeto.';
    for(const k in data.photos){
      if(!Object.prototype.hasOwnProperty.call(data.photos,k))continue;
      if(!k.startsWith('wg_photo_')||typeof data.photos[k]!=='string')return 'Hay una foto con clave o tipo no válido.';
    }
  }
  return '';
}
function _isFullBackup(data){
  return ['owners','clients','recurring','quotes'].every(k=>Array.isArray(data[k]));
}
function _absorbVehiclePhotos(list){
  (list||[]).forEach(v=>{
    if(v&&typeof v.photo==='string'&&v.photo){
      try{localStorage.setItem('wg_photo_'+v.id,v.photo);}catch(e){}
      delete v.photo;
    }
  });
}
function _replacePhotos(photos){
  const keys=[];
  let skipped=0;
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k&&k.startsWith('wg_photo_'))keys.push(k);
    }
    keys.forEach(k=>localStorage.removeItem(k));
    Object.keys(photos||{}).forEach(k=>{
      try{localStorage.setItem(k,photos[k]);}
      catch(e){skipped++;}
    });
  }catch(e){skipped++;}
  return skipped;
}
async function exportData(silent){
  if(!silent&&!await _archExportOk())return;
  _downloadBackup(_backupObject(),'DEIROS_backup_'+todayStr()+'.json');
  try{localStorage.setItem('deiros_lastBackupAt',new Date().toISOString());}catch(e){}
  const _bn=document.getElementById('backupReminder');if(_bn)_bn.remove();
  if(!silent)_fxBackupToast();
}
// Altura real de #BN -> --bn-h (ya incluye padding y safe-area). Solo se mide si #BN es visible.
// Además recoloca #backupReminder por encima de #QA mientras #QA sea visible.
function _syncBottomBars(){
  const bn=document.getElementById('BN'),qa=document.getElementById('QA');
  if(bn&&getComputedStyle(bn).display!=='none'){
    const h=bn.getBoundingClientRect().height;
    if(h>0)document.documentElement.style.setProperty('--bn-h',h+'px');
  }
  const el=document.getElementById('backupReminder');
  if(el){
    let b=80;
    if(qa&&getComputedStyle(qa).display!=='none'){
      const r=qa.getBoundingClientRect();
      if(r.height>0)b=Math.ceil(document.documentElement.clientHeight-r.top)+8;
    }
    el.style.bottom=b+'px';
  }
}
(function(){
  const run=()=>requestAnimationFrame(_syncBottomBars);
  window.addEventListener('resize',run);
  window.addEventListener('orientationchange',run);
  window.addEventListener('load',run);
  if(document.readyState!=='loading')run();else document.addEventListener('DOMContentLoaded',run);
  const bn=document.getElementById('BN');
  if(bn){
    if(window.MutationObserver)new MutationObserver(run).observe(bn,{attributes:true,attributeFilter:['style','class']});
    if(window.ResizeObserver)new ResizeObserver(run).observe(bn);
  }
})();
// Recordatorio mensual (no modal) de exportar la copia de seguridad
function checkBackupReminder(){
  const DIA=86400000,now=Date.now();
  let last=0,remind=0;
  try{
    last=Date.parse(localStorage.getItem('deiros_lastBackupAt')||'')||0;
    remind=Date.parse(localStorage.getItem('deiros_lastBackupRemindAt')||'')||0;
  }catch(e){return;}
  if(last&&now-last<30*DIA)return;
  if(remind&&now-remind<30*DIA)return;
  if(document.getElementById('backupReminder'))return;
  // Se registra el aviso al mostrarlo: no vuelve a salir hasta dentro de 30 días
  try{localStorage.setItem('deiros_lastBackupRemindAt',new Date(now).toISOString());}catch(e){}
  const el=document.createElement('div');
  el.id='backupReminder';
  el.className='d-toast d-fl warn';
  el.innerHTML=ico('save','20');
  const txt=document.createElement('div');
  txt.className='grow';
  txt.textContent='Conviene exportar una copia de seguridad. Última: '+(last?new Date(last).toLocaleDateString('es-ES'):'nunca');
  const row=document.createElement('div');
  row.className='acts';
  const mk=(t,fn,c)=>{const b=document.createElement('button');b.textContent=t;b.className='bkp-btn '+c;b.onclick=fn;return b;};
  row.appendChild(mk('Hacer copia',async ()=>{el.remove();await exportData();},'btn-pri'));
  row.appendChild(mk('Más tarde',()=>el.remove(),'btn-sec'));
  el.appendChild(txt);el.appendChild(row);
  document.body.appendChild(el);
  _syncBottomBars();
}
function importData(event){
  const file=event.target.files[0];if(!file)return;
  event.target.value='';
  const reader=new FileReader();
  reader.onload=async function(e){
    try{
      const data=JSON.parse(e.target.result);
      const err=_validateBackup(data);
      if(err){uiAlert('Fichero inválido: '+err);return;}
      const full=_isFullBackup(data);
      const msg=full
        ?'Esto reemplazará vehículos, finanzas, propietarios, clientes, gastos recurrentes, presupuestos, datos de empresa y fotos. Antes se descargará una copia del estado actual. ¿Continuar?'
        :'Este fichero es una copia antigua (solo vehículos y finanzas). Se sustituirán solo esos datos y NO se borrarán propietarios, clientes, recurrentes, presupuestos, empresa ni fotos. Antes se descargará una copia del estado actual. ¿Continuar?';
      const nA=full&&Array.isArray(data.fotosActas)?data.fotosActas.length:0,nG=full&&Array.isArray(data.fotosGaleria)?data.fotosGaleria.length:0;
      if(!await uiConfirm(msg+(nA||nG?' También se restaurarán las fotos '+(nA?'de entrega y devolución':'')+(nA&&nG?' y ':'')+(nG?'de la galería de los coches, sin sustituir las que ya haya en la nube':'')+' (se subirán a la nube en segundo plano).':'')))return;
      if(full&&_archState!=='ok'&&!await uiConfirm('No se ha podido cargar el historial archivado: lo archivado en la nube podría volver a aparecer después de importar. ¿Importar de todos modos?'))return; // A5b
      await exportData(1);
      const _ak=_archImportKeep(data); // A5b F3
      if(full){
        _ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={}; // A5b: la copia (si trae lo archivado) lo sustituye todo
        V=data.vehicles;
        BF=Array.isArray(data.bizFinances)?data.bizFinances:[];
        OW=data.owners;CL=data.clients;RR=data.recurring;QT=data.quotes;
        if(_isPlainObject(data.company))saveCompanyData(data.company,{replace:true});
        if(_isPlainObject(data.settings))AJ=_ajNorm(Object.assign(_ajNorm(AJ),data.settings)); // #139 sin «settings» (copia antigua): se conservan los actuales
        if(Array.isArray(data.fines))FN=_muNorm(data.fines); // PR 9: sin «fines» (copia antigua) se conservan las multas actuales
        OC=_cmNorm(data.ownerClosings); // PR 12: sin «ownerClosings» (copia antigua) el cierre queda vacío
        RS=_rsNorm(data.rateSeasons); // PR 16: sin «rateSeasons» (copia antigua) no hay temporadas
        if(_isPlainObject(data.photos)){
          const skipped=_replacePhotos(data.photos);
          if(skipped)uiAlert('Algunas fotos no cabían en este navegador y no se han restaurado.');
        }
      }else{
        V=data.vehicles;
        if(Array.isArray(data.bizFinances))BF=data.bizFinances;
        uiAlert('Copia antigua: solo se han restaurado vehículos'+(Array.isArray(data.bizFinances)?' y finanzas del negocio':'')+'. El resto de datos se mantiene.');
      }
      _absorbVehiclePhotos(V);
      V=_mergePhotos(V);
      _archImportAfter(_ak);
      _normalizeState();
      _holdCloudWrite=false;
      _qtAutoReject(); // presupuestos pendientes con el inicio ya pasado → «Rechazado» (se sube con la copia restaurada)
      _fzRetMigrate(); // #195: fianzas retenidas sin su «Fianza retenida» (con la fecha de la retención)
      if(_normFixes)_showNormNotice(_normFixes,'import');
      _invalidateRsCache();
      await _saveToCloud({skipDropCheck:true,force:true});
      if(full&&(Array.isArray(data.fotosActas)||Array.isArray(data.fotosGaleria))&&_uid){
        try{
          const fx=Array.isArray(data.fotosActas)?await _fxRestoreActas(data.fotosActas):{n:0,skip:0};
          let gx=null;if(Array.isArray(data.fotosGaleria)){try{gx=await _gxRestore(data.fotosGaleria);}catch(e){console.warn('[galería]',e);}}
          const gt=gx?_gxRestoreTxt(gx):'';
          if(fx.n||fx.skip||gt)_saveToast((fx.n||fx.skip?(gt?'Fotos de entrega y devolución':'Fotos')+' restauradas: '+fx.n+(fx.skip?' ('+fx.skip+' omitidas)':'')+'. ':'')+gt+'Se suben a la nube en segundo plano.',fx.skip||(gx&&(gx.ocu||gx.skip||gx.off))?'w':'ok');
        }catch(e){console.warn('[fotos]',e);}
      }
      closeSheet();nav('dashboard');
    }catch(err){uiAlert('Error al leer el fichero.');}
  };
  reader.readAsText(file);
}


// ═══════════════════════════════════════════════════════════ PUSH NOTIFICATIONS
let swReg=null; // PR 19 (M4): ya no se registra un service worker desde blob: (el navegador lo rechazaba siempre)

async function initNotifications(){
  if(!('Notification' in window))return;
  // PR 19 (M4): el permiso de notificaciones solo se pide desde el botón «Activar notificaciones» de Ajustes → Notificaciones.
  // Check alerts on load
  setTimeout(checkAlertNotifs,2000);
  setTimeout(checkReturnNotifs,3000);
  // Daily return check at next midnight
  setInterval(checkReturnNotifs,3600000);
}

function showNotif(title,body,tag){
  if(Notification.permission!=='granted')return;
  tag=tag||'waygo-'+Date.now();
  try{new Notification(title,{body,tag,icon:'',vibrate:[200,100,200]});}catch(e){}
}

function checkReturnNotifs(){
  if(Notification.permission!=='granted')return;
  const tStr=addDays(todayStr(),1);
  const returning=[];
  V.filter(v=>!v.archived).forEach(v=>(v.bookings||[]).forEach(b=>{
    if(b.endDate===tStr&&!b.cancelled&&!b.cancellation)returning.push({vname:v.name,client:b.clientName||'',time:b.endTime||''});
  }));
  if(returning.length){
    showNotif(
      'DEIROS Fleet — Devoluciones mañana',
      returning.slice(0,3).map(r=>r.vname+(r.client?' · '+r.client:'')+(r.time?' a las '+r.time:'')).join(' | '),
      'waygo-returns-'+tStr
    );
  }
}
function checkAlertNotifs(){
  if(Notification.permission!=='granted')return;
  const lastCheck=parseInt(localStorage.getItem('wg_lastNotifCheck')||'0');
  const now=Date.now();
  // Only check once per hour
  if(now-lastCheck<3600000)return;
  localStorage.setItem('wg_lastNotifCheck',String(now));
  const alerts=getAlerts();
  const expired=alerts.filter(a=>a.expired);
  const urgent=alerts.filter(a=>!a.expired&&a.urgent);
  const soon=alerts.filter(a=>!a.expired&&!a.urgent&&a.days<=7);
  if(expired.length){
    showNotif('DEIROS Fleet — Vencidos',
      expired.slice(0,3).map(a=>a.vname+': '+a.label).join(' · '),
      'waygo-expired');
  }
  if(urgent.length){
    showNotif('DEIROS Fleet — Próximos vencimientos',
      urgent.slice(0,3).map(a=>a.vname+': '+a.label+(a.kmAlert?' · '+_alChip(a):' en '+a.days+'d')).join(' · '),
      'waygo-urgent');
  } else if(soon.length&&!expired.length){
    showNotif('DEIROS Fleet',
      soon.slice(0,2).map(a=>a.vname+': '+a.label+(a.kmAlert?' · '+_alChip(a):' en '+a.days+'d')).join(' · '),
      'waygo-soon');
  }
}

// #139 Ajustes → «Reseñas de Google»: enlace de la empresa para el WhatsApp «Gracias + reseña». Sincronizado entre dispositivos:
// Firestore data/main → settings.resenasUrl (en memoria AJ; viaja y se resuelve como el resto de data/main) y copia v4 → settings.
// Al guardar: sin espacios ni parámetros de seguimiento y con https:// si no empieza por http. Si no parece de Google, avisa pero lo guarda.
const _RV_TRK=/^(utm_.+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|mc_cid|mc_eid|igshid|igsh|_ga|_gl|g_st|g_ep|entry|ved|ei|sca_esv|sxsrf|sa|usg|si)$/i;
function _ajNorm(s){const o=_isPlainObject(s)?s:{};const r={resenasUrl:typeof o.resenasUrl==='string'?o.resenasUrl.trim():''};const k=typeof _kmCfgNorm==='function'?_kmCfgNorm(o.kmPacks):null;if(k&&!_kmCfgIsDef(k))r.kmPacks=k;return r;} // PR 21: kmPacks opcional, solo si no es el de por defecto
function _rvUrl(){return _ajNorm(AJ).resenasUrl;}
// Migración: un dispositivo que guardó el enlace en sus datos de empresa (localStorage deiros_company.resenasUrl) lo sube si la nube no tiene;
// tras el primer guardado correcto en la nube (o al guardar en Ajustes) esa copia local se borra, para que no vuelva a subirse.
function _rvMigrate(){
  if(_rvUrl())return;const u=_rvClean((_coRawIfMine()||{}).resenasUrl)||_rvClean((_coLegacyRaw()||{}).resenasUrl);
  if(u){AJ=Object.assign(_ajNorm(AJ),{resenasUrl:u});save();}
}
function _rvDropLocal(){try{const c=_coRawIfMine();if(_isPlainObject(c)&&'resenasUrl' in c){delete c.resenasUrl;saveCompanyData(c,{dropResenasUrl:true});}const leg=_coLegacyRaw();if(_isPlainObject(leg)&&'resenasUrl' in leg){delete leg.resenasUrl;_coLegacyWrite(leg);}}catch(e){}}
function _rvClean(s){
  let t=(typeof s==='string'?s:'').replace(/\s+/g,'');if(!t)return '';
  if(!/^https?:\/\//i.test(t))t='https://'+t.replace(/^\/+/,'');
  try{const u=new URL(t);[...u.searchParams.keys()].filter(k=>_RV_TRK.test(k)).forEach(k=>u.searchParams.delete(k));return u.href;}catch(e){return t;}
}
function _rvIsGoogle(s){
  try{const u=new URL(s),h=u.hostname.toLowerCase();
    return /^https?:$/.test(u.protocol)&&(h==='g.page'||h==='maps.app.goo.gl'||h==='g.co'||(h==='goo.gl'&&/^\/maps(\/|$)/.test(u.pathname))||/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h));
  }catch(e){return false;}
}
function _rvSt(){
  const i=document.getElementById('rvUrl'),e=document.getElementById('rvSt');if(!i||!e)return;
  const u=_rvClean(i.value);
  if(!u){e.className='rv-st';e.innerHTML=_rvUrl()?ico('info')+'<span>Vacío: al guardar se quita el enlace.</span>':'';return;}
  const g=_rvIsGoogle(u);e.className='rv-st '+(g?'ok':'w');
  e.innerHTML=ico(g?'check-circle':'alert')+'<span>'+(g?'Enlace de Google':'No parece un enlace de Google: revísalo (se puede guardar igual)')+(u!==i.value.trim()?'. Se guardará: <b>'+esc(u)+'</b>':'')+'</span>';
}
function openReviewSettings(){
  openSheet(`<div class="stitle">${ico('star')} Reseñas de Google</div>
    <div class="ssub">Ajustes · para el WhatsApp «Gracias + reseña»</div>
    <div class="d-f"><label class="q" for="rvUrl">Enlace de reseñas de Google</label>
      <input id="rvUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://g.page/r/…/review" value="${esc(_rvUrl())}" oninput="_rvSt()"/>
      <span class="d-hint">En tu Perfil de Empresa de Google → Pedir reseñas → copia el enlace corto.</span>
      <div id="rvSt" class="rv-st" aria-live="polite"></div></div>
    <p class="d-hint aj-h">Se guarda en la nube: lo verás en todos tus dispositivos y va en la copia de seguridad.</p>
    <div class="d-acts al-end"><button class="btn-pri" onclick="_rvSave()">${ico('save')} Guardar</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
  _rvSt();
}
function _rvSave(){
  const u=_rvClean(document.getElementById('rvUrl')?.value),had=!!_rvUrl();
  AJ=Object.assign(_ajNorm(AJ),{resenasUrl:u});_rvDropLocal();save();closeSheet();
  if(!u){if(had)_saveToast('Enlace de reseñas quitado','ok');return;}
  if(_rvIsGoogle(u))_saveToast('Enlace de reseñas guardado','ok');
  else _saveToast('Guardado, pero no parece un enlace de reseñas de Google: revísalo antes de enviarlo a un cliente','warn');
}
// #224 Ajustes → «Empresa»: IBAN y Bizum de Deiros para cobrar (company.iban / company.bizum, como el resto de datos de empresa: localStorage
// deiros_company, Firestore data/company y copia v4 → company). Salen en «Forma de pago» del estado de cuenta; vacíos, no se muestran.
function _coPay(){const c=getCompanyData(),o={};['iban','bizum'].forEach(k=>{if(typeof c[k]==='string'&&c[k])o[k]=c[k];});return o;} // para no perderlos al guardar los datos del contrato
function _coIban(s){const t=String(s==null?'':s).replace(/[^A-Za-z0-9]/g,'').toUpperCase();return t.replace(/(.{4})/g,'$1 ').trim();}
function _coIbanSt(){
  const i=document.getElementById('coIban'),e=document.getElementById('coIbanSt');if(!i||!e)return;
  const t=_coIban(i.value).replace(/ /g,'');
  if(!t){e.className='rv-st';e.innerHTML='';return;}
  const ok=(typeof _ibanCheck==='function')?_ibanCheck(t)===true:(/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t)&&(t.slice(0,2)!=='ES'||t.length===24)); // PR 19 (M11): dígito de control (módulo 97), sigue sin bloquear
  e.className='rv-st '+(ok?'ok':'w');e.innerHTML=ico(ok?'check-circle':'alert')+'<span>'+(ok?'IBAN válido':'El IBAN no cuadra (dígito de control o formato): revísalo (se puede guardar igual)')+'</span>';
}
function openCompanySettings(){
  const c=getCompanyData();
  openSheet(`<div class="stitle">${ico('building')} Empresa</div>
    <div class="ssub">Ajustes · datos para cobrar, en el estado de cuenta</div>
    <div class="d-f"><label class="q" for="coIban">IBAN de Deiros</label>
      <input id="coIban" class="d-in m" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ES00 0000 0000 0000 0000 0000" value="${esc(_coIban(c.iban))}" oninput="_coIbanSt()"/>
      <div id="coIbanSt" class="rv-st" aria-live="polite"></div></div>
    <div class="d-f"><label class="q" for="coBizum">Bizum</label>
      <input id="coBizum" class="d-in m" type="tel" inputmode="tel" autocomplete="off" placeholder="600 000 000" value="${esc(c.bizum||'')}"/></div>
    <p class="d-hint aj-h">Se guardan con los datos de empresa (se sincronizan y van en la copia de seguridad). Vacíos, no aparecen en el PDF.</p>
    <div class="d-acts al-end"><button class="btn-pri" onclick="_coSavePay()">${ico('save')} Guardar</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
  _coIbanSt();
}
function _coSavePay(){
  const iban=_coIban(document.getElementById('coIban')?.value),bizum=(document.getElementById('coBizum')?.value||'').trim().replace(/\s+/g,' ');
  const c=Object.assign({},getCompanyData());c.iban=iban;c.bizum=bizum;
  saveCompanyData(c);closeSheet();_saveToast('Datos de cobro guardados','ok');
}
// PR 19 (M4): único sitio que pide el permiso, al pulsar el botón de Ajustes
async function _notifAsk(){
  if(!('Notification' in window))return;
  let p='default';
  try{p=await Notification.requestPermission();}catch(e){}
  closeSheet();
  if(p==='granted')showNotif('DEIROS Fleet','Notificaciones activadas');
  else if(p==='denied')uiAlert('Permiso denegado. Actívalas desde los ajustes del navegador.');
  openNotifSettings(); // vuelve a mostrar el estado actualizado
}
function openNotifSettings(){
  const perm=('Notification' in window)?Notification.permission:'no-soportado';
  const permLabel={granted:(ico('check-circle')+' Activadas'),denied:(ico('ban')+' Bloqueadas (actívalas en ajustes del navegador)'),default:(ico('hourglass')+' Pendiente de permiso')}[perm]||'No soportado';
  const alerts=getAlerts();
  // Notificaciones: estado en fila de dato, un botón principal y las alertas en filas finas con chip (rojo vencido, acento próximo)
  openSheet(`<div class="stitle">${ico('bell')} Notificaciones</div>
    <div class="ssub">Avisos de ITV, seguro y mantenimiento de la flota</div>
    <div class="d-kv aj-st"><span>Estado</span><b>${permLabel}</b></div>
    ${perm==='denied'?'<p class="d-hint aj-h">Ve a Ajustes → Privacidad → Notificaciones y permite DEIROS Fleet.</p>':''}
    ${perm==='default'?`<button class="btn-pri aj-on" onclick="_notifAsk()">Activar notificaciones</button>`:''}
    <div class="al-h"><h3>Alertas activas</h3><span class="q">${String(alerts.length).padStart(2,'0')}</span></div>
    ${alerts.length?'<div class="d-list">'+_alGrupos(alerts.slice(0,8)).map(g=>`<div class="al-g" data-vid="${esc(g.vid)}"><button type="button" class="as-btn al-gh" onclick="closeSheet();openV('${escJs(g.vid)}')">${ico('car')} ${esc(g.vname)}<span class="q">${g.items.length}</span></button>`+g.items.map(a=>`<div class="aj-r al-gi">
        <span class="aj-i">${a.ico?ico(a.ico):''}</span>
        <div class="al-b"><div class="s">${esc(a.label)}</div></div>
        <span class="chip ${a.expired?'chip-err':'chip-warn'}">${esc(_alChip(a))}</span>
      </div>`).join('')+'</div>').join('')+'</div>':('<div class="d-empty aj-e">'+ico('sparkle')+'<h3>Todo en orden</h3><p>Sin alertas próximas</p></div>')}
    <div class="d-acts al-end">
    ${perm==='granted'?`<button onclick="localStorage.removeItem('wg_lastNotifCheck');checkAlertNotifs();closeSheet();uiAlert('Notificación enviada (si hay alertas activas)');" class="btn-sec">${ico('repeat')} Forzar comprobación ahora</button>`:''}
    <button class="btn-txt" onclick="closeSheet()">Cerrar</button></div>`);
}


// ── Mantenimiento: rehace el prorrateo mensual de todos los alquileres ─────────────
// A2 (auditoría 13/12/2026): el mismo cálculo que el icono «Sincronizar finanzas» de cada alquiler (_syncBookingToVFinances): el importe base se reparte
// hasta el fin original y cada ampliación en su tramo, así no se pierde ni se duplica ningún ingreso. Los cancelados no se tocan (su prorrateo no cuenta y
// la penalización está en el alquiler). También quita las copias del antiguo «Sincronizar ampliaciones» de cada alquiler que rehace.
function recalcAllBookings(){
  let count=0;
  V.forEach(v=>{
    (v.bookings||[]).forEach(b=>{
      if(!b||b.cancelled||!safeDate(b.startDate)||!safeDate(b.endDate))return;
      _syncBookingToVFinances(v,b);
      count++;
    });
  });
  save();
  uiAlert('Recalculados '+count+' alquileres con prorrateo mensual correcto (con sus ampliaciones; los cancelados no se tocan).');
  render();
}


// ═══════════════════════════════════════════════════════════ THEME
// Un solo tema (paleta de deiros.net, 22/12/2026): ya no hay modo claro. Una preferencia antigua «light» (wg_theme) se ignora sin tocarla.
function initTheme(){document.documentElement.classList.remove('light');}
initTheme();

// ═══════════════════════════════════════════════════════════ AUTH
function _loginErr(el,msg,ok){el.style.color=ok?'var(--text2)':'var(--red)';el.textContent=msg;}
function doLogin(){
  const email=document.getElementById('loginEmail').value.trim();
  const pass=document.getElementById('loginPass').value;
  const errEl=document.getElementById('loginError');
  _loginErr(errEl,'');
  if(!email||!pass){errEl.textContent='Introduce email y contraseña';return;}
  auth.signInWithEmailAndPassword(email,pass)
    .catch(e=>{
      const msgs={
        'auth/user-not-found':'Email no encontrado',
        'auth/wrong-password':'Contraseña incorrecta',
        'auth/invalid-email':'Email no válido',
        'auth/invalid-credential':'Email o contraseña incorrectos',
        'auth/too-many-requests':'Demasiados intentos. Espera unos minutos.'
      };
      _loginErr(errEl,msgs[e.code]||('Error: '+e.message));
    });
}
var _resetBusy=false;
function doResetPassword(){
  if(_resetBusy)return;
  const email=document.getElementById('loginEmail').value.trim();
  const errEl=document.getElementById('loginError');
  const btn=document.getElementById('loginResetBtn');
  _loginErr(errEl,'');
  if(!email){_loginErr(errEl,'Introduce tu email para recuperar la contraseña');return;}
  const okMsg='Si esa cuenta existe, te hemos enviado un correo para restablecer la contraseña.';
  _resetBusy=true;
  if(btn)btn.disabled=true;
  auth.sendPasswordResetEmail(email)
    .then(function(){_loginErr(errEl,okMsg,true);})
    .catch(function(e){
      if(e&&e.code==='auth/invalid-email'){_loginErr(errEl,'Email no válido');return;}
      if(e&&e.code==='auth/too-many-requests'){_loginErr(errEl,'Demasiados intentos. Espera unos minutos.');return;}
      if(e&&(e.code==='auth/user-not-found'||e.code==='auth/missing-email')){_loginErr(errEl,okMsg,true);return;}
      _loginErr(errEl,'No se ha podido enviar el correo. Inténtalo de nuevo.');
    })
    .finally(function(){_resetBusy=false;if(btn)btn.disabled=false;});
}
// Allow Enter key in login
document.addEventListener('DOMContentLoaded',()=>{
  ['loginEmail','loginPass'].forEach(id=>{
    const el=document.getElementById(id);
    if(el)el.addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
  });
});

// A12: drop=true borra de este móvil las copias de cambios sin subir (con datos de clientes) al cerrar sesión (ver onAuthStateChanged).
let _pendDrop=false;
function _doSignOut(drop){_pendDrop=!!drop;closeSheet();if(_coSigningOut)return;Promise.resolve(_coThenSignOut()).catch(()=>{_pendDrop=false;});}
function _logoutPending(){return _dirty||_saveInFlight||!!_pendRead();}
function _logoutNoUpload(){
  openSheet(`<div class="stitle">Cerrar sin subir</div>
    <div style="font-size:13px;color:var(--text2);line-height:1.6;margin-bottom:20px">Los cambios que no se han subido quedan guardados en este móvil para no perderlos. Esa copia lleva datos de tus clientes (nombres, DNI, teléfonos…).<br><br><b>Guardar copia y cerrar:</b> al volver a entrar con esta cuenta podrás recuperarlos o descargarlos.<br><b>Borrar copia y cerrar:</b> se borran de este móvil y esos cambios se pierden para siempre. Lo que ya está en la nube no cambia.</div>
    <button id="loKeep" class="btn-pri" onclick="_doSignOut()" style="margin-bottom:10px">Guardar copia y cerrar</button>
    <button id="loDrop" class="btn-dang" onclick="_logoutDrop()" style="margin-bottom:10px">Borrar copia y cerrar</button>
    <button class="btn-sec" onclick="doLogout()" style="width:100%">Volver</button>`);
}
async function _logoutDrop(){
  if(!await uiConfirm('¿Borrar de este móvil los cambios sin subir? Se perderán para siempre y no se podrán recuperar.'))return;
  _doSignOut(true);
  try{if(_uid)[_pendKey(_uid),_pendAnt(_uid)].forEach(k=>localStorage.removeItem(k));}catch(e){}
}
async function _logoutUpload(){
  const b=document.getElementById('loUp'),m=document.getElementById('loMsg');
  if(!b||b.disabled)return;
  b.disabled=true;b.textContent='Subiendo…';if(m)m.textContent='';
  const idle=async()=>{for(let i=0;i<150&&_saveInFlight;i++)await new Promise(r=>setTimeout(r,100));};
  clearTimeout(_saveTimer);_saveTimer=null;
  await idle();
  if(_dirty&&!_saveBlocked)await _saveToCloud({retry:true});
  await idle();
  if(!_dirty&&!_saveBlocked&&!_saveFailed){_doSignOut();return;}
  b.disabled=false;b.textContent='Subir y cerrar sesión';
  const why=_saveBlocked||_saveWhy==='conflict'?'Hay cambios hechos desde otro dispositivo: recarga la app o descarga una copia antes de cerrar sesión.'
    :_saveWhy==='size'?'Los datos superan el límite de 1 MB: exporta una copia antes de cerrar sesión.'
    :_saveWhy==='perm'?'Tu sesión no tiene permiso para guardar. Cierra sin subir y vuelve a entrar.'
    :_saveWhy==='timeout'?'La nube no responde. Vuelve a intentarlo cuando haya mejor conexión.'
    :'No se ha podido subir. Comprueba la conexión y vuelve a intentarlo.';
  if(m)m.textContent=why;
}
// ── PR 19 (M3): «Borrar datos de este dispositivo» al cerrar sesión (ordenador compartido).
// Borra las fotos antiguas wg_photo_* de localStorage y la base IndexedDB «deiros-fotos» (actas y galería), solo si no queda
// nada pendiente de subir en su cola. Si hay pendientes, avisa y no borra nada (ni cierra sesión).
function _logoutWipeAsk(){
  openSheet(`<div class="stitle">Borrar datos de este dispositivo</div>
    <div style="font-size:13px;color:var(--text2);line-height:1.6;margin-bottom:20px">Se cerrará la sesión y se borrarán de este navegador las fotos guardadas en el dispositivo (fotos antiguas de los coches, fotos de entrega y devolución y galería). Lo que está en la nube no cambia.<br><br>Si hay fotos pendientes de subir, no se borra nada para no perderlas.</div>
    <div id="loWipeMsg" role="alert" style="font-size:13px;color:var(--danger-text);line-height:1.5;margin-bottom:10px"></div>
    <button id="loWipeOk" class="btn-dang" onclick="_logoutWipeDo()" style="width:100%;margin-bottom:10px">Borrar datos y cerrar sesión</button>
    <button class="btn-sec" onclick="doLogout()" style="width:100%">Volver</button>`);
}
// Cuántos elementos hay en la cola de subida de «deiros-fotos» (de cualquier cuenta de este navegador). Si no se puede leer, se considera que hay pendientes.
async function _devPhotoQueue(){
  if(!window.indexedDB)return 0;
  const existe=await new Promise(ok=>{
    if(!indexedDB.databases){ok(true);return;}
    indexedDB.databases().then(L=>ok((L||[]).some(d=>d&&d.name==='deiros-fotos'))).catch(()=>ok(true));
  });
  if(!existe)return 0;
  let abierta=null;
  try{abierta=(typeof _fx!=='undefined'&&_fx&&_fx.db)||null;}catch(e){}
  const db0=abierta||await new Promise((ok,ko)=>{const r=indexedDB.open('deiros-fotos');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error);r.onblocked=()=>ko(new Error('bloqueada'));});
  try{
    if(!db0.objectStoreNames.contains('q'))return 0;
    return await new Promise((ok,ko)=>{const t=db0.transaction('q','readonly'),r=t.objectStore('q').count();r.onsuccess=()=>ok(r.result||0);r.onerror=()=>ko(r.error);});
  }finally{if(!abierta)try{db0.close();}catch(e){}}
}
async function _devClearPhotos(){
  const keys=[];
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('wg_photo_'))keys.push(k);}}catch(e){}
  keys.forEach(k=>{try{localStorage.removeItem(k);}catch(e){}});
  try{(V||[]).forEach(v=>{if(v&&v.photo)delete v.photo;});}catch(e){}
  try{if(typeof _fx!=='undefined'&&_fx&&_fx.db){_fx.db.close();_fx.db=null;}}catch(e){}
  if(window.indexedDB)await new Promise(ok=>{const r=indexedDB.deleteDatabase('deiros-fotos');r.onsuccess=()=>ok(true);r.onerror=()=>ok(false);r.onblocked=()=>ok(false);});
  return keys.length;
}
async function _logoutWipeDo(){
  const b=document.getElementById('loWipeOk'),m=document.getElementById('loWipeMsg');
  if(b&&b.disabled)return;
  if(b)b.disabled=true;
  let pend=0;
  try{pend=await _devPhotoQueue();}catch(e){pend=-1;}
  if(pend!==0){
    if(b)b.disabled=false;
    const txt=pend>0
      ?'Hay '+pend+(pend===1?' foto o cambio de fotos pendiente':' fotos o cambios de fotos pendientes')+' de subir a la nube. No se ha borrado nada para no perderlos: espera a que se suban (con conexión) y vuelve a intentarlo.'
      :'No se ha podido comprobar si hay fotos pendientes de subir. No se ha borrado nada.';
    if(m)m.textContent=txt;
    // el aviso queda en la hoja, sin tapar los botones
    return false;
  }
  await _devClearPhotos();
  try{sessionStorage.setItem('deiros_devCleared','1');}catch(e){}
  _doSignOut();
  return true;
}
function doLogout(){
  if(_logoutPending()){
    openSheet(`<div class="stitle">Cerrar sesión</div>
    <div style="font-size:13px;color:var(--text2);line-height:1.6;margin-bottom:20px">Hay cambios que todavía no se han subido a la nube. Si cierras sesión ahora, no se subirán.</div>
    <div id="loMsg" role="alert" style="font-size:13px;color:var(--danger-text);line-height:1.5;margin-bottom:10px"></div>
    <button id="loUp" class="btn-pri" onclick="_logoutUpload()" style="margin-bottom:10px">Subir y cerrar sesión</button>
    <button class="btn-dang" onclick="_logoutNoUpload()" style="margin-bottom:10px">Cerrar sin subir</button>
    <button id="loWipe" class="btn-sec lo-wipe" onclick="_logoutWipeAsk()" style="width:100%;margin-bottom:10px">Borrar datos de este dispositivo</button>
    <button class="btn-sec" onclick="closeSheet()" style="width:100%">Cancelar</button>`);
    return;
  }
  openSheet(`<div class="stitle">Cerrar sesión</div>
    <div style="font-size:13px;color:var(--text2);line-height:1.6;margin-bottom:20px">¿Seguro que quieres cerrar sesión? Tus datos están guardados en la nube.</div>
    <button class="btn-dang" onclick="_doSignOut()" style="margin-bottom:10px">Cerrar sesión</button>
    <button id="loWipe" class="btn-sec lo-wipe" onclick="_logoutWipeAsk()" style="width:100%;margin-bottom:10px">Borrar datos de este dispositivo</button>
    <button class="btn-sec" onclick="closeSheet()" style="width:100%">Cancelar</button>`);
}

function showLoading(show){
  const el=document.getElementById('loadingScreen');
  if(el)el.style.display=show?'flex':'none';
}
function showLogin(show){
  const el=document.getElementById('loginScreen');
  if(el)el.style.display=show?'flex':'none';
}


function _toggleExtra(id,dur,isFurg){
  var cb=document.getElementById('ex_'+id);
  var chk=document.getElementById('chk_ex_'+id);
  var row=document.getElementById('row_ex_'+id);
  if(!cb)return;
  cb.checked=!cb.checked;
  if(chk){
    chk.innerHTML=cb.checked?ico('check'):'&nbsp;';
    chk.style.background=cb.checked?'var(--amber)':'var(--bg3)';
    chk.style.borderColor=cb.checked?'var(--amber)':'var(--border2)';
    chk.style.color=cb.checked?'var(--on-amber)':'inherit';
  }
  if(row)row.style.background=cb.checked?'var(--acc-s)':'';
  _calcExtrasTotal(dur,isFurg||false);
}

function _ctKmUpdate(){
  var base=_parseKm(document.getElementById('ctKmInc')?.value)||0;
  var bonus=0,isIlim=false;
  if(document.getElementById('kmPackBox')&&window._kmUI){bonus=_kmUIBonus();isIlim=bonus===Infinity;} // PR 21
  else{
  isIlim=document.getElementById('ex_exKmIlimitados')?.checked;
  if(document.getElementById('ex_exBolsa1000')?.checked)bonus+=1000;
  if(document.getElementById('ex_exBolsa500')?.checked)bonus+=500;
  if(document.getElementById('ex_exBolsa200')?.checked)bonus+=200;
  if(document.getElementById('ex_exKmPrepago')?.checked)bonus+=_parseKm(document.getElementById('exKmPrepagoN')?.value)||0;
  }
  var total=isIlim?'Ilimitados':(base+bonus)+' km';
  var badge=document.getElementById('ctKmTotalBadge');
  if(badge)badge.textContent=total;
  var baseRef=document.getElementById('ctKmBaseRef');
  if(baseRef)baseRef.textContent=base;
}

function _kmToggleStyled(id,dur){
  ['exBolsa200','exBolsa500','exBolsa1000','exKmIlimitados'].forEach(function(x){
    if(x!==id){
      var cb2=document.getElementById('ex_'+x);
      var chk2=document.getElementById('chk_ex_'+x);
      var row2=document.getElementById('row_ex_'+x);
      if(cb2)cb2.checked=false;
      if(chk2){chk2.innerHTML='&nbsp;';chk2.style.background='var(--bg3)';chk2.style.borderColor='var(--border2)';}
      if(row2)row2.style.background='';
    }
  });
  _toggleExtra(id,dur,false);
  _ctKmUpdate();
}

document.addEventListener('click',function(e){
  // Booking finance add buttons
  var bfbtn=e.target.closest('._bfbtn');
  if(bfbtn){
    var bfid=bfbtn.getAttribute('data-bfid');
    var bftype=bfbtn.getAttribute('data-bftype');
    if(bfid&&bftype)openBookingFinance(bfid,bftype);
    return;
  }
  // Booking finance edit buttons
  var bfedit=e.target.closest('._bfedit');
  if(bfedit){
    var bid=bfedit.getAttribute('data-bfid');
    var fid=bfedit.getAttribute('data-fid');
    if(bid&&fid)editBookingFinance(bid,fid);
    return;
  }
  // Booking finance delete buttons
  var bfdel=e.target.closest('._bfdel');
  if(bfdel){
    var bid2=bfdel.getAttribute('data-bfid');
    var fid2=bfdel.getAttribute('data-fid');
    if(bid2&&fid2)delBookingFinance(bid2,fid2);
    return;
  }
  // Extra rows
  var exrow=e.target.closest('._exrow');
  if(exrow){
    var id=exrow.getAttribute('data-exid');
    var dur=parseFloat(exrow.getAttribute('data-dur'))||1;
    var isFurg=exrow.getAttribute('data-furg')==='1';
    if(!id)return;
    if(exrow.classList.contains('_kmrow'))_kmToggleStyled(id,dur);
    else _toggleExtra(id,dur,isFurg);
  }
});


// ═══════════════════════════════════════════════════════════ BOOT
auth.onAuthStateChanged(async user=>{
  if(user){
    if(_uid&&_uid!==user.uid)_saveReset(); // cambio directo de cuenta: nada de la sesión anterior sigue en marcha
    _mainListenStop(); // PR 18: la escucha anterior se cierra antes de cargar (y antes de abrir otra)
    _uid=user.uid;
    showLogin(false);
    showLoading(true);
    const _loadResult=await _loadFromCloud();
    if(_loadResult==='error')return;
    _coRetry=0;_coDeclined=false;_coSigningOut=false;_coWriting=0;_coAdoptPend(); // #177: pendiente de esta cuenta, antes de migrar reseñas
    _pendMigrate(_uid);
    const _pendMine=_pendPrepare(); // copias locales sin subir de esta cuenta (F1)
    _rvMigrate(); // #139
    _coSync(); // #177: datos de empresa en la nube, en segundo plano
    if((await _qtAutoRejectBoot())==='error')return; // presupuestos pendientes con el inicio ya pasado → «Rechazado»
    V.forEach(v=>{v.color=v.vtype==='managed'?COLOR_MAN:COLOR_OWN;});
    showLoading(false);
    // Escritorio/móvil: monta #mainPage según el ancho actual y lo rehace al cruzar 768 px
    _syncDeskLayout({render:false});
    // Seed two history entries: bottom safety net + current
    history.replaceState(null,'');
    history.pushState(null,'');
    history.pushState(null,'');
    applyRecurringExpenses();
    nav('dashboard');
    initNotifications();
    setTimeout(checkBackupReminder,4000);
    setTimeout(_fxBoot,2500);
    if(_pendMine)_pendSheet(_pendMine);
    _mainListenStart(); // PR 18: aviso temprano de cambios desde otro dispositivo
  }else{
    _mainListenStop(); // PR 18: al cerrar sesión no queda ninguna escucha activa
    if(_dirty)_pendWrite(); // cambios sin subir: copia local antes de vaciar V, BF…
    clearTimeout(_saveTimer);
    _saveTimer=null;
    _saveReset();
    _dirty=false;_dirtySeq=0;_saveFailed=false;_unsToast=false;_retryN=0;
    _loadedOK=false;
    _loadedRev=0;
    _holdCloudWrite=false;
    _normFixes=0;
    _saveBlocked=false;
    _saveQueued=null;
    const _left=_uid;
    if(_pendDrop){if(_left)try{[_pendKey(_left),_pendAnt(_left)].forEach(k=>localStorage.removeItem(k));}catch(e){}_pendDrop=false;} // A12: «Borrar copia y cerrar»
    _coParkLegacy(); // lo heredado de main no se borra al cerrar sesión
    if(_left){
      const _L=_coRaw(),_keep=_coDirty||_coUnread||_coPendGet(_left);
      if(_keep&&(_coHas(_L)||_coPendGet(_left))){
        if(_coHas(_L)&&_L._coUid)_coPendWrite(_left,_L);
        _saveToast('Hay datos de empresa sin subir');
        try{localStorage.removeItem('deiros_company');}catch(e){}
      }else if(!_keep){
        try{if(!_coRaw()._coUid||_coRaw()._coUid===_left)localStorage.removeItem('deiros_company');}catch(e){}
      }
    }
    // Arranque sin sesión (F1, F2): no se borra lo pendiente ni deiros_company_legacy.
    _uid=null;
    _coDirty=false;_coWarned=false;_coRetry=0;_coUnread=false;_coAdopted=false;_coDeclined=false;_coSigningOut=false;_coWriting=0;_coInFlight=null;
    V=[];BF=[];OW=[];CL=[];RR=[];QT=[];
    _cloudCounts={vehicles:0,movements:0};
    _invalidateRsCache();
    showLoading(false);
    showLogin(true);
    try{if(sessionStorage.getItem('deiros_devCleared')){sessionStorage.removeItem('deiros_devCleared');_saveToast('Sesión cerrada y datos de este dispositivo borrados.','ok');}}catch(e){} // PR 19 (M3)
  }
});

// ── PR 21 · Ajustes → «Paquetes de km»: tramos y precios, exceso, paquetes rápidos, ilimitados y días mínimos ──
function openKmPackSettings(){
  const c=_kmCfg(),n=x=>String(x).replace('.',',');
  const rows=c.tiers.map((t,i)=>'<div class="d-2 kms-t"><div class="d-f"><label class="q" for="kmsTo'+i+'">Hasta (km)'+(i?'':' · desde 1')+'</label><input id="kmsTo'+i+'" type="text" inputmode="numeric" value="'+t.to+'"/></div>'
    +'<div class="d-f"><label class="q" for="kmsPr'+i+'">€/km (IVA incl.)</label><input id="kmsPr'+i+'" type="text" inputmode="decimal" value="'+n(t.price)+'"/></div></div>').join('');
  openSheet('<div class="stitle">'+ico('odometer')+' Paquetes de km</div><div class="ssub">Ajustes · precios con IVA incluido</div>'
    +'<div class="al-h"><h3>Tramos de km contratados por adelantado</h3></div>'
    +'<p class="d-hint dc-mb">Todo el paquete se cobra al precio del tramo en el que cae el total. El último «hasta» es el máximo que se puede contratar; por encima se ofrecen km ilimitados.</p>'
    +'<div id="kmsTiers" data-n="'+c.tiers.length+'">'+rows+'</div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="kmsExc">Exceso al devolver (€/km)</label><input id="kmsExc" type="text" inputmode="decimal" value="'+n(c.excess)+'"/></div>'
    +'<div class="d-f"><label class="q" for="kmsUnl">Km ilimitados (€ por alquiler)</label><input id="kmsUnl" type="text" inputmode="decimal" value="'+n(c.unl)+'"/></div></div>'
    +'<div class="d-f"><label class="q" for="kmsMin">Días mínimos para km ilimitados</label><input id="kmsMin" type="text" inputmode="numeric" value="'+c.minDays+'"/></div>'
    +'<div class="d-f"><label class="q" for="kmsQuick">Paquetes rápidos (km, separados por comas)</label><input id="kmsQuick" type="text" inputmode="text" autocomplete="off" value="'+c.quick.join(', ')+'"/></div>'
    +'<p class="d-hint aj-h" id="kmsErr" role="alert"></p>'
    +'<p class="d-hint aj-h">Se guarda en la nube: lo verás en todos tus dispositivos y va en la copia de seguridad. Los alquileres ya guardados conservan sus importes.</p>'
    +'<div class="d-acts al-end"><button type="button" class="btn-pri" onclick="_kmCfgSave()">'+ico('save')+' Guardar</button>'
    +'<button type="button" class="btn-sec" onclick="_kmCfgReset()">Restaurar valores por defecto</button>'
    +'<button type="button" class="btn-txt" onclick="closeSheet()">Cancelar</button></div>');
}
function _kmCfgRead(){
  const g=id=>String(document.getElementById(id)?.value||'').trim();
  const dec=s=>{s=s.replace(/\s|€/g,'');if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');return s===''?NaN:Number(s);};
  const nT=Number(document.getElementById('kmsTiers')?.dataset.n)||0,tiers=[];
  for(let i=0;i<nT;i++){const to=dec(g('kmsTo'+i)),pr=dec(g('kmsPr'+i));if(!Number.isInteger(to))return {err:'El «hasta» del tramo '+(i+1)+' tiene que ser un número entero de km.'};tiers.push({to,price:pr});}
  for(let i=1;i<tiers.length;i++)if(!(tiers[i].to>tiers[i-1].to))return {err:'Cada tramo tiene que terminar en más km que el anterior.'};
  const quick=g('kmsQuick').split(/[,;\s]+/).filter(Boolean).map(x=>Number(x.replace(/\./g,'')));
  const c={tiers,excess:dec(g('kmsExc')),unl:dec(g('kmsUnl')),minDays:dec(g('kmsMin')),quick};
  if(!tiers.every(t=>isFinite(t.price)&&t.price>=0))return {err:'Revisa los precios de los tramos.'};
  if(!quick.length||!quick.every(k=>Number.isInteger(k)&&k>=1))return {err:'Escribe los paquetes rápidos en km, separados por comas (p. ej. 100, 200, 500).'};
  if(tiers.length&&quick.some(k=>k>tiers[tiers.length-1].to))return {err:'Un paquete rápido pasa del último tramo ('+tiers[tiers.length-1].to+' km).'};
  if(!_kmCfgNorm(c))return {err:'Revisa los valores: precios entre 0 y 100 €/km, días mínimos entre 1 y 365.'};
  return {cfg:_kmCfgNorm(c)};
}
function _kmCfgSave(){
  const r=_kmCfgRead();
  if(r.err){const e=document.getElementById('kmsErr');if(e)e.textContent=r.err;_saveToast(r.err,'warn');return;}
  AJ=_ajNorm(AJ);
  if(_kmCfgIsDef(r.cfg))delete AJ.kmPacks;else AJ.kmPacks=r.cfg;
  save();closeSheet();_saveToast('Paquetes de km guardados','ok');
}
function _kmCfgReset(){AJ=_ajNorm(AJ);delete AJ.kmPacks;save();closeSheet();_saveToast('Paquetes de km: valores por defecto restaurados','ok');}

// PR 20b (M8): los div/tr con role="button" y tabindex="0" (los que no pueden ser <button> porque contienen otros botones o son filas de tabla)
// se activan con Enter o Espacio igual que con un clic. Los <button> nativos ya lo hacen solos; si el elemento trae su propio onkeydown, se respeta.
document.addEventListener('keydown',function(e){
  if(e.key!=='Enter'&&e.key!==' '&&e.key!=='Spacebar')return;
  const el=e.target;
  if(!el||el.nodeType!==1||el.tagName==='BUTTON'||el.tagName==='A'||el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.tagName==='SELECT')return;
  if(el.getAttribute('role')!=='button'||!el.hasAttribute('tabindex')||el.hasAttribute('onkeydown')||el.getAttribute('aria-disabled')==='true')return;
  if(e.repeat){e.preventDefault();return;}
  e.preventDefault();
  el.click();
});
