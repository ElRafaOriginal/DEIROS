// DEIROS Fleet · Fotos (PR 4 de la división de index.html).
// Solo movido desde index.html, en el mismo orden, sin cambiar nada: fotos de entrega y devolución (actas), galería del coche y matrículas tapadas. Se carga justo después de js/pdf_excel.js.
// ═══════════════════════════════════════════════════════════ FOTOS DE ENTREGA Y DEVOLUCIÓN (#105)
// Autorizado por Rafael (20/11/2026, #105). Nada de esto va en data/main ni en la copia v4:
//   users/{uid}/actas/{idAlquiler}__entrega|__devolucion  → acta: km, combustible, notas y miniaturas (240 px)
//   users/{uid}/actas/{idActa}/fotos/{idFoto}             → una foto comprimida (1280 px, JPEG) por documento
// Cola sin conexión en IndexedDB («deiros-fotos»): cada foto se guarda primero en el móvil y se sube sola al volver la red.
// Del alquiler solo se escriben campos que ya existen (delivered, deliveredAt, kmStart, deliveredFuelLevel, deliveryPlace y returnPlace).
// Limpieza: 6 meses después de devolver el coche y cerrar la fianza, con aviso antes y «Conservar». El acta se queda.
const FX_T=[['frontal','Frontal','Frontal'],['lat_der','Lat. dcho.','Lateral derecho'],['trasera','Trasera','Trasera'],['lat_izq','Lat. izdo.','Lateral izquierdo'],['interior','Interior','Interior'],['km','Km','Kilómetros'],['combustible','Combustible','Combustible']];
// Actas de antes de las 7 fotos: su foto «cuadro» (06) no se migra. Un acta que la tiene se sigue viendo con sus 6 huecos de siempre (01–05 + 06 Cuadro).
const FX_OLD=['cuadro','Cuadro','Cuadro'];
const FX_ICO={frontal:'vx-fr',lat_der:'vx-ld',trasera:'vx-tr',lat_izq:'vx-li',interior:'vx-id',km:'odometer',combustible:'fuel',cuadro:'odometer'}; // iconos de los huecos vacíos (#123)
function _fxSlots(F){return (F||[]).some(f=>f&&f.tipo===FX_OLD[0])?FX_T.slice(0,5).concat([FX_OLD]):FX_T;} // huecos de un acta (por sus fotos)
function _fxTipo(tipo){return FX_T.find(t=>t[0]===tipo)||(tipo===FX_OLD[0]?FX_OLD:null);} // [clave, corta, larga] de un hueco, también el antiguo
function _fxPos(tipo){const i=FX_T.findIndex(t=>t[0]===tipo);return i>=0?i+1:tipo===FX_OLD[0]?6:0;}
const FX_DMAX=6,FX_KEEP_DAYS=183,FX_FREE_BYTES=1073741824,FX_OVH=6144; // FX_OVH: estimación de bytes de índices y metadatos por documento de foto
// Lista local de actas ya limpias (sin fotos o ya borradas): la tarea diaria no las vuelve a pedir
function _fxCleanGet(){try{const a=JSON.parse(localStorage.getItem('deiros_fx_clean')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}
function _fxCleanSet(s){try{localStorage.setItem('deiros_fx_clean',JSON.stringify([...s].slice(-3000)));}catch(e){}}
function _fxCleanDel(aid){const s=_fxCleanGet();if(s.delete(aid))_fxCleanSet(s);}
const FX_NOTAS=['Arañazo','Golpe','Roce','Llanta','Cristal','Tapicería','Suciedad'];
const FX_FUEL=['Reserva','1/4','1/2','3/4','Lleno (100%)'];
let _fx={db:null,uid:null,A:{},unk:new Set(),pend:new Set(),qn:0,sig:'',busy:false,timer:null,kt:null,stop:false,toastP:false,toastF:false,bid:null,fase:null,tipo:null,rep:null,skip:[],old:[],vl:[],vi:0,ve:false,cl:[],cb:null,cm:'cmp'};
// ── IndexedDB: q (cola de subida), img (fotos grandes de este móvil), acta (última versión conocida de cada acta)
function _fxIdb(){
  if(_fx.db)return Promise.resolve(_fx.db);
  return new Promise(function(ok,ko){
    if(!window.indexedDB){ko(new Error('Este navegador no permite guardar fotos en el móvil'));return;}
    const r=indexedDB.open('deiros-fotos',1);
    r.onupgradeneeded=function(){const d=r.result;if(!d.objectStoreNames.contains('q'))d.createObjectStore('q',{keyPath:'k'});if(!d.objectStoreNames.contains('img'))d.createObjectStore('img');if(!d.objectStoreNames.contains('acta'))d.createObjectStore('acta');};
    r.onsuccess=function(){_fx.db=r.result;ok(_fx.db);};
    r.onerror=function(){ko(r.error);};
  });
}
function _fxTx(st,mode,fn){return _fxIdb().then(d=>new Promise(function(ok,ko){const t=d.transaction(st,mode);const r=fn(t.objectStore(st));let res;if(r)r.onsuccess=function(){res=r.result;};t.oncomplete=function(){ok(res);};t.onerror=function(){ko(t.error);};t.onabort=function(){ko(t.error);};}));}
function _fxGet(st,k){return _fxTx(st,'readonly',s=>s.get(k));}
function _fxPut(st,v,k){return _fxTx(st,'readwrite',s=>k===undefined?s.put(v):s.put(v,k));}
function _fxDel(st,k){return _fxTx(st,'readwrite',s=>s.delete(k));}
function _fxAll(st){return _fxTx(st,'readonly',s=>s.getAll());}
function _fxT(p,ms){return Promise.race([p,new Promise((_,ko)=>setTimeout(()=>ko(Object.assign(new Error('Sin respuesta de la nube'),{code:'timeout'})),ms))]);}
// ── Referencias de Firestore (mismo SDK compat y misma db que data/main)
function _fxAid(bid,fase){return String(bid).replace(/\//g,'_')+'__'+fase;}
function _fxRef(aid,fid){const g=_gxIs(aid),a=db.collection('users').doc(_uid).collection(g?'vehiculos':'actas').doc(g?String(aid).slice(4):aid);return fid?a.collection('fotos').doc(fid):a;}
function _fxVB(bid){let r=null;(V||[]).forEach(v=>(v.bookings||[]).forEach(b=>{if(b.id===bid)r={v:v,b:b};}));return r;}
function _fxNew(bid,fase){const vb=_fxVB(bid);return {v:1,bid:bid,vid:vb?vb.v.id:'',fase:fase,at:'',km:null,combustible:'',lugar:'',nota:'',keep:false,kb:0,fotos:[]};}
function _fxSrc(s){return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(s||''))?s:'';}
function _fxHM(iso){const d=new Date(iso||'');return isNaN(d)?'':String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function _fxFu(s){return ({'Lleno (100%)':'Lleno','3/4':'¾','1/2':'½','1/4':'¼'})[s]||s||'';}
function _fxCount(bid,fase){return (fase?[fase]:['entrega','devolucion']).reduce((n,f)=>{const a=_fx.A[_fxAid(bid,f)];return n+(a&&!a.borradas?(a.fotos||[]).length:0);},0);}
// ── Cola
async function _fxQ(key,item){await _fxPut('q',Object.assign({k:_uid+'|'+key,uid:_uid,ts:Date.now()+Math.random()},item));}
async function _fxQDrop(aid){const L=await _fxAll('q');for(const i of L)if(i.uid===_uid&&i.id===aid)await _fxDel('q',i.k);}
function _fxDone(k,ts){return _fxTx('q','readwrite',s=>{const r=s.get(k);r.onsuccess=function(){if(r.result&&r.result.ts===ts)s.delete(k);};return null;});}
async function _fxPendRefresh(){
  try{const L=(await _fxAll('q')).filter(i=>i.uid===_uid);_fx.qn=L.length;_fx.pend=new Set(L.filter(i=>i.t==='f').map(i=>i.fid));}catch(e){}
  _fxStat();const sig=[..._fx.pend].sort().join(',');if(sig!==_fx.sig){_fx.sig=sig;_fxRepaint();}
}
function _fxStat(){
  let el=document.getElementById('fxStat');const n=_fx.pend.size;
  if(!n){if(el)el.remove();return;}
  if(!el){el=document.createElement('div');el.id='fxStat';el.className='d-stat fx-stat';el.setAttribute('role','status');document.body.appendChild(el);}
  el.style.display='flex';el.textContent=n+(n===1?' foto sin subir':' fotos sin subir');
}
function _fxSched(){clearTimeout(_fx.timer);if(_fx.qn>0&&!_fx.stop)_fx.timer=setTimeout(_fxFlush,20000);}
function _fxKick(user){if(user)_fx.stop=false;clearTimeout(_fx.kt);_fx.kt=setTimeout(_fxFlush,300);}
// Permisos (reglas de Firebase) o espacio lleno: se para la subida y se dice claro. Lo demás (sin red, lento) se reintenta.
function _fxErr(e){
  const c=String(e&&e.code||'');
  if(c==='permission-denied'||c==='unauthenticated'){_fx.stop=true;if(!_fx.toastP){_fx.toastP=true;_saveToast('Firebase no deja guardar las fotos ni las actas: revisa las reglas (issue #105). Las fotos siguen guardadas en este móvil.');}return true;}
  if(c==='resource-exhausted'){_fx.stop=true;if(!_fx.toastF){_fx.toastF=true;_saveToast('No queda espacio gratuito en la nube para fotos. Siguen en este móvil: borra fotos antiguas.');}return true;}
  return false;
}
// ── PR 18 (I5): mezcla foto a foto con lo que hay en la nube al subir el índice de un acta o de una galería.
// Antes solo se mezclaba si el índice se creó sin red (it.m): dos dispositivos conectados que añadían fotos distintas se pisaban.
// En la cola (solo en este móvil, nada cambia en Firebase) se apunta la «base» b: ids de las fotos del índice antes del primer
// cambio sin subir, y z: ids quitados a propósito en este móvil. Así se distingue una foto nueva de otro dispositivo (se conserva)
// de una foto que este móvil borró o que el otro dispositivo borró (no se resucita).
function _fxIds(doc){return (doc&&Array.isArray(doc.fotos)?doc.fotos:[]).filter(f=>f&&f.id).map(f=>String(f.id));}
async function _fxBase(id,prevDoc,doc){
  let q=null;try{q=await _fxGet('q',_uid+'|a:'+id);}catch(e){}
  const now=new Set(_fxIds(doc)),prev=_fxIds(prevDoc);
  let b,z;
  if(q&&q.t==='a'){ // ya había un índice sin subir: se mantiene su base y se acumulan los borrados
    b=Array.isArray(q.b)?q.b:((Array.isArray(q.z)||q.m)?null:prev); // sin base: desconocida (salvo índice antiguo que conocía la nube: su documento anterior)
    z=(Array.isArray(q.z)?q.z:[]).concat(_fxIds(q.doc).filter(x=>!now.has(x)),prev.filter(x=>!now.has(x)));
  }else{
    b=prevDoc?prev:(_fx.unk.has(id)?null:[]);
    z=prev.filter(x=>!now.has(x));
  }
  z=[...new Set(z)].filter(x=>!now.has(x));
  const o={z:z};if(Array.isArray(b))o.b=b;
  return o;
}
async function _fxPrevDoc(id){try{return await _fxGet('acta',_uid+'|'+id)||null;}catch(e){return null;}}
// Une el índice local (d) con el de la nube (o). Devuelve {doc, del, lo}: del = fotos de la nube sustituidas en su hueco;
// lo = fotos locales (restauradas de una copia) que ceden ante la de la nube.
function _fxMergeCloud(id,o,d,it,xz){
  const gal=_gxIs(id),L=(Array.isArray(d.fotos)?d.fotos:[]).filter(f=>f&&f.id),C=(o&&Array.isArray(o.fotos)?o.fotos:[]).filter(f=>f&&f.id);
  const lid=new Set(L.map(f=>f.id)),cid=new Set(C.map(f=>f.id)),Z=new Set([].concat(it.z||[],xz||[]));
  const known=Array.isArray(it.b),B=new Set(known?it.b:[]),R=new Set(gal?(it.r||[]):[]);
  let kl=L.filter(f=>cid.has(f.id)||!known||!B.has(f.id)); // la nube ya no la tiene: solo se conserva si este móvil la añadió
  let kc=C.filter(f=>!lid.has(f.id)&&!Z.has(f.id)&&!(known&&B.has(f.id))); // este móvil la quitó: no vuelve
  const del=[],lo=[],dropL=new Set(),dropC=new Set();
  const slot=gal?(f=>f.pos):(f=>f.tipo&&f.tipo!=='dano'?f.tipo:null); // galería: posición; actas: tipo (las de daños no chocan)
  kl.forEach(lf=>{const s=slot(lf);if(s==null)return;
    kc.forEach(cf=>{if(slot(cf)!==s||dropL.has(lf)||dropC.has(cf))return;
      const lNew=!known||!B.has(lf.id),cNew=!known||!B.has(cf.id);
      if(R.has(lf.id)||(!lNew&&cNew)||(!known&&it.m&&gal&&!lNew)){dropL.add(lf);if(R.has(lf.id))lo.push(lf);}
      else{dropC.add(cf);del.push(cf);}});});
  kl=kl.filter(f=>!dropL.has(f));kc=kc.filter(f=>!dropC.has(f));
  let doc;
  if(it.m&&o&&!gal)doc=Object.assign({},o,d,{at:d.at||o.at||'',km:d.km||o.km||null,combustible:d.combustible||o.combustible||'',lugar:d.lugar||o.lugar||'',nota:d.nota||o.nota||'',keep:!!(d.keep||o.keep)});
  else doc=Object.assign({},o||{},d);
  doc.fotos=kc.concat(kl);if(gal)doc.fotos.sort((a,b)=>a.pos-b.pos);
  delete doc.subida;doc.kb=doc.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);
  return {doc:doc,del:del,lo:lo};
}
async function _fxFlush(){
  if(_fx.busy||!_uid)return;
  if(navigator.onLine===false){await _fxPendRefresh();_fxSched();return;}
  _fx.busy=true;
  try{
    const ord={f:0,a:1,x:2,X:3};
    const L=(await _fxAll('q')).filter(i=>i.uid===_uid).sort((p,q)=>(ord[p.t]-ord[q.t])||(p.ts-q.ts));
    const st=()=>firebase.firestore.FieldValue.serverTimestamp();
    for(const it of L){
      try{
        if(it.t==='f')await _fxT(_fxRef(it.id,it.fid).set(Object.assign({},it.doc,{subida:st()})),30000);
        else if(it.t==='a'){
          let doc=it.doc,merged=false;
          const c=await _fxT(_fxRef(it.id).get(),20000),o=c.exists?(c.data()||{}):null; // PR 18: se lee siempre lo que hay en la nube
          const gal=_gxIs(it.id),tracked=Array.isArray(it.b)||Array.isArray(it.z);
          if(o&&gal&&it.m&&!tracked){const r=_gxMerge(o,doc,it.r); // índice de una versión anterior sin base: como antes
            for(const f of r.del)await _fxT(_fxRef(it.id,f.id).delete(),20000);
            for(const f of r.lo){await _fxT(_fxRef(it.id,f.id).delete(),20000);_fx.pend.delete(f.id);delete _gx.full[f.id];await _fxDel('img',f.id).catch(()=>{});}
            doc=r.doc;merged=doc!==it.doc;if(r.lo.length)_gxLostToast(it.id,r.lo.length);}
          else if(o&&!gal&&it.m&&!tracked){const ids=new Set((doc.fotos||[]).map(f=>f.id));doc=Object.assign({},o,doc,{at:doc.at||o.at||'',km:doc.km||o.km||null,combustible:doc.combustible||o.combustible||'',lugar:doc.lugar||o.lugar||'',nota:doc.nota||o.nota||'',keep:!!(doc.keep||o.keep),fotos:(Array.isArray(o.fotos)?o.fotos.filter(f=>f&&!ids.has(f.id)):[]).concat(doc.fotos||[])});delete doc.subida;doc.kb=doc.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);merged=true;}
          else if(o){ // PR 18: siempre foto a foto con lo que hay en la nube (también si los dos dispositivos están conectados)
            let xz=[];try{xz=(await _fxAll('q')).filter(x=>x.uid===_uid&&x.id===it.id&&x.t==='x').map(x=>x.fid);}catch(e){}
            const r=_fxMergeCloud(it.id,o,doc,it,xz);
            for(const f of r.del)await _fxT(_fxRef(it.id,f.id).delete(),20000);
            for(const f of r.lo){await _fxT(_fxRef(it.id,f.id).delete(),20000);_fx.pend.delete(f.id);delete _gx.full[f.id];await _fxDel('img',f.id).catch(()=>{});}
            if(r.lo.length)_gxLostToast(it.id,r.lo.length);
            doc=r.doc;merged=JSON.stringify(doc.fotos)!==JSON.stringify(it.doc.fotos||[]);
          }
          await _fxT(_fxRef(it.id).set(Object.assign({},doc,{subida:st()})),20000);
          if(merged||it.m){_fx.unk.delete(it.id);if(_fx.A[it.id]&&doc!==it.doc&&!(await _fxGet('q',it.k).then(r=>r&&r.ts!==it.ts))){_fx.A[it.id]=JSON.parse(JSON.stringify(doc));await _fxPut('acta',JSON.parse(JSON.stringify(doc)),it.k.replace('|a:','|'));try{if(gal)_gxRepaint();else _fxRepaint();}catch(e){}}}
        }
        else if(it.t==='x')await _fxT(_fxRef(it.id,it.fid).delete(),20000);
        else if(it.t==='X'){const s=await _fxT(_fxRef(it.id).collection('fotos').get(),20000);for(const d of s.docs)await _fxT(d.ref.delete(),20000);await _fxT(_fxRef(it.id).delete(),20000);}
        await _fxDone(it.k,it.ts);
      }catch(e){
        if(String(e&&e.code)==='invalid-argument'){console.warn('[fotos] descartado (no válido):',it.k);await _fxDone(it.k,it.ts).catch(()=>{});continue;}
        if(!_fxErr(e))console.warn('[fotos] se reintentará:',e&&(e.code||e.message));break;}
    }
  }catch(e){console.warn('[fotos]',e);}
  finally{_fx.busy=false;await _fxPendRefresh();_fxSched();}
}
// ── Actas: memoria → cambios pendientes en el móvil → nube (sin red, la última copia del móvil)
async function _fxLoad(bid,fase,net){
  const id=_fxAid(bid,fase);
  if(!net&&(id in _fx.A))return _fx.A[id];
  let c=null,pend=false;
  try{c=await _fxGet('acta',_uid+'|'+id)||null;pend=!!(await _fxGet('q',_uid+'|a:'+id));}catch(e){}
  let a=c;
  if(!pend){
    try{const s=await _fxT(_fxRef(id).get(),12000);a=s.exists?(s.data()||null):null;if(a){if(!Array.isArray(a.fotos))a.fotos=[];_fxPut('acta',JSON.parse(JSON.stringify(a)),_uid+'|'+id).catch(()=>{});}}
    catch(e){_fxErr(e);if(!c)throw e;}
  }
  if(a&&!Array.isArray(a.fotos))a.fotos=[];
  _fx.A[id]=a;return a;
}
// Sin red y sin copia en el móvil: el acta nueva se marca para unirse con la de la nube al subir (no la pisa)
async function _fxActa(bid,fase){const id=_fxAid(bid,fase);if(!_fx.A[id]){try{await _fxLoad(bid,fase);}catch(e){_fx.unk.add(id);}}return _fx.A[id]||(_fx.A[id]=_fxNew(bid,fase));}
async function _fxSaveActa(a){
  const id=_fxAid(a.bid,a.fase);let k=0;
  a.fotos.forEach(f=>{if(f.tipo==='dano')f.n=++k;});
  a.kb=a.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);
  _fx.A[id]=a;
  const doc=JSON.parse(JSON.stringify(a));delete doc.subida;
  _fxCleanDel(id);
  const bs=await _fxBase(id,await _fxPrevDoc(id),doc); // PR 18: base y borrados, antes de pisar la copia del móvil
  await _fxPut('acta',doc,_uid+'|'+id);
  await _fxQ('a:'+id,Object.assign({t:'a',id:id,doc:doc,m:_fx.unk.has(id)?1:0},bs));
}
// ── Compresión en el móvil: lado largo 1280 px, JPEG 0,65 (si pasa de ~280 KB, 0,5 y después 1024 px), sello de fecha y hora
async function _fxBitmap(file){
  try{const b=await createImageBitmap(file);return {s:b,w:b.width,h:b.height};}
  catch(e){return await new Promise(function(ok,ko){const i=new Image(),u=URL.createObjectURL(file);i.onload=function(){URL.revokeObjectURL(u);ok({s:i,w:i.naturalWidth,h:i.naturalHeight});};i.onerror=function(){URL.revokeObjectURL(u);ko(new Error('formato de imagen no válido'));};i.src=u;});}
}
function _fxCanvas(src,w,h,L){const k=Math.min(1,L/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c;}
function _fxStamp(c,t){
  if(!t)return; // galería (#123): sin sello
  const x=c.getContext('2d'),k=Math.max(c.width,c.height)/1280,fs=Math.max(12,Math.round(24*k)),p=Math.round(14*k);
  x.font='700 '+fs+'px "JetBrains Mono",monospace';const w=x.measureText(t).width;
  x.fillStyle='rgba(17,20,23,.6)';x.fillRect(c.width-w-p*2,c.height-fs-p*1.6,w+p*2,fs+p*1.6);
  x.fillStyle='#F7F5EB';x.textBaseline='middle';x.fillText(t,c.width-w-p,c.height-(fs+p*1.6)/2);
}
function _fxStampTxt(d,fase,plate){return fmtDMY(ymd(d))+' '+_fxHM(d.toISOString())+' · '+(fase==='entrega'?'ENTREGA':'DEVOLUCIÓN')+(plate?' · '+String(plate).replace(/\s/g,'').toUpperCase():'');}
// Memoria y pantalla (fallo del 09/12/2026): JPEG con toBlob (se codifica fuera del hilo principal; mismos bytes que toDataURL), la foto decodificada
// (12 MP ≈ 48 MB) se cierra siempre, también si algo falla, y los lienzos se vacían al terminar
function _fxJpg(c,q){return new Promise(function(ok,ko){c.toBlob(function(b){if(!b){ko(new Error('no se ha podido comprimir la foto'));return;}const r=new FileReader();r.onload=function(){ok(r.result);};r.onerror=function(){ko(r.error);};r.readAsDataURL(b);},'image/jpeg',q);});}
async function _fxCompress(file,stamp){
  const B=await _fxBitmap(file),C=[],cv=(x,w,h,L)=>{const c=_fxCanvas(x,w,h,L);C.push(c);return c;};
  try{
    if(!(B.w>0&&B.h>0))throw new Error('imagen vacía');
    let c=cv(B.s,B.w,B.h,1280);_fxStamp(c,stamp);
    let img=await _fxJpg(c,0.65);
    if(img.length>380000)img=await _fxJpg(c,0.5);
    if(img.length>380000){c=cv(B.s,B.w,B.h,1024);_fxStamp(c,stamp);img=await _fxJpg(c,0.5);}
    if(B.s.close)B.s.close();
    const th=await _fxJpg(cv(c,c.width,c.height,240),0.6);
    return {img:img,th:th,kb:Math.round((img.length-23)*3/4/1024)};
  }finally{if(B.s.close)B.s.close();C.forEach(c=>{c.width=0;c.height=0;});}
}
// ── Hacer una foto (con «capture», abre la cámara) o elegirla de la galería (gal=1, sin «capture»); el input vive fuera de la hoja (no marca «cambios sin guardar»)
function _fxShoot(tipo,gal){
  _fx.tipo=tipo;
  let i=document.getElementById('fxFile');
  if(!i){i=document.createElement('input');i.type='file';i.accept='image/*';i.id='fxFile';i.style.display='none';
    i.onchange=function(){const f=i.files&&i.files[0];i.value='';if(f)_fxAdd(f).finally(_fxRsClear);else _fxRsClear();};i.addEventListener('cancel',_fxRsClear);document.body.appendChild(i);}
  if(gal)i.removeAttribute('capture');else i.setAttribute('capture','environment'); // botón principal: cámara; «Galería»: fotos ya hechas
  _fxRsSave(tipo,gal); // fallo del 09/12/2026: si el móvil cierra la app con la cámara abierta o guardando la foto, al volver se reabre esta hoja
  i.click();
}
// ── Fallo del 09/12/2026 («se me cerraba la app» haciendo las fotos de devolución): Android puede cerrar la app por falta de memoria con la cámara abierta
// o mientras se comprime la foto, y al volver la recarga desde el principio. Las fotos ya hechas están a salvo (IndexedDB «deiros-fotos» y la nube); se perdían
// la hoja abierta, lo escrito en ella y la foto en curso. Antes de abrir la cámara o la galería se apunta en este móvil (localStorage «deiros_fx_resume»: nunca
// en la nube ni en la copia) qué hoja, qué alquiler y qué hueco, y lo escrito (km, combustible, lugar y nota); la foto recién llegada se guarda tal cual en
// IndexedDB («img», clave «<uid>|raw») hasta que está comprimida. Al arrancar se reabre la hoja y, si la foto llegó, se vuelve a intentar una vez.
const FX_RS='deiros_fx_resume',FX_RS_IDS=['retKm','retDeliv','retFuel','fxKm','fxPlace','fxFuel','fxNota'];
function _fxRsClear(){try{localStorage.removeItem(FX_RS);}catch(e){}}
function _fxRsSave(tipo,gal){
  const bar=document.getElementById('fxBar'),m=bar?bar.dataset.mode:document.getElementById('retKm')?'ret':'',f={};
  if(!m||!_uid||!_fx.bid||!_fx.fase){_fxRsClear();return;}
  FX_RS_IDS.forEach(k=>{const e=document.getElementById(k);if(e&&e.value)f[k]=String(e.value).slice(0,300);});
  try{localStorage.setItem(FX_RS,JSON.stringify({uid:_uid,bid:_fx.bid,fase:_fx.fase,tipo:String(tipo||''),gal:gal?1:0,m:m,f:f,ts:Date.now()}));}catch(e){}
}
function _fxResume(){
  let r=null;try{r=JSON.parse(localStorage.getItem(FX_RS)||'null');}catch(e){}
  _fxRsClear();
  const rk=_uid+'|raw',drop=()=>_fxDel('img',rk).catch(()=>{});
  if(!r||typeof r!=='object'||r.uid!==_uid||!(Date.now()-Number(r.ts)<18e5)){drop();return;} // la misma cuenta y en la última media hora
  const vb=_fxVB(r.bid),sh=document.getElementById('SH');if(!vb||(sh&&sh.classList.contains('open'))){drop();return;} // otra hoja abierta (p. ej. «Hay cambios sin subir»): manda esa
  const b=vb.b,m=r.m,F=r.f&&typeof r.f==='object'?r.f:{};
  if(m==='ret'?(b.returned||b.cancelled||r.fase!=='devolucion'):m==='ent'?(b.delivered||b.cancelled||r.fase!=='entrega'):(m!=='fot'||(r.fase!=='entrega'&&r.fase!=='devolucion'))){drop();return;}
  openV(vb.v.id); // como los botones de Hoy: el coche detrás de la hoja
  if(m==='ret')openReturnModal(r.bid);else if(m==='ent')_fxDeliver(r.bid);else _fxPhotos(r.bid,r.fase);
  FX_RS_IDS.forEach(k=>{const v=F[k],e=document.getElementById(k);if(typeof v!=='string'||!v||!e)return; // con los mismos manejadores que al tocar y escribir
    const sg=document.querySelector('#SC [data-for="'+k+'"] button[data-v="'+CSS.escape(v)+'"]')||(k==='fxFuel'?document.querySelector('#SC .al-fu button[data-v="'+CSS.escape(v)+'"]'):null);
    if(sg)sg.click();else if(e.type!=='hidden'){e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}});
  const t=_fxTipo(r.tipo),q=t?'la '+String(_fxPos(r.tipo)).padStart(2,'0')+' '+t[2]:r.tipo==='dano'?'la foto del daño':'la última foto',msg=x=>_saveToast(x,'w',{t:'Entendido',fn:function(){}});
  _fxGet('img',rk).catch(()=>null).then(w=>{
    const ok=w&&w.file&&w.bid===r.bid&&w.fase===r.fase;
    if(ok&&!(w.n>=1)){ // la foto llegó y la app se cerró guardándola: un segundo intento (si vuelve a cerrarse, ya no se reintenta)
      try{localStorage.setItem(FX_RS,JSON.stringify(Object.assign({},r,{ts:Date.now()})));}catch(e){}
      msg('La app se cerró mientras guardaba '+q+'. Seguimos donde estabas y la guardamos ahora.');
      _fx.tipo=w.tipo;_fx.rep=w.rep||null;return _fxAdd(w.file,1).finally(_fxRsClear);}
    if(w)drop();
    msg(ok?'La app se volvió a cerrar al guardar '+q+': la foto es demasiado grande para la memoria del móvil. Hazla otra vez; si sigue pasando, baja la resolución de la cámara.'
      :'La app se cerró con la '+(r.gal?'galería':'cámara')+' abierta. Seguimos donde estabas: las fotos ya hechas están guardadas; repite '+q+'.'+(r.gal?'':' Si vuelve a pasar, hazla con la cámara del móvil y elígela con «Galería».'));
  }).catch(e=>console.warn('[fotos]',e));
}
async function _fxAdd(file,rn){ // rn: 1 = segundo intento tras cerrarse la app (fallo del 09/12/2026)
  const bid=_fx.bid,fase=_fx.fase,tipo=_fx.tipo,rep=_fx.rep;_fx.rep=null;
  const vb=bid&&fase&&tipo?_fxVB(bid):null;if(!vb)return;
  try{
    const a=await _fxActa(bid,fase),aid=_fxAid(bid,fase),isD=tipo==='dano';
    if(isD&&!rep&&a.fotos.filter(f=>f.tipo==='dano').length>=FX_DMAX){_saveToast('Como máximo '+FX_DMAX+' fotos de daños por acta.','w');return;}
    await _fxPut('img',{file:file,bid:bid,fase:fase,tipo:tipo,rep:rep||null,n:rn?1:0},_uid+'|raw').catch(()=>{}); // la original, en el móvil hasta que esté comprimida y guardada
    const lm=Number(file.lastModified)||0,now=(lm>0&&lm<=Date.now())?new Date(lm):new Date(),c=await _fxCompress(file,_fxStampTxt(now,fase,vb.v.plate)); // foto de la galería: fecha y hora en que se hizo
    const old=rep?a.fotos.find(f=>f.id===rep):(isD?null:a.fotos.find(f=>f.tipo===tipo));
    const f={id:uid(),tipo:tipo,n:isD?0:_fxPos(tipo),at:now.toISOString(),nota:old&&old.nota||'',kb:c.kb,th:c.th};
    if(isD&&fase==='devolucion')f.nuevo=old?old.nuevo!==false:true;
    await _fxPut('img',c.img,f.id);
    await _fxQ('f:'+aid+'/'+f.id,{t:'f',id:aid,fid:f.id,doc:{v:1,bid:bid,fase:fase,tipo:tipo,at:f.at,kb:c.kb,img:c.img}});
    _fx.pend.add(f.id);_fx.sig='*';
    if(old){a.fotos=a.fotos.map(x=>x.id===old.id?f:x);await _fxDropFoto(aid,old.id);}else a.fotos.push(f);
    await _fxSaveActa(a);
    _fxRepaint();_fxStat();_fxKick(true);
    if(isD&&!old)_fxViewAt(aid,f.id,1);
  }catch(e){_saveToast('No se ha podido guardar la foto: '+(e&&e.message?e.message:e));}
  finally{await _fxDel('img',_uid+'|raw').catch(()=>{});}
}
async function _fxDropFoto(aid,fid){_fx.pend.delete(fid);await _fxDel('q',_uid+'|f:'+aid+'/'+fid);await _fxDel('img',fid);await _fxQ('x:'+aid+'/'+fid,{t:'x',id:aid,fid:fid});}
// Foto grande: del móvil o, si no está, de la nube (y se guarda en el móvil)
async function _fxImg(aid,fid){
  let s=null;try{s=await _fxGet('img',fid);}catch(e){}
  if(s)return s;
  const d=await _fxT(_fxRef(aid,fid).get(),15000);s=d.exists?_fxSrc((d.data()||{}).img):'';
  if(s)_fxPut('img',s,fid).catch(()=>{});
  return s;
}
// ── Cuadrícula de fotos (hoja «Entregar coche», «Fotos de devolución» y hoja de fotos de la ficha)
function _fxNext(a){const F=(a&&a.fotos)||[];return _fxSlots(F).find(t=>!F.some(f=>f.tipo===t[0])&&_fx.skip.indexOf(t[0])<0)||null;}
function _fxTile(aid,f,num,lbl,cls,ghost,tipo){
  const im=f?_fxSrc(f.th):'',gh=!f&&ghost?_fxSrc(ghost):'',pend=f&&_fx.pend.has(f.id);
  return '<button type="button" class="ph-t '+cls+'" onclick="'+(f?"_fxViewAt('"+escJs(aid)+"','"+escJs(f.id)+"',1)":"_fxPick('"+escJs(tipo)+"')")+'" aria-label="'+esc(num+' '+lbl+(f?'':' · hacer o elegir foto'))+'">'
    +'<span class="f">'+(im?'<img src="'+esc(im)+'" alt="">':'')+(gh?'<img class="gh" src="'+esc(gh)+'" alt="">':'')+(f?'':ico(FX_ICO[tipo]||'camera',null,'vx'))
    +(f?'<span class="phk'+(pend?' p':'')+'">'+ico(pend?'clock':'check')+'</span><span class="phr">'+esc(_fxHM(f.at))+'</span>':'')+'</span>'
    +'<span class="l"><em>'+esc(num)+'</em>'+esc(lbl)+'</span>'+(f&&f.nota?'<span class="ph-n">'+esc(f.nota)+'</span>':'')+'</button>';
}
function _fxGridHtml(a,fase,g){
  const F=(a&&a.fotos)||[],G=(g&&g.fotos)||[],aid=_fxAid(_fx.bid,fase),nx=_fxNext(a);
  const S=_fxSlots(F),nS=S.length,done=S.filter(t=>F.some(f=>f.tipo===t[0])).length,D=F.filter(f=>f.tipo==='dano'),pn=F.filter(f=>_fx.pend.has(f.id)).length;
  let h=(fase==='devolucion'&&G.some(f=>_fxSrc(f.th))?'<p class="d-hint fx-mb">Repite el encuadre de la entrega: su foto sale en gris.</p>':'')
    +'<div class="ph-pr '+(done===nS?'ok':'w')+'"><i><b style="width:'+Math.round(done/nS*100)+'%"></b></i><span>'+done+' de '+nS+(pn?' · '+pn+' sin subir':'')+'</span></div><div class="ph-g">';
  S.forEach((t,i)=>{const f=F.find(x=>x.tipo===t[0]),gf=G.find(x=>x.tipo===t[0])||((t[0]==='km'||t[0]==='combustible')&&G.find(x=>x.tipo===FX_OLD[0]));h+=_fxTile(aid,f,String(i+1).padStart(2,'0'),t[1],f?'ok':(nx&&nx[0]===t[0]?'nx':''),gf&&gf.th,t[0]);});
  h+='</div>';
  if(D.length)h+='<div class="ph-g fx-mt">'+D.map(f=>_fxTile(aid,f,'D'+f.n,fase==='devolucion'?(f.nuevo===false?'Ya existía':'Nuevo'):'Daño',fase==='devolucion'&&f.nuevo!==false?'dn':'dm')).join('')+'</div>';
  h+='<div class="ph-dm">'+(D.length<FX_DMAX?'<button type="button" class="ph-add" onclick="_fxShoot(\'dano\')">'+ico('camera')+' '+(fase==='devolucion'?'Daño nuevo':'Foto de un daño')+'</button><button type="button" class="ph-add" onclick="_fxShoot(\'dano\',1)">'+ico('upload')+' Galería</button>':'')
    +(fase==='devolucion'?'<button type="button" class="ph-add" onclick="_fxCompare(\''+escJs(_fx.bid)+'\')">'+ico('eye')+' Comparar</button>':'')+'</div>';
  if(fase==='devolucion'&&done<nS)h+='<p class="ph-w">'+ico('alert')+'<span>Faltan '+(nS-done)+' foto'+(nS-done===1?'':'s')+'. Puedes confirmar igual; la ficha del alquiler lo recordará.</span></p>';
  return h;
}
function _fxRepaint(){
  const el=document.getElementById('fxGrid');
  if(el&&_fx.bid&&el.dataset.bid===_fx.bid&&el.dataset.ok==='1')el.innerHTML=_fxGridHtml(_fx.A[_fxAid(_fx.bid,_fx.fase)],_fx.fase,_fx.fase==='devolucion'?_fx.A[_fxAid(_fx.bid,'entrega')]:null);
  _fxBar();
  const s=document.getElementById('fxSec');if(s&&s.dataset.ok==='1')_fxFichaFill(s.dataset.bid);
  _gxRepaint();
}
function _fxBar(){
  const el=document.getElementById('fxBar');if(!el)return;
  const a=_fx.A[_fxAid(_fx.bid,_fx.fase)],nx=_fxNext(a),ent=el.dataset.mode==='ent',bk="showBookingById('"+escJs(_fx.bid)+"')";
  const S=_fxSlots(a&&a.fotos),i=nx?S.indexOf(nx):-1;
  el.innerHTML=(nx?'<button type="button" class="btn-pri" onclick="_fxShoot(\''+nx[0]+'\')">'+ico('camera')+' Foto '+(i+1)+' de '+S.length+' · '+esc(nx[2])+'</button>'
      :(ent?'<button type="button" class="btn-pri" onclick="_fxConfirmDelivery()">'+ico('check-circle')+' Confirmar entrega</button>':'<button type="button" class="btn-pri" onclick="'+bk+'">'+ico('check')+' Listo</button>'))
    +'<div class="row">'+(nx?'<button type="button" class="btn-txt" onclick="_fxSkip(\''+nx[0]+'\')">Saltar esta</button><button type="button" class="btn-txt" onclick="_fxShoot(\''+nx[0]+'\',1)">'+ico('upload')+' Galería</button>':'<span></span>')
    +(ent?(nx?'<button type="button" class="btn-txt" onclick="_fxConfirmDelivery()">Confirmar entrega ya</button>':'<button type="button" class="btn-txt" onclick="closeSheet()">Cancelar</button>')
      :(nx?'<button type="button" class="btn-txt" onclick="'+bk+'">Listo</button>':''))+'</div>';
}
function _fxSkip(t){if(_fx.skip.indexOf(t)<0)_fx.skip.push(t);_fxRepaint();}
async function _fxMount(bid,fase){
  _fx.bid=bid;_fx.fase=fase;_fx.skip=[];_fxBar();
  let err=null;
  try{await _fxLoad(bid,fase);if(fase==='devolucion')await _fxLoad(bid,'entrega');}catch(e){err=e;}
  const el=document.getElementById('fxGrid');if(!el||el.dataset.bid!==bid||_fx.bid!==bid)return;
  el.dataset.ok='1';_fxRepaint();
  if(err)el.insertAdjacentHTML('afterbegin','<p class="ph-w">'+ico('alert')+'<span>Sin conexión: no se ven las fotos ya subidas. Las nuevas se guardan en el móvil y se suben solas.</span></p>');
  const a=_fx.A[_fxAid(bid,fase)],n=document.getElementById('fxNota');if(n&&a&&a.nota&&!n.value)n.value=a.nota;
}
// ── Hoja «Entregar coche»: la abren los tres «Entregar» (Hoy, lista del coche y ficha) a través de toggleDelivery
function _fxDeliver(bid){
  const vb=_fxVB(bid);if(!vb)return;const v=vb.v,b=vb.b;
  const km=b.kmStart||Number(v.km)||'',fu=FX_FUEL.indexOf(b.deliveredFuelLevel)>=0?b.deliveredFuelLevel:'Lleno (100%)';
  openSheet('<div class="d-ch al-ch"><span class="q ac">Entrega</span>'+(b.startDate===todayStr()?'<span class="chip chip-warn">Entrega hoy</span>':'')+'</div>'
    +'<div class="stitle">Entregar coche</div>'
    +'<div class="d-meta">'+esc(v.name)+' · '+esc(v.plate)+(b.clientName?' · '+esc(b.clientName):'')+'</div>'
    +_fxPreHtml(bid) // #138 «Antes de entregar»
    +'<div class="al-h"><span class="q ac">01</span><h3>Km y combustible</h3></div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="fxKm">Km actuales</label><input id="fxKm" type="text" inputmode="numeric" value="'+esc(km)+'" placeholder="Ej: 140100"/></div>'
    +'<div class="d-f"><label class="q" for="fxPlace">Lugar</label><input id="fxPlace" type="text" maxlength="200" autocomplete="off" data-adr="lug" value="'+esc(b.deliveryPlace||'')+'" placeholder="Dirección o punto"/></div></div>'
    +'<div class="d-f"><span class="q">Combustible</span><div class="d-seg al-fu" role="group" aria-label="Combustible">'
    +FX_FUEL.map(f=>'<button type="button" aria-pressed="'+(f===fu)+'" data-v="'+esc(f)+'" onclick="_fxSeg(this)">'+esc(_fxFu(f))+'</button>').join('')+'</div>'
    +'<input type="hidden" id="fxFuel" value="'+esc(fu)+'"/></div>'
    +'<div class="al-h"><span class="q ac">02</span><h3>Fotos de entrega</h3><span class="q">Opcionales</span></div>'
    +'<div id="fxGrid" data-bid="'+esc(bid)+'"><p class="d-hint">Cargando fotos…</p></div>'
    +_dnHtml(bid,'entrega') // PR 17: daños en el dibujo del coche
    +'<div class="d-f fx-mt"><label class="q" for="fxNota">Notas de la entrega</label><input id="fxNota" type="text" maxlength="300" autocomplete="off" placeholder="Opcional: lo que veáis juntos"/></div>'
    +'<div class="ph-bar" id="fxBar" data-mode="ent"></div>');
  _fxMount(bid,'entrega');
}
// #138 «Antes de entregar»: solo informa (no bloquea la entrega). Cobro del alquiler y de la fianza como la ficha (_bkCobro: lo recibido cubre primero
// el alquiler y luego la fianza), edad y carnet como la ficha del cliente y #112 (_clAgeGate, _clWarn; ficha por _clFind, como el contrato) y botón al contrato.
// «Cobrar» (= «Solo alquiler») y «Todo» (= alquiler + fianza) escriben con _bkSetRec, como los atajos de la ficha, y la hoja sigue abierta.
function _fxPreHtml(bid){
  const vb=_fxVB(bid);if(!vb)return '';const v=vb.v,b=vb.b,c=_bkCobro(b),_id=escJs(bid),R=[];
  const row=(k,i,t,btn)=>R.push([k,'<div class="fx-pr'+(k?' '+k:'')+'">'+ico(i)+'<span>'+t+'</span>'+(btn||'<i></i>')+'</div>']);
  const bt=(m,t)=>'<button type="button" class="btn-sec tap44" onclick="_fxPreCob(\''+_id+'\',\''+m+'\')">'+t+'</button>';
  if(c.plat)row('','card','Lo cobra '+esc(c.plat));
  else if(c.falta>0)row('w','coins','Falta cobrar <b>'+fmtF(c.falta)+'</b> del alquiler',bt('alq','Cobrar'));
  else if(c.st==='cob')row('ok','check-circle','Alquiler cobrado');
  if(c.fz>0&&!c.plat&&!c.old&&_fianzaStatus(b)==='pending'){
    const fp=Math.max(0,Math.min(c.rec-c.cub,c.fz)),fq=Math.round((c.fz-fp)*100)/100;
    if(fq>0)row('w','lock','Fianza: faltan <b>'+fmtF(fq)+'</b> en lo recibido',bt('todo','Todo <b>'+fmtF(c.alq+c.fz)+'</b>'));
    else row('ok','lock','Fianza cobrada · '+fmtF(c.fz));
  }
  const P=(pre,t)=>pre?pre+t.charAt(0).toLowerCase()+t.slice(1):t;
  const chk=(nac,exp,pre)=>{const n0=R.length;
    const ag=_clAgeGate(nac,b.startDate,!!pre);if(ag)row('w','alert',esc(ag)); // #193: menor de 26 en ámbar (aviso)
    const x=String(exp||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(x))row('w','id-card',esc(P(pre,'Falta la caducidad del carnet')));
    else{const lw=_clWarn({licenseExp:x},b.startDate,b.endDate);if(lw.length)row('e','id-card',esc(P(pre,x<todayStr()?'Carnet caducado el '+fmtDMY(x):lw[0]+' ('+fmtDMY(x)+')')));}
    if(R.length===n0)row('ok','id-card',esc(P(pre,'Edad y carnet en regla')));};
  const cl=_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id);
  if(cl)chk(cl.birthdate,cl.licenseExp,'');else row('w','id-card','Sin ficha de cliente: no se pueden comprobar la edad ni el carnet');
  if(b.hasExtraDriver||b.extraDriverName){const xf=b.extraDriverId&&CL.find(x=>x.id===b.extraDriverId);chk(b.extraDriverBirth||(xf&&xf.birthdate)||'',b.extraDriverLicenseExp||(xf&&xf.licenseExp)||'','Conductor adicional: ');}
  // PR 13 (M5): DNI/NIE y carnet comprobados (check manual persistente, b.preEntrega.docs) y contrato firmado (automático con b.firmas.contrato, PR 10)
  const _ro=_fiArch(b)||!!b.cancelled;
  if(_peDocs(b))row('ok','id-card','DNI/NIE y carnet comprobados',_ro?'':'<button type="button" class="btn-sec tap44" id="fxPreDocs" aria-pressed="true" onclick="_fxPreDocs(\''+_id+'\')">Desmarcar</button>');
  else row('w','id-card','DNI/NIE y carnet sin comprobar',_ro?'':'<button type="button" class="btn-sec tap44" id="fxPreDocs" aria-pressed="false" onclick="_fxPreDocs(\''+_id+'\')">Comprobado</button>');
  const _fc=_fiGet(b,'contrato');
  if(_fc)row('ok','doc','Contrato firmado el '+esc(_fiCuando(_fc.at)),'<button type="button" class="btn-sec tap44" onclick="_fiVer(\''+_id+'\',\'contrato\')">Ver firma</button>');
  else row('w','doc','Contrato sin firmar',_ro?'':'<button type="button" class="btn-sec tap44" onclick="_fiFirmar(\''+_id+'\',\'contrato\')">Firmar</button>');
  const n=R.filter(x=>x[0]==='w'||x[0]==='e').length;
  return '<section class="fx-pre" id="fxPre" aria-label="Antes de entregar"><div class="fx-ph"><span class="q">Antes de entregar</span>'
    +(n?'<span class="chip chip-warn">'+ico('alert')+' '+n+' por revisar</span>':'<span class="chip chip-ok">'+ico('check-circle')+' Todo en orden</span>')+'</div>'
    +R.map(x=>x[1]).join('')+'<div class="fx-cb" id="fxPreCb"></div>'
    +'<button type="button" class="btn-sec" onclick="closeSheet();openContractForm(\''+escJs(v.id)+'\',\''+_id+'\')">'+ico('doc')+' Contrato</button></section>';
}
// «Cobrar» / «Todo» (#218): abre «Nuevo cobro» dentro de la franja con lo que falta en el importe (no sale de la hoja de entrega); Guardar → _fxPreDone
function _fxPreCob(bid,mode){
  const vb=_fxVB(bid);if(!vb)return;
  const e=document.getElementById('fxPreCb');if(!e)return;
  e.innerHTML=_cbFormHtml(vb.b,true);_cbFill(bid,mode==='todo'?'todo':'alq');
}
// PR 13: marca o desmarca «DNI/NIE y carnet comprobados» del alquiler (campo opcional b.preEntrega) y repinta la lista
function _fxPreDocs(bid){
  const vb=_fxVB(bid);if(!vb)return;const b=vb.b;
  if(_fiArch(b)||b.cancelled)return;
  if(_peDocs(b))delete b.preEntrega;else b.preEntrega={docs:true};
  save();
  const e=document.getElementById('fxPre');if(e)e.outerHTML=_fxPreHtml(bid);
}
// PR 13: repinta «Antes de entregar» si sigue abierta (p. ej. tras firmar el contrato desde la propia lista)
function _fxPreRefresh(bid){const e=document.getElementById('fxPre');if(e)e.outerHTML=_fxPreHtml(bid);}
function _fxPreDone(bid){
  const pc=document.getElementById('PC');if(pc&&pc.querySelector('.fl-tabs'))renderDetail(pc);else if(pc&&CV==='dashboard')renderDash(pc);
  const e=document.getElementById('fxPre');if(e)e.outerHTML=_fxPreHtml(bid);
}
function _fxSeg(btn){const g=btn.parentNode;g.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));const i=document.getElementById('fxFuel');if(i)i.value=btn.getAttribute('data-v');}
function _fxConfirmDelivery(){
  const bid=_fx.bid,vb=_fxVB(bid);if(!vb)return;const b=vb.b;
  const km=_kmFromInput(document.getElementById('fxKm')?.value,b.kmStart),fu=document.getElementById('fxFuel')?.value||'';
  if(!_kmOrAlert(km))return;
  const kmN=km||0;
  // Misma regla B5 que el alquiler (antes de tocar nada): solo bloquea si ambos están rellenos y el inicio ha cambiado; un par antiguo sin tocar se puede confirmar
  if(kmN>0&&_kmEndBelowStart(kmN,b.kmEnd)&&kmN!==_parseKm(b.kmStart)){uiAlert('Los km de fin no pueden ser menores que los de inicio');return;}
  const pl=(document.getElementById('fxPlace')?.value||'').trim(),nota=(document.getElementById('fxNota')?.value||'').trim().slice(0,300);
  b.delivered=true;if(!b.deliveredAt)b.deliveredAt=new Date().toISOString();
  if(kmN>0)b.kmStart=kmN;
  if(fu)b.deliveredFuelLevel=fu;
  const _oldPl=b.deliveryPlace||'';if(pl||b.deliveryPlace!=null)b.deliveryPlace=pl;if(pl&&(b.returnPlace||'')===_oldPl)b.returnPlace=pl;
  save();
  _fxActa(bid,'entrega').then(a=>{a.at=new Date().toISOString();a.km=kmN||null;a.combustible=fu;a.lugar=pl;a.nota=nota;return _fxSaveActa(a);}).then(()=>_fxKick(true)).catch(e=>console.warn('[fotos]',e));
  closeSheet();renderDetail(document.getElementById('PC'));
  _actaOffer(bid,'entrega');
}
// Devolución confirmada (_confirmReturn): copia del momento en el acta. No cambia nada del alquiler.
function _fxOnReturn(bid,km,fu,at){_actaOffer(bid,'devolucion');_fxActa(bid,'devolucion').then(a=>{a.at=at||new Date().toISOString();a.km=km||null;a.combustible=fu||'';return _fxSaveActa(a);}).then(()=>_fxKick(true)).catch(e=>console.warn('[fotos]',e));}
// Hoja de fotos desde la ficha (entrega ya hecha o devolución ya registrada)
function _fxPhotos(bid,fase){
  const vb=_fxVB(bid);if(!vb)return;
  openSheet('<div class="d-ch al-ch"><span class="q ac">'+(fase==='entrega'?'Entrega':'Devolución')+'</span><button type="button" class="d-ib" aria-label="Volver a la ficha" onclick="showBookingById(\''+escJs(bid)+'\')">'+ico('close')+'</button></div>'
    +'<div class="stitle">Fotos de '+(fase==='entrega'?'entrega':'devolución')+'</div>'
    +'<div class="d-meta fx-mb">'+esc(vb.v.name)+' · '+esc(vb.v.plate)+(vb.b.clientName?' · '+esc(vb.b.clientName):'')+'</div>'
    +'<div id="fxGrid" data-bid="'+esc(bid)+'"><p class="d-hint">Cargando fotos…</p></div>'
    +_dnHtml(bid,fase) // PR 17: daños en el dibujo del coche
    +'<div class="ph-bar" id="fxBar" data-mode="fot"></div>');
  _fxMount(bid,fase);
}
// ── Ficha del alquiler: «Fotos y actas»
async function _fxFichaFill(bid){
  const s=document.getElementById('fxSec');if(!s||s.dataset.bid!==bid)return;
  const vb=_fxVB(bid);if(!vb)return;const b=vb.b;
  let e=null,d=null,err=null;
  try{e=await _fxLoad(bid,'entrega');d=await _fxLoad(bid,'devolucion');}catch(x){err=x;}
  if(!document.body.contains(s))return;
  s.dataset.ok='1';
  const row=(a,fase)=>{
    const F=(a&&a.fotos)||[],S=_fxSlots(F),g=S.filter(t=>F.some(f=>f.tipo===t[0])).length,n=F.length,pn=F.filter(f=>_fx.pend.has(f.id)).length;
    const chip=a&&a.borradas?'<span class="chip chip-gray">Borradas</span>':!n?'<span class="chip chip-gray">Sin fotos</span>':g<S.length?'<span class="chip chip-warn">Faltan '+(S.length-g)+'</span>':'<span class="chip chip-ok">'+n+' fotos</span>';
    const at=a&&a.at?a.at:(fase==='entrega'?b.deliveredAt:b.returnedAt)||'';
    const meta=[at?fmtDMY(String(at).slice(0,10)).slice(0,5)+' · '+_fxHM(at):'',a&&a.km?Number(a.km).toLocaleString('es-ES')+' km':'',a&&a.combustible?_fxFu(a.combustible):'',n&&!(a&&a.borradas)?n+(n===1?' foto':' fotos')+(pn?' ('+pn+' sin subir)':''):''].filter(Boolean).join(' · ');
    const th=a&&!a.borradas?F.filter(f=>_fxSrc(f.th)).slice(0,6):[];
    return '<div class="ac-r"><div class="t">'+ico(fase==='entrega'?'car':'key')+' '+(fase==='entrega'?'Entrega':'Devolución')+'</div>'+chip
      +'<div class="s">'+esc(meta||'—')+'</div>'
      +(th.length?'<div class="ac-th">'+th.map(f=>'<img src="'+esc(f.th)+'" alt="">').join('')+(n>6?'<span class="mas">+'+(n-6)+'</span>':'')+'</div>':'')
      +(a&&a.borradas?'<div class="s ac-w">Fotos borradas el '+esc(fmtDMY(String(a.borradas).slice(0,10)))+'</div>':'')
      +((fase==='entrega'||b.returned)&&!(a&&a.borradas)?'<div class="ac-b"><button type="button" class="btn-sec" onclick="_fxPhotos(\''+escJs(bid)+'\',\''+fase+'\')">'+ico('camera')+' '+(n?'Ver y añadir fotos':'Hacer fotos')+'</button></div>':'')
      +(fase==='entrega'||b.returned?'<div class="ac-b"><button type="button" class="btn-sec" onclick="_actaGo(\''+escJs(bid)+'\',\''+fase+'\',0,this)">'+ico('doc')+' Generar acta</button><button type="button" class="btn-sec" onclick="_actaGo(\''+escJs(bid)+'\',\''+fase+'\',1,this)">'+ico('send')+' Enviar acta</button></div>':'')+'</div>';
  };
  const any=[e,d].some(a=>a&&!a.borradas&&(a.fotos||[]).length),keep=[e,d].some(a=>a&&a.keep);
  s.innerHTML='<div class="al-h"><h3>Fotos y actas</h3></div>'
    +(err?'<p class="ph-w">'+ico('alert')+'<span>'+(String(err.code||'')==='permission-denied'?'Firebase no deja leer las fotos: revisa las reglas (issue #105).':'No se han podido cargar las fotos (¿sin conexión?). Vuelve a abrir la ficha con red.')+'</span></p>':'')
    +row(e,'entrega')+(b.returned||d?row(d,'devolucion'):'')
    +(any?'<div class="d-acts fx-mt"><button type="button" class="btn-pri" onclick="_fxCompare(\''+escJs(bid)+'\')">'+ico('eye')+' Comparar entrega y devolución</button>'
      +(b.returned?'<button type="button" class="btn-sec'+(keep?' fx-on':'')+'" aria-pressed="'+keep+'" onclick="_fxKeep(\''+escJs(bid)+'\')">'+ico(keep?'check':'lock')+' '+(keep?'Fotos conservadas':'Conservar las fotos')+'</button><p class="d-hint">'+(keep?'No se borran a los 6 meses. Toca otra vez para quitarlo.':'Si no, se borran 6 meses después de cerrar el alquiler (con aviso antes).')+'</p>':'')+'</div>':'');
}
async function _fxKeep(bid,on){
  const L=[];for(const fase of ['entrega','devolucion']){let a=null;try{a=await _fxLoad(bid,fase);}catch(e){}if(a)L.push(a);}
  if(!L.length)return;
  const val=on===undefined?!L.some(a=>a.keep):!!on;
  for(const a of L){a.keep=val;await _fxSaveActa(a);}
  _fxKick(true);_fxRepaint();
}
// ── Ver una foto en grande (con nota, Nuevo / Ya existía, Repetir y Borrar si se edita)
function _fxViewAt(aid,fid,edit){
  if(edit){const a=_fx.A[aid];_fx.vl=a?a.fotos.slice().sort((p,q)=>(p.tipo==='dano')-(q.tipo==='dano')||(p.n||0)-(q.n||0)).map(f=>[aid,f.id]):[[aid,fid]];}
  else _fx.vl=_fx.cl.slice();
  _fx.vi=Math.max(0,_fx.vl.findIndex(x=>x[0]===aid&&x[1]===fid));_fx.ve=!!edit;_fxView();
}
function _fxVGo(d){const n=_fx.vl.length;if(!n)return;_fx.vi=(_fx.vi+d+n)%n;_fxView();}
function _fxVClose(){const o=document.getElementById('fxV');if(o)o.remove();}
function _fxView(){
  const p=_fx.vl[_fx.vi];if(!p)return;const aid=p[0],fid=p[1],a=_fx.A[aid],f=a&&a.fotos.find(x=>x.id===fid);if(!f){_fxVClose();return;}
  const fase=a.fase,isD=f.tipo==='dano',t=_fxTipo(f.tipo),num=isD?'D'+f.n:String(f.n).padStart(2,'0'),lbl=isD?'Daño':t?t[2]:f.tipo,ed=_fx.ve,A=escJs(aid),F=escJs(fid);
  let o=document.getElementById('fxV');
  if(!o){o=document.createElement('div');o.id='fxV';o.className='fx-v';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');document.body.appendChild(o);}
  o.innerHTML='<div class="fx-in"><div class="d-ch"><span class="q ac">'+esc(num+' '+lbl+' · '+(fase==='entrega'?'Entrega':'Devolución')+' · '+_fxHM(f.at))+'</span><button type="button" class="d-ib" aria-label="Cerrar" onclick="_fxVClose()">'+ico('close')+'</button></div>'
    +'<button type="button" class="as-btn fx-vi" onclick="this.classList.toggle(\'z\')"><img id="fxVImg" src="'+esc(_fxSrc(f.th))+'" alt="'+esc(lbl)+'"/></button>'
    +(_fx.vl.length>1?'<div class="fx-nav"><button type="button" class="d-ib" aria-label="Foto anterior" onclick="_fxVGo(-1)">'+ico('arrow-left')+'</button><span class="q">'+(_fx.vi+1)+' / '+_fx.vl.length+'</span><button type="button" class="d-ib" aria-label="Foto siguiente" onclick="_fxVGo(1)">'+ico('chevron')+'</button></div>':'')
    +(ed?((isD&&fase==='devolucion'?'<div class="d-seg" role="group" aria-label="Tipo de daño"><button type="button" aria-pressed="'+(f.nuevo!==false)+'" onclick="_fxSetNuevo(\''+A+'\',\''+F+'\',1)">'+ico('alert')+' Nuevo</button><button type="button" aria-pressed="'+(f.nuevo===false)+'" onclick="_fxSetNuevo(\''+A+'\',\''+F+'\',0)">'+ico('check')+' Ya existía</button></div>':'')
      +'<div class="d-f"><label class="q" for="fxVNota">Nota</label><input id="fxVNota" type="text" maxlength="200" autocomplete="off" value="'+esc(f.nota||'')+'" placeholder="'+(isD?'Ej: arañazo de 8 cm en el paragolpes trasero':'Opcional')+'" onchange="_fxSetNota(\''+A+'\',\''+F+'\',this.value)"/>'
      +(isD?'<div class="fx-qn">'+FX_NOTAS.map(q=>'<button type="button" onclick="_fxQuick(\''+A+'\',\''+F+'\',\''+escJs(q)+'\')">'+esc(q)+'</button>').join('')+'</div>':'')+'</div>'
      +'<div class="d-acts"><div class="two"><button type="button" class="btn-sec" onclick="_fxVClose();_fx.rep=\''+F+'\';_fxShoot(\''+escJs(f.tipo)+'\')">'+ico('camera')+' Repetir</button><button type="button" class="btn-sec" onclick="_fxVClose();_fx.rep=\''+F+'\';_fxShoot(\''+escJs(f.tipo)+'\',1)">'+ico('upload')+' Galería</button></div><button type="button" class="btn-dang" onclick="_fxRemove(\''+A+'\',\''+F+'\')">'+ico('trash')+' Borrar</button>'
      +'<button type="button" class="btn-pri" onclick="_fxSetNota(\''+A+'\',\''+F+'\',document.getElementById(\'fxVNota\').value);_fxVClose()">'+ico('check')+' Hecho</button></div>')
      :(f.nota?'<p class="fx-vn">'+esc(f.nota)+'</p>':''))+'</div>';
  _fxImg(aid,fid).then(s=>{const i=document.getElementById('fxVImg');if(i&&s&&_fx.vl[_fx.vi]&&_fx.vl[_fx.vi][1]===fid)i.src=s;}).catch(()=>{});
}
async function _fxSetNota(aid,fid,val){const a=_fx.A[aid],f=a&&a.fotos.find(x=>x.id===fid);if(!f)return;const v=String(val||'').trim().slice(0,200);if(v===(f.nota||''))return;f.nota=v;await _fxSaveActa(a);_fxRepaint();_fxKick(true);}
function _fxQuick(aid,fid,q){const i=document.getElementById('fxVNota');if(!i)return;i.value=q+(i.value.trim()?' · '+i.value.trim():'');_fxSetNota(aid,fid,i.value);i.focus();}
async function _fxSetNuevo(aid,fid,on){const a=_fx.A[aid],f=a&&a.fotos.find(x=>x.id===fid);if(!f)return;const n=document.getElementById('fxVNota');if(n)f.nota=String(n.value||'').trim().slice(0,200);f.nuevo=!!on;await _fxSaveActa(a);_fxView();_fxRepaint();_fxKick(true);}
async function _fxRemove(aid,fid){
  if(!await uiConfirm('¿Borrar esta foto?'))return;
  const a=_fx.A[aid];if(!a)return;a.fotos=a.fotos.filter(x=>x.id!==fid);
  await _fxDropFoto(aid,fid);await _fxSaveActa(a);_fxVClose();_fxRepaint();_fxStat();_fxKick(true);
}
// ── Comparar entrega y devolución (capa a pantalla completa: no cierra la hoja de devolución)
async function _fxCompare(bid,mode){
  const vb=_fxVB(bid);if(!vb)return;_fx.cb=bid;_fx.cm=mode||'cmp';
  let e=null,d=null,err=null;try{e=await _fxLoad(bid,'entrega');d=await _fxLoad(bid,'devolucion');}catch(x){err=x;}
  const E=(e&&!e.borradas&&e.fotos)||[],Dv=(d&&!d.borradas&&d.fotos)||[],ae=_fxAid(bid,'entrega'),ad=_fxAid(bid,'devolucion');_fx.cl=[];
  const fig=(aid,f,cls,cap,empty)=>{if(f)_fx.cl.push([aid,f.id]);return '<figure>'+(f?'<button type="button" class="f '+cls+'" onclick="_fxViewAt(\''+escJs(aid)+'\',\''+escJs(f.id)+'\',0)" aria-label="Ver en grande"><img data-a="'+esc(aid)+'" data-f="'+esc(f.id)+'" src="'+esc(_fxSrc(f.th))+'" alt=""></button>':'<div class="f">'+esc(empty||'Sin foto')+'</div>')+'<figcaption>'+esc(cap||'')+'</figcaption></figure>';};
  const row=(num,lbl,chip,l,r)=>'<div class="cp-row"><div class="cp-h"><b><span class="q ac">'+esc(num)+'</span>'+esc(lbl)+'</b>'+(chip||'')+'</div><div class="cp-g">'+l+r+'</div></div>';
  const kmf=a=>[a&&a.km?Number(a.km).toLocaleString('es-ES')+' km':'',a&&a.combustible?_fxFu(a.combustible):''].filter(Boolean).join(' · ');
  let h='';
  if(_fx.cm==='cmp'){
    Dv.filter(f=>f.tipo==='dano'&&f.nuevo!==false).forEach(f=>{h+=row('D'+f.n,f.nota||'Daño nuevo','<span class="chip chip-red">'+ico('alert')+' Nuevo</span>',fig(ae,null,'','—','No estaba en la entrega'),fig(ad,f,'dn',_fxHM(f.at)));});
    Dv.filter(f=>f.tipo==='dano'&&f.nuevo===false).forEach(f=>{h+=row('D'+f.n,f.nota||'Daño','<span class="chip chip-amber">Ya existía</span>',fig(ae,null,'','—','Ver daños de la entrega'),fig(ad,f,'dm',_fxHM(f.at)));});
    const oc=L=>L.some(f=>f.tipo===FX_OLD[0]),RS=(oc(E)||oc(Dv))&&!E.concat(Dv).some(f=>f.tipo==='km'||f.tipo==='combustible')?_fxSlots([{tipo:FX_OLD[0]}]):FX_T;
    const pick=(L,k)=>L.find(f=>f.tipo===k)||(k==='km'&&L.find(f=>f.tipo===FX_OLD[0]))||null,emp=(L,k)=>k==='combustible'&&oc(L)?'En la foto del cuadro':'';
    const cap=(k,a,f)=>k===FX_OLD[0]?kmf(a):f&&f.tipo===FX_OLD[0]?['Cuadro',kmf(a)].filter(Boolean).join(' · '):k==='km'&&a&&a.km?Number(a.km).toLocaleString('es-ES')+' km':k==='combustible'&&a&&a.combustible?_fxFu(a.combustible):f?_fxHM(f.at):'—';
    RS.forEach((t,i)=>{const fe=pick(E,t[0]),fd=pick(Dv,t[0]);if(!fe&&!fd)return;
      h+=row(String(i+1).padStart(2,'0'),t[2],'',fig(ae,fe,'',cap(t[0],e,fe),emp(E,t[0])),fig(ad,fd,'',cap(t[0],d,fd),emp(Dv,t[0])));});
    E.filter(f=>f.tipo==='dano').forEach(f=>{h+=row('D'+f.n,f.nota||'Daño en la entrega','<span class="chip chip-gray">Entrega</span>',fig(ae,f,'dm',_fxHM(f.at)),fig(ad,null,'','—','—'));});
  }else{
    const a=_fx.cm==='entrega'?e:d,L=_fx.cm==='entrega'?E:Dv,aid=_fx.cm==='entrega'?ae:ad;
    h='<div class="cp-g fx-one">'+L.slice().sort((p,q)=>(p.tipo==='dano')-(q.tipo==='dano')||(p.n||0)-(q.n||0)).map(f=>{const t=_fxTipo(f.tipo);return fig(aid,f,f.tipo==='dano'?(_fx.cm==='devolucion'&&f.nuevo!==false?'dn':'dm'):'',(f.tipo==='dano'?'D'+f.n+' '+(f.nota||'Daño'):String(f.n).padStart(2,'0')+' '+(t?t[1]:''))+' · '+_fxHM(f.at));}).join('')+'</div>'+(a&&a.nota?'<p class="d-hint fx-mt">'+esc(a.nota)+'</p>':'');
  }
  if(!_fx.cl.length)h='<p class="d-hint fx-mt">'+(err?'No se han podido cargar las fotos (¿sin conexión?).':'Aún no hay fotos de este alquiler.')+'</p>';
  const dt=a=>a&&a.at?' · '+fmtDMY(String(a.at).slice(0,10)).slice(0,5):'';
  let o=document.getElementById('fxC');
  if(!o){o=document.createElement('div');o.id='fxC';o.className='fx-c';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','Fotos del alquiler');document.body.appendChild(o);}
  const pill=(m,l)=>'<button type="button" aria-pressed="'+(_fx.cm===m)+'" onclick="_fxCompare(\''+escJs(bid)+'\',\''+m+'\')">'+l+'</button>';
  o.innerHTML='<div class="fx-in"><div class="d-ch"><span class="q ac">Fotos del alquiler</span><button type="button" class="d-ib" aria-label="Cerrar" onclick="_fxCClose()">'+ico('close')+'</button></div>'
    +'<div class="stitle">Entrega y devolución</div><div class="d-meta">'+esc(vb.v.name)+' · '+esc(vb.v.plate)+(vb.b.clientName?' · '+esc(vb.b.clientName):'')+'</div>'
    +'<div class="d-pills fx-pl" role="group" aria-label="Vista">'+pill('cmp','Comparar')+pill('entrega','Entrega')+pill('devolucion','Devolución')+'</div>'
    +(_fx.cm==='cmp'&&_fx.cl.length?'<div class="cp-cols"><span class="q">Entrega'+esc(dt(e))+'</span><span class="q">Devolución'+esc(dt(d))+'</span></div>':'')
    +h+'<div class="d-acts fx-mt"><button type="button" class="btn-sec" onclick="_fxCClose()">Cerrar</button></div></div>';
  o.scrollTop=0;
  for(const im of o.querySelectorAll('img[data-f]')){try{const s=await _fxImg(im.dataset.a,im.dataset.f);if(s&&document.body.contains(im))im.src=s;}catch(x){}}
}
function _fxCClose(){const o=document.getElementById('fxC');if(o)o.remove();}
// ── Borrar un alquiler o un coche: se borran también sus actas y fotos (en la nube, por la cola)
async function _fxDropBooking(bids){
  for(const bid of bids)for(const fase of ['entrega','devolucion']){
    const aid=_fxAid(bid,fase),a=_fx.A[aid];
    try{
      if(a)for(const f of a.fotos||[]){_fx.pend.delete(f.id);await _fxDel('img',f.id);}
      delete _fx.A[aid];await _fxDel('acta',_uid+'|'+aid);await _fxQDrop(aid);await _fxQ('X:'+aid,{t:'X',id:aid});
    }catch(e){console.warn('[fotos]',e);}
  }
  _fxStat();_fxKick(true);
}
// ── Limpieza a los 6 meses (una vez al día al abrir): alquiler devuelto + fianza cerrada o sin fianza + 6 meses + sin «Conservar»
async function _fxDaily(force){
  if(!_uid)return;
  const day=_uid+'|'+todayStr();
  try{if(!force&&localStorage.getItem('deiros_fx_day')===day)return;}catch(e){}
  // Candidatos en local (sin red): alquileres devueltos, con fianza cerrada y de hace más de 6 meses
  const lim=Date.now()-FX_KEEP_DAYS*864e5,clean=_fxCleanGet(),ids=[];
  (V||[]).forEach(v=>(v.bookings||[]).forEach(b=>{
    if(!b.returned||_fianzaStatus(b)==='pending')return;
    const t=Math.max(Date.parse(b.returnedAt||'')||0,Date.parse(b.fianzaReturnedAt||'')||0);
    if(!t||t>lim)return;
    ['entrega','devolucion'].forEach(fase=>{const aid=_fxAid(b.id,fase);if(!clean.has(aid))ids.push(aid);});
  }));
  const docs=[];
  try{
    for(let i=0;i<ids.length;i+=30){
      const s=await _fxT(db.collection('users').doc(_uid).collection('actas').where(firebase.firestore.FieldPath.documentId(),'in',ids.slice(i,i+30)).get(),20000);
      s.docs.forEach(x=>docs.push({aid:x.id,a:x.data()||{}}));
    }
  }catch(e){_fxErr(e);return;}
  try{localStorage.setItem('deiros_fx_day',day);}catch(e){}
  const bids=new Set(),by={},seen=new Set();
  docs.forEach(({aid,a})=>{seen.add(aid);const F=Array.isArray(a.fotos)?a.fotos:[];if(F.length&&!a.borradas){bids.add(a.bid);(by[a.bid]=by[a.bid]||[]).push(a);if(!a.keep)return;}if(!a.keep)clean.add(aid);});
  ids.forEach(aid=>{if(!seen.has(aid))clean.add(aid);});
  _fxCleanSet(clean);
  const old=[];
  Object.keys(by).forEach(bid=>{
    const L=by[bid];if(L.some(a=>a.keep))return;
    const vb=_fxVB(bid);if(!vb)return; // fotos sin alquiler: nunca se borran solas
    const b=vb.b;if(!b.returned||_fianzaStatus(b)==='pending')return;
    const t=Math.max(Date.parse(b.returnedAt||'')||0,Date.parse(b.fianzaReturnedAt||'')||0);
    if(!t||t>lim)return;
    old.push({bid:bid,kb:L.reduce((n,a)=>n+(Number(a.kb)||0),0),n:L.reduce((n,a)=>n+a.fotos.length,0)});
  });
  _fx.old=old;
  if(old.length)_fxOldNotice(force);
}
function _fxMB(kb){return (Math.round(kb/102.4)/10).toLocaleString('es-ES')+' MB';}
function _fxOldNotice(force){
  let later=0;try{later=Date.parse(localStorage.getItem('deiros_fx_later')||'')||0;}catch(e){}
  if(!force&&later>Date.now())return;
  if(document.getElementById('fxOld')||document.getElementById('backupReminder'))return;
  const n=_fx.old.length,kb=_fx.old.reduce((s,o)=>s+o.kb,0);
  const el=document.createElement('div');el.id='fxOld';el.className='d-toast d-fl warn';el.setAttribute('role','alert');el.innerHTML=ico('camera','20');
  const t=document.createElement('div');t.className='grow';t.textContent='Hay fotos de '+n+(n===1?' alquiler cerrado':' alquileres cerrados')+' hace más de 6 meses ('+_fxMB(kb)+'). No se borra nada sin tu permiso.';
  const r=document.createElement('div');r.className='acts';
  const mk=(x,fn,c)=>{const b=document.createElement('button');b.type='button';b.textContent=x;b.className=c;b.onclick=fn;return b;};
  r.appendChild(mk('Revisar',()=>{el.remove();_fxOldSheet();},'btn-pri'));
  r.appendChild(mk('Más tarde',()=>{el.remove();_fxLater();},'btn-sec'));
  el.appendChild(t);el.appendChild(r);document.body.appendChild(el);
}
function _fxPick(tipo){
  const old=document.getElementById('fxPick');if(old)old.remove();
  const i=FX_T.findIndex(t=>t[0]===tipo);if(i<0){_fxShoot(tipo);return;}
  const el=document.createElement('div');el.id='fxPick';el.className='d-toast d-fl';el.setAttribute('role','dialog');
  const t=document.createElement('div');t.className='grow';t.textContent='Foto '+String(i+1).padStart(2,'0')+' · '+FX_T[i][2];
  const r=document.createElement('div');r.className='acts';
  const mk=(h,fn,c)=>{const b=document.createElement('button');b.type='button';b.innerHTML=h;b.className=c;b.onclick=()=>{el.remove();if(fn)fn();};return b;};
  r.appendChild(mk(ico('camera')+' Cámara',()=>_fxShoot(tipo),'btn-pri'));
  r.appendChild(mk(ico('upload')+' Galería',()=>_fxShoot(tipo,1),'btn-sec'));
  r.appendChild(mk('Cancelar',null,'btn-txt'));
  el.appendChild(t);el.appendChild(r);document.body.appendChild(el);
}
function _fxLater(){try{localStorage.setItem('deiros_fx_later',new Date(Date.now()+7*864e5).toISOString());}catch(e){}}
function _fxOldSheet(){
  const L=_fx.old||[],kb=L.reduce((s,o)=>s+o.kb,0);
  openSheet('<div class="stitle">Fotos antiguas</div>'
    +'<div class="ssub">Alquileres devueltos, con la fianza cerrada, hace más de 6 meses. Se borran las fotos; el acta (km, combustible y notas) se queda. «Conservar» las guarda siempre.</div>'
    +(L.length?L.map(o=>{const vb=_fxVB(o.bid);if(!vb)return '';const b=vb.b;
      return '<div class="ac-r"><div class="t">'+esc(vb.v.name)+(b.clientName?' · '+esc(b.clientName):'')+'</div><span class="chip chip-gray">'+o.n+' fotos</span>'
        +'<div class="s">'+esc(fmtDMY(b.startDate))+' → '+esc(fmtDMY(b.endDate))+' · '+esc(_fxMB(o.kb))+'</div>'
        +'<div class="ac-b"><button type="button" class="btn-sec" onclick="showBookingById(\''+escJs(o.bid)+'\')">'+ico('eye')+' Ver</button><button type="button" class="btn-sec" onclick="_fxKeepOld(\''+escJs(o.bid)+'\')">'+ico('lock')+' Conservar</button></div></div>';}).join('')
      :'<p class="d-hint">No queda nada por borrar.</p>')
    +'<div class="d-acts al-end">'+(L.length?'<button type="button" class="btn-dang" onclick="_fxPurge()">'+ico('trash')+' Borrar las fotos ('+L.length+(L.length===1?' alquiler':' alquileres')+' · '+esc(_fxMB(kb))+')</button>':'')
    +'<button type="button" class="btn-txt" onclick="_fxLater();closeSheet()">Más tarde</button></div>');
}
async function _fxKeepOld(bid){await _fxKeep(bid,true);_fx.old=(_fx.old||[]).filter(o=>o.bid!==bid);_fxOldSheet();}
async function _fxPurge(){
  const L=(_fx.old||[]).slice();_fx.old=[];closeSheet();
  for(const o of L)for(const fase of ['entrega','devolucion']){
    let a=null;try{a=await _fxLoad(o.bid,fase,1);}catch(e){}
    if(!a||a.keep||a.borradas||!(a.fotos||[]).length)continue;
    const aid=_fxAid(o.bid,fase);
    for(const f of a.fotos){await _fxDropFoto(aid,f.id);delete f.th;f.kb=0;}
    a.borradas=new Date().toISOString();await _fxSaveActa(a);
    const cl=_fxCleanGet();cl.add(aid);_fxCleanSet(cl);
  }
  try{localStorage.removeItem('deiros_fx_day');}catch(e){}
  _saveToast('Fotos antiguas borradas: '+L.length+(L.length===1?' alquiler':' alquileres')+'. Las actas se conservan.','w');
  _fxKick(true);
}
// ── Copia de seguridad v4: no incluye estas fotos (se avisa en la hoja y al exportar)
function _fxBackupNote(){
  let st=null;try{st=JSON.parse(localStorage.getItem('deiros_fx_stats')||'null');}catch(e){}
  return '<div id="fxBk">'+_fxBackupNoteIn(st)+'</div>';
}
function _fxBackupNoteIn(st){
  const calc=!!(st&&st.by!=null),tot=calc?(Number(st.by)||0)+(Number(st.main)||0):0,pc=Math.round(tot/FX_FREE_BYTES*100);
  const d=st&&st.at?new Date(st.at):null,fe=d&&!isNaN(d)?d.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'}):'';
  const txt=calc
    ?'Fotos de entrega y devolución en la nube: ≈'+esc(_fxMB(tot/1024))+' de 1 GB (estimado: base64, miniaturas, índices y datos del negocio) · '+(Number(st.f)||0)+(Number(st.f)===1?' foto':' fotos')+' de '+(Number(st.n)||0)+(Number(st.n)===1?' alquiler':' alquileres')+(fe?' · calculado el '+esc(fe):'')+'.'
    :'Espacio de las fotos sin calcular.';
  return '<p class="d-hint aj-h fx-bk">'+ico('camera')+' <span>'+txt+' Se borran 6 meses después de cerrar cada alquiler, siempre con aviso antes.'+(pc>=70?' <b>Queda poco espacio gratuito ('+pc+' %).</b>':'')+'</span></p>'
    +'<button type="button" class="btn-txt" onclick="_fxCalcUi(this)">'+ico('repeat')+' '+(calc?'Actualizar':'Calcular ahora')+'</button>';
}
async function _fxCalcUi(btn){
  if(btn){btn.disabled=true;btn.textContent='Calculando…';}
  try{await _fxCalc();}catch(e){_saveToast('No se pudo calcular el espacio de las fotos.','w');}
  const el=document.getElementById('fxBk');
  if(el){let st=null;try{st=JSON.parse(localStorage.getItem('deiros_fx_stats')||'null');}catch(e){}el.innerHTML=_fxBackupNoteIn(st);}
}
// Calcula el espacio que ocupan las fotos en la nube (solo lo pide el usuario: descarga todas las actas)
async function _fxCalc(){
  const s=await _fxT(db.collection('users').doc(_uid).collection('actas').get(),60000);
  let kb=0,f=0,by=0;const bids=new Set();
  s.docs.forEach(x=>{
    const a=x.data()||{};if(a.borradas)return;
    const F=Array.isArray(a.fotos)?a.fotos:[];
    kb+=Number(a.kb)||0;if(F.length)bids.add(a.bid);by+=3072;
    F.forEach(p=>{f++;by+=Math.ceil((Number(p.kb)||0)*1024/3)*4+FX_OVH+(_fxSrc(p.th)||'').length;});
  });
  const main=_jsonBytes(_cloudPayload((_loadedRev||0)+1));
  try{localStorage.setItem('deiros_fx_stats',JSON.stringify({kb:kb,n:bids.size,f:f,by:by,main:main,at:new Date().toISOString()}));}catch(e){}
}
function _fxBackupToast(){
  let st=null;try{st=JSON.parse(localStorage.getItem('deiros_fx_stats')||'null');}catch(e){}
  const hay=st&&st.by!=null?Number(st.f)>0:st&&st.n!=null?Number(st.n)>0:Object.keys(_fx.A||{}).some(k=>{const a=_fx.A[k];return !_gxIs(k)&&a&&!a.borradas&&(a.fotos||[]).length;})||(V||[]).some(v=>(v.bookings||[]).some(b=>b.delivered));
  const gal=Object.keys(_fx.A||{}).some(k=>_gxIs(k)&&_fx.A[k]&&(_fx.A[k].fotos||[]).length);
  if(!hay&&!gal)return;
  _saveToast(hay?'Copia descargada. Las fotos de entrega y devolución'+(gal?' y las de la galería de los coches':'')+' no van en esta copia: usa «Exportar copia con fotos» si las quieres.':'Copia descargada. Las fotos de la galería de los coches no van en esta copia: usa «Exportar copia con fotos» si las quieres.','w');}
// Copia con fotos: cada elemento {id, acta, imgs:{idFoto:dataURL}}; devuelve {list,fotos,falta}
async function _fxBackupActas(){
  const s=await _fxT(db.collection('users').doc(_uid).collection('actas').get(),60000);
  const A={};s.docs.forEach(x=>{A[x.id]=x.data()||{};});
  const Q=(await _fxAll('q')).filter(i=>i.uid===_uid&&!_gxIs(i.id)),QI={};
  Q.forEach(it=>{if(it.t==='a'&&it.doc){const o=A[it.id];if(it.m&&o){const m=Object.assign({},it.doc),ids=new Set((it.doc.fotos||[]).map(p=>p.id));m.fotos=(it.doc.fotos||[]).concat((o.fotos||[]).filter(p=>!ids.has(p.id)));A[it.id]=m;}else A[it.id]=it.doc;}else if(it.t==='f'&&it.doc)QI[it.fid]=it.doc.img;});
  const list=[];let fotos=0,falta=0;
  for(const aid of Object.keys(A)){
    const acta=JSON.parse(JSON.stringify(A[aid]));delete acta.subida;
    const imgs={};
    if(!acta.borradas)for(const p of (Array.isArray(acta.fotos)?acta.fotos:[])){
      let im=_fxSrc(QI[p.id]);
      if(!im){try{im=_fxSrc(await _fxGet('img',p.id));}catch(e){}}
      if(!im){const d=await _fxT(_fxRef(aid,p.id).get(),20000).catch(()=>null);im=d?_fxSrc((d.data()||{}).img):'';}
      if(im){imgs[p.id]=im;fotos++;}else falta++;
    }
    list.push({id:aid,acta:acta,imgs:imgs});
  }
  return {list:list,fotos:fotos,falta:falta};
}
async function exportDataConFotos(btn){
  if(!_uid||navigator.onLine===false){_saveToast('Hace falta conexión para incluir las fotos.','w');return;}
  const tx=btn?btn.innerHTML:'';
  if(btn){btn.disabled=true;btn.textContent='Preparando fotos…';}
  try{
    const obj=_backupObject(),r=await _fxBackupActas();
    let gr=null;try{gr=await _gxBackupGal();}catch(e){console.warn('[galería]',e);}
    obj.fotosActas=r.list;if(gr)obj.fotosGaleria=gr.list;
    _downloadBackup(obj,'DEIROS_backup_fotos_'+todayStr()+'.json');
    try{localStorage.setItem('deiros_lastBackupAt',new Date().toISOString());}catch(e){}
    const bn=document.getElementById('backupReminder');if(bn)bn.remove();
    const sz=L=>L.reduce((s,e)=>s+Object.keys(e.imgs).reduce((t,k)=>t+e.imgs[k].length,0),0),mb=_fxMB((sz(r.list)+(gr?sz(gr.list):0))/1024),fa=r.falta+(gr?gr.falta:0),nc=gr?gr.list.length:0;
    _saveToast('Copia con fotos descargada (≈'+mb+'): '+r.fotos+' de entrega y devolución'+(gr?' y '+gr.fotos+' de la galería de '+nc+(nc===1?' coche':' coches'):'')+'.'+(fa?' '+fa+(fa===1?' foto no se pudo leer y no va':' fotos no se pudieron leer y no van')+' en la copia.':'')+(gr?'':' La galería de los coches no se pudo leer de la nube y no va en esta copia.'),fa||!gr?'w':'ok');
  }catch(e){console.warn('[fotos]',e);_saveToast('No se pudo preparar la copia con fotos. Prueba de nuevo.','w');}
  finally{if(btn){btn.disabled=false;btn.innerHTML=tx;}}
}
// Restaura las fotos de una copia: van a IndexedDB y a la cola de subida (se unen con las de la nube)
async function _fxRestoreActas(L){
  let n=0,skip=0;
  for(const e of L){
    try{
      if(!_isPlainObject(e)||!_isPlainObject(e.acta)){skip++;continue;}
      const bid=String(e.acta.bid||''),fase=e.acta.fase;
      if(!bid||(fase!=='entrega'&&fase!=='devolucion')||!(/^[A-Za-z0-9_-]{1,120}$/.test(bid)||_fxVB(bid))){skip++;continue;}
      const aid=_fxAid(bid,fase),imgs=_isPlainObject(e.imgs)?e.imgs:{};
      const doc=JSON.parse(JSON.stringify(e.acta));delete doc.subida;doc.bid=bid;doc.fase=fase;
      if(!doc.borradas)doc.borradas=null;
      doc.fotos=Array.isArray(doc.fotos)?doc.fotos.filter(f=>_isPlainObject(f)&&/^[A-Za-z0-9_-]{1,40}$/.test(String(f.id))&&(doc.borradas||_fxSrc(imgs[f.id]))):[];
      doc.fotos.forEach(f=>{if(f.th&&!_fxSrc(f.th))delete f.th;});
      doc.kb=doc.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);
      if(!doc.borradas)for(const f of doc.fotos){
        await _fxPut('img',imgs[f.id],f.id);
        await _fxQ('f:'+aid+'/'+f.id,{t:'f',id:aid,fid:f.id,doc:{v:1,bid:bid,fase:fase,tipo:String(f.tipo||''),at:String(f.at||''),kb:Number(f.kb)||0,img:imgs[f.id]}});
        n++;
      }
      const bs=await _fxBase(aid,await _fxPrevDoc(aid),doc); // PR 18
      _fx.A[aid]=doc;await _fxPut('acta',JSON.parse(JSON.stringify(doc)),_uid+'|'+aid);await _fxQ('a:'+aid,Object.assign({t:'a',id:aid,doc:JSON.parse(JSON.stringify(doc)),m:1},bs));
      _fxCleanDel(aid);
    }catch(er){console.warn('[fotos]',er);skip++;}
  }
  await _fxPendRefresh();_fxKick(true);
  return {n:n,skip:skip};
}
// ── Arranque: sube lo pendiente y revisa la limpieza; al volver la red, se sube solo
function _fxBoot(){
  if(!_uid)return;
  if(_fx.uid!==_uid){_fx.uid=_uid;_fx.A={};_fx.pend=new Set();_fx.sig='';}
  _fx.stop=false;
  _fxPendRefresh().then(_fxFlush).catch(e=>console.warn('[fotos]',e));
  _gxBoot().catch(e=>console.warn('[galería]',e));
  setTimeout(function(){_fxDaily().catch(e=>console.warn('[fotos]',e));},6000);
  try{_fxResume();}catch(e){console.warn('[fotos]',e);} // fallo del 09/12/2026
}
window.addEventListener('online',function(){_fx.stop=false;_fxFlush();});
// ═══════════════════════════════════════════════════════════ GALERÍA DE FOTOS DEL COCHE (#123)
// Autorizado por Rafael (21/11/2026, #123). Nada de esto va en data/main ni en la copia v4:
//   users/{uid}/vehiculos/{idCoche}              → índice: posición 1–8, fecha, tamaño y miniatura (240 px) de cada foto
//   users/{uid}/vehiculos/{idCoche}/fotos/{idFoto} → una foto comprimida (1280 px, JPEG, sin sello) por documento
// Reutiliza lo de #105: compresión (_fxCompress sin sello), cola sin conexión «deiros-fotos» (id «veh:idCoche»), _fxRef, _fxImg y _fxErr.
// La foto de perfil antigua (v.photo: localStorage de cada móvil y copia v4) no se toca: la galería tiene prioridad para mostrar y,
// la primera vez que se abre la ficha con conexión y sin portada, se sube comprimida como foto 1 (una vez por móvil: «deiros_gx_mig»).
// [posición, etiqueta corta, nombre, icono, consejo]
const GX_T=[[1,'Del. izdo.','Esquinazo delantero izquierdo','vx-di','Desde la esquina delantera izquierda: el morro y el lateral izquierdo.'],
  [2,'Del. dcho.','Esquinazo delantero derecho','vx-dd','Desde la esquina delantera derecha: el morro y el lateral derecho.'],
  [3,'Lat. izdo.','Lateral izquierdo','vx-li','De frente al lateral izquierdo, con el coche entero.'],
  [4,'Lat. dcho.','Lateral derecho','vx-ld','De frente al lateral derecho, con el coche entero.'],
  [5,'Tras. izdo.','Esquinazo trasero izquierdo','vx-ti','Desde la esquina trasera izquierda: la trasera y el lateral izquierdo.'],
  [6,'Tras. dcho.','Esquinazo trasero derecho','vx-td','Desde la esquina trasera derecha: la trasera y el lateral derecho.'],
  [7,'Int. del.','Interior delantero','vx-id','Desde la puerta del conductor: asientos delanteros, volante y salpicadero.'],
  [8,'Int. tras.','Interior trasero','vx-it','Desde una puerta trasera: los asientos de atrás.']];
let _gx={uid:null,ld:new Set(),net:new Set(),err:{},full:{},vid:null,pos:0,vp:1,busy:false,mg:false,csig:'',sv:null,sf:{},ss:0};
function _gxId(vid){return 'veh:'+String(vid).replace(/\//g,'_');}
function _gxIs(id){return /^veh:/.test(String(id||''));}
function _gxNew(vid){return {v:1,vid:vid,kb:0,fotos:[]};}
function _gxMigGet(){try{const a=JSON.parse(localStorage.getItem('deiros_gx_mig')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}
function _gxMig(vid){return _gxMigGet().has(_uid+'|'+vid);}
function _gxMigSet(vid){const s=_gxMigGet();s.add(_uid+'|'+vid);try{localStorage.setItem('deiros_gx_mig',JSON.stringify([...s].slice(-500)));}catch(e){}}
// Foto antigua del coche (v.photo), solo si aún no ha pasado a la galería en este móvil
function _gxOld(v){return v&&typeof v.photo==='string'&&/^data:image\//.test(v.photo)&&!_gxMig(v.id)?v.photo:'';}
// Portada para Flota y ficha: la foto 1 de la galería; si no hay, la foto antigua
function _gxCover(v){const g=_fx.A[_gxId(v.id)],f=g&&(g.fotos||[]).find(x=>x.pos===1);return f?_fxSrc(f.th):_gxOld(v);}
function _gxCvKey(v){const g=_fx.A[_gxId(v.id)],f=g&&(g.fotos||[]).find(x=>x.pos===1);return f?f.id:_gxOld(v)?'old':'';}
// ── Cargar: memoria → cambios pendientes en el móvil → nube (sin red, la última copia del móvil)
async function _gxLoad(vid,net){
  const id=_gxId(vid);
  if(!net&&_gx.ld.has(id))return _fx.A[id]||null;
  let c=null,pend=false;
  try{c=await _fxGet('acta',_uid+'|'+id)||null;pend=!!(await _fxGet('q',_uid+'|a:'+id));}catch(e){}
  let g=c;
  if(!pend){
    try{const s=await _fxT(_fxRef(id).get(),12000);g=s.exists?(s.data()||null):null;if(!(s.metadata&&s.metadata.fromCache))_gx.net.add(id);
      if(g)_fxPut('acta',JSON.parse(JSON.stringify(g)),_uid+'|'+id).catch(()=>{});else if(c)_fxDel('acta',_uid+'|'+id).catch(()=>{});}
    catch(e){_fxErr(e);if(!c)throw e;}
  }
  if(g&&!Array.isArray(g.fotos))g.fotos=[];
  _fx.A[id]=g;_gx.ld.add(id);delete _gx.err[id];return g;
}
// Sin red y sin copia en el móvil: el índice nuevo se marca para unirse con el de la nube al subir (no lo pisa)
async function _gxDoc(vid){const id=_gxId(vid);if(!_gx.ld.has(id)){try{await _gxLoad(vid);}catch(e){_fx.unk.add(id);_gx.ld.add(id);}}return _fx.A[id]||(_fx.A[id]=_gxNew(vid));}
async function _gxSave(g){
  const id=_gxId(g.vid);
  g.fotos.sort((p,q)=>p.pos-q.pos);g.kb=g.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);
  _fx.A[id]=g;_gx.ld.add(id);
  const doc=JSON.parse(JSON.stringify(g));delete doc.subida;
  const q=await _fxGet('q',_uid+'|a:'+id).catch(()=>null); // índice aún sin subir: se conservan su «m» y las fotos restauradas de una copia (#126)
  const bs=await _fxBase(id,await _fxPrevDoc(id),doc); // PR 18
  await _fxPut('acta',doc,_uid+'|'+id);
  await _fxQ('a:'+id,Object.assign({t:'a',id:id,doc:doc,m:_fx.unk.has(id)||(q&&q.m)?1:0},q&&q.r?{r:q.r}:{},bs));
}
// Una foto en su posición (si ya había una, la sustituye): imagen en el móvil + cola de subida. Fecha: la de la foto (galería) o ahora (cámara).
async function _gxPut(g,pos,file){
  const gid=_gxId(g.vid),lm=Number(file.lastModified)||0,now=(lm>0&&lm<=Date.now())?new Date(lm):new Date(),c=await _fxCompress(file,'');
  const old=g.fotos.find(f=>f.pos===pos),f={id:uid(),pos:pos,at:now.toISOString(),kb:c.kb,th:c.th};
  await _fxPut('img',c.img,f.id);
  await _fxQ('f:'+gid+'/'+f.id,{t:'f',id:gid,fid:f.id,doc:{v:1,vid:g.vid,pos:pos,at:f.at,kb:c.kb,img:c.img}});
  _fx.pend.add(f.id);_fx.sig='*';_gx.full[f.id]=c.img; // sig: la próxima revisión de la cola repinta (quita el reloj al subir)
  if(old){g.fotos=g.fotos.map(x=>x.id===old.id?f:x);delete _gx.full[old.id];await _fxDropFoto(gid,old.id);}else g.fotos.push(f);
}
// ── Hacer la foto (cámara) o elegirla (galería: varias a la vez rellenan los huecos vacíos en orden)
function _gxShoot(pos,gal){
  if(_gx.busy)return;_gx.pos=pos;
  let i=document.getElementById('gxFile');
  if(!i){i=document.createElement('input');i.type='file';i.accept='image/*';i.id='gxFile';i.style.display='none';
    i.onchange=function(){const L=Array.from(i.files||[]);i.value='';if(L.length)_gxAdd(L);};document.body.appendChild(i);}
  if(gal){i.removeAttribute('capture');i.multiple=true;}else{i.setAttribute('capture','environment');i.multiple=false;}
  i.click();
}
async function _gxAdd(L){
  const vid=_gx.vid,pos=_gx.pos;if(!vid||!pos||!(V||[]).some(x=>x.id===vid))return;
  _gx.busy=true;if(document.getElementById('gxV'))_gxV();
  let n=0,bad='';
  try{
    const g=await _gxDoc(vid),has=p=>g.fotos.some(f=>f.pos===p),rep=has(pos);
    const P=rep?[pos]:GX_T.map(t=>(pos-2+t[0])%8+1).filter(p=>!has(p)),N=Math.min(L.length,P.length);
    for(let k=0;k<N;k++){try{await _gxPut(g,P[k],L[k]);n++;}catch(e){bad=e&&e.message?e.message:String(e);}}
    if(n)await _gxSave(g);
    if(bad)_saveToast('No se ha podido guardar '+(N-n===1?'una foto':(N-n)+' fotos')+': '+bad);
    if(L.length>N)_saveToast('Caben 8 fotos por coche: se han guardado '+n+' de '+L.length+'.','w');
    if(!rep&&n){const nx=GX_T.map(t=>(P[N-1]-1+t[0])%8+1).find(p=>!has(p));_gx.vp=nx||P[N-1];} // al siguiente hueco vacío
  }catch(e){_saveToast('No se ha podido guardar la foto: '+(e&&e.message?e.message:e));}
  finally{_gx.busy=false;if(document.getElementById('gxV'))_gxV();_gxRepaint();_fxStat();_fxKick(true);}
}
async function _gxRemove(vid,pos){
  if(!await uiConfirm(pos===1?'¿Borrar la portada?':'¿Borrar esta foto?'))return;
  const gid=_gxId(vid),g=_fx.A[gid],f=g&&g.fotos.find(x=>x.pos===pos);if(!f)return;
  g.fotos=g.fotos.filter(x=>x.id!==f.id);delete _gx.full[f.id];
  await _fxDropFoto(gid,f.id);await _gxSave(g);
  if(document.getElementById('gxV'))_gxV();_gxRepaint();_fxStat();_fxKick(true);
}
// ── Ficha del coche (pestaña Info): portada en grande, 8 huecos con su icono y «Enviar fotos»
function _gxSecH(v){return '<div class="gx" id="gxSec" data-vid="'+esc(v.id)+'">'+_gxHtml(v)+'</div>';}
function _gxTile(vid,t,f){
  const im=f?_fxSrc(f.th):'',pend=f&&_fx.pend.has(f.id),n=String(t[0]).padStart(2,'0');
  return '<button type="button" class="ph-t'+(f?' ok':'')+'" onclick="_gxView(\''+escJs(vid)+'\','+t[0]+')" aria-label="'+esc(n+' '+t[2]+(f?'':' · sin foto'))+'">'
    +'<span class="f">'+(im?'<img src="'+esc(im)+'" alt="">':ico(t[3],null,'vx'))
    +(pend?'<span class="phk p">'+ico('clock')+'</span>':'')+(f&&t[0]===1?'<span class="phr">Portada</span>':'')+'</span>'
    +'<span class="l"><em>'+n+'</em>'+esc(t[1])+'</span></button>';
}
function _gxHtml(v){
  const id=_gxId(v.id),g=_fx.A[id],F=(g&&g.fotos)||[],n=F.length,pn=F.filter(f=>_fx.pend.has(f.id)).length,cv=F.find(f=>f.pos===1),old=cv?'':_gxOld(v);
  const ld=_gx.ld.has(id)||(id in _fx.A),er=_gx.err[id],A=escJs(v.id);
  let h='';
  if(cv||old)h+='<button type="button" class="gx-cv" onclick="_gxView(\''+A+'\',1)" aria-label="Ver la portada"><img id="gxCvImg"'+(cv?' data-f="'+esc(cv.id)+'"':'')+' src="'+esc(cv?(_gx.full[cv.id]||_fxSrc(cv.th)):old)+'" alt=""></button>';
  h+='<div class="al-h gx-h"><h3>Fotos del coche</h3><span class="q">'+(ld?n+' de 8'+(pn?' · '+pn+' sin subir':''):'Cargando…')+'</span></div>';
  if(er)h+='<p class="ph-w fx-mb">'+ico('alert')+'<span>'+(er==='p'?'Firebase no deja leer las fotos de la galería: revisa las reglas (issue #123).':'Sin conexión: no se ven las fotos ya subidas. Las nuevas se guardan en el móvil y se suben solas.')+'</span></p>';
  else if(old)h+='<p class="d-hint fx-mb">La foto que tenía el coche pasará a ser la portada (foto 1) en cuanto haya conexión.</p>';
  else if(ld&&!n)h+='<p class="d-hint fx-mb">Toca un hueco para hacer o elegir la foto. La 1 es la portada.</p>';
  h+='<div class="ph-g gx-g">'+GX_T.map(t=>_gxTile(v.id,t,F.find(f=>f.pos===t[0]))).join('')+'</div>';
  h+='<div class="gx-b"><button type="button" class="btn-sec" onclick="_gxSend(\''+A+'\')"'+(n?'':' disabled')+'>'+ico('send')+' Enviar fotos</button></div>';
  return h;
}
// Portada en grande: miniatura al momento y, cuando llega, la foto de 1280 px (del móvil o de la nube)
function _gxCvFull(v){
  const gid=_gxId(v.id),g=_fx.A[gid],f=g&&(g.fotos||[]).find(x=>x.pos===1);if(!f||_gx.full[f.id]||!document.getElementById('gxCvImg'))return;
  _fxImg(gid,f.id).then(s=>{if(!s)return;_gx.full[f.id]=s;const i=document.getElementById('gxCvImg');if(i&&i.dataset.f===f.id)i.src=s;}).catch(()=>{});
}
function _gxRepaint(){
  const s=document.getElementById('gxSec');
  if(s){const v=(V||[]).find(x=>x.id===s.dataset.vid);if(v){s.innerHTML=_gxHtml(v);_gxCvFull(v);}}
  _gxCovers();
}
// Flota: si ha cambiado alguna portada y la lista está a la vista, se vuelve a pintar
function _gxCovers(){
  const sig=(V||[]).map(v=>v.id+':'+_gxCvKey(v)).join('|');if(sig===_gx.csig)return;
  _gx.csig=sig;
  if(CV==='vehicles'&&!AV&&document.getElementById('flota-results'))renderListBody();
}
// Al pintar la ficha (renderDetail): carga la galería y, si toca, pasa la foto antigua a portada
async function _gxMount(vid){
  const id=_gxId(vid);
  if(!_gx.ld.has(id)){try{await _gxLoad(vid);}catch(e){_gx.err[id]=String(e&&e.code||'')==='permission-denied'?'p':'n';}}
  const s=document.getElementById('gxSec');if(s&&s.dataset.vid===vid)_gxRepaint();else _gxCovers();
  const v=(V||[]).find(x=>x.id===vid);if(v&&!_gx.err[id])_gxMigrate(v);
}
function _gxBlob(u){const m=/^data:([^;,]+)?(;base64)?,(.*)$/.exec(String(u||''));if(!m)throw new Error('foto antigua no válida');const s=m[2]?atob(m[3]):decodeURIComponent(m[3]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Blob([a],{type:m[1]||'image/jpeg'});}
// Foto antigua → portada: solo si la nube acaba de confirmar que no hay portada (con conexión). v.photo, localStorage y la copia v4 no cambian.
async function _gxMigrate(v){
  const id=_gxId(v.id);if(_gx.mg||!_gxOld(v)||!_gx.net.has(id))return;
  const g=_fx.A[id];
  if(g&&(g.fotos||[]).some(f=>f.pos===1)){_gxMigSet(v.id);_gxRepaint();return;}
  _gx.mg=true;
  try{
    const ng=g||(_fx.A[id]=_gxNew(v.id));
    _fx.unk.add(id); // por si otro móvil subió portada después de leer la nube: al subir, unir con la nube en vez de pisarla
    await _gxPut(ng,1,_gxBlob(v.photo));await _gxSave(ng);_gxMigSet(v.id);
    _gxRepaint();_fxStat();_fxKick(true);
    _saveToast('La foto que tenía el coche es ahora la portada de su galería.','ok');
  }catch(e){console.warn('[galería]',e);}
  finally{_gx.mg=false;}
}
// ── Visor: recorre los 8 huecos; con foto: ver, repetir, elegir otra o borrar; vacío: icono, consejo, Cámara y Galería
function _gxView(vid,pos){_gx.vid=vid;_gx.vp=pos;_gxV();}
function _gxVGo(d){if(_gx.busy)return;_gx.vp=(_gx.vp-1+d+8)%8+1;_gxV();}
function _gxVClose(){const o=document.getElementById('gxV');if(o)o.remove();}
function _gxV(){
  const v=(V||[]).find(x=>x.id===_gx.vid);if(!v){_gxVClose();return;}
  const gid=_gxId(v.id),g=_fx.A[gid],t=GX_T[_gx.vp-1],f=((g&&g.fotos)||[]).find(x=>x.pos===t[0]),n=String(t[0]).padStart(2,'0'),A=escJs(v.id),dis=_gx.busy?' disabled':'';
  let o=document.getElementById('gxV');
  if(!o){o=document.createElement('div');o.id='gxV';o.className='fx-v';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','Foto del coche');document.body.appendChild(o);}
  const when=f?'Hecha el '+fmtDMY(ymd(new Date(f.at)))+' · '+_fxHM(f.at)+(_fx.pend.has(f.id)?' · sin subir':''):'Hueco vacío';
  o.innerHTML='<div class="fx-in"><div class="d-ch"><span class="q ac">'+esc(n+' de 08'+(t[0]===1?' · Portada':''))+'</span><button type="button" class="d-ib" aria-label="Cerrar" onclick="_gxVClose()">'+ico('close')+'</button></div>'
    +'<div><div class="stitle">'+esc(t[2])+'</div><div class="d-meta">'+esc(v.name+' · '+v.plate)+'</div></div>'
    +(f?'<button type="button" class="as-btn fx-vi" onclick="this.classList.toggle(\'z\')"><img id="gxVImg" src="'+esc(_gx.full[f.id]||_fxSrc(f.th))+'" alt="'+esc(t[2])+'"/></button>'
      :'<div class="gx-ve">'+ico(t[3],'88','vx')+'<span>'+esc(t[4])+'</span></div>')
    +'<div class="fx-nav"><button type="button" class="d-ib" aria-label="Hueco anterior" onclick="_gxVGo(-1)"'+dis+'>'+ico('arrow-left')+'</button><span class="q">'+esc(_gx.busy?'Guardando…':when)+'</span><button type="button" class="d-ib" aria-label="Hueco siguiente" onclick="_gxVGo(1)"'+dis+'>'+ico('chevron')+'</button></div>'
    +'<div class="d-acts"><div class="two"><button type="button" class="'+(f?'btn-sec':'btn-pri')+'" onclick="_gxShoot('+t[0]+')"'+dis+'>'+ico('camera')+' '+(f?'Repetir':'Cámara')+'</button><button type="button" class="btn-sec" onclick="_gxShoot('+t[0]+',1)"'+dis+'>'+ico('upload')+' Galería</button></div>'
    +(f?'<button type="button" class="btn-dang" onclick="_gxRemove(\''+A+'\','+t[0]+')"'+dis+'>'+ico('trash')+' Borrar foto</button>':'')
    +'<button type="button" class="btn-txt" onclick="_gxVClose()">Cerrar</button></div></div>';
  if(f&&!_gx.full[f.id])_fxImg(gid,f.id).then(s=>{if(!s)return;_gx.full[f.id]=s;const i=document.getElementById('gxVImg');if(i&&_gx.vid===v.id&&_gx.vp===t[0])i.src=s;}).catch(()=>{});
}
// ── «Enviar fotos»: hoja con las fotos marcadas (todas) y las matrículas tapadas (#172); cada fichero se prepara antes del último toque para compartir en el mismo toque
function _gxMark(c){
  const x=c.getContext('2d'),fs=Math.max(14,Math.round(Math.max(c.width,c.height)*0.026)),p=Math.round(fs*0.75);
  x.save();x.font='800 '+fs+'px Syne,sans-serif';if('letterSpacing' in x)x.letterSpacing=Math.round(fs*0.12)+'px';
  x.textAlign='right';x.textBaseline='alphabetic';x.shadowColor='rgba(0,0,0,.5)';x.shadowBlur=Math.round(fs/3);x.fillStyle='rgba(255,255,255,.72)';
  x.fillText('DEIROS',c.width-p,c.height-p);x.restore();
}
// La foto de 1280 px que se envía: matrículas tapadas (B: recuadros relativos; vacío o null = sin tapar, #172) y sello «DEIROS»
async function _gxFile(v,f,B){
  const im=await _mtImg(v,f);
  const c=_fxCanvas(im,im.naturalWidth,im.naturalHeight,1280);if(B&&B.length)_mtCensor(c,B);_gxMark(c);
  const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.82));if(!b)throw new Error('no se pudo preparar');
  const N=s=>String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9-]+/g,'_').replace(/^_+|_+$/g,'');
  return new File([b],'Deiros-'+(N(v.name)||'coche')+'-'+String(f.pos).padStart(2,'0')+'.jpg',{type:'image/jpeg',lastModified:Date.parse(f.at)||Date.now()});
}
// Hoja: selector «Tapar matrículas / Sin tapar» (siempre empieza en tapar), cada foto con su etiqueta de matrículas (toca → editor)
// y la barra de abajo. Se busca en orden y cada fichero se prepara en cuanto su foto está lista, para compartir en el mismo toque.
function _gxSend(vid){
  const v=(V||[]).find(x=>x.id===vid);if(!v)return;
  const g=_fx.A[_gxId(vid)],F=((g&&g.fotos)||[]).slice().sort((p,q)=>p.pos-q.pos);if(!F.length)return;
  _gx.sv=vid;_gx.sf={};++_gx.ss;_mtStart(F);
  openSheet('<div class="d-ch al-ch"><span class="q ac">Galería</span><span class="q">'+F.length+' de 8</span></div>'
    +'<div class="stitle">Enviar fotos</div><div class="d-meta">'+esc(v.name)+' · '+esc(v.plate)+'</div>'
    +'<p class="d-hint fx-mb">Quita las que no quieras enviar. Salen en grande, con un sello discreto «DEIROS» y las matrículas tapadas. Toca la etiqueta de una foto para revisar sus recuadros; los revisados se guardan al enviar y valen para la próxima vez.</p>'
    +'<div class="d-seg" id="mtSeg" role="group" aria-label="Matrículas"><button type="button" aria-pressed="true" onclick="_mtMode(1)">'+ico('eye-off')+' Tapar matrículas</button><button type="button" aria-pressed="false" onclick="_mtMode(0)">'+ico('eye')+' Sin tapar</button></div>'
    +'<div class="ph-g gx-g" id="gxSG">'+F.map(f=>{const t=GX_T[f.pos-1]||GX_T[0];return '<div class="mt-c"><label class="ph-t ok gx-ck"><input type="checkbox" checked data-p="'+f.pos+'" onchange="_gxSendBar()" aria-label="'+esc(String(f.pos).padStart(2,'0')+' '+t[2])+'"/>'
      +'<span class="f"><img src="'+esc(_fxSrc(f.th))+'" alt="" data-f="'+esc(f.id)+'"><span class="phk">'+ico('check')+'</span></span><span class="l"><em>'+String(f.pos).padStart(2,'0')+'</em>'+esc(t[1])+'</span></label>'
      +'<button type="button" class="mt-tag" id="mtT'+f.pos+'" onclick="_mtEdit('+f.pos+')"></button></div>';}).join('')+'</div>'
    +'<div class="ph-bar" id="gxSB"></div>');
  F.forEach(f=>{_mtTag(f);_mtThumb(f);});_gxSendBar();_mtKick();
}
function _gxSendBar(){
  const el=document.getElementById('gxSB');if(!el)return;
  const I=[...document.querySelectorAll('#gxSG input')];
  I.forEach(i=>{if(_gx.sf[i.dataset.p]===null&&!i.disabled){i.checked=false;i.disabled=true;}});
  const C=I.filter(i=>i.checked),n=C.length,P=C.map(i=>Number(i.dataset.p)),bad=I.filter(i=>i.disabled).length,all=n===I.length-bad;
  const busy=_mt.tap?P.filter(p=>_mtS(p).s==='busy').length:0,rv=_mt.tap?P.filter(p=>_mtRev(_mtS(p))):[],w=P.filter(p=>!_mtReady(p)).length;
  let t,on='_gxSendGo()',ok=n>0&&!w,ic='send';
  if(!n)t='Marca alguna foto';
  else if(busy&&_mt.ld)t='Preparando el detector… '+_mt.pct+' %';
  else if(busy)t='Buscando matrículas… '+(n-busy)+' de '+n;
  else if(rv.length){t='Revisa '+(rv.length===1?'1 foto':rv.length+' fotos')+' para enviar';on='_mtEdit('+rv[0]+')';ok=true;ic='alert';}
  else if(w)t='Preparando '+(n-w)+' de '+n+'…';
  else{t='Enviar '+n+(n===1?' foto':' fotos')+(_mt.tap?'':' sin tapar');if(!_mt.tap)ic='eye';}
  const W=[];
  if(_mt.tap&&_mt.fail)W.push(_mt.fail);
  if(rv.length)W.push(rv.length===1?'Una foto tiene una matrícula dudosa o sin buscar: ábrela, ajusta los recuadros y pulsa «Listo».':rv.length+' fotos tienen una matrícula dudosa o sin buscar: ábrelas, ajusta los recuadros y pulsa «Listo».');
  if(bad)W.push((bad===1?'Una foto no está':bad+' fotos no están')+' en este móvil y sin conexión no se '+(bad===1?'puede':'pueden')+' leer.');
  el.innerHTML='<button type="button" class="btn-pri'+(rv.length?' mt-rv':'')+'" onclick="'+on+'"'+(ok?'':' disabled')+'>'+ico(ic)+' '+t+'</button>'
    +W.map(x=>'<p class="ph-w">'+ico('alert')+'<span>'+esc(x)+'</span></p>').join('')
    +'<div class="row"><button type="button" class="btn-txt" onclick="_gxSendAll()">'+(all?'Quitar todas':'Marcar todas')+'</button><button type="button" class="btn-txt" onclick="closeSheet()">Cancelar</button></div>';
}
function _gxSendAll(){const I=[...document.querySelectorAll('#gxSG input:not(:disabled)')],on=!I.every(i=>i.checked);I.forEach(i=>{i.checked=on;});_gxSendBar();}
function _gxDl(L){
  L.forEach((f,k)=>setTimeout(()=>{const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);},k*400));
  _saveToast('Este navegador no deja compartir fotos: se descargan ('+L.length+(L.length===1?' foto).':' fotos).'),'w');
}
// Comparte en el mismo toque (los ficheros ya están listos); si no se puede compartir o falla, se descargan.
// No sigue si falta algún fichero o, con «Tapar matrículas», si alguna foto marcada está en «Revisa» (abre el editor en esa foto).
function _gxSendGo(){
  const v=(V||[]).find(x=>x.id===_gx.sv);if(!v)return;
  const P=[...document.querySelectorAll('#gxSG input:checked')].map(i=>Number(i.dataset.p));if(!P.length||P.some(p=>!_mtReady(p)))return;
  const rv=_mt.tap?P.filter(p=>_mtRev(_mtS(p))):[];if(rv.length){_mtEdit(rv[0]);return;}
  const L=P.map(p=>_gx.sf[p]).filter(Boolean);if(!L.length)return;
  if(_mt.tap)_mtPersist(v.id); // #172 PR 2: guarda los recuadros revisados (no espera: se comparte en el mismo toque)
  let can=false;try{can=typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:L});}catch(e){}
  if(!can){_gxDl(L);closeSheet();return;}
  navigator.share({files:L,title:v.name}).then(()=>closeSheet()).catch(e=>{if(!e||e.name!=='AbortError'){_gxDl(L);closeSheet();}});
}
// ═══════════════════════════════════════════════════════════ MATRÍCULAS TAPADAS AL «ENVIAR FOTOS» (#172)
// Solo en la galería del coche; las fotos de entrega y devolución (actas) no se tapan. La foto guardada no cambia: se tapa el
// fichero que se envía. Detector en el móvil, sin mandar fotos a nadie: YOLOv9-t de matrículas (open-image-models, MIT; ver
// modelos/NOTICE.txt) en modelos/matriculas.onnx y onnxruntime-web 1.31.1 (MIT, WASM, 1 hilo) desde jsDelivr con versión fija.
// Se descargan la primera vez (≈ 12 MB) y, tras comprobar su SHA-256, se guardan en la Cache API «deiros-detector-v1»: después
// funciona sin conexión. Si no se pueden descargar (sin red la primera vez) o no coinciden, las fotos 1–6 quedan en «Revisa».
// Recuadros: {x,y,w,h} relativos (0–1) a la foto, con el margen ya puesto (lo que se ve es lo que se tapa); c = confianza.
// Estado por foto (_mt.B[idFoto]): s = busy (por buscar) · ok · dud (alguna < 50 %) · none · err (sin detector) · int (interior,
// no se busca) · man (cambiada a mano antes de buscar) · sv (guardada en fotos[i].mat, PR 2); rev = revisada en el editor.
const MT_CFG={ort:'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs',
  wasm:'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm',model:'modelos/matriculas.onnx',
  sha:{ort:'51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd',wasm:'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',model:'746fdd358ec110418775d7c9d8d07910d48b1a21471f92bf4421f6510d6daade'},
  kb:{ort:77,wasm:14501,model:7617},cache:'deiros-detector-v1',S:512,thr:0.25,dud:0.5,mx:0.12,my:0.25,max:6,auto:6};
let _mt={ort:null,ses:null,p:null,ld:false,pct:0,fail:'',run:false,again:false,t:null,F:[],B:{},img:{},ver:{},fv:{},tap:true,ep:0,sel:-1,zoom:false,view:false,drag:null};
// ── PR 2 (#172): los recuadros revisados se guardan en fotos[i].mat del índice de la galería (users/{uid}/vehiculos/{idCoche}):
//   mat = {rev:true, b:[{x,y,w,h}, …]} (relativos 0–1, 4 decimales, como mucho 6; b:[] = revisada sin matrículas). Se escribe al
//   enviar con «Tapar matrículas» (_mtPersist) y se lee al abrir la hoja (_mtSaved); un «mat» no válido se ignora (se busca como siempre).
function _mtR4(n){return Math.round(Math.min(1,Math.max(0,Number(n)||0))*10000)/10000;}
function _mtMat(s){return {rev:true,b:((s&&s.b)||[]).slice(0,MT_CFG.max).map(b=>{const x=_mtR4(b.x),y=_mtR4(b.y);return {x:x,y:y,w:Math.min(_mtR4(b.w),_mtR4(1-x)),h:Math.min(_mtR4(b.h),_mtR4(1-y))};})};}
function _mtFromMat(m){
  if(!m||typeof m!=='object'||m.rev!==true||!Array.isArray(m.b)||m.b.length>MT_CFG.max)return null;
  const ok=b=>b&&['x','y','w','h'].every(k=>typeof b[k]==='number'&&b[k]>=0&&b[k]<=1)&&b.w>0&&b.h>0&&b.x+b.w<=1.0001&&b.y+b.h<=1.0001;
  return m.b.every(ok)?{rev:true,b:m.b.map(b=>({x:b.x,y:b.y,w:b.w,h:b.h}))}:null;
}
function _mtSaved(f){return _mtFromMat(f&&f.mat);}
function _mtKey(m){return m?JSON.stringify(_mtMat(m)):'';}
// Al enviar con «Tapar matrículas»: cada foto revisada de la hoja cuyo «mat» ha cambiado se guarda en el índice con _gxSave (este
// móvil + cola «deiros-fotos»: sin red se sube sola al volver). Si la foto ya no está (sustituida o borrada), no se guarda nada.
function _mtPersist(vid){
  const g=_fx.A[_gxId(vid)];if(!g||!Array.isArray(g.fotos))return 0;let n=0;
  (_mt.F||[]).forEach(f=>{const s=_mt.B[f.id],x=g.fotos.find(y=>y&&y.id===f.id);if(!s||!x||!s.rev||s.s==='busy')return;
    if(_mtKey(s)===_mtKey(_mtFromMat(x.mat)))return;x.mat=_mtMat(s);n++;});
  if(n){if(!g.vid)g.vid=vid;_gxSave(g).then(()=>{_fxStat();_fxKick(true);}).catch(e=>console.warn('[matrículas]',e));}
  return n;
}
// ── Estado de la hoja
function _mtStart(F){
  clearTimeout(_mt.t);
  Object.assign(_mt,{F:F,B:{},img:{},ver:{},fv:{},tap:true,fail:'',again:false,ep:0,sel:-1,zoom:false,view:false,drag:null});
  F.forEach(f=>{const sv=_mtSaved(f);_mt.B[f.id]=sv?{b:sv.b,s:'sv',rev:true}:{b:[],s:f.pos>MT_CFG.auto?'int':'busy',rev:false};_mt.ver[f.id]=0;});
}
function _mtF(p){return (_mt.F||[]).find(f=>f.pos===Number(p))||null;}
function _mtS(p){const f=_mtF(p);return (f&&_mt.B[f.id])||{b:[],s:'none',rev:true};}
function _mtRev(s){return !!s&&!s.rev&&(s.s==='dud'||s.s==='err');}
function _mtWant(p){const f=_mtF(p);return _mt.tap&&f?_mt.ver[f.id]:-1;} // versión de fichero que hace falta (-1: sin tapar)
function _mtReady(p){return !!_gx.sf[p]&&_mt.fv[p]===_mtWant(p);}
function _mtLive(seq){const s=document.getElementById('SH');return _gx.ss===seq&&!!document.getElementById('gxSG')&&!!s&&s.classList.contains('open');}
function _mtImg(v,f){
  if(_mt.img[f.id])return _mt.img[f.id];
  const p=_fxImg(_gxId(v.id),f.id).then(src=>{if(!src)throw new Error('sin foto');return new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(new Error('imagen no válida'));i.src=src;});});
  _mt.img[f.id]=p;p.catch(()=>{if(_mt.img[f.id]===p)delete _mt.img[f.id];});return p;
}
// Bucle de la hoja: busca en orden (fotos 1–6) y prepara cada fichero (tapado o sin tapar) en cuanto su foto está lista
function _mtKick(){_mt.again=true;if(!_mt.run)_mtLoop();}
async function _mtLoop(){
  _mt.run=true;
  try{
    while(_mt.again){
      _mt.again=false;const seq=_gx.ss,v=(V||[]).find(x=>x.id===_gx.sv);if(!v||!_mtLive(seq))break;
      for(const f of _mt.F.slice()){
        if(!_mtLive(seq))break;
        let im=null;try{im=await _mtImg(v,f);}catch(e){console.warn('[galería]',e);}
        if(!_mtLive(seq))break;
        const s=_mt.B[f.id];
        if(!im){_gx.sf[f.pos]=null;if(s.s==='busy')s.s='none';_mtTag(f);_gxSendBar();continue;}
        if(s.s==='busy'&&_mt.tap){ // con «Sin tapar» no se busca (se buscará si se vuelve a «Tapar»)
          let R=null;
          if(!_mt.fail){try{R=await _mtDetect(im);}catch(e){console.warn('[matrículas]',e);if(!_mt.ses)_mt.fail=_mtFailTxt(e);}}
          if(!_mtLive(seq))break;
          if(s.s==='busy'){s.b=R||[];s.s=!R?'err':!R.length?'none':R.some(b=>b.c<MT_CFG.dud)?'dud':'ok';_mt.ver[f.id]++;}
          if(_mt.fail)_mt.F.forEach(x=>{const y=_mt.B[x.id];if(y.s==='busy'){y.s='err';_mtTag(x);}});
          _mtTag(f);_mtThumb(f);_gxSendBar();
        }
        const want=_mtWant(f.pos);if(_mtReady(f.pos))continue;
        let r=null;try{r=await _gxFile(v,f,want>=0?s.b:null);}catch(e){console.warn('[galería]',e);}
        if(!_mtLive(seq))break;
        if(want===_mtWant(f.pos)){_gx.sf[f.pos]=r;_mt.fv[f.pos]=want;}else _mt.again=true;
        _gxSendBar();
      }
    }
  }finally{_mt.run=false;}
  clearTimeout(_mt.t);_mt.t=setTimeout(_mtFree,60000); // sin uso un minuto: se libera la memoria del detector
}
function _mtFree(){if(_mt.run)return;if(_mt.ses){try{_mt.ses.release();}catch(e){}_mt.ses=null;}const s=document.getElementById('SH');if(!s||!s.classList.contains('open')||!document.getElementById('gxSG'))_mt.img={};}
function _mtFailTxt(e){
  const m=String((e&&e.message)||'');
  if(/huella/.test(m))return 'El detector de matrículas descargado no es el esperado y no se usa. Marca las matrículas a mano o envía sin tapar.';
  if(navigator.onLine===false||/descarg|fetch|network|Failed/i.test(m))return 'No se ha podido descargar el detector de matrículas (hace falta conexión la primera vez). Marca las matrículas a mano o envía sin tapar.';
  return 'El detector de matrículas no funciona en este móvil. Marca las matrículas a mano o envía sin tapar.';
}
// ── Detector: ficheros de la caché (o de la red, con su SHA-256) y sesión de onnxruntime-web
async function _mtHex(buf){const h=await crypto.subtle.digest('SHA-256',buf);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function _mtGet(k,url,prog){
  const key='https://deiros.detector/'+k+'/'+MT_CFG.sha[k];let c=null;
  try{c=await caches.open(MT_CFG.cache);const r=await c.match(key);if(r){const b=await r.arrayBuffer();if(await _mtHex(b)===MT_CFG.sha[k])return b;await c.delete(key);}}catch(e){c=null;}
  let r;try{r=await fetch(url,{cache:'no-cache'});}catch(e){throw new Error('No se pudo descargar '+k);}
  if(!r.ok)throw new Error('No se pudo descargar '+k+' ('+r.status+')');
  let b;
  if(r.body&&r.body.getReader){const rd=r.body.getReader(),L=[];let n=0;for(;;){const x=await rd.read();if(x.done)break;L.push(x.value);n+=x.value.length;prog(n);}
    const u=new Uint8Array(n);let o=0;L.forEach(a=>{u.set(a,o);o+=a.length;});b=u.buffer;}
  else{b=await r.arrayBuffer();prog(b.byteLength);}
  if(await _mtHex(b)!==MT_CFG.sha[k])throw new Error('La huella de '+k+' no coincide');
  if(c){try{await c.put(key,new Response(b));if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});}catch(e){}}
  return b;
}
function _mtLoad(){
  if(_mt.ses)return Promise.resolve(_mt.ses);
  if(_mt.p)return _mt.p;
  _mt.p=(async()=>{
    if(typeof WebAssembly!=='object'||!window.crypto||!crypto.subtle)throw new Error('Sin WebAssembly');
    const T=MT_CFG.kb.ort+MT_CFG.kb.wasm+MT_CFG.kb.model,G={ort:0,wasm:0,model:0};
    const pr=k=>n=>{G[k]=n;const p=Math.min(99,Math.floor((G.ort+G.wasm+G.model)/1024/T*100));if(p!==_mt.pct){_mt.pct=p;_gxSendBar();}};
    _mt.ld=true;_mt.pct=0;_gxSendBar();
    try{
      const L=await Promise.all([_mtGet('ort',MT_CFG.ort,pr('ort')),_mtGet('wasm',MT_CFG.wasm,pr('wasm')),_mtGet('model',MT_CFG.model,pr('model'))]);
      if(!_mt.ort){const u=URL.createObjectURL(new Blob([L[0]],{type:'text/javascript'}));try{_mt.ort=await import(u);}finally{URL.revokeObjectURL(u);}}
      const o=_mt.ort;o.env.wasm.numThreads=1;o.env.wasm.proxy=false;o.env.wasm.wasmBinary=L[1];
      _mt.ses=await o.InferenceSession.create(new Uint8Array(L[2]),{executionProviders:['wasm']});return _mt.ses;
    }finally{_mt.ld=false;_mt.p=null;}
  })();
  return _mt.p;
}
function _mtClamp(b){const w=Math.min(1,Math.max(0.02,b.w)),h=Math.min(1,Math.max(0.012,b.h));return Object.assign({},b,{x:Math.min(1-w,Math.max(0,b.x)),y:Math.min(1-h,Math.max(0,b.y)),w:w,h:h});}
// Busca en la foto (cualquier tamaño) y devuelve los recuadros relativos con el margen (+12 % a cada lado y +25 % arriba y abajo)
async function _mtDetect(im){
  const ses=await _mtLoad(),o=_mt.ort,S=MT_CFG.S,W=im.naturalWidth||im.width,H=im.naturalHeight||im.height,r=Math.min(S/W,S/H),nw=Math.round(W*r),nh=Math.round(H*r),L=Math.round((S-nw)/2-.1),T=Math.round((S-nh)/2-.1);
  const c=document.createElement('canvas');c.width=S;c.height=S;const x=c.getContext('2d',{willReadFrequently:true});
  x.fillStyle='rgb(114,114,114)';x.fillRect(0,0,S,S);x.drawImage(im,L,T,nw,nh);
  const d=x.getImageData(0,0,S,S).data,n=S*S,t=new Float32Array(3*n);
  for(let i=0;i<n;i++){t[i]=d[i*4]/255;t[n+i]=d[i*4+1]/255;t[2*n+i]=d[i*4+2]/255;}
  const out=await ses.run({[ses.inputNames[0]]:new o.Tensor('float32',t,[1,3,S,S])}),y=out[ses.outputNames[0]],R=[];
  for(let i=0;i<y.dims[0];i++){
    const k=i*7,cf=y.data[k+6];if(!(cf>=MT_CFG.thr))continue;
    const x1=(y.data[k+1]-L)/nw,y1=(y.data[k+2]-T)/nh,x2=(y.data[k+3]-L)/nw,y2=(y.data[k+4]-T)/nh,mx=(x2-x1)*MT_CFG.mx,my=(y2-y1)*MT_CFG.my;
    const a=Math.max(0,x1-mx),b=Math.max(0,y1-my),e=Math.min(1,x2+mx),g=Math.min(1,y2+my);if(e-a<=0||g-b<=0)continue;
    R.push(Object.assign(_mtClamp({x:a,y:b,w:e-a,h:g-b}),{c:Math.round(cf*100)/100}));
  }
  return R.sort((p,q)=>q.c-p.c).slice(0,MT_CFG.max);
}
// ── Tapar (irreversible): de cada recuadro solo quedan 3 colores medios (izquierda, centro, derecha), en degradado suave con un
// poco de grano; el borde se difumina hacia fuera. Dentro del recuadro no queda nada de la imagen original.
function _mtCensor(cv,B){
  const W=cv.width,H=cv.height,x=cv.getContext('2d',{willReadFrequently:true});
  (B||[]).forEach((b,bi)=>{
    const x0=Math.max(0,Math.floor(b.x*W)),y0=Math.max(0,Math.floor(b.y*H)),x1=Math.min(W,Math.ceil((b.x+b.w)*W)),y1=Math.min(H,Math.ceil((b.y+b.h)*H)),w=x1-x0,h=y1-y0;if(w<2||h<2)return;
    const f=Math.max(2,Math.round(Math.min(w,h)*0.35)),X0=Math.max(0,x0-f),Y0=Math.max(0,y0-f),X1=Math.min(W,x1+f),Y1=Math.min(H,y1+f),WW=X1-X0;
    const im=x.getImageData(X0,Y0,WW,Y1-Y0),d=im.data,M=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];
    for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){const s=Math.min(2,Math.floor((xx-x0)*3/w)),i=((yy-Y0)*WW+xx-X0)*4;M[s][0]+=d[i];M[s][1]+=d[i+1];M[s][2]+=d[i+2];M[s][3]++;}
    const C=M.map(m=>[m[0]/m[3],m[1]/m[3],m[2]/m[3]]);let sd=(bi+1)*9301+w*7+h;
    const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647;};
    for(let yy=Y0;yy<Y1;yy++)for(let xx=X0;xx<X1;xx++){
      const dx=xx<x0?x0-xx:xx>=x1?xx-x1+1:0,dy=yy<y0?y0-yy:yy>=y1?yy-y1+1:0,q=Math.max(0,1-Math.hypot(dx,dy)/f),a=q*q*(3-2*q);if(a<=0)continue;
      const u=Math.min(2,Math.max(0,(xx-x0+.5)/w*3-.5)),k=Math.min(1,Math.floor(u)),t=u-k,z=(rnd()-.5)*6,i=((yy-Y0)*WW+xx-X0)*4;
      for(let ch=0;ch<3;ch++)d[i+ch]=Math.round((C[k][ch]*(1-t)+C[k+1][ch]*t+z)*a+d[i+ch]*(1-a));
    }
    x.putImageData(im,X0,Y0);
  });
  return cv;
}
// ── Etiqueta y miniatura de cada foto en la hoja (texto + icono, no solo color)
function _mtLab(s){
  if(s.s==='busy')return ['hourglass','Buscando',''];
  if(_mtRev(s))return ['alert','Revisa','w'];
  const n=s.b.length;if(n)return ['eye-off',n+(n===1?' tapada':' tapadas'),'t'];
  return s.s==='int'&&!s.rev?['info','Interior','']:['check','Ninguna',''];
}
function _mtTag(f){
  const el=document.getElementById('mtT'+f.pos);if(!el)return;const s=_mt.B[f.id],L=_mtLab(s);
  el.className='mt-tag'+(L[2]?' '+L[2]:'');el.innerHTML=ico(L[0])+'<span>'+L[1]+'</span>';
  el.setAttribute('aria-label','Matrículas de la foto '+String(f.pos).padStart(2,'0')+': '+L[1]+'. Revisar recuadros');
}
function _mtThumb(f){
  const el=document.querySelector('#gxSG img[data-f="'+f.id+'"]');if(!el)return;const s=_mt.B[f.id],th=_fxSrc(f.th);
  if(!_mt.tap||!s.b.length){el.src=th;return;}
  const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);_mtCensor(c,s.b);el.src=c.toDataURL('image/jpeg',0.8);};i.src=th;
}
function _mtMode(on){
  _mt.tap=!!on;document.querySelectorAll('#mtSeg button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===(on?0:1))));
  _mt.F.forEach(_mtThumb);_gxSendBar();_mtKick();
}
// ── Editor de recuadros (pantalla completa): mover (arrastrar el recuadro), tamaño (tiradores de 44 px), Añadir, Quitar, Ampliar,
// «Ver cómo sale», ‹ › entre fotos y Listo. Salir de una foto (Listo, ‹, › o cerrar) la deja revisada.
function _mtList(){return (_mt.F||[]).filter(f=>_gx.sf[f.pos]!==null);}
function _mtEdit(p){const f=_mtF(p);if(!f||_gx.sf[f.pos]===null)return;_mt.ep=f.pos;_mt.sel=-1;_mt.zoom=false;_mt.view=false;_mt.drag=null;_mtE();}
function _mtCur(){const f=_mtF(_mt.ep);return f?_mt.B[f.id]:null;}
function _mtE(){
  const v=(V||[]).find(x=>x.id===_gx.sv),f=_mtF(_mt.ep);if(!v||!f){_mtEClose();return;}
  const t=GX_T[f.pos-1]||GX_T[0],L=_mtList(),k=L.indexOf(f),im=_mt.img[f.id];
  let o=document.getElementById('mtE');
  if(!o){o=document.createElement('div');o.id='mtE';o.className='fx-v';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','Matrículas de la foto');document.body.appendChild(o);}
  o.innerHTML='<div class="fx-in"><div class="d-ch"><span class="q ac">'+esc(String(f.pos).padStart(2,'0')+' · '+t[1])+' · '+(k+1)+' de '+L.length+'</span><button type="button" class="d-ib" aria-label="Cerrar" onclick="_mtEClose()">'+ico('close')+'</button></div>'
    +'<div><div class="stitle">Matrículas</div><div class="d-meta">'+esc(t[2])+'</div><div class="d-meta" id="mtEM"></div></div>'
    +'<div class="mt-w'+(_mt.zoom?' z':'')+'" id="mtW"><div class="mt-s" id="mtS"><img id="mtImg" alt="'+esc(t[2])+'" src="'+esc(_fxSrc(f.th))+'"/><canvas id="mtPv" hidden></canvas><div id="mtBx"></div></div></div>'
    +'<div class="d-acts"><div class="mt-3"><button type="button" class="btn-sec" id="mtAdd" onclick="_mtAdd()">'+ico('plus')+' Añadir</button><button type="button" class="btn-sec" id="mtDel" onclick="_mtDel()">'+ico('trash')+' Quitar</button><button type="button" class="btn-sec" id="mtZ" aria-pressed="'+_mt.zoom+'" onclick="_mtZoom()">'+ico('search')+' '+(_mt.zoom?'Entera':'Ampliar')+'</button></div>'
    +'<div class="mt-nav"><button type="button" class="d-ib" aria-label="Foto anterior" onclick="_mtGo(-1)">'+ico('arrow-left')+'</button><button type="button" class="btn-sec" id="mtVw" aria-pressed="'+_mt.view+'" onclick="_mtView()">'+ico(_mt.view?'eye':'eye-off')+' '+(_mt.view?'Ver recuadros':'Ver cómo sale')+'</button><button type="button" class="d-ib" aria-label="Foto siguiente" onclick="_mtGo(1)">'+ico('chevron')+'</button></div>'
    +'<button type="button" class="btn-pri" onclick="_mtEClose()">'+ico('check')+' Listo</button></div></div>';
  const S=document.getElementById('mtS');S.addEventListener('pointerdown',_mtPD);S.addEventListener('pointermove',_mtPM);S.addEventListener('pointerup',_mtPU);S.addEventListener('pointercancel',_mtPU);
  const set=i=>{const x=document.getElementById('mtImg');if(x&&_mt.ep===f.pos){x.src=i.src;_mtView(_mt.view);}};
  if(im&&im.then)im.then(set).catch(()=>{});else _mtImg(v,f).then(set).catch(()=>{});
  _mtBoxes();
}
function _mtMeta(){
  const el=document.getElementById('mtEM'),s=_mtCur();if(!el||!s)return;const n=s.b.length,lo=s.b.filter(b=>b.c!=null&&b.c<MT_CFG.dud);
  el.textContent=s.s==='busy'?'Buscando matrículas…':s.s==='err'&&!n?'No se ha podido buscar: añade un recuadro por cada matrícula que se vea.'
    :lo.length&&!s.rev?'Matrícula dudosa ('+Math.round(lo[0].c*100)+' %): comprueba el recuadro.':n?(n===1?'1 matrícula tapada':n+' matrículas tapadas')+' · toca un recuadro para moverlo o cambiar su tamaño.':'Sin matrículas. Si ves alguna, pulsa «Añadir».';
  if(s.s==='sv')el.textContent+=' Revisada en otro envío: si la cambias, se guarda al enviar.';
  const a=document.getElementById('mtAdd'),d=document.getElementById('mtDel');if(a)a.disabled=_mt.view||n>=MT_CFG.max;if(d)d.disabled=_mt.view||_mt.sel<0||_mt.sel>=n;
}
function _mtBoxes(){
  const el=document.getElementById('mtBx'),s=_mtCur();if(!el||!s)return;
  el.hidden=_mt.view;
  el.innerHTML=s.b.map((b,i)=>'<div class="mt-b'+(i===_mt.sel?' on':'')+(b.c!=null&&b.c<MT_CFG.dud&&!s.rev?' d':'')+'" data-i="'+i+'" role="button" aria-label="Matrícula '+(i+1)+'" style="left:'+(b.x*100)+'%;top:'+(b.y*100)+'%;width:'+(b.w*100)+'%;height:'+(b.h*100)+'%">'
    +(i===_mt.sel?['nw','ne','sw','se'].map(h=>'<i class="mt-h" data-h="'+h+'" style="left:'+(h[1]==='w'?0:100)+'%;top:'+(h[0]==='n'?0:100)+'%"></i>').join(''):'')+'</div>').join('');
  _mtMeta();
}
function _mtPD(e){
  if(_mt.view)return;const bx=e.target.closest('.mt-b'),s=_mtCur();if(!s)return;
  if(!bx){if(_mt.sel>=0){_mt.sel=-1;_mtBoxes();}return;}
  e.preventDefault();const i=Number(bx.dataset.i),R=document.getElementById('mtImg').getBoundingClientRect();
  _mt.sel=i;_mt.drag={i:i,h:e.target.dataset.h||'',x:e.clientX,y:e.clientY,b0:Object.assign({},s.b[i]),W:R.width||1,H:R.height||1,m:false};
  try{document.getElementById('mtS').setPointerCapture(e.pointerId);}catch(er){}
  _mtBoxes();
}
function _mtPM(e){
  const d=_mt.drag,s=_mtCur();if(!d||!s)return;e.preventDefault();
  const dx=(e.clientX-d.x)/d.W,dy=(e.clientY-d.y)/d.H,b=d.b0;let x0=b.x,y0=b.y,x1=b.x+b.w,y1=b.y+b.h;
  if(!d.h){const nx=Math.min(1-b.w,Math.max(0,b.x+dx)),ny=Math.min(1-b.h,Math.max(0,b.y+dy));x0=nx;y0=ny;x1=nx+b.w;y1=ny+b.h;}
  else{if(d.h[1]==='w')x0=Math.min(x1-0.02,Math.max(0,x0+dx));if(d.h[1]==='e')x1=Math.max(x0+0.02,Math.min(1,x1+dx));if(d.h[0]==='n')y0=Math.min(y1-0.012,Math.max(0,y0+dy));if(d.h[0]==='s')y1=Math.max(y0+0.012,Math.min(1,y1+dy));}
  const nb=Object.assign({},b,{x:x0,y:y0,w:x1-x0,h:y1-y0});s.b[d.i]=nb;d.m=true;
  const el=document.querySelector('#mtBx .mt-b[data-i="'+d.i+'"]');if(el){el.style.left=nb.x*100+'%';el.style.top=nb.y*100+'%';el.style.width=nb.w*100+'%';el.style.height=nb.h*100+'%';}
}
function _mtPU(){const d=_mt.drag;_mt.drag=null;if(d&&d.m)_mtChanged();}
function _mtChanged(){
  const f=_mtF(_mt.ep),s=_mtCur();if(!f||!s)return;
  if(s.s==='busy')s.s='man';_mt.ver[f.id]=(_mt.ver[f.id]||0)+1;
  _mtBoxes();_mtTag(f);_mtThumb(f);_gxSendBar();_mtKick();
}
function _mtAdd(){
  const s=_mtCur(),im=document.getElementById('mtImg');if(!s||_mt.view||s.b.length>=MT_CFG.max)return;
  const r=im&&im.naturalWidth?im.naturalWidth/im.naturalHeight:4/3,w=0.25,h=Math.max(0.012,w*r/4.7),W=document.getElementById('mtW');
  let cx=0.5,cy=0.5;if(_mt.zoom&&W&&W.scrollWidth){cx=(W.scrollLeft+W.clientWidth/2)/W.scrollWidth;cy=(W.scrollTop+W.clientHeight/2)/W.scrollHeight;}
  s.b.push(_mtClamp({x:cx-w/2,y:cy-h/2,w:w,h:h}));_mt.sel=s.b.length-1;_mtChanged();
}
function _mtDel(){const s=_mtCur();if(!s||_mt.view||_mt.sel<0||_mt.sel>=s.b.length)return;s.b.splice(_mt.sel,1);_mt.sel=-1;_mtChanged();}
function _mtZoom(){
  _mt.zoom=!_mt.zoom;const W=document.getElementById('mtW'),z=document.getElementById('mtZ'),s=_mtCur();if(!W)return;
  W.classList.toggle('z',_mt.zoom);if(z){z.setAttribute('aria-pressed',String(_mt.zoom));z.innerHTML=ico('search')+' '+(_mt.zoom?'Entera':'Ampliar');}
  const b=s&&(s.b[_mt.sel]||s.b[0]);
  if(_mt.zoom&&b){W.scrollLeft=(b.x+b.w/2)*W.scrollWidth-W.clientWidth/2;W.scrollTop=(b.y+b.h/2)*W.scrollHeight-W.clientHeight/2;}
}
function _mtView(on){
  _mt.view=on===undefined?!_mt.view:!!on;const c=document.getElementById('mtPv'),im=document.getElementById('mtImg'),b=document.getElementById('mtVw'),s=_mtCur();
  if(b){b.setAttribute('aria-pressed',String(_mt.view));b.innerHTML=ico(_mt.view?'eye':'eye-off')+' '+(_mt.view?'Ver recuadros':'Ver cómo sale');}
  if(c){c.hidden=!_mt.view;if(_mt.view&&im&&im.naturalWidth&&s){c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);_mtCensor(c,s.b);}}
  if(_mt.view)_mt.sel=-1;_mtBoxes();
}
function _mtSeen(){
  const f=_mtF(_mt.ep),s=_mtCur();if(!f||!s||s.s==='busy'||s.rev)return;
  s.rev=true;_mtTag(f);_gxSendBar();
}
function _mtGo(d){const L=_mtList();if(!L.length)return;_mtSeen();const k=L.findIndex(f=>f.pos===_mt.ep);_mt.ep=L[(k+d+L.length)%L.length].pos;_mt.sel=-1;_mt.view=false;_mt.drag=null;_mtE();}
function _mtEClose(){_mtSeen();_mt.drag=null;const o=document.getElementById('mtE');if(o)o.remove();_gxSendBar();}
// ── Borrar el coche: se borran también su galería (en la nube, por la cola) y sus fotos de este móvil
async function _gxDrop(vid){
  const id=_gxId(vid);
  try{
    let g=_fx.A[id];if(!g)g=await _fxGet('acta',_uid+'|'+id);
    if(g)for(const f of g.fotos||[]){_fx.pend.delete(f.id);delete _gx.full[f.id];await _fxDel('img',f.id);}
    delete _fx.A[id];_gx.ld.delete(id);_gx.net.delete(id);await _fxDel('acta',_uid+'|'+id);await _fxQDrop(id);await _fxQ('X:'+id,{t:'X',id:id});
  }catch(e){console.warn('[galería]',e);}
  _fxStat();_fxKick(true);
}
// Cuántas fotos tiene la galería (aviso de «Eliminar definitivamente»): memoria, nube (6 s) y este móvil. ok=false: no se pudo preguntar a la nube.
async function _gxCount(vid){
  const id=_gxId(vid),cnt=g=>g&&Array.isArray(g.fotos)?g.fotos.length:0;
  let n=cnt(_fx.A[id]),ok=_gx.net.has(id)&&_gx.ld.has(id);
  if(!ok&&_uid&&navigator.onLine!==false){try{const s=await _fxT(_fxRef(id).get(),6000);if(!(s.metadata&&s.metadata.fromCache)){ok=true;n=Math.max(n,s.exists?cnt(s.data()||{}):0);}}catch(e){_fxErr(e);}}
  try{n=Math.max(n,cnt(await _fxGet('acta',_uid+'|'+id)));}catch(e){}
  return {n:n,ok:ok};
}
// ── Copia con fotos (#126): la galería de cada coche va también en «Exportar copia con fotos» y se restaura al importarla.
// Formato (solo de esa copia; la v4 no cambia): fotosGaleria = [{id:'veh:<idCoche>', galeria:{v,vid,kb,fotos:[{id,pos,at,kb,th,mat?}]}, imgs:{idFoto:dataURL}}].
// Une el índice del móvil (d) con el de la nube (o): en cada posición manda la foto del móvil y la de la nube sustituida se borra (del),
// salvo las fotos restauradas de una copia (R), que ceden ante la de la nube y se quitan (lo).
function _gxMerge(o,d,R){
  const L=Array.isArray(d.fotos)?d.fotos:[],ids=new Set(L.map(f=>f.id)),O=(Array.isArray(o.fotos)?o.fotos:[]).filter(f=>f&&f.id&&!ids.has(f.id)),OP=new Set(O.map(f=>f.pos)),RS=new Set(R||[]);
  const lo=L.filter(f=>RS.has(f.id)&&OP.has(f.pos)),K=L.filter(f=>lo.indexOf(f)<0),P=new Set(K.map(f=>f.pos)),del=O.filter(f=>P.has(f.pos));
  const doc=Object.assign({},o,d,{fotos:O.filter(f=>!P.has(f.pos)).concat(K).sort((a,b)=>a.pos-b.pos)});delete doc.subida;doc.kb=doc.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);
  return {doc:doc,del:del,lo:lo};
}
function _gxLostToast(gid,n){const v=(V||[]).find(x=>_gxId(x.id)===gid);_saveToast((n===1?'Una foto':n+' fotos')+' de la copia no '+(n===1?'se ha':'se han')+' restaurado en la galería'+(v?' de '+v.name:'')+': en la nube ya había foto en esa posición y se conserva.','w');}
// Tamaño de la galería de la flota (aviso de la hoja de copia): miniaturas aparte, en base64 ≈ 4/3 de lo comprimido
function _gxSizeTxt(){const kb=(V||[]).reduce((s,v)=>{const g=_fx.A[_gxId(v.id)];return s+(g&&Number(g.kb)||0);},0);return kb>0?'; ahora la galería suma ≈'+_fxMB(kb*4/3):'';}
// Exportar: galería de cada coche de la flota, de la nube y de la cola de este móvil (lo que aún no se ha subido); devuelve {list,fotos,falta}
async function _gxBackupGal(){
  const s=await _fxT(db.collection('users').doc(_uid).collection('vehiculos').get(),60000);
  const A={};s.docs.forEach(x=>{A['veh:'+x.id]=x.data()||{};});
  const Q=(await _fxAll('q')).filter(i=>i.uid===_uid&&_gxIs(i.id)),QI={};
  Q.forEach(it=>{if(it.t==='a'&&it.doc)A[it.id]=it.m&&A[it.id]?_gxMerge(A[it.id],it.doc,it.r).doc:it.doc;else if(it.t==='f'&&it.doc)QI[it.fid]=it.doc.img;else if(it.t==='X')delete A[it.id];});
  const list=[];let fotos=0,falta=0;
  for(const v of (V||[])){
    const gid=_gxId(v.id),g=A[gid];if(!g||!Array.isArray(g.fotos)||!g.fotos.length)continue;
    const gal=JSON.parse(JSON.stringify(g));delete gal.subida;gal.vid=v.id;const imgs={};
    for(const p of gal.fotos){
      let im=_fxSrc(QI[p.id]);
      if(!im){try{im=_fxSrc(await _fxGet('img',p.id));}catch(e){}}
      if(!im){const d=await _fxT(_fxRef(gid,p.id).get(),20000).catch(()=>null);im=d?_fxSrc((d.data()||{}).img):'';}
      if(im){imgs[p.id]=im;fotos++;}else falta++;
    }
    list.push({id:gid,galeria:gal,imgs:imgs});
  }
  return {list:list,fotos:fotos,falta:falta};
}
// Importar: solo en los coches que existen. Imágenes a este móvil y a la cola de subida. No duplica (misma foto ya en la galería)
// ni sustituye: si una posición ya tiene foto, se conserva la que hay. Sin saber lo que hay en la nube (sin conexión), el índice se une
// con el de la nube al subir (m=1) y ahí tampoco pisa: «r» lista las fotos restauradas, que ceden ante la nube (_gxMerge).
async function _gxRestore(L){
  let n=0,ya=0,ocu=0,skip=0,off=false;const cs=new Set();
  for(const e of L){
    try{
      const g0=_isPlainObject(e)&&_isPlainObject(e.galeria)?e.galeria:null,F=g0&&Array.isArray(g0.fotos)?g0.fotos:[],vid=g0?String(g0.vid||''):'';
      if(!g0){skip++;continue;}
      if(!vid||!(V||[]).some(v=>v.id===vid)){skip+=F.length;continue;}
      const gid=_gxId(vid),imgs=_isPlainObject(e.imgs)?e.imgs:{};
      let q=null,g=null;
      try{q=await _fxGet('q',_uid+'|a:'+gid)||null;}catch(er){}
      if(!q)_gx.net.delete(gid); // solo vale lo que diga ahora la nube
      try{g=await _gxLoad(vid,true);}catch(er){}
      const m=q?(q.m?1:0):(_gx.net.has(gid)?0:1),G=g&&Array.isArray(g.fotos)?JSON.parse(JSON.stringify(g)):_gxNew(vid);
      const ids=new Set(G.fotos.map(f=>f.id)),P=new Set(G.fotos.map(f=>f.pos)),R=[];
      for(const f of F){
        const ok=_isPlainObject(f),id=ok?String(f.id):'',pos=ok?Number(f.pos):0,th=ok?_fxSrc(f.th):'',im=_fxSrc(imgs[id]);
        if(!/^[A-Za-z0-9_-]{1,40}$/.test(id)||!(pos>=1&&pos<=8&&pos%1===0)||!th||!im){skip++;continue;}
        if(ids.has(id)){ya++;continue;}
        if(P.has(pos)){ocu++;continue;}
        const at=isNaN(Date.parse(f.at))?new Date().toISOString():new Date(f.at).toISOString(),kb=Number(f.kb)||0;
        await _fxPut('img',im,id);
        await _fxQ('f:'+gid+'/'+id,{t:'f',id:gid,fid:id,doc:{v:1,vid:vid,pos:pos,at:at,kb:kb,img:im}});
        const mt=_mtFromMat(f.mat);G.fotos.push(Object.assign({id:id,pos:pos,at:at,kb:kb,th:th},mt?{mat:_mtMat(mt)}:{}));ids.add(id);P.add(pos);R.push(id);n++;cs.add(vid);
      }
      if(!R.length)continue;
      delete G.subida;G.v=1;G.vid=vid;G.fotos.sort((a,b)=>a.pos-b.pos);G.kb=G.fotos.reduce((s,f)=>s+(Number(f.kb)||0),0);
      _fx.A[gid]=G;_gx.ld.add(gid);delete _gx.err[gid];if(m){_fx.unk.add(gid);off=true;}
      const doc=JSON.parse(JSON.stringify(G));
      await _fxPut('acta',doc,_uid+'|'+gid);
      await _fxQ('a:'+gid,Object.assign({t:'a',id:gid,doc:doc,m:m,r:((q&&q.r)||[]).concat(R)},await _fxBase(gid,g,doc))); // PR 18 (g: índice antes de restaurar)
    }catch(er){console.warn('[galería]',er);skip++;}
  }
  await _fxPendRefresh();_gxRepaint();_fxKick(true);
  return {n:n,ya:ya,ocu:ocu,skip:skip,coches:cs.size,off:off};
}
function _gxRestoreTxt(r){
  if(!r.n&&!r.ya&&!r.ocu&&!r.skip)return '';
  return 'Galería: '+r.n+(r.n===1?' foto restaurada':' fotos restauradas')+(r.coches?' en '+r.coches+(r.coches===1?' coche':' coches'):'')
    +(r.ya?'; '+r.ya+' ya '+(r.ya===1?'estaba':'estaban'):'')
    +(r.ocu?'; '+(r.ocu===1?'1 no, porque esa posición ya tenía foto (se conserva la que había)':r.ocu+' no, porque esas posiciones ya tenían foto (se conservan las que había)'):'')
    +(r.skip?'; '+r.skip+' '+(r.skip===1?'omitida':'omitidas')+' (coche que no existe o foto no válida)':'')+'.'
    +(r.off?' Sin conexión: al subir se unirán con la nube sin sustituir las fotos que ya tenga.':'')+' ';
}
// ── Arranque: portadas de Flota, primero de este móvil y luego de la nube (una vez por sesión)
async function _gxBoot(){
  if(!_uid)return;
  if(_gx.uid!==_uid){_gx.uid=_uid;_gx.ld=new Set();_gx.net=new Set();_gx.err={};_gx.full={};_gx.csig='';}
  for(const v of (V||[])){const id=_gxId(v.id);if(id in _fx.A)continue;try{const c=await _fxGet('acta',_uid+'|'+id);if(c&&Array.isArray(c.fotos))_fx.A[id]=c;}catch(e){}}
  _gxCovers();
  if(navigator.onLine===false)return;
  try{
    const s=await _fxT(db.collection('users').doc(_uid).collection('vehiculos').get(),20000),seen=new Set();
    const Q=new Set((await _fxAll('q')).filter(i=>i.uid===_uid&&i.t==='a'&&_gxIs(i.id)).map(i=>i.id));
    s.docs.forEach(x=>{const id=_gxId(x.id);seen.add(id);if(Q.has(id)||_gx.ld.has(id))return;const g=x.data()||{};if(!Array.isArray(g.fotos))g.fotos=[];
      _fx.A[id]=g;_gx.ld.add(id);if(!(s.metadata&&s.metadata.fromCache))_gx.net.add(id);_fxPut('acta',JSON.parse(JSON.stringify(g)),_uid+'|'+id).catch(()=>{});});
    if(!(s.metadata&&s.metadata.fromCache))(V||[]).forEach(v=>{const id=_gxId(v.id);if(seen.has(id)||Q.has(id)||_gx.ld.has(id))return;_fx.A[id]=null;_gx.ld.add(id);_gx.net.add(id);_fxDel('acta',_uid+'|'+id).catch(()=>{});});
  }catch(e){_fxErr(e);}
  _gxCovers();
}
// ── Antes de borrar: cuántas fotos tienen estos alquileres en la sesión, en la nube (con tiempo límite, 6 s) y en este móvil.
// ok=false: no se pudo preguntar a la nube (sin red, lento o caché). k: alquileres con fotos.
async function _fxCountAll(bids){
  const ids=[];bids.forEach(b=>['entrega','devolucion'].forEach(f=>ids.push(_fxAid(b,f))));
  const N={};let ok=!!_uid&&navigator.onLine!==false;
  const put=(aid,a)=>{if(a&&!a.borradas&&Array.isArray(a.fotos))N[aid]=Math.max(N[aid]||0,a.fotos.length);};
  ids.forEach(aid=>put(aid,_fx.A[aid]));
  if(ok&&ids.length){
    try{const C=db.collection('users').doc(_uid).collection('actas'),P=[];
      for(let i=0;i<ids.length;i+=30)P.push(C.where(firebase.firestore.FieldPath.documentId(),'in',ids.slice(i,i+30)).get());
      (await _fxT(Promise.all(P),6000)).forEach(s=>{if(s.metadata&&s.metadata.fromCache)ok=false;s.docs.forEach(x=>put(x.id,x.data()||{}));});
    }catch(e){ok=false;_fxErr(e);}
  }
  for(const aid of ids){try{put(aid,await _fxGet('acta',_uid+'|'+aid));}catch(e){}}
  const K=new Set(Object.keys(N).filter(k=>N[k]>0).map(k=>k.replace(/__(entrega|devolucion)$/,'')));
  return {n:Object.values(N).reduce((s,x)=>s+x,0),k:K.size,ok:ok};
}
// Hoja «Eliminar definitivamente» del coche: dice cuántas fotos se borrarán
async function _fxDelVNote(vid){
  const v=V.find(x=>x.id===vid);if(!v)return;
  let r={n:0,k:0,ok:false},gc={n:0,ok:false};try{[r,gc]=await Promise.all([_fxCountAll((v.bookings||[]).map(b=>b.id)),_gxCount(vid)]);}catch(e){}
  const el=document.getElementById('fxDelV');if(!el||el.dataset.vid!==vid)return;
  if(!gc.ok&&!gc.n)r.ok=false; // galería sin comprobar: «No se ha podido comprobar si tiene fotos…»
  el.className=r.n||gc.n||!r.ok?'ph-w':'d-hint';
  el.innerHTML=ico(r.n||gc.n||!r.ok?'alert':'camera')+'<span>'+esc((gc.n?(gc.n===1?'Se borrará la foto de la galería del coche. ':'Se borrarán las '+gc.n+' fotos de la galería del coche. '):'')+(r.n?'Se borrarán también '+r.n+(r.n===1?' foto':' fotos')+' de entrega y devolución ('+r.k+(r.k===1?' alquiler':' alquileres')+').'
    :r.ok?'No tiene fotos de entrega ni de devolución.':'No se ha podido comprobar si tiene fotos (sin conexión o la nube no responde). Si las tiene, se borrarán también.'))+'</span>';
}

// ═══════════════════════════════════════════════════════════ DOCUMENTOS DEL COCHE (PR 15, A7)
// Autorizado por Rafael (24/12/2026). Nada pesado va en data/main: en el coche solo metadatos ligeros (v.docs) y el archivo
// en documentos aparte de Firestore, bajo users/{uid} (las reglas ya permiten todo lo que cuelga de users/{uid}, sin cambios en consola):
//   users/{uid}/vehiculos/{idCoche}/docs/{idDoc}              → cabecera: tipo, nombre, MIME, tamaño, nº de trozos
//   users/{uid}/vehiculos/{idCoche}/docs/{idDoc}/partes/{n}   → un trozo del archivo en base64 (≤ 600.000 caracteres)
// Caché local y cola sin conexión en IndexedDB «deiros-docs» (f = archivos, q = subidas y borrados pendientes).
const DC_T=[['seguro','Póliza del seguro'],['ficha','Ficha técnica'],['permiso','Permiso de circulación'],['itv','ITV'],['otro','Otro']];
const DC_MIME={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const DC_MAX=5*1024*1024,DC_CHUNK=600000,DC_IMG_B64=900000,DC_MAXN=40;
let _dc={db:null,busy:false,timer:null,pend:new Set(),qn:0,up:null};
function _dcIdb(){
  if(_dc.db)return Promise.resolve(_dc.db);
  return new Promise(function(ok,ko){
    if(!window.indexedDB){ko(new Error('Este navegador no permite guardar documentos en el móvil'));return;}
    const r=indexedDB.open('deiros-docs',1);
    r.onupgradeneeded=function(){const d=r.result;if(!d.objectStoreNames.contains('f'))d.createObjectStore('f');if(!d.objectStoreNames.contains('q'))d.createObjectStore('q',{keyPath:'k'});};
    r.onsuccess=function(){_dc.db=r.result;ok(_dc.db);};
    r.onerror=function(){ko(r.error);};
  });
}
function _dcTx(st,mode,fn){return _dcIdb().then(d=>new Promise(function(ok,ko){const t=d.transaction(st,mode);const r=fn(t.objectStore(st));let res;if(r)r.onsuccess=function(){res=r.result;};t.oncomplete=function(){ok(res);};t.onerror=function(){ko(t.error);};t.onabort=function(){ko(t.error);};}));}
function _dcGet(st,k){return _dcTx(st,'readonly',s=>s.get(k));}
function _dcPut(st,v,k){return _dcTx(st,'readwrite',s=>k===undefined?s.put(v):s.put(v,k));}
function _dcDel(st,k){return _dcTx(st,'readwrite',s=>s.delete(k));}
function _dcAll(st){return _dcTx(st,'readonly',s=>s.getAll());}
function _dcKeys(st){return _dcTx(st,'readonly',s=>s.getAllKeys());}
function _dcVid(vid){return String(vid).replace(/\//g,'_');}
function _dcRef(vid,id,n){const d=db.collection('users').doc(_uid).collection('vehiculos').doc(_dcVid(vid)).collection('docs');if(!id)return d;return n==null?d.doc(id):d.doc(id).collection('partes').doc(String(n));}
function _dcTipo(t){const x=DC_T.find(a=>a[0]===t);return x?x[1]:'Documento';}
function _dcList(v){return v&&Array.isArray(v.docs)?v.docs.filter(d=>d&&typeof d==='object'&&typeof d.id==='string'):[];}
function _dcFind(vid,id){const v=(V||[]).find(x=>x.id===vid);return v?_dcList(v).find(d=>d.id===id)||null:null;}
function _dcName(d){const t=_dcTipo(d.type)+(d.type==='otro'&&d.label?' · '+d.label:'');return t;}
function _dcSize(n){n=Number(n)||0;return n>=1048576?(n/1048576).toLocaleString('es-ES',{maximumFractionDigits:1})+' MB':Math.max(1,Math.round(n/1024)).toLocaleString('es-ES')+' KB';}
function _dcClean(s){return String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80);}
function _dcFileName(v,d){const ext=DC_MIME[d.mime]||'bin',base=_dcClean(_dcName(d)+(v&&v.plate?' '+v.plate:''))||'Documento';return base+'.'+ext;}
function _dcB64(blob){return new Promise(function(ok,ko){const r=new FileReader();r.onload=function(){ok(String(r.result).split(',')[1]||'');};r.onerror=function(){ko(r.error);};r.readAsDataURL(blob);});}
function _dcBlob(b64,mime){const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Blob([u],{type:mime});}
// Tipo real por los primeros bytes (no se fía de la extensión ni del MIME que diga el navegador)
async function _dcSniff(file){
  const b=new Uint8Array(await file.slice(0,16).arrayBuffer());
  if(b[0]===0x25&&b[1]===0x50&&b[2]===0x44&&b[3]===0x46)return 'application/pdf';
  if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF)return 'image/jpeg';
  if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47)return 'image/png';
  if(b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50)return 'image/webp';
  return '';
}
// Imágenes: se comprimen en el móvil (lado largo 2000 px, JPEG) para que se lean bien y ocupen poco
async function _dcImg(file){
  const B=await _fxBitmap(file),C=[];
  try{
    if(!(B.w>0&&B.h>0))throw new Error('imagen vacía');
    let c=_fxCanvas(B.s,B.w,B.h,2000);C.push(c);
    let img=await _fxJpg(c,0.82);
    if(img.length>DC_IMG_B64)img=await _fxJpg(c,0.65);
    if(img.length>DC_IMG_B64){c=_fxCanvas(B.s,B.w,B.h,1400);C.push(c);img=await _fxJpg(c,0.6);}
    return img.split(',')[1]||'';
  }finally{if(B.s.close)B.s.close();C.forEach(c=>{c.width=0;c.height=0;});}
}
// ── Cola: subidas y borrados pendientes (sin conexión se hacen al volver la red)
async function _dcPendRefresh(){
  try{const L=(await _dcAll('q')).filter(i=>i.uid===_uid);_dc.qn=L.length;_dc.pend=new Set(L.filter(i=>i.op==='put').map(i=>i.id));}catch(e){}
  _dcRepaint();
}
function _dcSched(){clearTimeout(_dc.timer);if(_dc.qn>0)_dc.timer=setTimeout(_dcFlush,20000);}
async function _dcDelCloud(vid,id){
  const s=await _fxT(_dcRef(vid,id).collection('partes').get(),20000);
  for(const d of s.docs)await _fxT(d.ref.delete(),20000);
  await _fxT(_dcRef(vid,id).delete(),20000);
}
async function _dcFlush(){
  if(_dc.busy||!_uid)return;
  if(navigator.onLine===false){await _dcPendRefresh();_dcSched();return;}
  _dc.busy=true;
  try{
    const L=(await _dcAll('q')).filter(i=>i.uid===_uid).sort((p,q)=>p.ts-q.ts);
    for(const it of L){
      try{
        if(it.op==='put'){
          const n=Math.max(1,Math.ceil(it.data.length/DC_CHUNK));
          for(let k=0;k<n;k++)await _fxT(_dcRef(it.vid,it.id,k).set({v:1,i:k,d:it.data.slice(k*DC_CHUNK,(k+1)*DC_CHUNK)}),30000);
          const old=await _fxT(_dcRef(it.vid,it.id).collection('partes').get(),20000); // trozos sobrantes de una subida anterior
          for(const d of old.docs)if(Number(d.id)>=n)await _fxT(d.ref.delete(),20000);
          await _fxT(_dcRef(it.vid,it.id).set({v:1,vid:it.vid,mime:it.mime,name:it.name,size:it.size,n:n,at:it.at}),20000);
        }else if(it.op==='del')await _dcDelCloud(it.vid,it.id);
        else if(it.op==='delv'){
          const s=await _fxT(_dcRef(it.vid).get(),20000);
          for(const d of s.docs)await _dcDelCloud(it.vid,d.id);
        }
        await _dcDel('q',it.k);
      }catch(e){
        const c=String(e&&e.code||'');
        if(c==='permission-denied'||c==='unauthenticated'){_saveToast('Firebase no deja guardar los documentos del coche: revisa las reglas. El documento sigue en este móvil.','w');break;}
        if(c==='invalid-argument'){await _dcDel('q',it.k).catch(()=>{});continue;}
        console.warn('[documentos] se reintentará:',c||e&&e.message);break;
      }
    }
  }catch(e){console.warn('[documentos]',e);}
  finally{_dc.busy=false;await _dcPendRefresh();_dcSched();}
}
window.addEventListener('online',function(){_dcFlush();});
// Archivo (base64) de un documento: este móvil → nube
async function _dcData(vid,id){
  const k=_uid+'|'+id;
  let c=null;try{c=await _dcGet('f',k)||null;}catch(e){}
  if(c&&c.data)return c;
  const h=await _fxT(_dcRef(vid,id).get(),15000);
  if(!h.exists)return null;
  const hd=h.data()||{},n=Math.max(1,Number(hd.n)||1);let data='';
  for(let i=0;i<n;i++){const p=await _fxT(_dcRef(vid,id,i).get(),20000);if(!p.exists)return null;data+=String((p.data()||{}).d||'');}
  const r={data:data,mime:hd.mime,size:hd.size};
  _dcPut('f',r,k).catch(()=>{});
  return r;
}
// ── Sección en la ficha del coche (pestaña Info)
function _dcSecH(v){setTimeout(_dcFlush,400);return '<div class="dc" id="dcSec" data-vid="'+esc(v.id)+'">'+_dcHtml(v)+'</div>';}
function _dcHtml(v){
  const L=_dcList(v),A=escJs(v.id);
  let h='<div class="al-h dc-h"><h3>Documentos del coche</h3><span class="q">'+L.length+(L.length===1?' documento':' documentos')+'</span></div>';
  h+='<p class="d-hint dc-mb">Póliza del seguro, ficha técnica, permiso de circulación e ITV, guardados en la nube para verlos o enviarlos desde cualquier aparato.</p>';
  if(L.length)h+='<div class="dc-l">'+L.map(d=>{
    const pdf=d.mime==='application/pdf',pend=_dc.pend.has(d.id),fe=fmtDMY(String(d.updatedAt||'').slice(0,10));
    return '<div class="dc-i" data-id="'+esc(d.id)+'"><div class="dc-t">'+ico(pdf?'clipboard':'camera')+'<span>'+esc(_dcName(d))+'</span>'+(pend?'<span class="chip chip-warn">Sin subir</span>':'')+'</div>'
      +'<div class="dc-m">'+esc(d.name||'')+' · '+(pdf?'PDF':'Imagen')+' · '+esc(_dcSize(d.size))+(fe&&fe!=='—'?' · '+esc(fe):'')+'</div>'
      +'<div class="dc-a">'
      +'<button type="button" class="dc-b" onclick="_dcView(\''+A+'\',\''+escJs(d.id)+'\')" aria-label="'+esc((pdf?'Abrir ':'Ver ')+_dcName(d))+'">'+ico(pdf?'download':'eye')+(pdf?'Abrir':'Ver')+'</button>'
      +'<button type="button" class="dc-b" onclick="_dcDownload(\''+A+'\',\''+escJs(d.id)+'\')" aria-label="'+esc('Descargar '+_dcName(d))+'">'+ico('download')+'Descargar</button>'
      +'<button type="button" class="dc-b" onclick="_dcShare(\''+A+'\',\''+escJs(d.id)+'\')" aria-label="'+esc('Compartir '+_dcName(d))+'">'+ico('send')+'Compartir</button>'
      +'<button type="button" class="dc-b err" onclick="_dcAskDel(\''+A+'\',\''+escJs(d.id)+'\')" aria-label="'+esc('Eliminar '+_dcName(d))+'">'+ico('trash')+'Eliminar</button>'
      +'</div></div>';
  }).join('')+'</div>';
  else h+='<p class="d-hint dc-mb">Todavía no hay documentos de este coche.</p>';
  h+='<button type="button" class="btn-sec dc-add" onclick="_dcOpen(\''+A+'\')">'+ico('upload')+' Subir documento</button>';
  return h;
}
function _dcRepaint(){const s=document.getElementById('dcSec');if(!s)return;const v=(V||[]).find(x=>x.id===s.dataset.vid);if(v)s.innerHTML=_dcHtml(v);}
// ── Subir
function _dcOpen(vid){
  const v=(V||[]).find(x=>x.id===vid);if(!v)return;
  _dc.up={vid:vid};
  openSheet('<div class="stitle">Subir documento</div><p class="ssub">'+esc(v.name)+' · '+esc(v.plate)+'</p>'
    +'<div class="fg"><label for="dcType">Tipo de documento</label><select id="dcType" onchange="_dcTypeCh()">'+DC_T.map(t=>'<option value="'+t[0]+'">'+t[1]+'</option>').join('')+'</select></div>'
    +'<div class="fg" id="dcLabBox" style="display:none"><label for="dcLabel">Nombre del documento (opcional)</label><input type="text" id="dcLabel" maxlength="60" placeholder="Ej: Contrato de renting"></div>'
    +'<div class="fg"><label for="dcFile">Archivo (PDF, JPG, PNG o WebP; máx. 5 MB)</label><input type="file" id="dcFile" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"></div>'
    +'<p class="ph-w dc-err" id="dcErr" role="alert" style="display:none"></p>'
    +'<div class="d-acts al-end"><button type="button" class="btn-pri" id="dcSave" onclick="_dcSave()">'+ico('upload')+' Guardar</button><button type="button" class="btn-txt" onclick="closeSheet()">Cancelar</button></div>');
}
function _dcTypeCh(){const t=document.getElementById('dcType'),b=document.getElementById('dcLabBox');if(t&&b)b.style.display=t.value==='otro'?'':'none';}
function _dcShowErr(m){const e=document.getElementById('dcErr');if(e){e.style.display='flex';e.innerHTML=ico('alert')+'<span>'+esc(m)+'</span>';}else _saveToast(m,'w');}
async function _dcSave(){
  const up=_dc.up;if(!up)return;
  const v=(V||[]).find(x=>x.id===up.vid);if(!v)return;
  const type=(document.getElementById('dcType')||{}).value||'otro';
  const label=type==='otro'?_dcClean((document.getElementById('dcLabel')||{}).value||'').slice(0,60):'';
  const fi=document.getElementById('dcFile'),file=fi&&fi.files&&fi.files[0];
  if(!DC_T.some(t=>t[0]===type)){_dcShowErr('Elige un tipo de documento.');return;}
  if(!file){_dcShowErr('Elige un archivo PDF, JPG, PNG o WebP.');return;}
  if(file.size>DC_MAX){_dcShowErr('El archivo ocupa '+_dcSize(file.size)+' y el máximo es 5 MB. Elige un archivo más ligero.');return;}
  if(_dcList(v).length>=DC_MAXN){_dcShowErr('Este coche ya tiene '+DC_MAXN+' documentos: borra alguno antes de subir otro.');return;}
  const btn=document.getElementById('dcSave');if(btn)btn.disabled=true;
  try{
    const mime=await _dcSniff(file);
    if(!mime){_dcShowErr('Formato no admitido. Solo se pueden subir PDF, JPG, PNG o WebP.');return;}
    let data,out=mime;
    if(mime==='application/pdf')data=await _dcB64(file);
    else{try{data=await _dcImg(file);out='image/jpeg';}catch(e){_dcShowErr('No se ha podido leer la imagen.');return;}}
    const size=Math.round(data.length*3/4);
    if(!data||size>DC_MAX){_dcShowErr('El archivo es demasiado grande para guardarlo en la nube (máximo 5 MB).');return;}
    const id=uid(),now=new Date().toISOString();
    const name=_dcClean(String(file.name||'').replace(/\.[^.]*$/,''))+(out==='application/pdf'?'.pdf':'.jpg');
    await _dcPut('f',{data:data,mime:out,size:size},_uid+'|'+id);
    await _dcPut('q',{k:_uid+'|p:'+id,uid:_uid,op:'put',vid:v.id,id:id,mime:out,name:name,size:size,at:now,data:data,ts:Date.now()});
    if(!Array.isArray(v.docs))v.docs=[];
    v.docs.push({id:id,type:type,label:label,name:name,mime:out,size:size,updatedAt:now});
    save();closeSheet();_dcRepaint();
    _saveToast('Documento guardado'+(navigator.onLine===false?': se subirá a la nube al volver la conexión.':'.'),'ok');
    _dcFlush();
  }catch(e){_dcShowErr('No se ha podido guardar el documento: '+(e&&e.message?e.message:e));}
  finally{if(btn)btn.disabled=false;}
}
// ── Ver / abrir, descargar, compartir
async function _dcLoad(vid,id){
  const d=_dcFind(vid,id);if(!d)return null;
  let r=null;
  try{r=await _dcData(vid,id);}catch(e){}
  if(!r||!r.data){_saveToast(navigator.onLine===false?'Sin conexión: este documento no está guardado en este móvil.':'No se ha encontrado el documento en la nube.','w');return null;}
  return {d:d,blob:_dcBlob(r.data,d.mime)};
}
function _dcDl(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
async function _dcView(vid,id){
  const v=(V||[]).find(x=>x.id===vid),r=await _dcLoad(vid,id);if(!r)return;
  const name=_dcFileName(v,r.d);
  if(r.d.mime==='application/pdf'){_dcDl(r.blob,name);return;}
  const old=document.getElementById('dcVw');if(old)old.remove();
  const u=URL.createObjectURL(r.blob),o=document.createElement('div');
  o.id='dcVw';o.className='dc-vw';o.setAttribute('role','dialog');o.setAttribute('aria-label',_dcName(r.d));
  o.innerHTML='<div class="dc-vw-h"><span>'+esc(_dcName(r.d))+'</span><button type="button" class="dc-b" onclick="_dcViewClose()">'+ico('close')+'Cerrar</button></div>'
    +'<img src="'+u+'" alt="'+esc(_dcName(r.d))+'"><div class="dc-vw-f"><button type="button" class="dc-b" onclick="_dcDownload(\''+escJs(vid)+'\',\''+escJs(id)+'\')">'+ico('download')+'Descargar</button><button type="button" class="dc-b" onclick="_dcShare(\''+escJs(vid)+'\',\''+escJs(id)+'\')">'+ico('send')+'Compartir</button></div>';
  o._u=u;document.body.appendChild(o);
}
function _dcViewClose(){const o=document.getElementById('dcVw');if(o){if(o._u)URL.revokeObjectURL(o._u);o.remove();}}
async function _dcDownload(vid,id){const v=(V||[]).find(x=>x.id===vid),r=await _dcLoad(vid,id);if(r)_dcDl(r.blob,_dcFileName(v,r.d));}
// Web Share con el archivo si el navegador lo admite; si no, o si falla, se descarga.
async function _dcShare(vid,id){
  const v=(V||[]).find(x=>x.id===vid),r=await _dcLoad(vid,id);if(!r)return;
  const name=_dcFileName(v,r.d),f=new File([r.blob],name,{type:r.d.mime});
  let can=false;try{can=typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[f]});}catch(e){}
  if(!can){_dcDl(r.blob,name);_saveToast('Este navegador no deja compartir archivos: se descarga «'+name+'».','w');return;}
  try{await navigator.share({files:[f],title:name});}
  catch(e){if(!e||e.name!=='AbortError'){_dcDl(r.blob,name);_saveToast('No se ha podido compartir: se descarga «'+name+'».','w');}}
}
// ── Eliminar (documento o coche entero), sin dejar archivos huérfanos en la nube
function _dcAskDel(vid,id){
  const d=_dcFind(vid,id);if(!d)return;
  openSheet('<div class="stitle">Eliminar documento</div><p class="ssub">Se borrará «'+esc(_dcName(d))+'» de este coche y de la nube. Esta acción no se puede deshacer.</p>'
    +'<div class="d-acts al-end"><button type="button" class="btn-dang" id="dcDelOk" onclick="_dcDelete(\''+escJs(vid)+'\',\''+escJs(id)+'\')">'+ico('trash')+' Eliminar documento</button><button type="button" class="btn-txt" onclick="closeSheet()">Cancelar</button></div>');
}
async function _dcDelete(vid,id){
  const v=(V||[]).find(x=>x.id===vid);if(!v)return;
  if(Array.isArray(v.docs)){v.docs=v.docs.filter(d=>!(d&&d.id===id));if(!v.docs.length)delete v.docs;}
  save();closeSheet();_dcRepaint();
  try{
    const Q=await _dcAll('q');for(const q of Q)if(q.uid===_uid&&q.op==='put'&&q.id===id)await _dcDel('q',q.k);
    await _dcDel('f',_uid+'|'+id);
    await _dcPut('q',{k:_uid+'|d:'+id,uid:_uid,op:'del',vid:vid,id:id,ts:Date.now()});
  }catch(e){console.warn('[documentos]',e);}
  _saveToast('Documento eliminado.','ok');_dcFlush();
}
async function _dcDropV(vid){
  try{
    const Q=await _dcAll('q');
    for(const q of Q)if(q.uid===_uid&&q.vid===vid){await _dcDel('q',q.k);if(q.id)await _dcDel('f',_uid+'|'+q.id);}
    await _dcPut('q',{k:_uid+'|V:'+_dcVid(vid),uid:_uid,op:'delv',vid:vid,ts:Date.now()});
  }catch(e){console.warn('[documentos]',e);}
  _dcFlush();
}

// ── PR 17 · Marcar daños en un dibujo del coche: bloque «Daños en el dibujo» de la entrega, la devolución, las fotos y la ficha ──
// Cada bloque: dibujo cenital (SVG), tipo de daño elegido, marcas numeradas sobre el dibujo, lista numerada debajo y editor de la marca elegida.
// En la devolución se ven además, en otro estilo, las marcas de la entrega («Previo»), que no se pueden cambiar ni borrar desde la devolución.
// Se guarda al momento en b.danos (metadatos ligeros) con save(). Alquiler archivado o cancelado: solo lectura.
const _dnS={}; // estado por bloque: id → {bid, fase, modo:'fase'|'todo', sel:{f,i}|null, tipo, ro}
let _dnN=0;
function _dnRO(b){return !b||_fiArch(b)||!!b.cancelled;}
// Lista numerada de lo que se ve en un bloque: en «todo» (ficha) entrega y, si está devuelto o tiene marcas de devolución, devolución
function _dnItems(b,fase,modo){
  const E=_dnGet(b,'entrega').map((m,i)=>({m:m,f:'entrega',i:i}));
  const D=_dnGet(b,'devolucion').map((m,i)=>({m:m,f:'devolucion',i:i}));
  if(modo==='todo')return (b.returned||D.length)?E.concat(D):E;
  return fase==='devolucion'?E.concat(D):E;
}
function _dnEditable(b,fase,it){return !_dnRO(b)&&it.f===fase;}
function _dnKind(fase,modo,it){ // estilo de la marca
  if(modo==='todo')return it.f==='devolucion'?'new':'prev';
  if(fase==='entrega')return 'ent';
  return it.f==='entrega'?'prev':'new';
}
function _dnMarkHtml(id,it,n,kind,sel){
  const x=(it.m.x*100).toFixed(2),y=(it.m.y*100).toFixed(2),lab=DN_NOM[it.m.t]||it.m.t;
  const kl={ent:'',prev:', previo de la entrega',new:', nuevo en la devolución'}[kind];
  return '<button type="button" class="dn-m dn-'+kind+(sel?' dn-sel':'')+'" style="left:'+x+'%;top:'+y+'%" data-f="'+it.f+'" data-i="'+it.i+'"'
    +' aria-label="Marca '+n+': '+esc(lab)+kl+(it.m.n?', '+esc(it.m.n):'')+'" aria-pressed="'+sel+'" onclick="event.stopPropagation();_dnPick(\''+id+'\',\''+it.f+'\','+it.i+')"><span>'+n+'</span></button>';
}
function _dnInner(id){
  const s=_dnS[id];if(!s)return '';
  const vb=_fxVB(s.bid);if(!vb)return '';const b=vb.b,fase=s.fase,modo=s.modo;
  s.ro=_dnRO(b);
  const items=_dnItems(b,fase,modo),nE=_dnGet(b,'entrega').length,nD=_dnGet(b,'devolucion').length;
  const dev=modo==='todo'?(b.returned||nD>0):fase==='devolucion';
  const canAdd=!s.ro;
  const tit='Daños en el dibujo del coche';
  let h='<div class="dn-h"><div class="dn-tt">'+tit+'</div><span class="q">'+(s.ro?'Solo lectura':'Opcional')+'</span></div>';
  if(dev)h+='<p class="dn-sum" id="'+id+'_sum">Previos de entrega: <b>'+nE+'</b> · Nuevos en devolución: <b class="'+(nD?'dn-ko':'')+'">'+nD+'</b></p>';
  else h+='<p class="dn-sum" id="'+id+'_sum">Daños marcados: <b>'+nE+'</b></p>';
  if(canAdd){
    h+='<div class="dn-tp" role="group" aria-label="Tipo de daño para la marca nueva"><span class="q dn-tl">Tipo de daño</span><div class="dn-tpg">'
      +DN_TIPOS.map(t=>'<button type="button" class="dn-tb" data-t="'+t+'" aria-pressed="'+(s.tipo===t)+'" onclick="_dnTipo(\''+id+'\',\''+t+'\')">'+DN_NOM[t]+'</button>').join('')+'</div></div>';
    h+='<p class="d-hint dn-hint">Toca el dibujo donde esté el daño'+(fase==='devolucion'&&modo!=='todo'?' nuevo':'')+'. Toca una marca o su línea de la lista para cambiarla o borrarla.</p>';
  }
  h+='<div class="dn-stage'+(canAdd?' dn-add':'')+'" data-dn="'+id+'" onclick="_dnTap(event,\''+id+'\')">'
    +'<svg viewBox="0 0 300 480" class="dn-svg" role="img" aria-label="Dibujo del coche visto desde arriba, frontal arriba" focusable="false">'+_dnCarSvg()+'</svg>'
    +items.map((it,k)=>_dnMarkHtml(id,it,k+1,_dnKind(fase,modo,it),!!(s.sel&&s.sel.f===it.f&&s.sel.i===it.i))).join('')
    +'</div>';
  // Leyenda
  if(dev)h+='<div class="dn-leg"><span><i class="dn-lp"></i>Previo (ya estaba en la entrega)</span><span><i class="dn-ln"></i>Nuevo (en la devolución)</span></div>';
  else h+='<div class="dn-leg"><span><i class="dn-le"></i>Daño anotado en la entrega</span></div>';
  // Lista numerada
  if(!items.length)h+='<p class="d-hint dn-none">Sin daños marcados.</p>';
  else h+='<ol class="dn-l">'+items.map((it,k)=>{
    const kind=_dnKind(fase,modo,it),sel=!!(s.sel&&s.sel.f===it.f&&s.sel.i===it.i);
    const tag=kind==='prev'?'<span class="dn-tag dn-tp2">Previo</span>':kind==='new'?'<span class="dn-tag dn-tn">Nuevo</span>':'';
    return '<li><button type="button" class="dn-li'+(sel?' dn-sel':'')+'" aria-pressed="'+sel+'" onclick="_dnPick(\''+id+'\',\''+it.f+'\','+it.i+')">'
      +'<span class="dn-num dn-'+kind+'">'+(k+1)+'</span><span class="dn-lt"><b>'+esc(DN_NOM[it.m.t]||it.m.t)+'</b>'+(it.m.n?'<small>'+esc(it.m.n)+'</small>':'')+'</span>'+tag+'</button></li>';
  }).join('')+'</ol>';
  // Editor de la marca elegida
  if(s.sel){
    const it=items.find(x=>x.f===s.sel.f&&x.i===s.sel.i);
    if(!it)s.sel=null;
    else{
      const k=items.indexOf(it)+1,kind=_dnKind(fase,modo,it),ed=!s.ro&&(modo==='todo'||it.f===fase);
      const tag=kind==='prev'?' · Previo':kind==='new'?' · Nuevo':'';
      h+='<div class="dn-ed" id="'+id+'_ed"><div class="dn-eh"><b>Marca '+k+tag+'</b><button type="button" class="dn-x" aria-label="Cerrar la marca elegida" onclick="_dnUnpick(\''+id+'\')">'+ico('close')+'</button></div>';
      if(ed){
        h+='<div class="dn-tpg" role="group" aria-label="Tipo de la marca '+k+'">'+DN_TIPOS.map(t=>'<button type="button" class="dn-tb" data-t="'+t+'" aria-pressed="'+(it.m.t===t)+'" onclick="_dnSetTipo(\''+id+'\',\''+t+'\')">'+DN_NOM[t]+'</button>').join('')+'</div>'
          +'<label class="q" for="'+id+'_n">Nota (opcional)</label><input id="'+id+'_n" class="dn-in" type="text" maxlength="'+DN_MAX.nota+'" autocomplete="off" placeholder="Ej: Paragolpes trasero derecho" value="'+esc(it.m.n||'')+'" onchange="_dnNota(\''+id+'\',this.value)"/>'
          +'<div class="dn-eb"><button type="button" class="btn-sec" onclick="_dnNotaEl(\''+id+'\')">'+ico('check')+' Guardar nota</button>'
          +'<button type="button" class="btn-sec dn-del" onclick="_dnDel(\''+id+'\')">'+ico('trash')+' Eliminar marca</button></div>';
      }else{
        h+='<p class="dn-ro"><b>'+esc(DN_NOM[it.m.t]||it.m.t)+'</b>'+(it.m.n?' · '+esc(it.m.n):'')+'</p>'
          +(s.ro?'':'<p class="d-hint">Daño previo de la entrega: aquí no se puede cambiar ni borrar. Si hace falta, se corrige en las fotos de entrega.</p>');
      }
      h+='</div>';
    }
  }
  if(s.ro)h+='<p class="d-hint">'+(_fiArch(b)?'Alquiler del historial archivado (solo lectura): los daños se pueden ver y salen en las actas, pero no se pueden cambiar.':'Alquiler cancelado: los daños no se pueden cambiar.')+'</p>';
  return h;
}
// HTML de un bloque nuevo. modo: 'fase' (entrega o devolución) | 'todo' (ficha: entrega y devolución juntas)
function _dnHtml(bid,fase,modo){
  const id='dn'+(++_dnN);
  _dnS[id]={bid:bid,fase:fase==='devolucion'?'devolucion':'entrega',modo:modo==='todo'?'todo':'fase',sel:null,tipo:'aranazo',ro:false};
  return '<div class="dn-box" id="'+id+'" data-bid="'+esc(bid)+'" data-fase="'+fase+'" data-modo="'+(modo==='todo'?'todo':'fase')+'">'+_dnInner(id)+'</div>';
}
function _dnRepaint(id,keepFocus){
  const el=document.getElementById(id);if(!el)return;
  const n=document.getElementById(id+'_n'),fv=n&&document.activeElement===n?n.value:null;
  el.innerHTML=_dnInner(id);
  if(keepFocus&&fv!=null){const n2=document.getElementById(id+'_n');if(n2){n2.value=fv;}}
}
// Repinta todos los bloques del mismo alquiler que sigan en pantalla (p. ej. la ficha debajo de la hoja)
function _dnRepaintAll(bid){Object.keys(_dnS).forEach(id=>{const el=document.getElementById(id);if(!el){delete _dnS[id];return;}if(_dnS[id].bid===bid)_dnRepaint(id);});}
function _dnTap(ev,id){
  const s=_dnS[id];if(!s)return;const vb=_fxVB(s.bid);if(!vb||_dnRO(vb.b))return;
  if(ev.target.closest&&ev.target.closest('.dn-m'))return;
  const st=ev.currentTarget,svg=st.querySelector('.dn-svg'),r=svg.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const x=(ev.clientX-r.left)/r.width,y=(ev.clientY-r.top)/r.height;
  if(x<0||x>1||y<0||y>1)return;
  const L=_dnGet(vb.b,s.fase);
  if(L.length>=DN_MAX.marcas){_saveToast('Como mucho '+DN_MAX.marcas+' marcas por acta.','w');return;}
  L.push({x:Math.round(x*10000)/10000,y:Math.round(y*10000)/10000,t:s.tipo});
  _dnSet(vb.b,s.fase,L);save();
  s.sel={f:s.fase,i:_dnGet(vb.b,s.fase).length-1};
  _dnRepaintAll(s.bid);
  const ed=document.getElementById(id+'_ed');if(ed&&ed.scrollIntoView)try{ed.scrollIntoView({block:'center'});}catch(e){}
}
function _dnTipo(id,t){const s=_dnS[id];if(!s||!DN_TIPOS.includes(t))return;s.tipo=t;
  const el=document.getElementById(id);if(el)el.querySelectorAll('.dn-tp .dn-tb').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.t===t)));}
function _dnPick(id,f,i){const s=_dnS[id];if(!s)return;if(s.sel&&s.sel.f===f&&s.sel.i===i)s.sel=null;else s.sel={f:f,i:i};_dnRepaint(id);
  const ed=document.getElementById(id+'_ed');if(ed&&ed.scrollIntoView)try{ed.scrollIntoView({block:'center'});}catch(e){}}
function _dnUnpick(id){const s=_dnS[id];if(!s)return;s.sel=null;_dnRepaint(id);}
function _dnSelEditable(id){
  const s=_dnS[id];if(!s||!s.sel)return null;const vb=_fxVB(s.bid);if(!vb||_dnRO(vb.b))return null;
  if(s.sel.f!==s.fase)return null; // los previos de la entrega no se tocan desde la devolución
  return vb;
}
function _dnSetTipo(id,t){
  const vb=_dnSelEditable(id);if(!vb||!DN_TIPOS.includes(t))return;const s=_dnS[id];
  const n=document.getElementById(id+'_n');const L=_dnGet(vb.b,s.sel.f);const m=L[s.sel.i];if(!m)return;
  if(n){const v=String(n.value||'').trim();if(v)m.n=v;else delete m.n;}
  m.t=t;_dnSet(vb.b,s.sel.f,L);save();_dnRepaintAll(s.bid);
}
function _dnNota(id,val){
  const vb=_dnSelEditable(id);if(!vb)return;const s=_dnS[id];
  const L=_dnGet(vb.b,s.sel.f);const m=L[s.sel.i];if(!m)return;
  const v=String(val||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,DN_MAX.nota);
  if(v===(m.n||''))return;
  if(v)m.n=v;else delete m.n;
  _dnSet(vb.b,s.sel.f,L);save();_dnRepaintAll(s.bid);
}
function _dnNotaEl(id){const n=document.getElementById(id+'_n');if(n)_dnNota(id,n.value);_saveToast('Nota guardada.','ok');}
function _dnDel(id){
  const vb=_dnSelEditable(id);if(!vb)return;const s=_dnS[id];
  const L=_dnGet(vb.b,s.sel.f);if(!L[s.sel.i])return;
  L.splice(s.sel.i,1);_dnSet(vb.b,s.sel.f,L);save();s.sel=null;_dnRepaintAll(s.bid);
  _saveToast('Marca de daño eliminada.','ok');
}
