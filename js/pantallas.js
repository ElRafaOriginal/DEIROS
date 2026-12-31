// → js/datos_clientes.js: configuración, constantes, Firebase y clientes (PR 5 de la división; solo movido)
// ═══════════════════════════════════════════════════════════ ANALYTICS
function setAnalyticsOwnership(id){_analyticsOwnership=id;renderAnalytics(document.getElementById('PC'));}
function setAnalyticsVtype(id){_analyticsVtype=id;renderAnalytics(document.getElementById('PC'));}

// ═══ #anB · Analítica: base común de cifras (pantalla, «Elegir otros meses» y pruebas) ═══
// Coches del filtro de Analítica (propiedad y tipo), sin archivados.
function _anVs(){return V.filter(v=>!v.archived).filter(v=>{
  if(_analyticsOwnership==='own'&&v.vtype==='managed')return false;
  if(_analyticsOwnership==='managed'&&v.vtype!=='managed')return false;
  if(_analyticsVtype&&(v.vehicle_type||'turismo')!==_analyticsVtype)return false;
  return true;
});}
function _anYM(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
function _anAdd(m,n){const p=String(m).split('-').map(Number);return _anYM(new Date(p[0],p[1]-1+n,1));}
function _anDim(m){const p=String(m).split('-').map(Number);return new Date(p[0],p[1],0).getDate();}
function _anMonths(a,b){const r=[];for(let m=a,g=0;m<=b&&g<600;m=_anAdd(m,1),g++)r.push(m);return r;}
function _anMon(m,y){const p=String(m).split('-');return MON_ES[parseInt(p[1],10)-1].slice(0,3).toLowerCase()+(y?' '+p[0]:'');}
// Índice de un coche (una vez por pintado, en X): movimientos por mes (los de Negocio: sin las ampliaciones ya prorrateadas),
// alquileres no cancelados, días alquilados, días en taller o bloqueados sin alquiler, y primer y último mes con actividad
function _anIdx(v,X){
  if(X&&X.has(v))return X.get(v);
  const fin={},isM=m=>/^\d{4}-\d{2}$/.test(m);
  _getVehicleAllFinancesDisplay(v).forEach(e=>{if(e._bfEntry||typeof e.date!=='string')return;const m=e.date.slice(0,7);if(isM(m))(fin[m]=fin[m]||[]).push(e);});
  const bks=(v.bookings||[]).filter(b=>b&&!b.cancelled&&!b.cancellation&&typeof b.startDate==='string');
  const occ=new Set(bks.flatMap(_daysInBooking));
  // A2: días cobrados (_rentDays, como el precio: días + horas sueltas ÷ 6), repartidos entre los meses por noches, como el ingreso (proRataEntries)
  const dc={};bks.forEach(b=>{const d=_daysInBooking(b),n=d.length>1?d.slice(0,-1):d;if(!n.length)return;const u=_rentDaysU(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime))/n.length;n.forEach(k=>{const mm=k.slice(0,7);dc[mm]=(dc[mm]||0)+u;});});
  const cal=v.calendar||{},out=new Set(Object.keys(cal).filter(k=>(cal[k]==='maintenance'||cal[k]==='blocked')&&!occ.has(k)));
  const ms=Object.keys(fin).concat(bks.map(b=>b.startDate.slice(0,7)),bks.map(b=>String(b.endDate||'').slice(0,7))).filter(isM).sort();
  const cur=todayStr().slice(0,7);
  const r={fin,bks,occ,dc,out,first:ms[0]||cur,last:ms[ms.length-1]||cur};
  if(X)X.set(v,r);
  return r;
}
// ═══ anfix (Rafael, 10/12/2026) · Analítica cuenta el dinero con los MISMOS movimientos y la MISMA suma que Negocio ═══
// Suma de Negocio (cabecera de Negocio, su informe PDF y Analítica): inc = ingresos sin depósitos, exp = gastos, ben = beneficio neto.
// sin = beneficio neto sin IVA estimado (solo pantalla): ingresos ÷ 1,21 salvo AN_INC_SIN_IVA; gastos ÷ 1,21 salvo AN_EXP_SIN_IVA.
function _bizSum(L){
  const k=1+IVA_PCT/100;let inc=0,exp=0,si=0,se=0;
  L.forEach(e=>{const a=Number(e.amount)||0;
    if(e.type==='income'){if(_isDepositInc(e))return;inc+=a;si+=AN_INC_SIN_IVA.indexOf(_anIvaCat(e))>=0?a:a/k;}
    else if(e.type==='expense'){exp+=a;se+=AN_EXP_SIN_IVA.indexOf(_anIvaCat(e))>=0?a:a/k;}});
  return{inc,exp,ben:inc-exp,sin:si-se};
}
function _anIvaCat(e){return _catKey(String(e.category||e.concept||'').split(' — ')[0]);}
// Movimientos de Negocio (_getBizEntriesWithMgmt) una vez por pintado (en X): todos, en el orden de Negocio (all), y los de cada coche por mes (v)
function _bizIdx(X){
  if(X&&X.has('__biz'))return X.get('__biz');
  const r={all:[],v:{}};
  _getBizEntriesWithMgmt().forEach(e=>{if(typeof e.date!=='string')return;r.all.push(e);if(e._vid){const m=e.date.slice(0,7),o=r.v[e._vid]=r.v[e._vid]||{};(o[m]=o[m]||[]).push(e);}});
  if(X)X.set('__biz',r);
  return r;
}
// Beneficio neto de Negocio en los meses ms: movimientos de los coches vs y, con gen, también los generales. Sin filtros = la cifra de Negocio
function _bizNeto(ms,vs,X,gen){const B=_bizIdx(X),M=new Set(ms),ids=new Set(vs.map(v=>v.id));return _bizSum(B.all.filter(e=>M.has(e.date.slice(0,7))&&(e._vid?ids.has(e._vid):gen)));}
// anmargen (Rafael, 11/12/2026): los generales de Negocio (ingresos y gastos que no son de ningún coche) son del negocio propio: van con «Todos» y con «Propios»
// (Propios + Gestión = Todos = Negocio). «Gestión» (comisión − déficit) y un tipo de vehículo, sin ellos: no son de ningún coche ni tipo
function _anGen(){return _analyticsOwnership!=='managed'&&!_analyticsVtype;}
// Margen = beneficio neto ÷ ingresos (los de _bizSum: mismo período, filtro y coches), en % redondeado; null sin ingresos («—»); negativo, en rojo
function _anMg(s){return s&&s.inc>0?Math.round(s.ben/s.inc*100):null;}
function _anMgT(s){const p=_anMg(s);return p===null?'—':p+' %';}
function _anMgH(s){const p=_anMg(s);return p===null?'—':p<0?`<b class="err">${p} %</b>`:p+' %';}
// _anStats con el dinero de _bizNeto (inc, exp, ben, sin): para el total del período, la comparativa y las barras por mes
function _anStatsN(vs,ms,X,gen){const o=_anStats(vs,ms,X),n=_bizNeto(ms,vs,X,gen);o.inc=n.inc;o.exp=n.exp;o.ben=n.ben;o.sin=n.sin;o.act=o.act||!!(n.inc||n.exp);return o;}
// Cifras de unos coches en unos meses («AAAA-MM»):
//  ben = inc − exp = lo que deja el coche en Negocio: sus movimientos de Negocio (propio: ingresos sin fianzas − gastos; gestión: su «Comisión», comisión − déficit
//        asumido según COMM_RULE_FROM). Por coche, sin generales: el total con generales es _anStatsN / _bizNeto
//  fac = facturado del coche (ingresos sin fianzas; en gestión, el bruto con la fianza retenida que paga daños ya compensada) · occ = días alquilados (incluido el de devolución)
//  dc = días cobrados (_rentDays) repartidos por noches: divisor de «Precio medio día»
//  cap = días del período desde el primer mes con actividad de cada coche · free = cap − alquilados − en taller o bloqueados
//  bks = alquileres que empiezan en el período · clients = clientes distintos de esos alquileres (sin anonimizados) · act = hay movimientos o alquileres
function _anStats(vs,months,X){
  const s={inc:0,exp:0,ben:0,fac:0,occ:0,dc:0,cap:0,free:0,bks:0,clients:0,act:false},cl=new Set(),B=_bizIdx(X);
  const sum=a=>a.reduce((t,e)=>t+(Number(e.amount)||0),0);
  vs.forEach(v=>{
    const I=_anIdx(v,X);
    months.forEach(m=>{
      const f=I.fin[m]||[],z=_bizSum((B.v[v.id]||{})[m]||[]); // dinero: los movimientos de Negocio de este coche en el mes
      s.inc+=z.inc;s.exp+=z.exp;
      s.fac+=v.vtype==='managed'?_ownerSettle(v,f,m).tI:sum(f.filter(e=>e.type==='income'&&!_isDepositInc(e))); // A3: gestión, con la «Fianza retenida» que paga daños compensada (#195)
      const bk=I.bks.filter(b=>b.startDate.startsWith(m));
      s.bks+=bk.length;
      bk.forEach(b=>{if((b.clientName||'').trim()===_CL_ANON)return;const k=b.clientDni||b.clientName;if(k)cl.add(k);});
      let o=0,x=0;I.occ.forEach(d=>{if(d.startsWith(m))o++;});I.out.forEach(d=>{if(d.startsWith(m))x++;});
      if(f.length||o||bk.length)s.act=true;
      s.occ+=o;s.dc+=I.dc[m]||0;
      if(m<I.first)return; // el coche aún no tenía actividad: no suma días disponibles
      const dim=_anDim(m);s.cap+=dim;s.free+=Math.max(0,dim-o-x);
    });
  });
  s.ben=s.inc-s.exp;s.clients=cl.size;
  return s;
}
// Período de la pantalla: Mes (el actual, con lo reservado hasta fin de mes), Año (de enero al mes actual) o Todo (del primer al último mes con actividad)
function _anRange(vs,X,from,to){
  const cur=todayStr().slice(0,7),y=Number(cur.slice(0,4));
  if(from){ // #anC: período del informe PDF; con desde = hasta = mes actual da lo mismo que «Mes» en la pantalla
    if(!to||to<from){const t=from;from=to||from;to=t;}
    const ms=_anMonths(from,to),n=ms.length,lb=(a,b,yy)=>a===b?_anMon(a,yy):a.slice(0,4)!==b.slice(0,4)?_anMon(a,true)+'–'+_anMon(b,true):_anMon(a)+'–'+_anMon(b,yy);
    const pa=_anAdd(from,-n),pb=_anAdd(to,-n),la=_anAdd(from,-12),lz=_anAdd(to,-12);
    const cmp=[[_anMonths(pa,pb),'vs '+lb(pa,pb,pb.slice(0,4)!==to.slice(0,4))]];
    if(n<12)cmp.push([_anMonths(la,lz),'vs '+lb(la,lz,true)]);
    return{ms,cmp,q:lb(from,to,true),from,to};
  }
  if(_analyticsPer==='ano')return{ms:_anMonths(y+'-01',cur),cmp:[[_anMonths((y-1)+'-01',_anAdd(cur,-12)),'vs '+(cur.slice(5)==='01'?'ene':'ene–'+_anMon(cur))+' '+(y-1)]],q:String(y)};
  if(_analyticsPer==='todo'){let a=cur,b=cur;vs.forEach(v=>{const I=_anIdx(v,X);if(I.first<a)a=I.first;if(I.last>b)b=I.last;});
    if(_anGen())(BF||[]).forEach(e=>{const m=e&&typeof e.date==='string'?e.date.slice(0,7):'';if(/^\d{4}-\d{2}$/.test(m)){if(m<a)a=m;if(m>b)b=m;}});return{ms:_anMonths(a,b),cmp:[],q:'Todo',from:a};}
  return{ms:[cur],cmp:[[[_anAdd(cur,-1)],'vs '+_anMon(_anAdd(cur,-1))],[[_anAdd(cur,-12)],'vs '+_anMon(_anAdd(cur,-12),true)]],q:_anMon(cur,true)};
}
function setAnalyticsPeriod(p){_analyticsPer=p;try{localStorage.setItem('deiros_anPer',p);}catch(e){}renderAnalytics(document.getElementById('PC'));}

function renderAnalytics(el){
  const allV=V.filter(v=>!v.archived);
  if(!allV.length){el.innerHTML=`<div class="anim"><div class="d-empty">${ico('trend-up')}<h3>Sin vehículos</h3><p>Añade un vehículo en Flota para ver la analítica.</p></div></div>`;return;}
  const activeV=_anVs();
  const usedVtypes=VTYPES.filter(t=>allV.some(v=>(v.vehicle_type||'turismo')===t.id));

  // Filtros: propiedad en selector segmentado y tipo de vehículo en píldoras (mismos onclick); informe como secundario
  const _filterUI=`<div class="d-seg an-own" role="group" aria-label="Propiedad"><button type="button" aria-pressed="${!_analyticsOwnership}" onclick="setAnalyticsOwnership('')">Todos</button><button type="button" aria-pressed="${_analyticsOwnership==='own'}" onclick="setAnalyticsOwnership('own')">${ico('key')} Propios</button><button type="button" aria-pressed="${_analyticsOwnership==='managed'}" onclick="setAnalyticsOwnership('managed')">${ico('handshake')} Gestión</button></div>`
    +(usedVtypes.length>1?`<div class="d-pills an-vt" role="group" aria-label="Tipo de vehículo"><button type="button" aria-pressed="${!_analyticsVtype}" onclick="setAnalyticsVtype('')">Todos los tipos</button>${usedVtypes.map(t=>`<button type="button" aria-pressed="${_analyticsVtype===t.id}" onclick="setAnalyticsVtype('${escJs(t.id)}')">${ico(t.icon)} ${t.label}</button>`).join('')}</div>`:'');
  const _pdfBtn=`<button class="btn-sec an-pdf" onclick="openAnalyticsReportPicker()">${ico('doc')} Informe PDF</button>`;
  if(!activeV.length){el.innerHTML=`<div class="anim an">${_filterUI}<div class="d-empty">${ico('search')}<h3>Sin resultados</h3><p>Cambia los filtros para ver vehículos</p></div>${_pdfBtn}</div>`;return;}

  const X=new Map(),R=_anRange(activeV,X),hoy=todayStr(),cur=hoy.slice(0,7);
  const _gen=_anGen(),S=_anStatsN(activeV,R.ms,X,_gen); // dinero de Negocio (con los generales si no hay filtro)
  const _own=activeV.filter(v=>v.vtype!=='managed'),_mgd=activeV.filter(v=>v.vtype==='managed');
  const _pct=(a,b)=>b>0?Math.round(a/b*100):0;
  const _e0=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:0}).format(n||0);
  const _dm=d=>d.slice(8,10)+'/'+d.slice(5,7);
  // Variación: ▲/▼ con color (verde si mejora); u: '%' (relativa), 'pt' (puntos) o 'd' (días; menos es mejor)
  const _dl=(a,b,u)=>{
    let d,t;
    if(u==='pt'||u==='d'){d=Math.round(a-b);t=Math.abs(d)+(u==='pt'?' pt':' d');}
    else{if(!b)return '';d=Math.round((a-b)/Math.abs(b)*100);t=Math.abs(d)+' %';}
    if(!d)return '<span class="an-d">=</span>';
    const good=u==='d'?d<0:d>0;
    return `<span class="an-d ${good?'ok':'err'}">${d>0?'▲':'▼'} ${t}</span>`;
  };

  // ── 1 · Beneficio neto del período = el de Negocio (_bizNeto); con filtro, el de esos coches (sin generales). Sin variación (Rafael, 10/12/2026) ──
  const _bS=fmt(S.ben).split(','),_bE=_bS[0].replace(/\./g,''),_bD=_bS.length>1?','+_bS.slice(1).join(','):'';
  const _meta=_analyticsPer==='todo'?'Desde '+_anMon(R.from,true):'';
  // Desglose que suma la cifra (anmargen): con «Todos» y coches de los dos, Propios (con los generales: = filtro «Propios») + Gestión (= filtro «Gestión»);
  // si no, sus partes (coches propios, gestión y generales, los que haya). Sin generales (Gestión o un tipo) y con generales en el período: «sin gastos generales».
  // Margen de cada coche solo en los propios: en uno en gestión el ingreso de Negocio es la propia comisión (saldría 100 %) y ya se ve «gestión N %»
  const _G=_bizNeto(R.ms,[],X,true),_o=_bizNeto(R.ms,_own,X,false).ben,_g=_bizNeto(R.ms,_mgd,X,false).ben,_sg=!_gen&&!!(_G.inc||_G.exp);
  const _hs=_gen&&_own.length&&_mgd.length?[['Propios ('+_own.length+')',_o+_G.ben,'ok',_G.inc||_G.exp?'con generales '+fmt(_G.ben):''],['Gestión ('+_mgd.length+')',_g,'']]
    :[_own.length&&[(_gen?'Coches propios (':'Propios (')+_own.length+')',_o,'ok'],_mgd.length&&['Gestión ('+_mgd.length+')',_g,''],_gen&&['Generales',_G.ben,'']].filter(Boolean);
  const _per=[['mes','Mes'],['ano','Año'],['todo','Todo']];
  let h=`<div class="anim an">
  ${_filterUI}
  <div class="d-card xl dotbg an-hero">
    <div class="d-seg an-per" role="group" aria-label="Período">${_per.map(([k,l])=>`<button type="button" aria-pressed="${_analyticsPer===k}" onclick="setAnalyticsPeriod('${k}')">${l}</button>`).join('')}</div>
    <div class="d-ch"><span class="q ac">Beneficio neto</span><span class="q">${esc(R.q)}</span></div>
    <div class="d-n n1 ${S.ben<0?'neg':S.ben>0?'ac c-ok':'ac'}">${esc(_bE)}<small>${esc(_bD)}</small></div>
    <div class="d-meta an-mg">Margen ${_anMgH(S)}</div>
    <div class="d-meta an-si">sin IVA (aprox.) ${esc(fmt(S.sin))}</div>
    ${_sg?`<div class="d-meta an-sg">sin gastos generales</div>`:''}
    ${_meta?`<div class="d-meta an-dl">${_meta}</div>`:''}
    ${_hs.length>1?`<div class="spec an-hs">${_hs.map(([l,v,c,sb])=>`<div>${esc(l)}<b class="${v<0?'err':v>0?'c-ok':c}">${fmt(v)}</b>${sb?`<span class="dh-sub">${esc(sb)}</span>`:''}</div>`).join('')}</div>`:''}
  </div>
  ${_pdfBtn}`;

  // ── 2 · Uso de la flota en el período (variación frente al mes anterior en «Mes» y al mismo tramo del año pasado en «Año») ──
  const P=R.cmp.length?_anStats(activeV,R.cmp[0][0],X):null,_pv=P&&P.act;
  const _k=(v,l,d)=>`<div><b>${v}</b><span>${l}</span>${d?`<em class="an-kd">${d}</em>`:''}</div>`;
  h+=`<div class="d-kpi an-k4" style="--c:2">
    ${_k(_pct(S.occ,S.cap)+'%','Ocupación',_pv?_dl(_pct(S.occ,S.cap),_pct(P.occ,P.cap),'pt'):'')}
    ${_k(S.dc?fmt(S.fac/S.dc):'—','Precio medio día',_pv&&S.dc&&P.dc?_dl(S.fac/S.dc,P.fac/P.dc,'%'):'')}
    ${_k(S.cap?fmt(S.fac/S.cap):'—','Rinde al día',_pv&&S.cap&&P.cap?_dl(S.fac/S.cap,P.fac/P.cap,'%'):'')}
    ${_k(S.free+' d','Días libres',_analyticsPer==='mes'&&_pv?_dl(S.free,P.free,'d'):'')}
  </div>`;

  // ── 3 · Previsión del mes en curso: facturado de lo hecho o en curso, de lo reservado que aún no empieza y días libres que quedan ──
  {let done=0,next=0,left=0;
   activeV.forEach(v=>{const I=_anIdx(v,X),bm={};I.bks.forEach(b=>{bm[b.id]=b;});
     _fzCompFins(v,I.fin[cur]||[]).forEach(e=>{if(e.type!=='income'||_isDepositInc(e))return;const b=bm[e.bookingId||e._bookingId],a=Number(e.amount)||0;if(b&&b.startDate>hoy)next+=a;else done+=a;});
     for(let d=addDays(hoy,1),g=0;d.startsWith(cur)&&g<31;d=addDays(d,1),g++)if(!I.occ.has(d)&&!I.out.has(d))left++;});
   h+=`<div class="al-h an-h"><h3>Previsión del mes</h3><span class="q">${esc(_anMon(cur,true))}</span></div>
  <div class="an-l an-pv">
    <div class="an-li"><span>Hecho o en curso</span><b class="ok">${fmt(done)}</b></div>
    <div class="an-li"><span>Reservado, por empezar</span><b>${fmt(next)}</b></div>
    <div class="an-li"><span>Días libres hasta fin de mes</span><b class="${left?'ac':''}">${left} d</b></div>
  </div>`;}

  // ── 4 · Coches: lo que deja cada uno en el período, su ocupación, cómo está hoy y su amortización (solo propios) ──
  const _cars=activeV.map(v=>({v,s:_anStats([v],R.ms,X)})).sort((a,b)=>b.s.ben-a.s.ben);
  h+=`<div class="al-h an-h"><h3>Coches</h3><span class="q">${esc(R.q)}</span></div><div class="an-cars">`;
  _cars.forEach(({v,s})=>{
    const I=_anIdx(v,X);
    const now=I.bks.find(b=>!b.returned&&b.startDate<=hoy&&b.endDate>=hoy);
    let st,stc='';
    if(now)st=`${ico('key')} Alquilado hasta ${_dm(now.endDate)}`;
    else if(I.out.has(hoy))st=`${ico('wrench')} En taller o bloqueado hoy`;
    else{
      const past=I.bks.filter(b=>b.startDate<=hoy).map(b=>b.endDate<hoy?b.endDate:hoy).sort().pop();
      const nx=I.bks.filter(b=>b.startDate>hoy).map(b=>b.startDate).sort()[0];
      const n=past?Math.max(0,Math.round((new Date(hoy)-new Date(past))/864e5)):null;
      st=`${ico('clock')} Libre${n?` desde hace ${n} d`:''} · ${nx?'próximo '+_dm(nx):'sin reserva'}`;
      if(!nx&&(n===null||n>=3))stc=' ac';
    }
    let am='';
    const pp=Number(v.purchase_price)||0;
    if(v.vtype!=='managed'&&pp>0){
      const pr=tInc(v)-tExp(v);
      if(pr>=pp)am=`${ico('check-circle')} Amortizado`;
      else{const mm=_amortMeses(v,pp,pr);am=`Amortizado ${Math.max(0,_pct(pr,pp))} %${mm?` · ~${mm} ${mm===1?'mes':'meses'}`:''}`;}
    }
    const cm=v.vtype==='managed'?' · gestión '+_fmtPct(v.commission==null||v.commission===''?30:Number(v.commission))+' %':'';
    h+=`<button type="button" class="an-car" onclick="openV('${escJs(v.id)}')">
      <i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
      <span class="t"><span class="n">${esc(v.name)}</span>
        <span class="s">${_pct(s.occ,s.cap)}% ocup. · rinde ${s.cap?fmt(s.fac/s.cap):'—'} al día${cm}${v.vtype==='managed'||_anMg(s)===null?'':' · margen '+_anMgH(s)}</span>
        <span class="s${stc}">${st}</span>
        ${am?`<span class="s">${am}</span>`:''}</span>
      <b class="${s.ben<0?'err':s.ben>0?'c-ok':''}">${fmt(s.ben)}</b>
    </button>`;
  });
  h+=`</div>`;

  // ── 5 · Comparativa: este mes, el anterior y el mismo mes del año pasado (siempre por meses; «—» si no hay actividad) ──
  {const cols=[cur,_anAdd(cur,-1),_anAdd(cur,-12)].map(m=>({m,s:_anStatsN(activeV,[m],X,_gen)}));
   const rows=[['Facturado',s=>_e0(s.fac)],['Gastos',s=>_e0(s.exp)],['Beneficio neto',s=>_e0(s.ben),s=>s.ben>0?' c-ok':s.ben<0?' c-err':''],['Margen',s=>_anMgH(s)],['Alquileres',s=>String(s.bks)],['Clientes',s=>String(s.clients)]];
   h+=`<div class="al-h an-h"><h3>Comparativa</h3></div>
  <div class="an-cmp an-c3">
    <div class="h"><span></span>${cols.map((c,i)=>`<span>${esc(i===2?_anMon(c.m,true):_anMon(c.m))}</span>`).join('')}</div>
    ${rows.map(([l,f,k])=>`<div><span>${l}</span>${cols.map((c,i)=>`<b class="${i===0?'an-c0':''}${k&&(c.s.act||i===0)?k(c.s):''}">${c.s.act||i===0?f(c.s):'—'}</b>`).join('')}</div>`).join('')}
  </div>
  <details class="d-acc an-acc an-om"><summary><span class="t">Elegir otros meses</span>${'<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>'}</summary><div>
    <div class="d-f"><label class="q" for="cmpA">Período A</label><input type="month" id="cmpA"/></div>
    <div class="d-f"><label class="q" for="cmpB">Período B</label><input type="month" id="cmpB"/></div>
    <button class="btn-pri" onclick="runComparison()">Comparar períodos</button>
    <div id="cmpResults" class="an-cr"></div>
  </div></details>`;}

  // ── 6 · Más datos del período (plegados): clientes, duración de los alquileres y turismo vs furgoneta ──
  const _inR=b=>R.ms.includes(b.startDate.slice(0,7));
  const _allBks=activeV.flatMap(v=>_anIdx(v,X).bks.filter(_inR));
  const _fmtA=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  let _n=0;
  const _PL='<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
  const _acc=(t,body)=>`<details class="d-acc an-acc"><summary><span class="q">${String(++_n).padStart(2,'0')}</span><span class="t">${t}</span>${_PL}</summary><div>${body}</div></details>`;
  h+=`<div class="al-h an-h"><h3>Más datos</h3><span class="q">${esc(R.q)}</span></div><div class="d-list an-accs">`;
  // Clientes: KPI + top 5 (sin anonimizados)
  const _cliMap={};
  _allBks.forEach(b=>{const k=(b.clientDni||b.clientName||'').trim().toLowerCase();if(!k||(b.clientName||'').trim()===_CL_ANON)return;if(!_cliMap[k])_cliMap[k]={name:b.clientName||'—',count:0,total:0};_cliMap[k].count++;_cliMap[k].total+=Number(b.amount)||0;});
  const _cliList=Object.values(_cliMap).sort((a,b)=>b.total-a.total);
  const _recurring=_cliList.filter(c=>c.count>1);
  h+=_acc('Clientes',`<div class="d-kpi an-kpi" style="--c:2">
      <div><b class="in">${_cliList.length}</b><span>Clientes únicos</span></div>
      <div><b>${_recurring.length}<em> (${_pct(_recurring.length,_cliList.length)}%)</em></b><span>Clientes recurrentes</span></div>
    </div>
    ${_cliList.length>0?`<span class="q an-q">Top 5 por gasto</span>
    <div class="d-list an-cl">${_cliList.slice(0,5).map((c,i)=>`<div class="d-row">
      <span class="q">${String(i+1).padStart(2,'0')}</span>
      <div><div class="t ell">${esc(c.name)}</div><div class="s">${c.count} alquiler${c.count!==1?'es':''}</div></div>
      <div class="r"><b class="ok">${_fmtA(c.total)}</b>${c.count>1?'<span class="chip">Recurrente</span>':''}</div>
    </div>`).join('')}</div>`:'<p class="d-hint">Sin clientes en el período</p>'}`);
  // Duración de los alquileres: filas con barra fina y km medios
  const _dur={short:[],med:[],long:[]};
  _allBks.forEach(b=>{const d=_rentDays(b.startDate,b.startTime,b.endDate,b.endTime).dias;if(d<=3)_dur.short.push(b);else if(d<=7)_dur.med.push(b);else _dur.long.push(b);});
  const _durAvg=g=>g.length?Math.round(g.reduce((s,b)=>s+(Number(b.amount)||0),0)/g.length):0;
  const _bksKm=_allBks.filter(b=>b.kmStart&&b.kmEnd&&b.kmEnd>b.kmStart);
  const _avgKm=_bksKm.length?Math.round(_bksKm.reduce((s,b)=>s+(b.kmEnd-b.kmStart),0)/_bksKm.length):null;
  h+=_acc('Duración de los alquileres',[['Corto (1–3d)',_dur.short],['Medio (4–7d)',_dur.med],['Largo (8d+)',_dur.long]].map(([lbl,grp])=>{
      const pct=_pct(grp.length,_allBks.length);
      return `<div class="an-oc">
        <div class="an-ol"><span>${lbl}</span><b>${grp.length} alq. · ${pct}% · Ø${_fmtA(_durAvg(grp))}</b></div>
        <div class="d-bar"><i style="width:${Number(pct)}%"></i></div>
      </div>`;
    }).join('')
    +(_avgKm!==null?`<p class="d-hint an-km">${ico('odometer')} Km medios por alquiler: <b>${_avgKm.toLocaleString('es-ES')} km</b></p>`:''));
  // Turismo vs furgoneta (solo si hay ambos tipos): mismas cifras que el resto de la pantalla, en el período
  const _tur=activeV.filter(v=>!(v.vehicle_type||'turismo').startsWith('l')),_fur=activeV.filter(v=>(v.vehicle_type||'turismo').startsWith('l'));
  if(_tur.length>0&&_fur.length>0){
    const _tv=[_anStats(_tur,R.ms,X),_anStats(_fur,R.ms,X)];
    h+=_acc('Turismo vs furgoneta',`<div class="an-tb">
      <div class="h"><span></span><span>${ico('car')} Turismos (${_tur.length})</span><span>${ico('van')} Furgonetas (${_fur.length})</span></div>
      ${[['Facturado',st=>_fmtA(st.fac),st=>''],['Beneficio neto',st=>_fmtA(st.ben),st=>st.ben>0?'c-ok':st.ben<0?'err':''],['Alquileres',st=>st.bks,st=>''],['Ocupación',st=>_pct(st.occ,st.cap)+'%',st=>''],['Precio medio día',st=>st.dc?_fmtA(st.fac/st.dc):'—',st=>'']].map(([l,f,c])=>`<div><span>${l}</span>${_tv.map(st=>`<b class="${c(st)}">${f(st)}</b>`).join('')}</div>`).join('')}
    </div>`);
  }
  h+=`</div></div>`;
  el.innerHTML=h;
  // «Elegir otros meses»: por defecto, el mes anterior y el actual
  const elA2=document.getElementById('cmpA');const elB2=document.getElementById('cmpB');
  if(elA2&&!elA2.value)elA2.value=_anAdd(cur,-1);
  if(elB2&&!elB2.value)elB2.value=cur;
}

// → js/pdf_excel.js: Informe de Analítica en PDF (PR 3 de la división; solo movido)

// ═══════════════════════════════════════════════════════════ LIQUIDACIONES
function renderLiquidaciones(ownerId,el){
  const o=OW.find(o=>o.id===ownerId);if(!o)return;
  const liqs=(o.liquidaciones||[]).sort((a,b)=>b.month.localeCompare(a.month));
  const totalPaid=liqs.filter(l=>l.paid).reduce((s,l)=>s+(Number(l.amount)||0),0);

  let h=`<div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
    <div class="sec" style="margin-bottom:0">HISTORIAL DE LIQUIDACIONES</div>
    <div style="font-family:var(--mono);font-size:12px;color:var(--green);font-weight:700">Total pagado: ${fmt(totalPaid)}</div>
  </div>
  ${!liqs.length?'<div style="font-size:12px;color:var(--text3);padding:8px 0">Sin liquidaciones registradas. Se añaden al generar informes PDF.</div>':''}
  ${liqs.map(l=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:13px;font-weight:700">${l.month}</div>
      <div style="font-size:12px;color:var(--text3);margin-top:2px">${l.paidAt?new Date(l.paidAt).toLocaleDateString('es-ES'):''}</div>
      ${l.notes?`<div style="font-size:12px;color:var(--text3)">${esc(l.notes)}</div>`:''}
    </div>
    <div style="text-align:right">
      <div style="font-family:var(--mono);font-size:14px;font-weight:700;color:${l.paid?'var(--color-ok)':'var(--color-warn)'}">${fmt(l.amount)}</div>
      <div style="font-size:12px;margin-top:2px;color:${l.paid?'var(--color-ok)':'var(--color-warn)'}">${l.paid?(ico('check-circle')+' Pagada'):(ico('hourglass')+' Pendiente')}</div>
    </div>
  </div>`).join('')}
  </div>`;
  el.innerHTML=h;
}


// ═══════════════════════════════════════════════════════ DIRECCIONES (20/12/2026)
// Sugerencias al escribir una dirección y formato único: «Calle Mayor, 12, 2º B, 28320 Pinto, Madrid» (provincia tras una coma, solo si no es
// el municipio). La dirección sigue siendo un texto: sin campos nuevos. Campos con data-adr="dom" (domicilios) o data-adr="lug"
// (lugares de entrega y devolución: también los ya usados en otros alquileres, que salen sin conexión). Servicio: CartoCiudad
// (IGN, gratis y sin clave); si no responde, Photon (OpenStreetMap) durante 10 min. Sin conexión o sin sugerencias se escribe
// a mano y se guarda igual. Un solo listado a la vez, debajo del campo (o de su fila de dos campos); 300 ms de espera y la petición anterior se cancela.
const ADR_CC='https://www.cartociudad.es/geocoder/api/geocoder/',ADR_PH='https://photon.komoot.io/api/';
const ADR_VIA={TRAVESIA:'Travesía',POLIGONO:'Polígono',URBANIZACION:'Urbanización',CALLEJON:'Callejón',AUTOVIA:'Autovía',CL:'Calle',AV:'Avenida',AVDA:'Avenida',PZ:'Plaza',PZA:'Plaza',PS:'Paseo',CTRA:'Carretera',CM:'Camino'};
let _adrInp=null,_adrBox=null,_adrT=0,_adrAc=null,_adrSeq=0,_adrCcOff=0,_adrSilent=false;const _adrMem=new Map();
function _adrN(s){return String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();}
function _adrV(id){const e=document.getElementById(id);return e?String(e.value||'').trim():'';}
// «CALLE DE LA PAZ» → «Calle de la Paz»; números romanos en mayúsculas; sig: va detrás del tipo de vía («Travesía del Sol»)
function _adrTit(s,sig){
  const low=new Set(['de','del','la','las','los','el','y','e','en','a','al']);
  return String(s==null?'':s).toLowerCase().replace(/\s+/g,' ').trim().split(' ').map((w,i)=>/^(ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv|xv)$/.test(w)?w.toUpperCase():((i||sig)&&low.has(w)?w:w.replace(/(^|[-'’(\/])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()))).join(' ');
}
// Formato único: calle, número, piso/puerta, CP municipio, provincia (sin provincia si es el municipio)
function _adrFmt(o){
  const calle=[o.via,o.nom].filter(Boolean).join(' '),pr=o.muni&&o.prov&&_adrN(o.prov)!==_adrN(o.muni)?', '+o.prov:'';
  const loc=([o.cp,o.muni].filter(Boolean).join(' ')+pr).trim();
  return [calle,o.num,o.piso,loc].map(x=>String(x||'').trim()).filter(Boolean).join(', ');
}
// Candidato de CartoCiudad → partes (k: p = portal con número, s = calle sin número, o = municipio, población o lugar)
function _adrFromCC(c){
  const t=String(c.type||'').toLowerCase(),calle=t==='portal'||t==='callejero'||t==='carretera',tv=String(c.tip_via||'').toUpperCase().trim();
  const pn=t==='portal'&&c.portalNumber!=null&&String(c.portalNumber)!==''&&Number(c.portalNumber)!==0?String(c.portalNumber)+(c.extension?' '+String(c.extension).trim().toUpperCase():''):'';
  const cp=String(c.postalCode==null?'':c.postalCode).trim();
  return {k:pn?'p':calle?'s':'o',id:c.id==null?'':String(c.id),typ:t,via:calle?(ADR_VIA[tv]||_adrTit(tv)):'',nom:t==='municipio'||t==='provincia'?'':_adrTit(c.address,calle&&!!tv),num:pn,cp:/^\d{5}$/.test(cp)?cp:'',muni:_adrTit(c.muni),prov:_adrTit(c.province)};
}
// Resultado de Photon (OpenStreetMap) → partes (sin provincia: OSM da la comunidad autónoma)
function _adrFromPh(f){
  const p=f.properties,hn=String(p.housenumber||'').trim(),st=String(p.street||'').trim(),nm=String(p.name||'').trim(),cp=String(p.postcode||'').trim();
  const muni=String(p.city||(p.type==='city'?nm:'')||'').trim(),nom=hn||p.type==='street'?(st||nm):(nm||st);
  return {k:hn?'p':p.type==='street'?'s':'o',id:'',typ:'ph',via:'',nom:!hn&&nom===muni?'':nom,num:hn,cp:/^\d{5}$/.test(cp)?cp:'',muni,prov:''};
}
// Lugares ya usados en los alquileres (más usados primero; sin anonimizados)
function _adrHist(q){
  const n=_adrN(q),c=new Map();
  V.forEach(v=>(v.bookings||[]).forEach(b=>[b.deliveryPlace,b.returnPlace].forEach(s=>{s=String(s||'').trim();if(!s||/Lugar anonimizado/.test(s))return;const k=_adrN(s),e=c.get(k)||{s,n:0};e.n++;c.set(k,e);})));
  return [...c.entries()].filter(([k])=>!n||k.includes(n)).sort((a,b)=>b[1].n-a[1].n).slice(0,3).map(x=>x[1].s);
}
async function _adrFetch(q,lug,sig){
  if(Date.now()-_adrCcOff>6e5){
    try{
      const r=await fetch(ADR_CC+'candidates?limit=6&no_process='+(lug?'provincia,expendeduria':'municipio,provincia,poblacion,toponimo,expendeduria,carretera')+'&q='+encodeURIComponent(q),{signal:sig});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const j=await r.json();
      return {src:'cc',items:(Array.isArray(j)?j:[]).filter(c=>c&&typeof c==='object').map(_adrFromCC).filter(x=>x.nom||x.muni)};
    }catch(e){if(sig.aborted)throw e;_adrCcOff=Date.now();}
  }
  const r=await fetch(ADR_PH+'?limit=6&lat=40.244&lon=-3.700&bbox=-18.2,27.6,4.4,43.8&q='+encodeURIComponent(q),{signal:sig});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const j=await r.json();
  return {src:'ph',items:(j&&Array.isArray(j.features)?j.features:[]).filter(f=>f&&f.properties&&(!f.properties.countrycode||f.properties.countrycode==='ES')).map(_adrFromPh).filter(x=>x.nom||x.muni)};
}
// Pone el texto en el campo y avisa a sus oninput (p. ej. «Lugar de devolución» igual que la entrega) sin volver a buscar
function _adrSet(inp,val){inp.value=val;_adrSilent=true;try{inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));}finally{_adrSilent=false;}}
function _adrClose(){clearTimeout(_adrT);if(_adrAc){_adrAc.abort();_adrAc=null;}_adrSeq++;if(_adrBox&&_adrBox.parentNode)_adrBox.remove();_adrBox=null;}
function _adrOnInput(inp){
  if(_adrInp!==inp)_adrClose();
  _adrInp=inp;clearTimeout(_adrT);if(_adrAc){_adrAc.abort();_adrAc=null;}_adrSeq++;
  const q=String(inp.value||'').trim(),lug=inp.dataset.adr==='lug',hist=lug?_adrHist(q):[];
  if(q.length<3){if(!q&&hist.length)_adrShow(inp,hist,null,'');else _adrClose();return;}
  if(!navigator.onLine){_adrShow(inp,hist,null,'Sin conexión: escribe la dirección a mano; se guarda igual.');return;}
  _adrShow(inp,hist,null,'Buscando…');
  _adrT=setTimeout(()=>_adrRemote(inp,q,hist),300);
}
async function _adrRemote(inp,q,hist){
  const seq=_adrSeq,lug=inp.dataset.adr==='lug',key=(lug?'l|':'d|')+_adrN(q);
  let res=_adrMem.get(key);
  if(!res){
    const ac=new AbortController(),to=setTimeout(()=>ac.abort(),8000);_adrAc=ac;
    try{res=await _adrFetch(q,lug,ac.signal);_adrMem.set(key,res);if(_adrMem.size>60)_adrMem.delete(_adrMem.keys().next().value);}
    catch(e){res=null;}finally{clearTimeout(to);if(_adrAc===ac)_adrAc=null;}
  }
  if(seq!==_adrSeq||_adrInp!==inp||!inp.isConnected)return;
  if(!res){_adrShow(inp,hist,null,'No se han podido cargar sugerencias: escribe la dirección a mano; se guarda igual.');return;}
  _adrShow(inp,hist,res,res.items.length?'':'Sin sugerencias: escríbela a mano; se guarda igual.');
}
function _adrShow(inp,hist,res,msg){
  let b=_adrBox;
  if(!b||!b.isConnected||b._inp!==inp){
    if(b&&b.parentNode)b.remove();
    b=document.createElement('div');b.className='adr-l';b.setAttribute('role','listbox');b.setAttribute('aria-label','Sugerencias de dirección');
    b.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();}); // el campo no pierde el foco al tocar
    b.addEventListener('click',_adrClick);
    (inp.closest('.d-2,.r2')||inp).insertAdjacentElement('afterend',b);b._inp=inp;_adrBox=b; // en una fila de dos campos, debajo de la fila (ancho completo)
  }
  const items=res?res.items:[],seen=new Set(hist.map(_adrN));
  let h=hist.map((s,i)=>'<button type="button" class="adr-o" role="option" data-h="'+i+'">'+ico('clock')+'<span><b>'+esc(s)+'</b><small>Usado en otros alquileres</small></span></button>').join('');
  items.forEach((x,i)=>{
    const f=_adrN(_adrFmt(x));if(seen.has(f))return;seen.add(f);
    const l1=x.nom?[[x.via,x.nom].filter(Boolean).join(' '),x.num].filter(Boolean).join(', '):_adrFmt(Object.assign({},x,{cp:''})),l2=x.nom?_adrFmt({cp:x.cp,muni:x.muni,prov:x.prov}):'';
    h+='<button type="button" class="adr-o" role="option" data-i="'+i+'">'+ico(x.k==='o'?'map':'pin')+'<span><b>'+esc(l1)+'</b>'+(l2||x.k==='s'?'<small>'+esc(l2)+(x.k==='s'?(l2?' · ':'')+'elige y escribe el número':'')+'</small>':'')+'</span></button>';
  });
  if(msg)h+='<div class="adr-m" aria-live="polite">'+esc(msg)+'</div>';
  if(items.length)h+='<div class="adr-a">'+(res.src==='cc'?'Direcciones: CartoCiudad · CC BY 4.0 scne.es':'Direcciones: © colaboradores de OpenStreetMap')+'</div>';
  if(!h){_adrClose();return;}
  b._hist=hist;b._it=items;b._x=null;b.innerHTML=h;
}
function _adrClick(e){
  const b=_adrBox,inp=_adrInp;if(!b||!inp)return;
  if(e.target.closest('[data-ok]')){_adrDone();return;}
  const o=e.target.closest('.adr-o');if(!o)return;
  if(o.dataset.h!=null){_adrSet(inp,b._hist[+o.dataset.h]||'');_adrClose();return;}
  const x=b._it[+o.dataset.i];if(!x)return;
  const dom=inp.dataset.adr==='dom';
  _adrSet(inp,_adrFmt(x));
  if(x.k==='o'||(x.k==='p'&&!dom)){_adrClose();return;}
  // Calle sin número o domicilio: «Nº» y «Piso / puerta» (opcional) debajo; el campo se va completando al escribir
  b._x=x;
  b.innerHTML='<div class="adr-f'+(dom?'':' lug')+'"><label><span class="q">Nº</span><input id="adrNum" inputmode="numeric" autocomplete="off" placeholder="12" value="'+esc(x.num)+'"/></label>'
    +(dom?'<label><span class="q">Piso / puerta</span><input id="adrPiso" autocomplete="off" placeholder="Opcional: 2º B"/></label>':'')
    +'<button type="button" class="btn-pri adr-ok" data-ok="1">'+ico('check')+' Listo</button></div>';
  b.querySelectorAll('input').forEach(i=>{
    i.addEventListener('input',()=>_adrSet(inp,_adrFmt(Object.assign({},x,{num:_adrV('adrNum'),piso:_adrV('adrPiso')}))));
    i.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();_adrDone();}});
  });
  const f=document.getElementById(x.k==='s'||!dom?'adrNum':'adrPiso');if(f)f.focus();
}
// «Listo» (o salir de los dos campos): texto final y, si se eligió una calle y se escribió el número, su código postal
async function _adrDone(){
  const b=_adrBox,inp=_adrInp;if(!b||!inp||!b._x){_adrClose();return;}
  const x=Object.assign({},b._x,{num:_adrV('adrNum'),piso:_adrV('adrPiso')});
  _adrClose();const want=_adrFmt(x);_adrSet(inp,want);
  const n=parseInt(x.num,10);
  if(x.k!=='s'||!x.id||x.typ!=='callejero'||!(n>0)||!navigator.onLine)return;
  const ac=new AbortController(),to=setTimeout(()=>ac.abort(),6000);
  try{
    const r=await fetch(ADR_CC+'find?id='+encodeURIComponent(x.id)+'&type=callejero&portal='+n,{signal:ac.signal});
    const j=r.ok?await r.json():null,cp=String(j&&j.postalCode!=null?j.postalCode:'').trim();
    if(/^\d{5}$/.test(cp)&&cp!==x.cp&&inp.isConnected&&inp.value===want)_adrSet(inp,_adrFmt(Object.assign(x,{cp})));
  }catch(e){}finally{clearTimeout(to);}
}
document.addEventListener('input',e=>{const t=e.target;if(_adrSilent||!t||!t.dataset||!t.dataset.adr)return;_adrOnInput(t);},true);
document.addEventListener('focusin',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.adr==='lug'&&!String(t.value||'').trim())_adrOnInput(t);});
document.addEventListener('focusout',e=>{
  const t=e.target;if(!_adrBox||!(t===_adrInp||_adrBox.contains(t)))return;
  setTimeout(()=>{const a=document.activeElement;if(!_adrBox||a===_adrInp||_adrBox.contains(a))return;if(_adrBox._x)_adrDone();else _adrClose();},250);
});
// Municipio del lugar de devolución («…, 28320 Pinto, Madrid»): en «Registrar devolución» propone su precio medio si el
// municipio y el precio están vacíos (como elegirlo en la lista; se puede cambiar). Textos sin código postal: nada.
async function _retMuniFromPlace(b){
  const m=/(?:^|,\s*)\d{5}\s+([^,]+?)(?:\s*,\s*([^,]+?))?\s*$/.exec(String((b&&(b.returnPlace||b.deliveryPlace))||'').trim());if(!m)return;
  const d=await _fuelData();const mu=document.getElementById('retMuni'),pr=document.getElementById('retFuelPrice');
  if(!d||!Array.isArray(d.m)||!mu||mu.value.trim()||!pr||String(pr.value).trim())return;
  const n=_adrN(m[1]),p=_adrN(m[2]||''),ok=x=>Array.isArray(x)&&typeof x[0]==='string'&&_adrN(x[0])===n;
  let mi=p?d.m.findIndex(x=>ok(x)&&_adrN(x[1])===p):-1;if(mi<0)mi=d.m.findIndex(ok);if(mi<0)return;
  mu.value=_fuelMuniLabel(d.m[mi]);_retShowPrice(d,mi);
  const info=document.getElementById('retPriceInfo');if(info&&/^Media/.test(info.textContent))info.textContent+=' · municipio del lugar de devolución';
}

// → js/datos_clientes.js: selector de clientes en los formularios (PR 5 de la división; solo movido)

async function toggleDelivery(bookingId){
  // #105: sin entregar, abre «Entregar coche» (km, combustible y fotos); quien llama cierra su hoja y repinta como siempre.
  // Deshacer «Entregado» pide confirmación (#136; si se cancela devuelve false y no cambia nada) y no borra las fotos.
  const _fxB=_fxVB(bookingId);
  if(_fxB&&!_fxB.b.delivered){closeSheet();setTimeout(function(){_fxDeliver(bookingId);},200);return;}
  if(_fxB&&!await uiConfirm('¿Deshacer «Entregado»?\n\nEl alquiler volverá a estar sin entregar y se borrará la hora de entrega. Los km, el combustible y las fotos de la entrega se conservan.'))return false;
  if(_fxB&&_fxCount(bookingId,'entrega'))_saveToast('Las fotos de la entrega se conservan en el alquiler.','w');
  V.forEach(v=>{const b=(v.bookings||[]).find(b=>b.id===bookingId);if(b){
    b.delivered=!b.delivered;
    if(b.delivered&&!b.deliveredAt)b.deliveredAt=new Date().toISOString();
    else if(!b.delivered)delete b.deliveredAt;
    save();renderDetail(document.getElementById('PC'));
  }});
}
async function toggleReturn(bookingId){
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb)return;
  if(_bb.returned){const _rc=(Array.isArray(_bb.finance)?_bb.finance:[]).filter(f=>f&&f._returnCharge&&Number(f.amount)>0); // #136: confirmar antes de deshacer; dice qué cargos se borran
    if(!await uiConfirm('¿Deshacer «Devuelto»?\n\n'+(_rc.length?'Se borrarán los cargos de la devolución: '+_rc.map(f=>(f.concept||'Cargo')+' '+fmtF(f.amount)).join(' y ')+(_rc.length>1?' (total '+fmtF(_rc.reduce((s,f)=>s+Number(f.amount),0))+')':'')+'. Si vuelves a registrar la devolución, se calculan de nuevo.':'No hay cargos de la devolución que borrar.')+'\n\nEl alquiler volverá a estar sin devolver. Los km y el combustible anotados y las fotos se conservan.'))return;}
  if(_bb.returned){_bb.returned=false;delete _bb.returnedAt;if(Array.isArray(_bb.finance))_bb.finance=_bb.finance.filter(f=>!f._returnCharge);_fzRetSync(_bb);save();closeSheet();renderDetail(document.getElementById('PC'));return;}
  closeSheet();
  setTimeout(function(){openReturnModal(bookingId);},200);
}


// Rebuild v.finances for a booking from scratch using b.amount + b.finance extensions
function _syncBookingToVFinances(v, b){
  if(!v||!b)return;
  if(!safeDate(b.startDate)||!safeDate(b.endDate))return;
  const bId=b.id;
  // Remove ALL existing v.finances entries for this booking (original + extensions)
  v.finances=(v.finances||[]).filter(f=>
    f.bookingId!==bId && !(_bb_extIds(b).includes(f.id))
  );
  // Ampliaciones registradas en b.finance
  const exts=(b.finance||[]).filter(f=>f.type==='income'&&f.concept&&f.concept.startsWith('Ampliaci'));
  // El importe base se reparte hasta el fin original (anterior a la primera ampliación), como en el alta
  let baseEnd=b.endDate;
  exts.forEach(function(ext){
    const m=ext.concept.match(/\((\d{4}-\d{2}-\d{2})\s*\S+\s*(\d{4}-\d{2}-\d{2})\)/);
    if(m&&safeDate(m[1])&&m[1]>=b.startDate&&m[1]<baseEnd)baseEnd=m[1];
  });
  // Regenerate original pro-rata
  const baseEntries=proRataEntries(b.startDate,baseEnd,b.amount,b.platform,b.notes,bId);
  baseEntries.forEach(e=>v.finances.push(e));
  b.financeIds=baseEntries.map(e=>e.id);
  b.financeId=b.financeIds[0]||null;
  // Re-add extension entries from b.finance
  exts.forEach(function(ext){
    // Parse origEnd and newEnd from concept "Ampliación alquiler (YYYY-MM-DD → YYYY-MM-DD)"
    const m=ext.concept.match(/\((\d{4}-\d{2}-\d{2})\s*\S+\s*(\d{4}-\d{2}-\d{2})\)/);
    if(!m||!safeDate(m[1])||!safeDate(m[2]))return;
    const origEnd=m[1],newEnd=m[2];
    const extStart=new Date(origEnd);
    extStart.setDate(extStart.getDate()+1);
    const extStartStr=_localDateStr(extStart.getFullYear(),extStart.getMonth(),extStart.getDate());
    const extEntries=proRataEntries(extStartStr,newEnd,Number(ext.amount),b.platform,'Ampliación · '+(b.clientName||''),bId);
    extEntries.forEach(e=>{e._extension=true;v.finances.push(e);});
    const extIds=extEntries.map(e=>e.id);
    b.financeIds=b.financeIds.concat(extIds);
  });
}
function _bb_extIds(b){return(b.financeIds||[]);}

function repairBookingFinances(bookingId){
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb){uiAlert('Alquiler no encontrado.');return;}
  _syncBookingToVFinances(_bv,_bb);
  save();
  renderDetail(document.getElementById('PC'));
  uiAlert('Finanzas del vehículo actualizadas correctamente.');
}
function openExtendBooking(bookingId){
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb)return;
  const today=todayStr();
  const todayM=today.slice(0,7);
  const origEnd=(typeof _bb.endDate==='string')?_bb.endDate:'';
  // Guardar en window para que _confirmExtend() los recupere al pulsar Confirmar
  window._extBookingId=bookingId;
  window._extOrigEnd=origEnd;
  const origEndM=origEnd.slice(0,7);
  // Auto-sync v.finances for this booking before extending
  // This ensures extension entries from previous runs are reflected
  // (no popup needed - just silently fix and continue)
  {
    const _allVFin=(_bv.finances||[]).filter(f=>f.bookingId===bookingId&&f.autoFromBooking);
    const _extInBFin=(_bb.finance||[]).filter(f=>f.type==='income'&&f.concept&&f.concept.startsWith('Ampliaci'));
    const _expectedBase=Number(_bb.amount||0);
    const _expectedTotal=_expectedBase+_extInBFin.reduce((s,f)=>s+Number(f.amount||0),0);
    const _actualTotal=_allVFin.reduce((s,f)=>s+Number(f.amount||0),0);
    if(safeDate(_bb.startDate)&&safeDate(_bb.endDate)&&Math.abs(_actualTotal-_expectedTotal)>0.5){
      // Silently rebuild v.finances for this booking
      _syncBookingToVFinances(_bv,_bb);
    }
  }

  const _curTotal=_bookingClientTotal(_bb);
  // #153 Precio/día sugerido = el de este alquiler: (importe base + ampliaciones anteriores) ÷ días cobrados hasta hoy, con el mismo criterio que calcRentalPrice;
  // sin importe, el €/día del tramo de la TARIFA para esos días. En Amovens/Getaround/otra plataforma no se rellena: se escribe lo que paga la plataforma.
  const _oT=safeTime(_bb.endTime);
  const _base0=Number(_bb.amount||0)+(_bb.finance||[]).filter(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci')).reduce((s,f)=>s+Number(f.amount||0)-_ampEx(f).tot,0); // A7: sin los extras por día de ampliaciones anteriores
  const _u0=safeDate(_bb.startDate)&&safeDate(origEnd)?_extUnits(_bb.startDate,safeTime(_bb.startTime),origEnd,_oT).u:0;
  const _sugPd=_base0>0&&_u0>0?Math.round(_base0/_u0*100)/100:(_bb.platform&&_platK(_bb.platform)!=='sinapp')?(String(_bv.vehicle_type||'turismo').startsWith('l')?45:30):Math.round(_tarifa(_bb.startDate,safeTime(_bb.startTime),origEnd,_oT,String(_bv.vehicle_type||'turismo').startsWith('l'),_bv).pd*100)/100;
  const _isPlat=!!_bb.platform&&_platK(_bb.platform)!=='sinapp';
  const _platL=_isPlat?(PLATS[_bb.platform]?PLATS[_bb.platform].label:String(_bb.platform)):'';
  const _sugS=_sugPd.toFixed(2).replace('.',',');
  // #tarifa PR 2 (Rafael, 18/12/2026): Sin app → los días y horas añadidos se cobran a min(€/día del contrato, €/día de la TARIFA de la duración total nueva × 1,10).
  // €/día del contrato = el precio/día escrito a mano (priceDay) o, si no, el del propio alquiler (_sugPd: con la tarifa, el del tramo). Escribir precio/día o diferencia manda (#153)
  const _tarA=!_isPlat&&!!safeDate(_bb.startDate)&&!!safeDate(origEnd),_pdC=Number(_bb.priceDay)>0?Number(_bb.priceDay):_sugPd;
  window._extCtx={cur:_curTotal,origEnd,oT:_oT,b:_bb,v:_bv,tar:_tarA,pdC:_pdC};window._extLast=_tarA?'tar':'pd';window._extErr='';window._extEx=null; // A7: b y v para los extras por día
  const _fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);

  openSheet('<div class="stitle">Ampliar alquiler</div>'
    +'<div class="d-meta">'+esc(_bv.name)+' · '+esc(_bv.plate)+'</div>'
    +'<div class="spec al-sp al-mb">'
    +'<div class="w2">Periodo actual<b>'+esc(fmtDMY(_bb.startDate))+' → '+esc(fmtDMY(origEnd))+'</b>'+(_bb.endTime?'<span class="dh-sub">hasta las '+esc(_bb.endTime)+'</span>':'')+'</div>'
    +'<div class="w2">Total actual del alquiler<b>'+_fmtE(_curTotal)+'</b></div>'
    +'</div>'
    +'<div class="d-2">'
    +'<div class="d-f"><label class="q" for="extNewEnd">Nueva fecha fin *</label><input id="extNewEnd" type="date" value="'+esc(safeDate(origEnd))+'" min="'+esc(safeDate(origEnd))+'" oninput="_extUpdateCalc()" onchange="_extUpdateCalc()"/></div>'
    +'<div class="d-f"><label class="q" for="extNewTime">Hora fin</label><input id="extNewTime" type="time" value="'+esc(safeTime(_bb.endTime)||'20:00')+'" oninput="_extUpdateCalc()" onchange="_extUpdateCalc()"/></div>'
    +'</div>'
    +'<div id="extDays" class="ex-dias off" aria-live="polite"></div>'
    +'<div class="d-2 ex-2">'
    +'<div class="d-f"><label class="q" for="extPd">Precio/día</label><div class="d-pre ct-pu"><span>€</span><input id="extPd" type="text" inputmode="decimal" autocomplete="off" value="'+(_isPlat?'':_sugS)+'" placeholder="0,00" oninput="window._extLast=\'pd\';_extUpdateCalc()"/><span class="ct-u">/día</span></div></div>'
    +'<div class="d-f"><label class="q" for="extDiff">Diferencia a pagar</label><div class="d-pre"><span>€</span><input id="extDiff" class="ex-calc" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" oninput="window._extLast=\'diff\';_extUpdateCalc()"/></div></div>'
    +'</div>'
    +'<p id="extLink" class="d-hint ex-lk"></p>'
    +'<input id="extNewTotal" type="hidden" value=""/>'
    +'<div id="extCalcBox" class="d-tot al-tot" aria-live="polite">'
    +'<span class="q">Total del alquiler</span>'
    +'</div>'
    +'<div class="al-h"><h3>Paquetes de km extra</h3></div>'+_kmPackHtml()
    +'<p class="d-hint" id="extKmDiff" aria-live="polite"></p>'
    +'<div class="d-f" style="margin-top:14px"><label class="q" for="extPay">Método de pago de la ampliación</label><select id="extPay">'+_ivaOpts(_ivaPayOk(_bb.payMethod))+'</select></div>'
    +('<div class="d-acts al-end"><button id="extOk" class="btn-pri" onclick="_confirmExtend()">'+ico('check-circle')+' Confirmar ampliación</button>')
    +('<button onclick="generateExtensionPDF(window._extBookingId)" class="btn-sec">'+ico('clipboard')+' Generar Anexo de Ampliación</button>')
    +('<button onclick="_pdfSend(\'ax\',window._extBookingId)" class="btn-sec">'+ico('send')+' Enviar anexo</button>')
    +'<button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>');
  _kmUIInit(_bb,false);window._kmUI.ext=true;_kmPackRender(); // PR 21
  _extUpdateCalc();
}

// ── A7 (Rafael, 13/12/2026): al ampliar, los extras por día del alquiler se cobran por los días añadidos (en la misma «Ampliación», sin campos nuevos) ──
// Precio por día de los extras «por día» (los de _calcExtrasTotal con importe = precio × días; conductor adicional con su escala). Los fijos no cambian al ampliar.
const EX_DIA={exConductorAdicional:14.99,exProteccionDeiros:9.99,exCargadorUniversal:2.99,exPackOcio:4.99};
// 20/12/2026: extras retirados de la oferta. Ya no se pueden elegir; solo se muestran (y se pueden quitar) en alquileres y presupuestos antiguos que ya los tienen guardados, con su importe.
// PR 19: fuente única de los extras del contrato (alta y edición del alquiler, formulario del contrato y presupuesto).
// [id, icono, nombre, precio, tipo de cobro, nota]. Cada pantalla conserva sus textos cortos de siempre (EX_TXT_*), pero ids, iconos y orden salen de aquí.
const EXTRAS_CAT=[
  ['exConductorAdicional','user','Conductor adicional','14.99','scale_dur','14,99€/día desde 15 días'],
  ['exProteccionDeiros','shield','Protección Deiros (franquicia 350€)','9.99','day','por día'],
  ['exCargadorUniversal','plug','Cargador universal + adaptadores','2.99','day','por día'],
  ['exSillaBebe','child-seat','Silla de bebé suelta','39','fixedPlus','cobro único/escalado'],
  ['exFueraComunidad','map','Fuera de comunidad autónoma','9.99','scale_fixed','por alquiler'],
  ['exFueraNacional','globe','Fuera de territorio nacional','69','scale_fixed','por alquiler'],
  ['exEntregaDomicilio','home','Entrega a domicilio / lugar acordado','50','fixed','por defecto 50 €'],
  ['exDevolucionFueraHorario','clock','Devolución fuera de horario','14.99','fixedPlus','cobro único/escalado'],
  ['exSeguroLimpieza','broom','Seguro de limpieza (prepago)','24.99','fixed','cobro único'],
  ['exRotulacion','tag','Rotulación temporal empresa','49','fixedPlus','cobro único/escalado'],
];
const EX_AEROPUERTO_ANT=['exEntregaAeropuerto','plane','Entrega aeropuerto/hotel/estación','59','fixed','tarifa anterior · cobro único'];
const EX_DIA_IDS=['exConductorAdicional','exProteccionDeiros','exCargadorUniversal'];
const EX_FIJO1_IDS=['exSillaBebe','exFueraComunidad','exFueraNacional'];
const EX_FIJO2_IDS=['exDevolucionFueraHorario','exSeguroLimpieza','exRotulacion'];
// Textos de siempre del formulario del contrato: [nombre, precio, nota]
const EX_TXT_CT={exConductorAdicional:['Conductor adicional','29,98€/día','baja a 14,99€/día desde 15 días'],exProteccionDeiros:['Protección Deiros','9,99€/día','Cubre franquicia hasta 350€'],exCargadorUniversal:['Cargador universal + adaptadores','2,99€/día',''],
  exSillaBebe:['Silla de bebé suelta','39€','precio fijo (exceso proporcional >30d)'],exFueraComunidad:['Fuera de comunidad autónoma','9,99€','escala ×2 si >15 días'],exFueraNacional:['Fuera de territorio nacional','69€','escala ×2 si >15 días'],
  exDevolucionFueraHorario:['Devolución fuera de horario','14,99€',''],exSeguroLimpieza:['Seguro de limpieza (prepago)','24,99€','cobro único'],exRotulacion:['Rotulación temporal empresa','49€','']};
// Textos de siempre del alta y la edición del alquiler: [nombre, precio]
const EX_TXT_AL={exConductorAdicional:['Conductor adicional','29,98€/día','baja a 14,99€/día desde 15 días'],exProteccionDeiros:['Protección Deiros','9,99€/día'],exCargadorUniversal:['Cargador universal','2,99€/día'],
  exSillaBebe:['Silla de bebé','39€'],exFueraComunidad:['Fuera de comunidad','9,99€'],exFueraNacional:['Fuera de nacional','69€'],
  exDevolucionFueraHorario:['Devolución fuera de horario','14,99€'],exSeguroLimpieza:['Seguro de limpieza','24,99€'],exRotulacion:['Rotulación empresa','49€']};
function _exCatRows(ids,txt){
  return ids.map(id=>EXTRAS_CAT.find(r=>r[0]===id)).filter(Boolean).map(r=>{let t=(txt&&txt[r[0]])||[r[2],String(r[3]).replace('.',',')+'€',r[5]];
    if(r[0]==='exConductorAdicional'&&window._adFormV===1)t=txt===EX_TXT_CT?['Conductor adicional','14,99€/día','escala ×2 si >15 días']:['Conductor adicional','14,99€/día'];
    return [r[0],r[1]].concat(t);});
}
// PR 24: conductor adicional, escala nueva (adV:2): 29,98 €/día el primer día, baja hasta 14,99 €/día desde 15 días.
// Alquileres y presupuestos sin adV conservan la escala antigua.
function _adAmt(d){
  const a=Math.round(Math.round(14.99*Math.max(1,2-Math.max(0,(d-1)/14))*100)/100*d*100)/100;
  // Entre 14 y 15 días (horas sueltas) no puede costar más que 15 días completos.
  return d>14&&d<15?Math.min(a,Math.round(14.99*15*100)/100):a;
}
const EX_RETIRADOS=['exProteccionDeiros','exCargadorUniversal','exFueraComunidad','exFueraNacional','exPackConfort'];
function _exVisible(ex,id){return EX_RETIRADOS.indexOf(id)<0||(Array.isArray(ex)&&ex.some(x=>x&&x.id===id));}
const EX_DIA_FURG={exSeparadorCarga:14.99,exRevestimientoSuelo:9.99,exCorreasCinchas:4.99,exRampaCarga:9.99,exFajaGuantes:4.99,exCajaHerramientas:4.99,exCarretillaPlegable:4.99,exEstantesInteriores:14.99,exSeguroMercancias:9.99};
function _exDiaAmt(id,d,isFurg,adV){
  const p=EX_DIA[id]!=null?EX_DIA[id]:(isFurg&&EX_DIA_FURG[id]!=null?EX_DIA_FURG[id]:null);if(p==null||!(d>0))return null;
  if(id==='exConductorAdicional'&&adV===2)return _adAmt(d);
  if(id==='exConductorAdicional')return Math.round(Math.round(p*Math.min(2,1+Math.max(0,(d-1)/14))*100)/100*d*100)/100;
  return Math.round(p*d*100)/100;
}
// Extras por día de una ampliación (fin anterior oE/oT → nuevo fin nE/nT): por cada extra por día del alquiler (b.extras), lo que cuesta del inicio al nuevo fin
// menos lo que costaba hasta el fin anterior, con los días de _rentDays (#199). Amovens/Getaround/otra plataforma: ninguno. Etiqueta sin el «×Nd» del alta.
function _extExtras(b,v,oE,oT,nE,nT){
  const out={items:[],tot:0};if(!b||!v||!safeDate(b.startDate)||!safeDate(oE)||!safeDate(nE)||nE<=oE)return out;
  if(b.platform&&_platK(b.platform)!=='sinapp')return out;
  const isF=String(v.vehicle_type||'').startsWith('l'),st=safeTime(b.startTime),hh=!!(st&&oT&&nT);
  const d0=_rentDaysU(_rentDays(b.startDate,hh?st:'',oE,hh?oT:'')),d1=_rentDaysU(_rentDays(b.startDate,hh?st:'',nE,hh?nT:''));
  (Array.isArray(b.extras)?b.extras:[]).forEach(e=>{if(!e)return;const a0=_exDiaAmt(e.id,d0,isF,b.adV),a1=_exDiaAmt(e.id,d1,isF,b.adV);if(a0==null||a1==null)return;
    const a=Math.max(0,Math.round((a1-a0)*100)/100);if(a>0){out.items.push({label:String(e.label||'Extra').replace(/\s*×[\d.,]+d$/,''),amt:a});out.tot=Math.round((out.tot+a)*100)/100;}});
  return out;
}
// En la nota de la ampliación (texto de siempre): « · Extras por día: Protección Deiros (franquicia 350€) 19,98 €; Pack Ocio 9,98 €». _ampEx la lee (recibo, anexo, precio/día).
const _AMP_EX=' · Extras por día: ';
function _ampExTxt(x){return x&&x.items&&x.items.length?(_AMP_EX+x.items.map(i=>String(i.label).replace(/;/g,',')+' '+fmtF(i.amt)).join('; ')).replace(/[\u00a0\u202f]/g,' '):'';}
function _ampEx(f){
  const out={items:[],tot:0},s=String(f&&f.notes||''),k=s.indexOf(_AMP_EX);if(k<0)return out;
  s.slice(k+_AMP_EX.length).split(_AMP_SC)[0].split(' · ')[0].split('; ').forEach(t=>{const m=/^(.*\S)\s+(\d{1,3}(?:\.\d{3})*,\d{2}) €$/.exec(t.trim());
    if(m){const a=Number(m[2].replace(/\./g,'').replace(',','.'));out.items.push({label:m[1],amt:a});out.tot=Math.round((out.tot+a)*100)/100;}});
  return out;
}
// fix2b: fin de la última ampliación del alquiler ('' si no tiene), sacado del concepto «Ampliación alquiler (A → B)»
function _ampHasta(b){let z='';(Array.isArray(b&&b.finance)?b.finance:[]).forEach(f=>{if(!f||f.type!=='income'||!String(f.concept||'').startsWith('Ampliaci'))return;
  const m=String(f.concept).match(/\((\d{4}-\d{2}-\d{2})\s*\S+\s*(\d{4}-\d{2}-\d{2})\)/);if(m&&safeDate(m[2])&&m[2]>z)z=m[2];});return z;}
// fix2b: al editar con las fechas cambiadas, los extras por día de b.extras son los de todo el alquiler (X, de _calcExtrasTotal) menos lo que ya cobraron
// sus ampliaciones (nota « · Extras por día», por etiqueta sin el «×Nd»). Así alta + ampliaciones = extras de todo el período, sin cobrar dos veces. Cambia X.
function _ampExRestar(b,X){
  const lb=s=>String(s||'').replace(/\s*×[\d.,]+d$/,''),q={};
  (Array.isArray(b&&b.finance)?b.finance:[]).forEach(f=>{if(f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci'))_ampEx(f).items.forEach(i=>{q[i.label]=Math.round(((q[i.label]||0)+i.amt)*100)/100;});});
  Object.keys(X.items).forEach(id=>{const it=X.items[id],y=q[lb(it.label)];if(!y||(EX_DIA[id]==null&&EX_DIA_FURG[id]==null))return;
    const a=Math.max(0,Math.round((it.amt-y)*100)/100);X.total=Math.round((X.total-it.amt+a)*100)/100;it.amt=a;});
  return X;
}
// #153 Días cobrables entre dos fechas+horas con el criterio de calcRentalPrice (horas de reloj, #150): cada 24 h = 1 día;
// horas sueltas: desde 6 h, un día más; menos de 6 h, a 1/6 del precio/día cada hora. Sin horas: daysBetween. u = días equivalentes.
function _extUnits(sd,st,ed,et){const r=calcRentalPrice(sd,st&&et?st:'',ed,st&&et?et:'',0);return {u:r.extraHours>=6?r.chargeDays:r.fullDays+r.extraHours/6,full:r.fullDays,h:r.extraHours,charge:r.chargeDays};}
// Importe escrito a mano: admite coma o punto decimal, «€» y espacios (1.234,50 → 1234.5). Vacío → null; no numérico → NaN
function _extNum(s){s=String(s==null?'':s).replace(/[\s€\u00a0]/g,'');if(s==='')return null;if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');const n=Number(s);return Number.isFinite(n)?n:NaN;}
// #153 Recalcula la hoja «Ampliar alquiler»: +N días, la casilla que no se ha escrito (manda la última editada: window._extLast) y el total.
// Lo que se guarda no cambia: el nuevo total (total actual + diferencia) va en #extNewTotal y _confirmExtend lo usa como antes.
function _extUpdateCalc(){
  const c=window._extCtx,g=id=>document.getElementById(id);
  const eD=g('extNewEnd'),eT=g('extNewTime'),pdI=g('extPd'),dfI=g('extDiff'),tot=g('extNewTotal'),dBox=g('extDays'),box=g('extCalcBox'),lk=g('extLink'),okB=g('extOk');
  if(!c||!eD||!pdI||!dfI||!tot||!dBox||!box)return;
  const fE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const R2=n=>Math.round(n*100)/100,f2=n=>R2(n).toFixed(2).replace('.',','),dd=n=>n+' día'+(n!==1?'s':'');
  const nE=safeDate(eD.value),nT=safeTime(eT&&eT.value)||c.oT,et=c.oT?nT:'';
  let err='',u=0;
  if(!nE||nE<=c.origEnd){
    err='La nueva fecha debe ser posterior a la fecha de fin actual.';
    const early=!!nE&&nE<c.origEnd;
    dBox.className='ex-dias '+(early?'err':'off');
    dBox.innerHTML='<b>+0 días</b><span>'+(early?ico('alert'):'')+'Elige una fecha posterior al '+esc(fmtDMY(c.origEnd))+'</span>';
  } else {
    const x=_extUnits(c.origEnd,c.oT,nE,et);u=x.u;
    const big='+'+_rentDaysTxt(_rentDays(c.origEnd,c.oT,nE,et)); // mismo criterio que la ficha (cobro: x.u, sin cambios)
    const sub='Hasta el '+fmtDMY(nE)+(et?' a las '+et:''); // #153: limpio, sin explicar el cálculo
    dBox.className='ex-dias';dBox.innerHTML='<b>'+esc(big)+'</b><span>'+esc(sub)+'</span>';
  }
  const X=u&&!err?_extExtras(c.b,c.v,c.origEnd,c.oT,nE,et):{items:[],tot:0};window._extEx=X; // A7: extras por día de los días añadidos
  // Precio/día ⇄ diferencia: la última que se ha escrito manda; la otra se calcula (borde discontinuo). A7: diferencia = alquiler (precio/día) + extras por día
  // #tarifa PR 2: 'tar' = alquiler Sin app sin nada escrito en la hoja: precio/día = min(€/día del contrato, €/día de la TARIFA de la duración total nueva × 1,10),
  // diferencia = días añadidos (horas ÷ 6, #199) × ese precio + extras por día; redondeo solo del total. Las dos casillas se ven calculadas (borde discontinuo)
  const last=window._extLast==='diff'?'diff':window._extLast==='tar'&&c.tar?'tar':'pd',src=last==='diff'?dfI:pdI,dst=last==='diff'?pdI:dfI;
  src.classList.toggle('ex-calc',last==='tar');dst.classList.add('ex-calc');
  const v=last==='tar'?null:_extNum(src.value);let diff=0;
  if(last==='tar'){
    let rate=c.pdC;
    if(u&&!err){const st0=safeTime(c.b.startTime),hh=!!(st0&&c.oT&&et),eT=hh?et:'',s0=hh?st0:'',tN=_tarifa(c.b.startDate,s0,nE,eT,String((c.v&&c.v.vehicle_type)||'').startsWith('l'),c.v),uN=_extUnits(c.b.startDate,s0,nE,eT).u;
      if(uN>0)rate=Math.min(c.pdC,tN.total/uN*1.1);}
    diff=u&&!err?R2(u*rate+X.tot):0;dfI.value=u&&!err?f2(diff):'';pdI.value=f2(rate);
  } else if(v!==null&&!(v>=0)){
    err=(last==='pd'?'El precio/día':'La diferencia')+' debe ser un número positivo (por ejemplo 25,50).';dst.value='';
  } else if(last==='pd'){
    diff=v===null||!u?0:R2(calcRentalPrice(c.origEnd,c.oT,nE,et,v).total+X.tot);
    dfI.value=v===null||!u?'':f2(diff);
  } else {
    diff=v===null?0:R2(v);
    if(v!==null&&u&&diff<X.tot)err='La diferencia no cubre los extras por día ('+fE(X.tot)+').';
    pdI.value=v===null||!u||diff<X.tot?'':f2((diff-X.tot)/u);
  }
  const uS=String(R2(u)).replace('.',',');
  if(lk)lk.textContent=''; // #153: sin explicaciones de cálculo (Rafael)
  // Total del alquiler = total actual + diferencia (es el «nuevo total» que se guarda, igual que si se escribiera a mano)
  if(err)diff=0;
  const nt=R2(c.cur+diff),_dS=fE(nt).split(',');
  tot.value=diff>0?String(nt):'';
  box.innerHTML='<span class="q">Total del alquiler</span>'
    +'<div class="d-n n2">'+esc(_dS[0].replace(/\./g,''))+'<small>'+esc(_dS.length>1?','+_dS.slice(1).join(','):'')+'</small></div>'
    +(X.items.length&&!err?'<p class="d-hint ex-xd">'+esc('Incluye extras por día: '+X.items.map(i=>i.label+' '+fE(i.amt)).join(' · '))+'</p>':'')
    +(err&&(u||(nE&&nE<c.origEnd))?'<p class="d-hint err">'+ico('alert')+' '+esc(err)+'</p>':'');
  if(okB)okB.disabled=!!err;
  window._extErr=err;
  // PR 21: paquete de km en la ampliación (días nuevos para ilimitados) y diferencia a cobrar
  if(window._kmUI&&window._kmUI.ext&&document.getElementById('kmPackBox')){const S=window._kmUI,cf=_kmCfg(),dd=_kmUIDays();
    if(S.sel==='unl'&&dd<cf.minDays-1e-9&&!(S.oldUnl&&!S.touched)){S.sel=null;S.touched=true;_saveToast('El alquiler dura menos de '+cf.minDays+' días: se han quitado los km ilimitados','warn');}
    const bx=document.getElementById('kmPackBox');if(bx.dataset.d!==String(dd)){bx.dataset.d=String(dd);_kmPackRender();bx.dataset.d=String(dd);}
    const C=_kmExtCharge(),dl=document.getElementById('extKmDiff');
    if(dl)dl.textContent=!C?'':C.item?(C.diff>0?'Paquete de km: se añaden '+_kmEur(C.diff)+' € a cobrar (aparte del total de arriba).':'Paquete de km: sin cargo adicional.'):(C.paid>0?'Se quita el paquete de km. Lo ya cobrado no se devuelve automáticamente.':'');}
}

function _confirmExtend(){
  const bookingId=window._extBookingId;const origEnd=window._extOrigEnd;
  if(window._extErr){uiAlert(window._extErr);return;} // #153: fecha no posterior o importe no válido (el botón ya está desactivado)
  const newEnd=document.getElementById('extNewEnd')?.value;
  const newTime=document.getElementById('extNewTime')?.value||'';
  const newTotalRaw=parseFloat(document.getElementById('extNewTotal')?.value)||0;
  const _extPay=_ivaPayOk(document.getElementById('extPay')?.value); // método de pago de la ampliación (empieza con el del alquiler)
  if(!safeDate(newEnd)||!safeDate(origEnd)||newEnd<=origEnd){uiAlert('La nueva fecha debe ser posterior a la fecha de fin actual.');return;}
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb)return;

  const curTotal=_bookingClientTotal(_bb);
  const _c0=_bkCobro(_bb); // cobro antes de ampliar: si lo recibido ya incluía fianza, la diferencia queda sin cobrar (_AMP_SC)
  const extraPrice=newTotalRaw>0?Math.round((newTotalRaw-curTotal)*100)/100:0;
  if(newTotalRaw>0&&extraPrice<=0){
    uiAlert('El nuevo total ('+new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(newTotalRaw)+') debe ser mayor que el total actual ('+new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(curTotal)+').');
    return;
  }

  const today=todayStr();
  if(!_bv.finances)_bv.finances=[];

  if(extraPrice>0){
    const extStart=new Date(origEnd+'T12:00:00');
    if(isNaN(extStart.getTime()))return;
    extStart.setDate(extStart.getDate()+1);
    const extStartStr=ymd(extStart);
    if(!safeDate(extStartStr)||!safeDate(newEnd))return;
    const extEntries=proRataEntries(extStartStr,newEnd,extraPrice,_bb.platform,'Ampliación · '+(_bb.clientName||''),bookingId);
    extEntries.forEach(e=>{e._extension=true;_bv.finances.push(e);});
    const extIds=extEntries.map(e=>e.id);
    _bb.financeIds=(_bb.financeIds||(_bb.financeId?[_bb.financeId]:[])).concat(extIds);
    _bb.financeId=_bb.financeId||extIds[0]||null;
  }

  _bb.endDate=newEnd;
  if(newTime)_bb.endTime=newTime;
  _kmExtApply(_bv,_bb); // PR 21

  if(extraPrice>0){
    if(!_bb.finance)_bb.finance=[];
    _bb.finance.push({
      id:uid(),type:'income',
      concept:'Ampliación alquiler ('+origEnd+' → '+newEnd+')',
      amount:extraPrice,date:today,
      notes:'Total anterior: '+curTotal+'€ · Nuevo total: '+newTotalRaw+'€'+_ampExTxt(window._extEx&&window._extEx.tot<=extraPrice?window._extEx:null)+(_c0.fz>0&&_c0.rec>_c0.cub?_AMP_SC:'')
    });
    if(_extPay)_bb.finance[_bb.finance.length-1].payMethod=_extPay;
  }

  // Guardar datos para el PDF del anexo
  window._extLastData={bookingId,vId:_bv.id,origEnd,newEnd,newTime,curTotal,extraPrice,newTotal:newTotalRaw||curTotal};

  save();closeSheet();renderDetail(document.getElementById('PC'));
  const fE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  uiAlert('Alquiler ampliado hasta '+newEnd+'.'+(extraPrice>0?'\n+'+fE(extraPrice)+' adicionales (nuevo total: '+fE(newTotalRaw)+')':''));
}

// ── Combustible en la devolución: precios medios por municipio (robot diario, rama datos-carburantes) ──
const FUEL_URL='https://raw.githubusercontent.com/ElRafaOriginal/DEIROS/datos-carburantes/precios.json';
const FUEL_PROD_LBL={e5:'Gasolina 95 E5',ga:'Gasóleo A',glp:'GLP'};
let _fuelMem=null;
// Carburante del coche → producto del Ministerio. Eléctrico: sin cargo. Gasolina, Híbrido o sin dato: Gasolina 95 E5.
function _fuelProd(fuel){const f=String(fuel||'').toLowerCase();if(f.startsWith('eléc')||f.startsWith('elec'))return 'elec';if(f.startsWith('dié')||f.startsWith('die'))return 'ga';if(f==='glp')return 'glp';return 'e5';}
// Recargo por litro (datos de empresa, por defecto 2 €/L). El antiguo penalComb (30 € fijos) ya no se usa.
function _fuelRecargo(){const r=parseFloat(String(getCompanyData().recargoCombL??'').replace(',','.'));return Number.isFinite(r)&&r>=0?r:2;}
function _fuelOk(d){return !!(d&&d.v===1&&Array.isArray(d.m)&&Array.isArray(d.e));}
// Datos de precios: memoria → caché local (12 h) → red; sin red, la última caché guardada
async function _fuelData(){
  if(_fuelMem)return _fuelMem;
  let cached=null;
  try{cached=JSON.parse(localStorage.getItem('deiros_fuelPrices')||'null');}catch(e){}
  if(cached&&_fuelOk(cached.d)&&Date.now()-Number(cached.at||0)<12*36e5){_fuelMem=cached.d;return _fuelMem;}
  try{
    const r=await fetch(FUEL_URL,{cache:'no-cache'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const d=await r.json();
    if(!_fuelOk(d))throw new Error('formato');
    _fuelMem=d;
    try{localStorage.setItem('deiros_fuelPrices',JSON.stringify({at:Date.now(),d}));}catch(e){}
    return d;
  }catch(e){
    if(cached&&_fuelOk(cached.d)){_fuelMem=cached.d;return _fuelMem;}
    return null;
  }
}
// m[i] = [municipio, provincia, e5, nºE5, gasóleo A, nºGA, GLP, nºGLP] · e[j] = [lat, lon, índice de municipio]
function _fuelMuniPrice(d,mi,prod){const m=d&&d.m&&d.m[mi];const k={e5:2,ga:4,glp:6}[prod];if(!m||k==null||m[k]==null||!(m[k+1]>0))return null;return{price:m[k],n:m[k+1],muni:m[0],prov:m[1]};}
function _fuelNearest(d,lat,lon){let best=-1,bd=Infinity;const c=Math.cos(lat*Math.PI/180);(d.e||[]).forEach(s=>{if(!Array.isArray(s)||typeof s[0]!=='number'||typeof s[1]!=='number'||!Number.isInteger(s[2]))return;const dy=s[0]-lat,dx=(s[1]-lon)*c,dd=dx*dx+dy*dy;if(dd<bd){bd=dd;best=s[2];}});return best;}
function _fuelMuniLabel(m){return m[0]+' ('+m[1]+')';}
function _retShowPrice(d,mi){
  const prod=window._retFuelProd,info=document.getElementById('retPriceInfo'),inp=document.getElementById('retFuelPrice');
  const p=_fuelMuniPrice(d,mi,prod);
  if(!p){if(info)info.textContent='Sin precio de '+(FUEL_PROD_LBL[prod]||'este carburante')+' en '+((d.m[mi]||[])[0]||'ese municipio')+': escríbelo a mano.';return;}
  if(inp)inp.value=p.price;
  if(info)info.textContent='Media de '+p.n+' gasolinera'+(p.n!==1?'s':'')+' en '+p.muni+' · '+FUEL_PROD_LBL[prod]+' · datos del '+String(d.fecha||'').split(' ')[0];
  _retFuelAmtSync();
}
function _retPriceHere(){
  const info=document.getElementById('retPriceInfo');
  if(!navigator.geolocation){if(info)info.textContent='Este dispositivo no da la ubicación: busca el municipio.';return;}
  if(info)info.textContent='Buscando la ubicación…';
  navigator.geolocation.getCurrentPosition(async function(pos){
    try{
    const d=await _fuelData();
    if(!d){if(info)info.textContent='No hay datos de precios (¿sin conexión?): escribe el precio.';return;}
    const mi=_fuelNearest(d,pos.coords.latitude,pos.coords.longitude);
    if(mi<0||!Array.isArray(d.m[mi])||typeof d.m[mi][0]!=='string'){if(info)info.textContent='No se encontró ninguna gasolinera cerca: busca el municipio.';return;}
    const mu=document.getElementById('retMuni');if(mu)mu.value=_fuelMuniLabel(d.m[mi]);
    _retShowPrice(d,mi);
    }catch(e){if(info)info.textContent='No hay datos de precios (¿sin conexión?): escribe el precio.';}
  },function(err){if(info)info.textContent='Sin ubicación ('+(err&&err.code===1?'permiso denegado':'no disponible')+'): busca el municipio.';},{enableHighAccuracy:false,timeout:15000,maximumAge:600000});
}
async function _retPriceMuni(val){
  const s=String(val||'').trim().toLowerCase();if(!s)return;
  const d=await _fuelData();const info=document.getElementById('retPriceInfo');
  if(!d){if(info)info.textContent='No hay datos de precios (¿sin conexión?): escribe el precio.';return;}
  try{
  const ok=m=>Array.isArray(m)&&typeof m[0]==='string'&&m[0]!==''; // descarta filas mal formadas
  let mi=d.m.findIndex(m=>ok(m)&&_fuelMuniLabel(m).toLowerCase()===s);
  if(mi<0)mi=d.m.findIndex(m=>ok(m)&&m[0].toLowerCase()===s);
  if(mi<0){if(info)info.textContent='Municipio no encontrado: elige uno de la lista o escribe el precio.';return;}
  _retShowPrice(d,mi);
  }catch(e){if(info)info.textContent='No hay datos de precios (¿sin conexión?): escribe el precio.';}
}
async function _retLoadMunis(){
  const d=await _fuelData();const dl=document.getElementById('retMuniList');if(!d||!dl)return;
  dl.innerHTML=d.m.filter(m=>Array.isArray(m)&&typeof m[0]==='string'&&m[0]!=='').map(m=>'<option value="'+esc(_fuelMuniLabel(m))+'"></option>').join('');
}
// Km sueltos prepagados (extra exKmPrepago): de la etiqueta «Km sueltos (N km × 0,15€)» o, si no, del importe / 0,15
function _kmPrepagoOf(b){
  const ex=((b&&b.extras)||[]).find(e=>e&&e.id==='exKmPrepago');
  const lbl=ex?ex.label:(((b&&b.finance)||[]).find(f=>f&&f._autoExtra&&/^Km sueltos/.test(f.concept||''))||{}).concept;
  const m=/\((\d+)\s*km/.exec(lbl||'');
  if(m)return parseInt(m[1])||0;
  return ex?Math.round((Number(ex.amount)||0)/0.15):0;
}
// Km incluidos de un alquiler hasta el fin vigente (una ampliación ya lo ha movido) o hasta el fin dado (ed, et): la misma regla de
// «Registrar devolución» (openReturnModal) y del acta (_actaKmInc). null = ilimitados. Se calcula al vuelo: no se guarda nada.
function _bkKmInc(v,b,ed,et){
  const ex=Array.isArray(b&&b.extras)?b.extras:[],has=id=>ex.some(e=>e&&e.id===id);
  if(b.kmIlimitados||has('exKmIlimitados'))return null;
  const isF=String((v&&v.vehicle_type)||'turismo').startsWith('l');
  return calcKmIncExacto(b.startDate,safeTime(b.startTime),ed===undefined?b.endDate:ed,safeTime(et===undefined?b.endTime:et),isF)
    +(Number(b.kmContracted)||0)+(has('exBolsa1000')?1000:0)+(has('exBolsa500')?500:0)+(has('exBolsa200')?200:0)+_kmPrepagoOf(b)+_kmPackOf(b); // PR 21: + paquete nuevo
}
// Solo Sin app (Rafael, 13/12/2026): en Amovens y Getaround no se muestran los km incluidos
function _bkKmShow(b){return !!b&&!b.cancelled&&!['amovens','getaround'].includes(_platK(b.platform));}
// «1.050 km»: punto de miles también con 4 cifras (toLocaleString('es-ES') deja «1050»)
function _kmTxt(n){return String(Math.round(Number(n)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+' km';}
function openReturnModal(bookingId){
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb)return;
  window._retBookingId=bookingId;
  const isFurg=(_bv.vehicle_type||'turismo').startsWith('l');
  const kmRate=_kmExcessRate(_bb)??(isFurg?KM_RATE_CFG.furgoneta:KM_RATE_CFG.turismo).kmExtra; // PR 21: alquileres nuevos, exceso de Ajustes (0,20 €/km); antiguos, 0,19
  const kmStart=Number(_bb.kmStart)||0;
  const exArr=(_bb.extras||[]);
  const isIlim=!!(_bb.kmIlimitados)||exArr.some(e=>e.id==='exKmIlimitados');
  const extKm=(Number(_bb.kmContracted)||0)
    +(exArr.some(e=>e.id==='exBolsa1000')?1000:0)
    +(exArr.some(e=>e.id==='exBolsa500')?500:0)
    +(exArr.some(e=>e.id==='exBolsa200')?200:0)
    +_kmPrepagoOf(_bb) // km sueltos prepagados
    +_kmPackOf(_bb); // PR 21: paquete de km nuevo
  const _kmBase=calcKmIncExacto(_bb.startDate,safeTime(_bb.startTime),_bb.endDate,safeTime(_bb.endTime),isFurg); // = contrato y presupuesto (08/12/2026)
  const kmLimit=isIlim?9999999:(_kmBase+extKm);
  const delivFuel=_bb.deliveredFuelLevel||''; // sin dato: se propone Lleno en el selector
  const fuelOpts=['Lleno (100%)','3/4','1/2','1/4','Reserva'];
  const fuelProd=_fuelProd(_bv.fuel),tankL=Number(_bv.tankL)>0?Number(_bv.tankL):0,recargo=_fuelRecargo();
  window._retKmStart=kmStart;
  window._retKmLimit=kmLimit;
  window._retKmRate=kmRate;
  window._retDelivFuel=delivFuel;
  window._retFuelProd=fuelProd;window._retTankL=tankL;window._retRecargo=recargo;
  // Retraso (13/12/2026): fin acordado vigente, precio/día, extra y plataforma; «Devuelto el / A las» empiezan con el momento de abrir la hoja
  const _ln=new Date(),_lrd=ymd(_ln),_lrt=String(_ln.getHours()).padStart(2,'0')+':'+String(_ln.getMinutes()).padStart(2,'0'),_lpd=_retLatePd(_bb,_bv);
  window._retLate={ed:safeDate(_bb.endDate),et:safeTime(_bb.endTime),pd:_lpd,rate:Math.round(_lpd/4*100)/100,ex:_retLateExtra(_bb),plat:['amovens','getaround'].includes(_platK(_bb.platform))}; // solo Amovens y Getaround no cobran retraso (sin plataforma o «direct» = Sin app)
  // Nivel de combustible (D9): selector segmentado que escribe en el mismo <select> (oculto) que leen _calcReturnSummary y _confirmReturn
  const _fuSeg=(id,sel)=>'<div class="d-seg al-fu" role="group" data-for="'+id+'">'+['Reserva','1/4','1/2','3/4','Lleno (100%)'].map(f=>'<button type="button" aria-pressed="'+(f===sel)+'" data-v="'+f+'" onclick="_retSeg(this)">'+({'1/4':'¼','1/2':'½','3/4':'¾','Lleno (100%)':'Lleno'}[f]||f)+'</button>').join('')+'</div>';
  openSheet('<div class="stitle">Registrar devolución</div>'
    +'<div class="d-meta">'+esc(_bv.name)+' · '+esc(_bv.plate)+'</div>'
    +'<div class="spec al-sp">'
    +'<div>Km entrega<b>'+(kmStart?kmStart.toLocaleString('es-ES')+' km':'no registrado')+'</b></div>'
    +'<div>Combustible entrega<b>'+(delivFuel?esc(delivFuel):'no registrado')+'</b></div>'
    +'<div class="w2">Km incluidos<b>'+(isIlim?'Ilimitados':kmLimit.toLocaleString('es-ES')+' km')+'</b></div>'
    +'</div>'
    +'<div class="al-h"><span class="q ac">01</span><h3>Fotos de devolución</h3><span class="q">Opcionales</span></div>'
    +'<div id="fxGrid" data-bid="'+esc(bookingId)+'"><p class="d-hint">Cargando fotos…</p></div>'
    +_dnHtml(bookingId,'devolucion') // PR 17: daños en el dibujo del coche (previos de la entrega y nuevos)
    +'<div class="al-h"><span class="q ac">02</span><h3>Kilómetros</h3></div>'
    +'<div class="d-f"><label class="q" for="retKm">Km actuales *</label>'
    +'<input id="retKm" type="text" inputmode="numeric" placeholder="Ej: 141200" oninput="_calcReturnSummary()"/></div>'
    +'<div class="al-h"><span class="q ac">03</span><h3>Combustible</h3></div>'
    +(delivFuel?'':'<div class="d-f"><span class="q">Nivel en entrega</span>'+_fuSeg('retDeliv','Lleno (100%)')
    +'<select id="retDeliv" class="al-hid" onchange="_calcReturnSummary()">'
    +fuelOpts.map(f=>'<option'+(f==='Lleno (100%)'?' selected':'')+'>'+f+'</option>').join('')+'</select>'
    +'<span class="d-hint">Sin dato guardado: se propone Lleno</span></div>')
    +'<div class="d-f"><span class="q">Nivel en devolución *</span>'+_fuSeg('retFuel','')
    +'<select id="retFuel" class="al-hid" onchange="_calcReturnSummary()">'
    +'<option value="">— Seleccionar —</option>'
    +fuelOpts.map(f=>'<option>'+f+'</option>').join('')
    +'</select></div>'
    +'<div id="retSummary" class="al-rs" style="display:none"></div>'
    +'<div class="al-h"><span class="q ac">04</span><h3>Cargos</h3></div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="retAtD">Devuelto el</label><input id="retAtD" type="date" value="'+_lrd+'" max="'+_lrd+'" oninput="_retLateSync()" onchange="_retLateSync()"/></div>'
    +'<div class="d-f"><label class="q" for="retAtT">A las</label><input id="retAtT" type="time" value="'+_lrt+'" oninput="_retLateSync()" onchange="_retLateSync()"/></div></div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="retLateH">Horas de retraso</label><input id="retLateH" type="text" inputmode="numeric" value="0" oninput="_retLateAmtSync()"/></div>'
    +'<div class="d-f"><label class="q" for="retLateAmt">Importe retraso</label><div class="d-pre"><span>€</span><input id="retLateAmt" type="number" min="0" step="0.01" inputmode="decimal" value="0" oninput="_retTotUpd()"/></div></div></div>'
    +'<div id="retLateInfo" class="d-hint al-mb"></div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="retKmExtra">Km extra</label><input id="retKmExtra" type="text" inputmode="numeric" value="0" oninput="_retKmAmtSync()"/></div>'
    +'<div class="d-f"><label class="q" for="retKmAmt">Importe km</label><div class="d-pre"><span>€</span><input id="retKmAmt" type="number" min="0" step="0.01" inputmode="decimal" value="0" oninput="_retTotUpd()"/></div></div></div>'
    +(fuelProd==='elec'
      ?('<p class="d-hint al-mb">'+ico('bolt')+' Vehículo eléctrico: sin cargo de combustible.</p>')
        +'<input id="retFuelL" type="hidden" value="0"/><input id="retFuelPrice" type="hidden" value=""/><input id="retFuelAmt" type="hidden" value="0"/>'
      :'<div class="d-2"><div class="d-f"><label class="q" for="retFuelL">LITROS QUE FALTAN</label><input id="retFuelL" type="number" min="0" step="0.1" inputmode="decimal" value="0" oninput="_retFuelAmtSync()"/></div>'
        +'<div class="d-f"><label class="q" for="retFuelPrice">Precio medio €/L</label><input id="retFuelPrice" type="number" min="0" step="0.001" inputmode="decimal" placeholder="Escríbelo" oninput="_retFuelAmtSync()"/></div></div>'
        +('<div class="al-pr"><button type="button" class="btn-sec" onclick="_retPriceHere()">'+ico('pin')+' Precio de aquí</button>')
        +'<input id="retMuni" list="retMuniList" placeholder="o busca el municipio" autocomplete="off" onchange="_retPriceMuni(this.value)"/><datalist id="retMuniList"></datalist></div>'
        +'<div id="retPriceInfo" class="d-hint al-mb">'+(tankL?esc(FUEL_PROD_LBL[fuelProd])+' · depósito de '+tankL+' L':'Sin capacidad del depósito en la ficha del coche: escribe los litros a mano.')+'</div>'
        +'<div class="d-f"><label class="q" for="retFuelAmt">Importe combustible</label><div class="d-pre"><span>€</span><input id="retFuelAmt" type="number" min="0" step="0.01" inputmode="decimal" value="0" oninput="_retTotUpd()"/></div>'
        +'<span class="d-hint">Litros × (precio + '+esc(String(recargo).replace('.',','))+' €/L)</span></div>')
    +'<div class="d-tot al-tot"><span class="q">A cobrar</span><div class="d-n n2" id="retTot">0<small>,00 €</small></div><p>Importes sugeridos y editables. Con 0 no se crea cobro.</p></div>'
    +_retFzHtml(_bb) // #138 fianza − cargos = a devolver
    +('<div class="d-acts al-end"><button class="btn-pri" onclick="_confirmReturn()">'+ico('check-circle')+' Confirmar devolución</button>')
    +'<button class="btn-sec" onclick="closeSheet()">Cancelar</button></div>');
  if(fuelProd!=='elec'){_retLoadMunis();_retMuniFromPlace(_bb);} // 20/12/2026: municipio del lugar de devolución
  _retLateSync(); // retraso (13/12/2026)
  _retFzUpd(); // #138
  _fxMount(bookingId,'devolucion');
}

// Retraso en la devolución (Rafael, 13/12/2026). Fin acordado = endDate + endTime vigentes (una ampliación ya los cambia). Minutos de reloj (#150) hasta la
// devolución; hasta 30 min de cortesía, nada; después, cada hora o fracción contada desde la hora acordada a precio/día ÷ 4, sin tope ni paso a días.
// Solo alquileres Sin app; con el extra «Devolución fuera de horario», nada. Sin hora de fin o sin fecha/hora de devolución válidas: null. IVA incluido.
function _retLateCalc(ed,et,rd,rt,pd){
  ed=safeDate(ed);et=safeTime(et);rd=safeDate(rd);rt=safeTime(rt);if(!ed||!et||!rd||!rt)return null;
  const min=_wallMins(ed,et,rd,rt),h=min>30?Math.ceil(min/60):0,rate=Math.round(Math.max(0,Number(pd)||0)/4*100)/100;
  return {min:min,h:h,rate:rate,amt:Math.round(h*rate*100)/100};
}
// Precio/día del alquiler: priceDay (el escrito a mano); si no, (importe + ampliaciones) ÷ días cobrados, como «Ampliar» (#153) (con la TARIFA, el €/día del tramo); sin importe, el €/día del tramo de la TARIFA (Sin app) o 30 € turismo / 45 € furgoneta (Amovens/Getaround)
function _retLatePd(b,v){
  const p=Number(b&&b.priceDay)||0;if(p>0)return p;
  const sd=safeDate(b&&b.startDate),ed=safeDate(b&&b.endDate);
  const base=Number(b&&b.amount||0)+((b&&b.finance)||[]).filter(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci')).reduce((s,f)=>s+Number(f.amount||0),0);
  const u=sd&&ed?_extUnits(sd,safeTime(b.startTime),ed,safeTime(b.endTime)).u:0;
  const fu=String((v&&v.vehicle_type)||'turismo').startsWith('l');
  return base>0&&u>0?Math.round(base/u*100)/100:(b&&b.platform&&_platK(b.platform)!=='sinapp')?(fu?45:30):Math.round(_tarifa(sd,safeTime(b&&b.startTime),ed,safeTime(b&&b.endTime),fu,v).pd*100)/100;
}
function _retLateExtra(b){return ((b&&b.extras)||[]).some(e=>e&&e.id==='exDevolucionFueraHorario')||((b&&b.finance)||[]).some(f=>f&&f._autoExtra&&_catKey(f.concept)==='devolucion fuera de horario');}
function _retLateSync(){
  const s=window._retLate,g=id=>document.getElementById(id),hI=g('retLateH'),aI=g('retLateAmt'),info=g('retLateInfo');if(!s||!hI||!aI)return;
  const f=x=>fmtF(x),r=_retLateCalc(s.ed,s.et,g('retAtD')?.value,g('retAtT')?.value,s.pd);let t;
  if(s.plat){hI.value=0;aI.value=0;t='Alquiler de plataforma: sin cargo por retraso. Si corresponde, escribe las horas ('+f(s.rate)+'/h).';}
  else if(s.ex){hI.value=0;aI.value=0;t='Tiene contratada «Devolución fuera de horario»: sin cargo por retraso.';}
  else if(!s.ed||!s.et){hI.value=0;aI.value=0;t='El alquiler no tiene hora de fin: no se calcula el retraso. Si corresponde, escribe las horas ('+f(s.rate)+'/h).';}
  else if(!r)t='Indica la fecha y la hora de devolución.';
  else{hI.value=r.h;aI.value=r.amt;
    const m=r.min,mt=Math.floor(m/60)>0?Math.floor(m/60)+' h '+(m%60)+' min':m+' min';
    t='Fin acordado '+fmtDMY(s.ed).slice(0,5)+' '+s.et+' · '+(m<=0?'a tiempo':m<=30?mt+' de retraso, dentro de la cortesía (30 min)':mt+' de retraso → '+r.h+' h')+' · '+f(s.rate)+'/h ('+f(s.pd)+'/día ÷ 4)';}
  if(info)info.textContent=t;
  _retTotUpd();
}
function _retLateAmtSync(){
  const s=window._retLate,a=document.getElementById('retLateAmt');if(!s||!a)return;
  const h=_parseKm(document.getElementById('retLateH')?.value)||0;a.value=Math.round(Math.max(0,h)*s.rate*100)/100;_retTotUpd();
}
function _retLateNotes(h,amt,rd,rt){
  const s=window._retLate||{},f=x=>fmtF(x).replace(/[  ]/g,' '),dm=x=>fmtDMY(x).slice(0,5);
  return (h>0?h+' h a '+f(s.rate)+'/h ('+f(s.pd)+'/día entre 4)':'Retraso')+(s.ed&&s.et?' · fin '+dm(s.ed)+' '+s.et:' · alquiler sin hora de fin')+' · devuelto '+dm(rd)+' '+rt+(h>0&&Math.round(h*(s.rate||0)*100)/100!==amt?' · importe editado':'');
}
// Fracción del depósito por nivel. Reserva = 10 %.
function _fuelFrac(s){if(!s)return 1;s=s.toLowerCase();if(s.includes('100')||s.includes('lleno'))return 1;if(s.includes('3/4'))return 0.75;if(s.includes('1/2'))return 0.5;if(s.includes('1/4'))return 0.25;return 0.1;}
function _retKmAmtSync(){
  const ex=_parseKm(document.getElementById('retKmExtra')?.value)||0;
  const i=document.getElementById('retKmAmt');if(i)i.value=Math.round(Math.max(0,ex)*(window._retKmRate||0.19)*100)/100;
  if(typeof _retTotUpd==='function')_retTotUpd(); // solo pinta «A cobrar»
}
// Importe = litros × (precio medio + recargo/L). Sin precio, no se pisa un importe escrito a mano.
function _retFuelAmtSync(){
  const L=parseFloat(document.getElementById('retFuelL')?.value)||0;
  const p=parseFloat(document.getElementById('retFuelPrice')?.value)||0;
  const i=document.getElementById('retFuelAmt');if(!i)return;
  if(L>0&&p>0)i.value=Math.round(L*(p+(window._retRecargo??2))*100)/100;
  else if(L<=0)i.value=0;
  if(typeof _retTotUpd==='function')_retTotUpd(); // solo pinta «A cobrar»
}
// Solo presentación: «A cobrar» en Doto = importe km + importe combustible + importe retraso tal como están escritos (lo mismo que _confirmReturn convierte en cobros)
function _retTotUpd(){
  const e=document.getElementById('retTot');if(!e)return;
  const n=['retKmAmt','retFuelAmt','retLateAmt'].reduce((s,id)=>s+Math.max(0,parseFloat(document.getElementById(id)?.value)||0),0);
  const t=fmtF(Math.round(n*100)/100).split(',');
  e.innerHTML=esc(t[0].replace(/\./g,''))+'<small>'+esc(t.length>1?','+t.slice(1).join(','):'')+'</small>';
  _retFzUpd(); // #138 «Fianza»: se recalcula con los mismos importes
}
// Selector segmentado del nivel de combustible: escribe en su <select> oculto y recalcula como su onchange
function _retSeg(btn){
  const g=btn.parentNode,s=document.getElementById(g.getAttribute('data-for'));if(!s)return;
  s.value=btn.getAttribute('data-v');
  g.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));
  _calcReturnSummary();
}
function _calcReturnSummary(){
  const kmStart=window._retKmStart||0,kmLimit=window._retKmLimit||9999999,kmRate=window._retKmRate||0.19;
  const delivFuel=window._retDelivFuel||document.getElementById('retDeliv')?.value||'';
  const setV=(id,v)=>{const i=document.getElementById(id);if(i)i.value=v;};
  const el=document.getElementById('retSummary');if(!el)return;
  const kmEnd=_parseKm(document.getElementById('retKm')?.value)||0;
  const retFuel=document.getElementById('retFuel')?.value||'';
  if(!kmEnd||!retFuel){el.style.display='none';return;}
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n);
  const kmUsed=kmStart>0?kmEnd-kmStart:0;
  const kmExcess=kmStart>0?Math.max(0,kmUsed-kmLimit):0;
  const kmCharge=Math.round(kmExcess*kmRate*100)/100;
  const fuelDiff=delivFuel?Math.round((_fuelFrac(delivFuel)-_fuelFrac(retFuel))*100):0;
  const isElec=window._retFuelProd==='elec',tankL=window._retTankL||0;
  const fuelL=(!isElec&&tankL>0&&fuelDiff>0)?Math.round(tankL*fuelDiff/100*10)/10:0;
  setV('retKmExtra',kmExcess);setV('retKmAmt',kmCharge);
  if(!isElec&&(tankL>0||fuelDiff<=0))setV('retFuelL',fuelL); // sin depósito en la ficha: los litros se escriben a mano
  _retFuelAmtSync();
  let html='<span class="q al-q0">Resumen devolución</span>';
  if(kmStart>0){html+='<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px"><span>Km recorridos</span><span style="font-family:var(--mono);font-weight:700">'+kmUsed.toLocaleString('es-ES')+' km</span></div>';}
  if(kmExcess>0){html+=('<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px"><span style="color:var(--red)">'+ico('alert')+' Exceso km: ')+kmExcess.toLocaleString('es-ES')+' km \u00d7 '+kmRate+'\u20ac</span><span style="font-family:var(--mono);font-weight:700;color:var(--red)">'+fmtE(kmCharge)+'</span></div>';}
  else if(kmStart>0)html+=('<div style="padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;color:var(--color-ok)">'+ico('check-circle')+' Sin exceso de km</div>');
  if(!delivFuel)html+='<div style="padding:5px 0;font-size:12px;color:var(--text3)">Combustible: indica el nivel en entrega para calcular la diferencia</div>';
  else html+='<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px"><span>Combustible: '+esc(delivFuel)+' \u2192 '+esc(retFuel)+'</span><span style="color:'+(fuelDiff>0?'var(--red)':'var(--color-ok)')+';font-weight:700">'+(isElec?'El\u00e9ctrico: sin cargo':fuelDiff>0?(ico('alert')+' Faltan ')+fuelDiff+'%'+(fuelL>0?' \u00b7 '+fuelL.toLocaleString('es-ES')+' L':''):(ico('check-circle')+' OK'))+'</span></div>';
  el.innerHTML=html;el.style.display='block';
}
// Km de fin menores que los de inicio (solo si ambos están rellenos). Solo se usa al guardar; abrir/ver nunca bloquea.
function _parseKm(x){
  if(typeof x==='number')return Number.isFinite(x)?x:NaN; // dato ya guardado: no redondear (decimales antiguos se leen igual)
  let t=String(x==null?'':x).replace(/\s+/g,'');
  if(!t)return null;
  t=t.replace(/km$/i,'');
  if(!t)return NaN;
  if(t.indexOf(',')>=0)t=t.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(t))t=t.replace(/\./g,'');
  if(!/^\d+(\.\d+)?$/.test(t))return NaN;
  return Math.round(Number(t)); // km enteros: «12.000,5»→12001
}
function _kmBad(v){return typeof v==='number'&&Number.isNaN(v);}
function _kmOrAlert(v){if(_kmBad(v)){uiAlert('Km no válidos');return false;}return true;}
function _kmFromInput(raw,stored){
  const s=String(raw==null?'':raw).trim();
  if(!s)return null;
  if(stored!=null&&stored!==''&&s===String(stored)){
    if(typeof stored==='number'&&Number.isFinite(stored))return stored;
    const n=Number(stored);
    if(Number.isFinite(n)&&String(n)===String(stored))return n;
    return stored;
  }
  return _parseKm(s);
}
function _kmEndBelowStart(s,e){const a=_parseKm(s),z=_parseKm(e);return a!=null&&z!=null&&z<a;}
async function _confirmReturn(){
  const bookingId=window._retBookingId;
  const kmEnd=_parseKm(document.getElementById('retKm')?.value);
  const retFuel=document.getElementById('retFuel')?.value||'';
  if(!_kmOrAlert(kmEnd))return;
  if(!kmEnd){uiAlert('Introduce los km actuales del vehículo.');return;}
  if(!_kmOrAlert(_parseKm(document.getElementById('retKmExtra')?.value)))return;
  if(_kmEndBelowStart(window._retKmStart||'',kmEnd)){uiAlert('Los km de fin no pueden ser menores que los de inicio');return;}
  if(!retFuel){uiAlert('Selecciona el nivel de combustible.');return;}
  const _lD=safeDate(document.getElementById('retAtD')?.value),_lT=safeTime(document.getElementById('retAtT')?.value),_lAt=new Date(_lD+'T'+_lT+':00'); // retraso (13/12/2026): hora real de devolución
  if(!_lD||!_lT||isNaN(_lAt.getTime())){uiAlert('Indica la fecha y la hora de devolución.');return;}
  if(_lAt.getTime()>Date.now()+60000){uiAlert('La fecha y la hora de devolución no pueden ser posteriores a ahora.');return;}
  const _fzR=_retFzCalc(); // #138 fianza: mismas comprobaciones que setBookingFianzaStatus, antes de guardar nada
  if(_fzR&&_fzR.m==='ret'){if(!(_fzR.R>0)||_fzR.R>_fzR.fz){uiAlert('El importe retenido debe ser mayor que 0 y no superar la fianza ('+fmtF(_fzR.fz)+')');return;}if(!_fzR.why&&!await _fzSinMotivoOk()){const w=document.getElementById('retFzRsn');if(w)w.focus();return;}} // #193
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){
    b.returned=true;b.returnedAt=_lAt.toISOString(); // hora real (la de la hoja; por defecto, la de abrirla)
    b.kmEnd=kmEnd;b.returnedFuelLevel=retFuel;
    const dl=document.getElementById('retDeliv')?.value;if(dl)b.deliveredFuelLevel=dl;
    // Cobros de devolución: sustituyen a los de una devolución previa (_returnCharge) para no duplicar
    if(!Array.isArray(b.finance))b.finance=[];
    b.finance=b.finance.filter(f=>!f._returnCharge);
    const kmAmt=Math.max(0,parseFloat(document.getElementById('retKmAmt')?.value)||0);
    const kmEx=Math.max(0,_parseKm(document.getElementById('retKmExtra')?.value)||0);
    const fuAmt=Math.max(0,parseFloat(document.getElementById('retFuelAmt')?.value)||0);
    const fuL=Math.max(0,parseFloat(document.getElementById('retFuelL')?.value)||0);
    const fuP=Math.max(0,parseFloat(document.getElementById('retFuelPrice')?.value)||0);
    const laAmt=Math.max(0,parseFloat(document.getElementById('retLateAmt')?.value)||0);
    const laH=Math.max(0,_parseKm(document.getElementById('retLateH')?.value)||0);
    if(kmAmt>0)b.finance.push({id:uid(),type:'income',concept:'Exceso de km',amount:kmAmt,date:todayStr(),notes:kmEx+' km extra en devolución',_returnCharge:true});
    if(fuAmt>0)b.finance.push({id:uid(),type:'income',concept:'Combustible faltante',amount:fuAmt,date:todayStr(),notes:(fuL>0?'Faltan '+fuL+' L ('+(b.deliveredFuelLevel||'?')+' → '+retFuel+')'+(fuP>0?' · '+fuP+' €/L + '+(window._retRecargo??2)+' €/L de recargo':''):'Combustible en devolución: '+retFuel),_returnCharge:true});
    if(laAmt>0)b.finance.push({id:uid(),type:'income',concept:'Retraso en la devolución',amount:laAmt,date:todayStr(),notes:_retLateNotes(laH,laAmt,_lD,_lT),_returnCharge:true});
    if(kmEnd>Number(v.km||0))v.km=String(kmEnd);
    _fzRetSync(b); // #195: si la fianza ya estaba retenida, los cargos nuevos cambian «Fianza retenida»
    _fxOnReturn(b.id,kmEnd,retFuel,b.returnedAt);
    save();closeSheet();renderDetail(document.getElementById('PC'));
  }});});
  await _retFzApply(bookingId,_fzR); // #138
}
// #138 «Fianza» dentro de «Registrar devolución»: fianza − cargos (km, combustible y daños u otros) = a devolver.
// «Devolver todo», «Retener X» (importe y motivo rellenados desde los cargos, editables) y «Más tarde» (queda pendiente, como antes).
// Cierra con setBookingFianzaStatus (los mismos campos que la ficha: fianzaStatus, fianzaRetainedAmount, fianzaRetainedReason). Sin datos nuevos.
// Cobro: los cargos de km y combustible ya son ingresos del alquiler (_returnCharge) y salen en «Por cobrar» si falta cobro. Si la fianza los paga
// y no estaba en lo recibido, o se devuelve la que sí estaba y quedan cargos, la cantidad recibida se ajusta con _bkSetRec (lo pagado del alquiler
// + lo que la fianza paga de km y combustible), para que «Por cobrar» diga lo que de verdad falta. «Daños u otros» no se apunta
// por sí solo: lo que la fianza retiene de más sobre km y combustible es el ingreso «Fianza retenida» (#195). Amovens/Getaround: la fianza la gestiona la plataforma (sin «Retener» ni ajuste de cobro).
function _retFzWhy(km,fu,dn,la){return [km>0?'Exceso de km '+fmtF(km):'',fu>0?'Combustible faltante '+fmtF(fu):'',la>0?'Retraso '+fmtF(la):'',dn>0?'Daños u otros '+fmtF(dn):''].filter(Boolean).join(' · ').replace(/\u00a0/g,' ');} // espacios normales: el motivo sale en la ficha, el recibo y el WhatsApp
function _retFzHtml(b){
  window._retFz=null;
  const fz=b.cancelled?0:Math.max(0,Number(b.fianza)||0);if(!(fz>0))return '';
  const st=_fianzaStatus(b),c=_bkCobro(b);
  const rc=(Array.isArray(b.finance)?b.finance:[]).filter(f=>f&&f._returnCharge&&f.type==='income').reduce((s,f)=>s+(Number(f.amount)||0),0);
  window._retFz={bid:b.id,fz:fz,plat:c.plat,old:c.old,rec:c.rec,ep:c.ep,alq0:Math.max(0,Math.round((c.alq-rc)*100)/100),m:st==='pending'?'':'none',mU:0,aU:0,rU:0};
  const L={pending:['Pendiente','chip-warn','hourglass'],returned:['Devuelta','chip-ok','check-circle'],retained:['Retenida','chip-gray','lock'],partial:['Retenida en parte','chip-warn','lock']}[st];
  let h='<div class="al-h"><span class="q ac">05</span><h3>Fianza</h3><span class="chip '+L[1]+'">'+ico(L[2])+' '+L[0]+'</span></div>';
  if(st!=='pending')return h+'<p class="rf-n">Ya está cerrada'+(st==='partial'||st==='retained'?' (retenido '+fmtF(b.fianzaRetainedAmount)+')':'')+'. Si hay que cambiarla, se hace en la ficha del alquiler.</p>';
  const pl=!!c.plat,seg=(m,t)=>'<button type="button" data-m="'+m+'" aria-pressed="false" onclick="_retFzMode(this)">'+t+'</button>';
  h+='<div class="al-l rf-l"><div class="al-li"><span>Fianza</span><b>'+fmtF(fz)+'</b></div>'
    +'<div class="al-li" id="retFzKmL" style="display:none"><span>− Exceso de km</span><b id="retFzKm"></b></div>'
    +'<div class="al-li" id="retFzFuL" style="display:none"><span>− Combustible</span><b id="retFzFu"></b></div>'
    +'<div class="al-li" id="retFzLaL" style="display:none"><span>− Retraso</span><b id="retFzLa"></b></div>'
    +(pl?'':'<div class="al-li rf-dn"><label for="retFzDn">− Daños u otros</label><div class="d-pre"><span>€</span><input id="retFzDn" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0" oninput="_retFzUpd()"/></div></div>')+'</div>';
  if(pl)h+='<p class="rf-n">La fianza la gestiona '+esc(c.plat)+': los cargos se reclaman en la plataforma y no cuentan en «Por cobrar».</p>';
  else h+='<div class="d-tot al-pd"><span class="q">A devolver</span><b id="retFzRes">'+fmtF(fz)+'</b><p id="retFzMsg"></p></div>';
  h+='<div class="d-seg al-seg rf-seg" id="retFzSeg" role="group" aria-label="Fianza">'+seg('dev',pl?'Devuelta':'Devolver todo')+(pl?'':seg('ret','Retener <b id="retFzRB"></b>'))+seg('tarde','Más tarde')+'</div>';
  if(!pl)h+='<div class="al-fzr fx-mt" id="retFzRet" style="display:none"><div class="d-pre"><span>€</span><input id="retFzAmt" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Importe" aria-label="Importe retenido" oninput="window._retFz.aU=1;_retFzUpd()"/></div>'
    +'<input id="retFzRsn" type="text" maxlength="300" placeholder="Motivo" aria-label="Motivo de la retención" oninput="window._retFz.rU=1"/></div>';
  return h+'<p class="rf-n" id="retFzCob"></p>';
}
// Cálculo (solo lee la hoja). m: dev | ret | tarde | none. R: retenido. dev: a devolver. rec: cantidad recibida nueva (null = no cambia). fT: lo que quedará por cobrar del alquiler.
function _retFzCalc(){
  const s=window._retFz;if(!s||s.bid!==window._retBookingId||s.m==='none')return null;
  const r2=x=>Math.round(x*100)/100,n=id=>Math.max(0,parseFloat(document.getElementById(id)?.value)||0);
  const km=r2(n('retKmAmt')),fu=r2(n('retFuelAmt')),la=r2(n('retLateAmt')),dn=s.plat?0:r2(n('retFzDn')),C=r2(km+fu+la),T=r2(C+dn); // la: retraso (13/12/2026)
  const m=s.mU?s.m:(T>0?(s.plat?'tarde':'ret'):'dev');
  const auto=r2(Math.min(T,s.fz)),R=m==='ret'?(s.aU?r2(n('retFzAmt')):auto):0;
  const why=m==='ret'?(s.rU?String(document.getElementById('retFzRsn')?.value||'').trim():_retFzWhy(km,fu,dn,la)):'';
  const nada=s.plat||s.old,x=_fzCalc({rec:s.rec,alq0:s.alq0,ep:s.ep,fz:s.fz,C:C,st:m==='ret'?'partial':m==='dev'?'returned':'pending',R:R,nuevos:true}),Rk=x.Rk; // A1: el mismo cálculo que al cerrar la fianza desde la ficha
  const fA=nada?0:Math.max(0,r2(s.alq0+C-_bkCub(s.rec,s.alq0+C,s.ep,s.fz))),fT=nada?fA:x.fT;
  return {m:m,km:km,fu:fu,la:la,dn:dn,C:C,T:T,auto:auto,R:R,why:why,fz:s.fz,plat:s.plat,dev:m==='ret'?Math.max(0,r2(s.fz-R)):m==='dev'?s.fz:null,
    fT:fT,rec:(nada||m!=='ret'||x.rec===s.rec)?null:x.rec,kfP:r2(Math.max(0,C-x.Cc-Rk)),dnP:r2(Math.max(0,dn-Math.max(0,R-Rk))),rec0:s.rec};
}
function _retFzMode(btn){const s=window._retFz;if(!s)return;s.m=btn.getAttribute('data-m');s.mU=1;_retFzUpd();if(s.m==='ret'){const a=document.getElementById('retFzAmt');if(a&&!(parseFloat(a.value)>0))a.focus();}}
function _retFzUpd(){
  const s=window._retFz,r=_retFzCalc();if(!s||!r)return;
  const g=id=>document.getElementById(id),tx=(id,t)=>{const e=g(id);if(e)e.textContent=t;};
  [['retFzKmL','retFzKm',r.km],['retFzFuL','retFzFu',r.fu],['retFzLaL','retFzLa',r.la]].forEach(x=>{const l=g(x[0]);if(l)l.style.display=x[2]>0?'':'none';tx(x[1],fmtF(x[2]));});
  document.querySelectorAll('#retFzSeg button').forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute('data-m')===r.m)));
  const rv=r.m==='ret'?r.R:r.auto;tx('retFzRB',rv>0?fmtF(rv):'');
  const rb=g('retFzRet');if(rb)rb.style.display=r.m==='ret'?'':'none';
  const a=g('retFzAmt');if(a&&!s.aU)a.value=r.auto>0?r.auto:'';
  const w=g('retFzRsn');if(w&&!s.rU)w.value=_retFzWhy(r.km,r.fu,r.dn,r.la);
  const res=g('retFzRes');if(res){res.textContent=r.dev==null?'—':fmtF(r.dev);res.style.color=r.dev>0?'var(--color-ok)':'var(--text2)';}
  const dl=Math.max(0,Math.round((r.T-r.R)*100)/100);
  tx('retFzMsg',r.m==='tarde'?'La fianza queda pendiente: se cierra luego en la ficha del alquiler o en «Fianzas» del Inicio.'
    :r.m==='dev'?(r.T>0?'Devuelves la fianza entera: los cargos ('+fmtF(r.T)+') se cobran aparte.':'Sin cargos: se devuelve entera.')
    :dl>0?'Los cargos superan lo retenido: el cliente debe además '+fmtF(dl)+'.':'Fianza '+fmtF(r.fz)+' − retenido '+fmtF(r.R)+'.');
  const cb=g('retFzCob');if(!cb)return;
  if(r.plat){cb.className='rf-n';cb.innerHTML=r.T>0?'Cargos de la devolución: <b>'+fmtF(r.T)+'</b>.':'';return;}
  let h=(r.fT>0?'Alquiler: quedará por cobrar <b>'+fmtF(r.fT)+'</b> (sale en «Por cobrar»).':'Alquiler: no quedará nada por cobrar.')
    +(r.rec!=null?' Cantidad recibida: <b>'+fmtF(r.rec0)+'</b> → <b>'+fmtF(r.rec)+'</b>'+(r.rec>r.rec0?' (la fianza paga los cargos).':' (la fianza vuelve al cliente).'):'');
  if(r.m==='ret'&&r.dnP>0)h+=' '+fmtF(r.dnP)+' de daños u otros no se apuntan solos: si los cobras, añádelos en «Ingresos y gastos» de la ficha.';
  cb.className='rf-n'+(r.fT>0||(r.m==='ret'&&r.dnP>0)?' w':'');cb.innerHTML=h;
}
// Tras guardar la devolución: ajusta lo recibido (si hace falta) y cierra la fianza con la función de siempre (guarda y abre la ficha del alquiler)
async function _retFzApply(bid,r){
  if(!r||(r.m!=='dev'&&r.m!=='ret'))return;
  const vb=_fxVB(bid);if(!vb||!vb.b.returned||_fianzaStatus(vb.b)!=='pending')return;
  // A1: lo recibido lo ajusta setBookingFianzaStatus, igual que desde la ficha; nuevos=true: los cargos son de esta devolución (lo recibido de más es fianza).
  // Si se cancela su confirmación, lo recibido no cambia y la fianza se cierra igual (como antes)
  if(r.m==='dev')await setBookingFianzaStatus(bid,'returned',0,'',false,true);
  else await setBookingFianzaStatus(bid,r.R>=r.fz?'retained':'partial',r.R,r.why,true,true); // true: el motivo vacío ya se confirmó en _confirmReturn (#193)
}


function openBookingFinance(bookingId,type){
  window._bfBookingId=bookingId;window._bfType=type;window._bfEditId=null;
  const today=todayStr();
  openSheet('<div class="stitle">'+(type==='income'?'Ingreso adicional':'Gasto del alquiler')+'</div><div class="ssub">'+(type==='income'?'Se suma al total del alquiler':'Se resta del resultado del alquiler')+'</div>'
    +'<div class="d-f"><label class="q" for="bfConcept">Concepto *</label><input id="bfConcept" placeholder="'+(type==='income'?'Ej: Exceso km, limpieza extra...':'Ej: Limpieza, combustible...')+'" autocomplete="off"/></div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="bfAmt">Importe *</label><div class="d-pre"><span>€</span><input id="bfAmt" type="number" step="0.01" inputmode="decimal"/></div></div>'
    +'<div class="d-f"><label class="q" for="bfDate">Fecha</label><input id="bfDate" type="date" value="'+esc(safeDate(today))+'"/></div></div>'
    +'<div class="d-f"><label class="q" for="bfNotes">Observaciones</label><input id="bfNotes" autocomplete="off"/></div>'
    +('<div class="d-acts al-end"><button class="btn-pri" onclick="_saveBookingFinance()">'+ico('save')+' Guardar</button>')
    +'<button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>');
}
function _saveBookingFinance(){
  const bookingId=window._bfBookingId;
  const type=window._bfType;
  const editId=window._bfEditId||null;window._bfEditId=null;
  let _v2=null;V.forEach(v=>{if((v.bookings||[]).some(b=>b.id===bookingId))_v2=v;});const v=_v2;
  if(!v)return;
  const b=(v.bookings||[]).find(b=>b.id===bookingId);if(!b)return;
  const concept=(document.getElementById('bfConcept')?.value||'').trim();
  const amt=parseFloat(document.getElementById('bfAmt')?.value)||0;
  if(!concept||!amt){uiAlert('Concepto e importe son obligatorios.');return;}
  const entryDate=document.getElementById('bfDate')?.value||todayStr();
  const notes=(document.getElementById('bfNotes')?.value||'').trim();
  const entryId=editId||uid();

  // Remove old entry if editing (only from b.finance)
  if(editId){
    if(b.finance)b.finance=b.finance.filter(f=>f.id!==editId);
    // Clean any old v.finances sync entries (legacy)
    if(v.finances)v.finances=v.finances.filter(f=>f._bfId!==editId);
  }

  // Save ONLY in b.finance — _getVehicleAllFinances picks it up automatically
  if(!b.finance)b.finance=[];
  b.finance.push({id:entryId,type,concept,amount:amt,date:entryDate,notes});

  save();closeSheet();renderDetail(document.getElementById('PC'));
}
function delBookingFinance(bookingId,fid){
  let _v2=null;V.forEach(v=>{if((v.bookings||[]).some(b=>b.id===bookingId))_v2=v;});const v=_v2;
  if(!v)return;
  const b=(v.bookings||[]).find(b=>b.id===bookingId);if(!b||!b.finance)return;
  const _delF=b.finance.find(f=>f.id===fid);
  b.finance=b.finance.filter(f=>f.id!==fid);
  // Also clean legacy synced entries if any
  if(v.finances)v.finances=v.finances.filter(f=>f._bfId!==fid);
  // Ampliación borrada: rehacer el prorrateo (base + ampliaciones que quedan) para quitar su entrada _extension de v.finances
  if(_delF&&_delF.type==='income'&&String(_delF.concept||'').startsWith('Ampliaci')&&!b.cancelled)_syncBookingToVFinances(v,b);
  save();renderDetail(document.getElementById('PC'));
}

// → js/datos_clientes.js: cálculos de cobros y control de fianzas (PR 5 de la división; solo movido)
function openPendingDeposits(filter){
  filter=filter||'pending';
  const rows=[];
  V.forEach(v=>(v.bookings||[]).forEach(b=>{
    const st=_fianzaStatus(b);
    if(!st||b.cancelled)return;
    if(filter==='pending'&&st!=='pending')return;
    if(filter==='retained'&&st!=='retained'&&st!=='partial')return;
    rows.push({v,b,st});
  }));
  rows.sort((x,y)=>String(x.b.endDate||'').localeCompare(String(y.b.endDate||'')));
  const LBL={pending:'Pendiente',returned:'Devuelta',retained:'Retenida',partial:'Retenida en parte'};
  // Estado como chip con punto (antes texto de color; «en parte» en naranja fuera de paleta)
  const CHIP={pending:'chip-warn',returned:'chip-ok',retained:'chip-gray',partial:'chip-warn'};
  const pill=(k,t)=>'<button type="button" onclick="openPendingDeposits(\''+k+'\')" aria-pressed="'+(filter===k)+'">'+t+'</button>';
  let h=('<div class="stitle">'+ico('lock')+' Fianzas</div><div class="ssub">Fianzas de los alquileres, por fecha de devolución</div>')
    +'<div class="d-seg" role="group" aria-label="Filtro">'+pill('pending','Pendientes')+pill('retained','Retenidas')+pill('all','Todas')+'</div>';
  if(!rows.length)h+='<div class="d-empty fz-e">'+ico('lock')+'<h3>Sin fianzas</h3><p>Sin fianzas en esta lista</p></div>';
  else{
    h+='<div class="d-list fz-l">';
    rows.forEach(({v,b,st})=>{
      h+='<div class="fz-r">'
        +'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>'
        +'<div class="al-b"><div class="t ell">'+esc(v.name)+' <span class="mono2">'+esc(v.plate||'')+'</span></div>'
        +'<div class="s ell">'+esc(b.clientName||'—')+'</div><div class="s">'+esc(fmtDMY(b.startDate||''))+' → '+esc(fmtDMY(b.endDate||''))+'</div>'
        +'<span class="chip '+CHIP[st]+'">'+LBL[st]+'</span></div>'
        +'<div class="r"><b>'+fmtF(b.fianza)+'</b><button class="btn-sec fz-v" onclick="showBookingById(\''+escJs(b.id)+'\')">Ver alquiler</button></div></div>';
    });
    h+='</div>';
  }
  openSheet(h);
  window._depOpen=filter;
}

// #137 «Por cobrar» (Inicio y finanzas del coche): alquileres ya empezados o terminados (o entregados) a los que les falta cobro, con lo que falta del alquiler
// (sin la fianza y restando lo recibido). Cancelado: su penalización a favor, aunque la fecha sea futura (ya se debe). Sin Amovens/Getaround. Sin vid: coches no archivados.
function _porCobrar(vid){
  const hoy=todayStr(),rows=[];
  V.forEach(v=>{if(vid?v.id!==vid:v.archived)return;(v.bookings||[]).forEach(b=>{
    const c=_bkCobro(b);
    if(c.plat||!(c.falta>0))return;
    if(!c.canc&&!b.delivered&&String(b.startDate||'')>hoy)return;
    rows.push({v:v,b:b,c:c});
  });});
  rows.sort((x,y)=>String(x.b.endDate||'').localeCompare(String(y.b.endDate||'')));
  return {rows:rows,tot:Math.round(rows.reduce((s,r)=>s+r.c.falta,0)*100)/100};
}
function openPorCobrar(vid){
  const P=_porCobrar(vid),v1=vid?V.find(v=>v.id===vid):null;
  let h='<div class="stitle">'+ico('coins')+' Por cobrar</div><div class="ssub">'+(v1?esc(v1.name)+' · ':'')+'Lo que falta del alquiler en los ya empezados o terminados. Sin fianzas ni Amovens/Getaround.</div>';
  if(!P.rows.length)h+='<div class="d-empty fz-e">'+ico('check-circle')+'<h3>Nada por cobrar</h3><p>Los alquileres empezados o terminados están cobrados</p></div>';
  else{
    h+='<div class="d-tot al-pd"><span class="q">Total · '+P.rows.length+' alquiler'+(P.rows.length!==1?'es':'')+'</span><b style="color:var(--red)">'+fmtF(P.tot)+'</b></div>';
    if(!vid){const G=new Map();P.rows.forEach(r=>{const cl=CL.find(c=>(c.bookingIds||[]).includes(r.b.id));if(cl)G.set(cl,(G.get(cl)||0)+1);}); // estado de cuenta (18/12/2026): clientes que deben 2 o más
      const M=[...G].filter(x=>x[1]>1).map(x=>[x[0],_clDeuda(x[0])]);
      if(M.length)h+='<div class="fz-cl">'+M.map(([cl,D])=>'<button type="button" class="btn-sec" onclick="openClStatement(\''+escJs(cl.id)+'\')">'+ico('receipt')+'<span class="t">'+esc(cl.name||'Sin nombre')+' · '+D.rows.length+' alquileres</span><b>'+fmtF(D.tot)+'</b></button>').join('')+'</div>';}
    h+='<div class="d-list fz-l">';
    P.rows.forEach(({v,b,c})=>{
      const lb=c.canc?'Cancelado · penalización':c.st==='par'?'Parcial · recibido '+fmtF(c.cub):b.returned?'Devuelto sin cobrar':'Sin cobrar';
      h+='<div class="fz-r">'
        +'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>'
        +'<div class="al-b"><div class="t ell">'+esc(b.clientName||'Sin cliente')+'</div>'
        +'<div class="s ell">'+esc(v.name)+' <span class="mono2">'+esc(v.plate||'')+'</span></div><div class="s">'+esc(fmtDMY(b.startDate||''))+' → '+esc(fmtDMY(b.endDate||''))+'</div>'
        +'<span class="chip chip-warn">'+lb+'</span></div>'
        +'<div class="r"><b>'+fmtF(c.falta)+'</b><button class="btn-sec fz-v" onclick="showBookingById(\''+escJs(b.id)+'\')">Ver alquiler</button></div></div>';
    });
    h+='</div>';
  }
  openSheet(h);
}

// ── Estado de cuenta del cliente (18/12/2026) ── Lo que debe un cliente en todos los coches (también archivados): los alquileres de su ficha
// (cl.bookingIds, los mismos que su Historial) con el mismo criterio y el mismo cálculo que «Por cobrar» (_porCobrar de cada coche + _bkCobro):
// sin la fianza y restando lo recibido; sin Amovens/Getaround ni futuros sin entregar; cancelado, su penalización pendiente.
// todos: además, los ya pagados (pag: empezados o entregados, sin plataforma, con importe y nada pendiente). Solo lee: no cambia datos ni guarda nada.
function _clDeuda(cl,todos){
  const ids=new Set(cl&&cl.bookingIds||[]),hoy=todayStr(),rows=[],pag=[];
  V.forEach(v=>{
    const P=_porCobrar(v.id).rows.filter(r=>ids.has(r.b.id));rows.push(...P);
    if(todos)(v.bookings||[]).forEach(b=>{
      if(!ids.has(b.id)||P.some(r=>r.b===b))return;const c=_bkCobro(b);
      if(c.plat||!(c.alq>0)||c.falta>0||(!c.canc&&!b.delivered&&String(b.startDate||'')>hoy))return;
      pag.push({v:v,b:b,c:c});
    });
  });
  const o=(x,y)=>String(x.b.startDate||'').localeCompare(String(y.b.startDate||''));rows.sort(o);pag.sort(o);
  return {rows:rows,pag:pag,tot:Math.round(rows.reduce((s,r)=>s+r.c.falta,0)*100)/100,nV:new Set(rows.map(r=>r.v.id)).size};
}
// Partidas que se le cobran al cliente en un alquiler (suman _bkCobro(b).alq): alquiler, ampliaciones, extras, cargos de la devolución
// (km, combustible, retraso) y otros ingresos, las mismas de _bookingClientTotal. «Fianza retenida» no sale: la paga la fianza (#195). Cancelado: la penalización.
function _ecLines(b){
  const r2=x=>Math.round(x*100)/100,fin=Array.isArray(b.finance)?b.finance:[],L=[],RX=/(\d{4}-\d{2}-\d{2})\s*[→\-]\s*(\d{4}-\d{2}-\d{2})/;
  if(b.cancelled){L.push(['Penalización por cancelación',r2(_bookingRealTotal(b))]);return L;}
  const amp=fin.filter(f=>f&&f.type==='income'&&!f._autoExtra&&!f._cancellation&&String(f.concept||'').startsWith('Ampliaci'));
  const m0=amp.map(f=>RX.exec(f.concept||'')).find(Boolean);
  L.push(['Alquiler ('+_rentDaysTxt(_rentDays(b.startDate,b.startTime,m0?m0[1]:b.endDate,b.endTime))+')',r2(Number(b.amount)||0)]);
  amp.forEach(f=>{const m=RX.exec(f.concept||''),d=m?daysBetween(m[1],m[2]):0;L.push(['Ampliación'+(d?' ('+d+' día'+(d!==1?'s':'')+')':''),r2(Number(f.amount)||0)]);});
  const ea=Array.isArray(b.extras)?b.extras:[],sA=ea.reduce((s,e)=>s+Number(e&&e.amount||0),0);
  (sA>0?ea.map(e=>[e&&e.label||'Extra',Number(e&&e.amount||0)]):fin.filter(f=>f&&f._autoExtra&&f.type==='income').map(f=>[f.concept||'Extra',Number(f.amount||0)]))
    .forEach(x=>{if(x[1])L.push(['+ '+x[0],r2(x[1])]);});
  fin.forEach(f=>{if(!f||f.type!=='income'||f._autoExtra||f._cancellation||amp.includes(f)||_isFzRetInc(f))return;L.push([(f._returnCharge?'Devolución: ':'+ ')+(f.concept||'Otros'),r2(Number(f.amount)||0)]);});
  return L;
}
// «Pagos»: los cobros sueltos (#218) con fecha y forma; lo que no explica la lista, sin detalle. Lo recibido que no es del alquiler es fianza.
function _ecPagos(b,c){
  if(c.old)return 'Pagado (sin detalle de los pagos).';
  if(!(c.rec>0))return '';
  const R=_cbRows(b),M=Object.fromEntries(IVA_METODOS),P=R.L.map(x=>[x.d?fmtDMY(x.d):'',M[x.m]||'',fmtF(x.a)].filter(Boolean).join(' '));
  if(R.D>0)P.push((R.L.length?'sin detalle ':'')+fmtF(R.D));
  const fz=Math.round((c.rec-c.cub)*100)/100;
  return 'Pagos: '+P.join(' · ')+(fz>0&&R.L.length+(R.D>0?1:0)>0?' (de lo recibido, '+fmtF(fz)+' es fianza)':'')+'.';
}
// Fianza del alquiler (no se suma a lo que debe): devuelta, retenida (y motivo) o lo entregado y lo que falta, como _cbFalta
function _ecFz(b,c){
  if(c.canc||c.plat||!(c.fz>0))return '';
  const st=_fianzaStatus(b),r2=x=>Math.round(x*100)/100;
  if(st==='returned')return 'Fianza de '+fmtF(c.fz)+' devuelta.';
  if(st==='retained'||st==='partial'){const R=st==='retained'?c.fz:Math.min(c.fz,Number(b.fianzaRetainedAmount)||0),why=String(b.fianzaRetainedReason||'').trim();return 'Fianza de '+fmtF(c.fz)+': retenidos '+fmtF(R)+(why?' por: '+why:'')+'.';}
  const en=r2(Math.max(0,Math.min(c.rec-c.cub,c.fz)));
  return en>=c.fz?'Fianza de '+fmtF(c.fz)+' entregada: se devuelve al terminar, una vez revisado el vehículo.'
    :'Fianza de '+fmtF(c.fz)+(en>0?': entregados '+fmtF(en)+', faltan '+fmtF(r2(c.fz-en)):': pendiente de entregar')+' (no se suma al importe pendiente).';
}
// Ficha del cliente: «Debe X €» (o «Al día») y el botón del estado de cuenta. Con deuda va arriba del todo de la ficha (D: el _clDeuda ya calculado)
function _clDeudaHtml(cl,D){
  D=D||_clDeuda(cl);const n=D.rows.length;
  return '<div class="d-card s cl-dd'+(n?' hl':'')+'"><div class="d-tot al-pd"><span class="q'+(n?' err':' c-ok')+'">'+ico(n?'alert':'check-circle')+' '+(n?'Debe':'Al día')+'</span>'
    +'<b style="color:var(--'+(n?'red':'color-ok')+')">'+fmtF(D.tot)+'</b><p>'+(n?n+' alquiler'+(n!==1?'es':'')+(D.nV>1?' en '+D.nV+' coches':'')+' con cobro pendiente · sin fianzas':'Sin cobros pendientes')+'</p></div>'
    +'<button type="button" class="btn-sec" onclick="openClStatement(\''+escJs(cl.id)+'\')">'+ico('receipt')+' Estado de cuenta</button></div>';
}
// Hoja «Estado de cuenta»: lo pendiente (como «Por cobrar»), «Incluir los ya pagados» y PDF / Enviar (menú de compartir: WhatsApp…)
function openClStatement(id){
  const cl=CL.find(c=>c.id===id);if(!cl)return;
  const D=_clDeuda(cl,true),n=D.rows.length,np=D.pag.length,ij=escJs(id);
  let h='<div class="stitle">'+ico('receipt')+' Estado de cuenta</div><div class="ssub">'+esc(cl.name||'Sin nombre')+' · lo que falta por cobrar de sus alquileres en todos los coches. Sin fianzas ni Amovens/Getaround.</div>';
  if(!n)h+='<div class="d-empty fz-e">'+ico('check-circle')+'<h3>Nada pendiente</h3><p>'+(np?'Puedes enviarle el estado de cuenta con sus alquileres pagados':'No tiene alquileres con importe')+'</p></div>';
  else{
    h+='<div class="d-tot al-pd"><span class="q">Total adeudado · '+n+' alquiler'+(n!==1?'es':'')+'</span><b style="color:var(--red)">'+fmtF(D.tot)+'</b></div><div class="d-list fz-l">';
    D.rows.forEach(({v,b,c})=>{
      const lb=c.canc?'Cancelado · penalización':c.st==='par'?'Parcial · recibido '+fmtF(c.cub):b.returned?'Devuelto sin cobrar':'Sin cobrar';
      h+='<div class="fz-r"><i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>'
        +'<div class="al-b"><div class="t ell">'+esc(v.name)+' <span class="mono2">'+esc(v.plate||'')+'</span></div><div class="s">'+esc(fmtDMY(b.startDate||''))+' → '+esc(fmtDMY(b.endDate||''))+'</div>'
        +'<span class="chip chip-warn">'+lb+'</span></div><div class="r"><b>'+fmtF(c.falta)+'</b></div></div>';
    });
    h+='</div>';
  }
  h+='<label class="ct-ck ct-sd"><input type="checkbox" id="ecHist"'+(!n&&np?' checked':'')+(np?'':' disabled')+'/><span class="t">Incluir los alquileres ya pagados<small>'+(np?np+' alquiler'+(np!==1?'es':'')+' pagado'+(np!==1?'s':''):'No hay ninguno')+'</small></span></label>'
    +'<div class="d-acts"><div class="two"><button type="button" class="btn-sec" onclick="generateClientStatementPDF(\''+ij+'\',document.getElementById(\'ecHist\').checked)">'+ico('doc')+' PDF</button>'
    +'<button type="button" class="btn-pri" onclick="_pdfSend(\'ec\',\''+ij+'\',document.getElementById(\'ecHist\').checked)">'+ico('send')+' Enviar</button></div></div>';
  openSheet(h);
}

function unlinkBookingClient(bookingId){
  const v=gV();if(!v)return;
  const b=(v.bookings||[]).find(b=>b.id===bookingId);if(!b)return;
  CL.forEach(cl=>{if(cl.bookingIds)cl.bookingIds=cl.bookingIds.filter(id=>id!==bookingId);});
  b.clientName='';b.clientPhone='';b.clientDni='';
  save();closeSheet();renderDetail(document.getElementById('PC'));
}


// ═══════════════════════════════════════════════════════ HAMBURGER MENU
let _hamburgerOpen=false;
function toggleHamburger(){_hamburgerOpen?closeHamburger():openHamburger();}
function openHamburger(){
  _hamburgerOpen=true;
  const menu=document.getElementById('hamburgerMenu');
  const panel=document.getElementById('hamburgerPanel');
  if(menu){menu.style.display='flex';}
  if(panel){requestAnimationFrame(()=>panel.style.transform='translateX(0)');}
  // Sección actual en acento
  document.querySelectorAll('#hamburgerPanel [id^="hni-"]').forEach(e=>e.classList.toggle('on',!AV&&e.id==='hni-'+CV));
}
function closeHamburger(){
  _hamburgerOpen=false;
  const menu=document.getElementById('hamburgerMenu');
  const panel=document.getElementById('hamburgerPanel');
  if(panel){panel.style.transform='translateX(100%)';}
  setTimeout(()=>{if(!_hamburgerOpen&&menu)menu.style.display='none';},300);
}


// ═══════════════════════════════════════════════════════ RECURRING EXPENSES

function _generateRecurringEntries(r, fromYYYYMM){
  // fromYYYYMM: 'YYYY-MM' string
  if(!safeMonth(fromYYYYMM))return [];
  const today=todayStr();
  const todayYM=today.slice(0,7);
  const entries=[];
  // Parse start year/month
  const [sy,sm]=fromYYYYMM.split('-').map(Number);
  let y=sy,m=sm-1; // month is 0-indexed
  let safetyCount=0;
  while(safetyCount++<120){ // max 10 years
    const ym=y+'-'+String(m+1).padStart(2,'0');
    if(ym>todayYM)break;
    const entryDate=ym+'-01'; // always 1st of month
    const entry={id:uid(),type:'expense',date:entryDate,category:r.category||'Gasto recurrente',amount:r.amount,description:r.notes?r.name+' (recurrente) · '+r.notes:r.name+' (recurrente)',_recurringId:r.id};
    if(r.vId){
      const v=V.find(v=>v.id===r.vId);
      if(v){if(!v.finances)v.finances=[];v.finances.push(entry);}
    } else {
      BF.push({...entry,_recurring:true});
    }
    entries.push(ym);
    // Advance by frequency
    if(r.freq==='monthly'){m++;if(m>11){m=0;y++;}}
    else if(r.freq==='quarterly'){m+=3;while(m>11){m-=12;y++;}}
    else if(r.freq==='yearly'){y++;}
    else break;
  }
  return entries;
}
function applyRecurringExpenses(){
  const today=todayStr();
  const todayM=today.slice(0,7);
  let applied=0;
  RR.forEach(r=>{
    if(!r.active||!r.startDate)return;
    const lastApp=r.lastApplied||'';
    let ok=false;
    if(r.freq==='monthly'&&lastApp.slice(0,7)<todayM&&r.startDate.slice(0,7)<=todayM)ok=true;
    else if(r.freq==='quarterly'){
      const lD=lastApp?new Date(lastApp.slice(0,7)+'-01'):null;
      const nD=new Date(todayM+'-01');
      const sD=new Date(r.startDate.slice(0,7)+'-01');
      if(nD>=sD&&(!lD||Math.floor((nD-lD)/864e5/28)>=3))ok=true;
    }
    else if(r.freq==='yearly'){
      if(r.startDate.slice(0,7)<=todayM&&(!lastApp||lastApp.slice(0,4)<todayM.slice(0,4)))ok=true;
    }
    if(!ok)return;
    // Duplicate guard
    const targetArr=r.vId?(V.find(v=>v.id===r.vId)||{finances:[]}).finances:BF;
    if(targetArr&&targetArr.some(e=>e._recurringId===r.id&&(e.date||'').slice(0,7)===todayM)){
      r.lastApplied=today;return;
    }
    const entry={id:uid(),type:'expense',date:todayM+'-01',
      category:r.category||'Gasto recurrente',amount:r.amount,
      description:r.notes?r.name+' (recurrente) · '+r.notes:r.name+' (recurrente)',
      _recurringId:r.id};
    if(r.vId){const v=V.find(v=>v.id===r.vId);if(v){if(!v.finances)v.finances=[];v.finances.push(entry);}}
    else BF.push({...entry,_recurring:true});
    r.lastApplied=today;applied++;
  });
  if(applied>0){save();console.log('[DEIROS] '+applied+' gastos recurrentes aplicados');}
}


function renderRecurring(el){
  const today=todayStr();

  // Items visible in this section: global + own vehicles
  const ownVehicleIds=new Set(V.filter(v=>!v.archived&&v.vtype!=='managed').map(v=>v.id));
  const visibleRR=RR.filter(r=>!r.vId||ownVehicleIds.has(r.vId));

  // Monthly equivalent of everything visible
  const totalMonthly=visibleRR.filter(r=>r.active).reduce((s,r)=>{
    if(r.freq==='monthly')return s+Number(r.amount);
    if(r.freq==='quarterly')return s+Number(r.amount)/3;
    if(r.freq==='yearly')return s+Number(r.amount)/12;
    return s;
  },0);

  const upcoming=RR.filter(r=>r.active&&!r.vId).map(r=>{
    const last=r.lastApplied?new Date(r.lastApplied):null;
    let nextDate=null;
    if(r.freq==='monthly'){const n=new Date();if(last&&last.getMonth()===n.getMonth()&&last.getFullYear()===n.getFullYear()){n.setMonth(n.getMonth()+1);}nextDate=ymd(n);}
    else if(r.freq==='quarterly'){const n=last?new Date(last):new Date();n.setMonth(n.getMonth()+3);nextDate=ymd(n);}
    else if(r.freq==='yearly'){const n=last?new Date(last):new Date();n.setFullYear(n.getFullYear()+1);nextDate=ymd(n);}
    return{...r,nextDate};
  }).sort((a,b)=>a.nextDate>b.nextDate?1:-1);

  // Fila de gasto recurrente: estado con punto · nombre / categoría, frecuencia y último · importe y próximo; debajo, Pausar/Activar · Editar · ×
  function rrCard(r,vId){
    const freqLabel={monthly:'Mensual',quarterly:'Trimestral',yearly:'Anual'}[r.freq]||r.freq;
    const next=upcoming.find(u=>u.id===r.id);
    const daysToNext=next&&next.nextDate?Math.ceil((new Date(next.nextDate)-new Date(today))/864e5):null;
    const editCall=vId?`openAddRecurring('${escJs(r.id)}','${escJs(vId)}')`:`editRecurring('${escJs(r.id)}')`;
    const delCall=`deleteRecurring('${escJs(r.id)}')`;
    return `<div class="rr-r${r.active?'':' off'}">
      <div class="rr-m">
        <div class="al-b"><div class="t ell">${esc(r.name)}</div><div class="s ell">${esc(r.category||'Sin categoría')} · ${freqLabel}${r.lastApplied?' · último '+esc(r.lastApplied):''}</div></div>
        <div class="r"><b class="ow-neg">${fmt(r.amount)}</b>${daysToNext!==null?`<span class="mono2${daysToNext<=7?' rr-soon':''}">${daysToNext<=0?'Hoy':'En '+daysToNext+'d'}</span>`:''}</div>
      </div>
      <div class="rr-a">
        <span class="chip ${r.active?'chip-green':''}">${r.active?'Activo':'Pausado'}</span>
        <button class="btn-sec rr-b" onclick="toggleRecurring('${escJs(r.id)}')">${r.active?(ico('pause')+' Pausar'):(ico('play')+' Activar')}</button>
        <button class="btn-sec rr-b" onclick="${editCall}">${ico('edit')} Editar</button>
        <button class="d-ib tap44 ow-del" onclick="${delCall}" aria-label="Eliminar">×</button>
      </div>
    </div>`;
  }

  const _tS=fmt(totalMonthly).split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';
  const nAct=visibleRR.filter(r=>r.active).length;
  // Cabecera: gasto mensual equivalente en Doto (la cifra de la pantalla) y los activos; un botón principal
  let h=`<div class="anim">
  <div class="d-card xl dotbg rr-hc">
    <div class="d-ch"><span class="q ac">Gasto mensual equiv.</span><span class="q">${String(nAct).padStart(2,'0')} activos</span></div>
    <div class="d-n n2 rr-n">${esc(_tE)}<small>${esc(_tD)}</small></div>
    <p class="d-meta">Seguros, suscripciones, parking… se aplican solos cada período</p>
    <button class="btn-pri" onclick="openAddRecurring()">＋ Nuevo gasto recurrente</button>
  </div>`;

  if(!visibleRR.length){
    h+=`<div class="d-empty rr-e">${ico('repeat')}<h3>Sin gastos recurrentes</h3><p>Seguros, suscripciones, parking… se aplicarán automáticamente cada período.</p></div>`;
  } else {
    // Global recurring
    const globalRR=visibleRR.filter(r=>!r.vId);
    if(globalRR.length){
      h+=`<div class="d-sh al-sh"><h2>General</h2><span class="q">${String(globalRR.length).padStart(2,'0')}</span></div><div class="d-list">`;
      globalRR.forEach(r=>{h+=rrCard(r,null);});
      h+='</div>';
    }

    // Own vehicle recurring — grouped by vehicle
    const ownV=V.filter(v=>!v.archived&&v.vtype!=='managed');
    const ownVWithRR=ownV.filter(v=>RR.some(r=>r.vId===v.id));
    if(ownVWithRR.length){
      h+=`<div class="d-sh al-sh"><h2>Por coche</h2><span class="q">${String(ownVWithRR.length).padStart(2,'0')}</span></div>`;
      ownVWithRR.forEach(v=>{
        const vRR=RR.filter(r=>r.vId===v.id);
        const vMonthly=vRR.filter(r=>r.active).reduce((s,r)=>{
          if(r.freq==='monthly')return s+Number(r.amount);
          if(r.freq==='quarterly')return s+Number(r.amount)/3;
          if(r.freq==='yearly')return s+Number(r.amount)/12;
          return s;
        },0);
        h+=`<div class="rr-g">
          <div class="rr-gh">
            <i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
            <div class="al-b"><div class="rr-gn">${esc(v.name)}</div><div class="mono2">${esc(v.plate)}</div></div>
            ${vMonthly>0?`<b class="ow-neg">${fmt(vMonthly)}/mes</b>`:''}
          </div>
          <div class="d-list">${vRR.map(r=>rrCard(r,v.id)).join('')}</div>
        </div>`;
      });
    }
  }

  h+=`</div>`;
  el.innerHTML=h;
}


function openVehicleRecurring(vId){
  const v=V.find(v=>v.id===vId);if(!v)return;
  const vRR=RR.filter(r=>r.vId===vId);
  const totalMonthly=vRR.filter(r=>r.active).reduce((s,r)=>{
    if(r.freq==='monthly')return s+Number(r.amount);
    if(r.freq==='quarterly')return s+Number(r.amount)/3;
    if(r.freq==='yearly')return s+Number(r.amount)/12;
    return s;
  },0);
  openSheet(`<div class="stitle">Recurrentes — ${esc(v.name)}</div>
    <div class="ssub">Gastos periódicos vinculados a este vehículo (seguro, revisión, parking...)</div>
    ${totalMonthly>0?`<div class="d-kv"><span>Equivalente mensual</span><b class="ow-neg">${fmt(totalMonthly)}</b></div>`:''}
    <button class="btn-pri rr-add" onclick="openAddRecurring(null,'${escJs(vId)}')">＋ Añadir recurrente</button>
    ${vRR.length?'<div class="d-list">'+vRR.map(r=>{
      const freqLabel={monthly:'Mensual',quarterly:'Trimestral',yearly:'Anual'}[r.freq]||r.freq;
      return `<div class="rr-vr">
        <span class="dh-dot ${r.active?'rr-on':''}"></span>
        <div class="al-b"><div class="t ell">${esc(r.name)}</div><div class="s ell">${esc(r.category||'')} · ${freqLabel} · ${r.active?'Activo':'Pausado'}</div><b class="ow-neg rr-va">${fmt(r.amount)}</b></div>
        <div class="rr-vb">
        <button class="d-ib tap44" onclick="toggleRecurring('${escJs(r.id)}');openVehicleRecurring('${escJs(vId)}')" aria-label="${r.active?'Pausar':'Activar'}">${r.active?ico('pause'):ico('play')}</button>
        <button class="d-ib tap44" onclick="openAddRecurring('${escJs(r.id)}','${escJs(vId)}')" aria-label="Editar">${ico('edit')}</button>
        <button class="d-ib tap44 ow-del" onclick="uiConfirm('¿Eliminar?').then(ok=>{if(ok){RR=RR.filter(r=>r.id!=='${escJs(r.id)}');save();openVehicleRecurring('${escJs(vId)}');}})" aria-label="Eliminar">×</button>
        </div>
      </div>`;
    }).join('')+'</div>':`<div class="d-empty rr-e">${ico('repeat')}<h3>Sin recurrentes</h3><p>Sin gastos recurrentes para este vehículo</p></div>`}
    <div class="d-acts al-end"><button class="btn-txt" onclick="closeSheet()">Cerrar</button></div>`);
}

function openAddRecurring(editId,vId){
  vId=vId&&vId!=='null'&&vId!==''?vId:null;
  const r=editId?RR.find(r=>r.id===editId):null;
  // If coming from a specific vehicle, show its info
  const fixedV=vId?V.find(v=>v.id===vId):null;
  const fixedVehicle=fixedV?`<div class="d-kv rr-fv"><span><i class="dh-dot"${fixedV.color?' style="background:'+safeColor(fixedV.color)+'"':''}></i> ${esc(fixedV.name)}</span><b>${esc(fixedV.plate)}</b></div>`:'';
  // Plate search field (only when not pre-assigned to a vehicle)
  const plateSel=(!vId&&!editId)?`<div class="d-f"><label class="q" for="rrPlate">Matrícula</label>
    <input id="rrPlate" class="d-in m" placeholder="Ej: 1234ABC" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/>
    <div id="rrPlateHint" class="d-hint">Vacía = negocio general</div>
  </div>`:'';
  openSheet(`<div class="stitle">${r?'Editar':'Nuevo'} gasto recurrente</div><div class="ssub">Se apunta solo como gasto cada período</div>${fixedVehicle}${plateSel}
    <div class="d-f"><label class="q" for="rrName">Nombre</label><input id="rrName" value="${esc(r?r.name:'')}" placeholder="Ej: Seguro MAPFRE" autocomplete="off"/></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="rrCat">Categoría</label>
        <select id="rrCat">
          ${['Seguro','Plataforma','Parking','Suscripción','Impuesto','Mantenimiento','Préstamo','Otros gastos'].filter(x=>!(x==='Préstamo'&&!(r&&r.category==='Préstamo')&&V.find(v=>v.id===(vId||(r&&r.vId))&&v.vtype==='managed'))).map(x=>`<option${(r&&r.category===x)?' selected':''}>${x}</option>`).join('')}
        </select>
      </div>
      <div class="d-f"><label class="q" for="rrFreq">Frecuencia</label>
        <select id="rrFreq">
          <option value="monthly"${r&&r.freq==='monthly'?' selected':''}>Mensual</option>
          <option value="quarterly"${r&&r.freq==='quarterly'?' selected':''}>Trimestral</option>
          <option value="yearly"${r&&r.freq==='yearly'?' selected':''}>Anual</option>
        </select>
      </div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="rrAmt">Importe</label><div class="d-pre"><span>€</span><input id="rrAmt" type="number" step="0.01" value="${esc(r?r.amount:'')}" placeholder="0.00" inputmode="decimal"/></div></div>
      <div class="d-f"><label class="q" for="rrStart">Desde</label><input id="rrStart" type="month" value="${esc(safeMonth((r&&r.startDate?r.startDate.slice(0,7):todayStr().slice(0,7))))}"/></div>
    </div>
    <div class="d-f"><label class="q" for="rrNotes">Notas</label><input id="rrNotes" value="${esc(r?r.notes||'':'')}" placeholder="Opcional" autocomplete="off"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitRecurring('${escJs(editId||'')}','${escJs(vId||'')}')">${r?(ico('save')+' Guardar'):'Añadir'}</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
  // Live plate hint
  if(!vId&&!editId){
    const inp=document.getElementById('rrPlate');
    if(inp)inp.addEventListener('input',()=>{
      const hint=document.getElementById('rrPlateHint');if(!hint)return;
      const q=inp.value.trim().toUpperCase();
      if(!q){hint.textContent='Vacía = negocio general';return;}
      const found=V.find(v=>!v.archived&&v.vtype!=='managed'&&v.plate.toUpperCase()===q);
      if(found)hint.innerHTML=('<span class="cl-in">'+ico('check')+' ')+esc(found.name)+'</span>';
      else hint.innerHTML='<span class="ow-neg">Matrícula no encontrada entre vehículos propios</span>';
    });
  }
}
function editRecurring(id){openAddRecurring(id);}
function submitRecurring(editId,vId){
  // Resolve vId from plate input if present
  const plateInput=(document.getElementById('rrPlate')?.value||'').trim().toUpperCase();
  if(plateInput){
    const found=V.find(v=>!v.archived&&v.vtype!=='managed'&&v.plate.toUpperCase()===plateInput);
    if(!found){uiAlert('Matrícula no encontrada entre vehículos propios. Deja el campo vacío para negocio general.');return;}
    vId=found.id;
  }
  vId=vId&&vId!=='null'&&vId!==''?vId:null;
  const name=(document.getElementById('rrName')?.value||'').trim();
  const amt=parseFloat(document.getElementById('rrAmt')?.value);
  if(!name||isNaN(amt)||amt<=0){uiAlert('Nombre e importe son obligatorios');return;}
  const startDate=(document.getElementById('rrStart')?.value||todayStr().slice(0,7))+'-01';
  const data={name,category:document.getElementById('rrCat')?.value||'',freq:document.getElementById('rrFreq')?.value||'monthly',amount:amt,notes:(document.getElementById('rrNotes')?.value||'').trim(),active:true,vId,startDate};
  if(editId){
    const r=RR.find(r=>r.id===editId);
    if(r)Object.assign(r,{name:data.name,category:data.category,freq:data.freq,amount:data.amount,notes:data.notes,active:data.active,vId:data.vId});
  } else {
    const newR={id:uid(),...data,lastApplied:''};
    RR.push(newR);
    const entries=_generateRecurringEntries(newR,data.startDate.slice(0,7));
    if(entries.length>0)newR.lastApplied=entries[entries.length-1];
  }
  save();
  closeSheet();
  if(document.getElementById('PC'))renderRecurring(document.getElementById('PC'));
}
function toggleRecurring(id){const r=RR.find(r=>r.id===id);if(r){r.active=!r.active;save();renderRecurring(document.getElementById('PC'));}}
async function deleteRecurring(id){if(!await uiConfirm('¿Eliminar este gasto recurrente?'))return;RR=RR.filter(r=>r.id!==id);save();renderRecurring(document.getElementById('PC'));}


// → js/datos_clientes.js: datos de empresa (PR 5 de la división; solo movido)
function _lockExtra(id,dur,isFurg){
  _calcExtrasTotal(dur,isFurg||false);
}

function _kmToggle(id,dur){
  ['exBolsa200','exBolsa500','exBolsa1000','exKmIlimitados'].forEach(function(x){
    if(x!==id){var el=document.getElementById(x);if(el)el.checked=false;}
  });
  _calcExtrasTotal(dur);
}

// #121 Entrega: un solo extra con importe libre (vacío o 0 → 50 €; admite coma decimal). Reutiliza el id exEntregaDomicilio y su {label, amount}: sin campos nuevos.
// En un alquiler o presupuesto antiguo se rellena el importe y la etiqueta guardados (49 € «Entrega a domicilio»), para que al guardar sin tocar nada no cambie.
function _entregaAmt(s){const n=parseFloat(String(s==null?'':s).trim().replace(',','.'));return Number.isFinite(n)&&n>0?Math.round(n*100)/100:50;}
function _entregaVal(a){const n=Number(a);return Number.isFinite(n)&&n>0?String(n).replace('.',','):'';}
function _exEntregaRow(dur,isFurg){return '<div class="_exrow al-ex" data-exid="exEntregaDomicilio" data-dur="'+dur+'" id="row_ex_exEntregaDomicilio"><span class="i">'+ico('home')+'</span><span class="t">Entrega<small>domicilio o lugar acordado</small></span><input id="exEntregaImp" class="al-kmn" type="text" inputmode="decimal" autocomplete="off" placeholder="50 €" aria-label="Importe de la entrega en euros" onclick="event.stopPropagation()" oninput="_exEntregaInp(this,'+(isFurg?'true':'false')+')"/><div id="chk_ex_exEntregaDomicilio" class="al-ck">&nbsp;</div><input type="checkbox" id="ex_exEntregaDomicilio" style="display:none"/></div>';}
function _exEntregaInp(inp,isFurg){const row=inp.closest('._exrow');const dur=parseFloat(row&&row.getAttribute('data-dur'))||1;const cb=document.getElementById('ex_exEntregaDomicilio');if(cb&&!cb.checked&&String(inp.value).trim()!=='')_toggleExtra('exEntregaDomicilio',dur,isFurg);else _calcExtrasTotal(dur,isFurg);}
function _exEntregaFill(ex){const i=document.getElementById('exEntregaImp');if(i&&ex){i.value=_entregaVal(ex.amount);if(ex.label)i.dataset.lbl=ex.label;}}
function _qEntregaInp(inp){const row=inp.closest('._qex');if(row&&row.dataset.active!=='1'&&String(inp.value).trim()!=='')_toggleQExtra(row);else _calcQuoteTotal();}
function _calcExtrasTotal(dur,isFurg){
  const chk=id=>document.getElementById('ex_'+id)?.checked||false;
  const e={};let total=0;const _dl=String(Math.round(dur*100)/100).replace('.',','); // días de los extras en el texto («×3,67d»; enteros como siempre)
  const scale=(base,d)=>Math.round(base*Math.min(2,1+Math.max(0,(d-1)/14))*100)/100;
  const fixedPlus=(base,d)=>d<=30?base:Math.round((base+base/30*(d-30))*100)/100;
  if(chk('exConductorAdicional')){const a=window._adFormV===1?Math.round(scale(14.99,dur)*dur*100)/100:_adAmt(dur);e.exConductorAdicional={label:'Conductor adicional',amt:a};total+=a;}
  if(chk('exProteccionDeiros')){const a=Math.round(9.99*dur*100)/100;e.exProteccionDeiros={label:'Protección Deiros (franquicia 350€)',amt:a};total+=a;}
  if(chk('exCargadorUniversal')){const a=Math.round(2.99*dur*100)/100;e.exCargadorUniversal={label:'Cargador universal + adaptadores',amt:a};total+=a;}
  if(chk('exSillaBebe')){const a=fixedPlus(39,dur);e.exSillaBebe={label:'Silla de bebé suelta',amt:a};total+=a;}
  if(chk('exFueraComunidad')){const a=scale(9.99,dur);e.exFueraComunidad={label:'Fuera de comunidad autónoma',amt:a};total+=a;}
  if(chk('exFueraNacional')){const a=scale(69,dur);e.exFueraNacional={label:'Fuera de territorio nacional',amt:a};total+=a;}
  if(chk('exEntregaDomicilio')){const _ei=document.getElementById('exEntregaImp');const a=_entregaAmt(_ei&&_ei.value);e.exEntregaDomicilio={label:(_ei&&_ei.dataset.lbl)||'Entrega a domicilio / lugar acordado',amt:a};total+=a;}
  if(chk('exEntregaAeropuerto')){e.exEntregaAeropuerto={label:'Entrega aeropuerto/hotel/estación',amt:59};total+=59;}
  if(chk('exDevolucionFueraHorario')){const a=fixedPlus(14.99,dur);e.exDevolucionFueraHorario={label:'Devolución fuera de horario',amt:a};total+=a;}
  if(chk('exSeguroLimpieza')){e.exSeguroLimpieza={label:'Seguro de limpieza (prepago)',amt:24.99};total+=24.99;}
  if(chk('exRotulacion')){const a=fixedPlus(49,dur);e.exRotulacion={label:'Rotulación temporal empresa',amt:a};total+=a;}
  if(chk('exPackBebe')){const a=fixedPlus(34.99,dur);e.exPackBebe={label:'Pack Bebé',amt:a};total+=a;}
  if(chk('exPackVerano')){const a=fixedPlus(44.99,dur);e.exPackVerano={label:'Pack Verano',amt:a};total+=a;}
  if(chk('exPackInvierno')){const a=fixedPlus(24.99,dur);e.exPackInvierno={label:'Pack Invierno',amt:a};total+=a;}
  if(chk('exPackOcio')){const a=Math.round(4.99*dur*100)/100;e.exPackOcio={label:'Pack Ocio ×'+_dl+'d',amt:a};total+=a;}
  if(chk('exPackCamping')){const a=fixedPlus(49.99,dur);e.exPackCamping={label:'Pack Camping',amt:a};total+=a;}
  if(chk('exPackMascota')){const a=fixedPlus(19.99,dur);e.exPackMascota={label:'Pack Mascota',amt:a};total+=a;}
  if(chk('exPackConfort')){const a=fixedPlus(174.99,dur);e.exPackConfort={label:'Pack Confort',amt:a};total+=a;}
  // ── Kilómetros (mismo precio turismo y furgoneta) ─────────────────────────
  // PR 21: paquetes de km nuevos (selector común). Los packs antiguos solo siguen si el alquiler ya los tenía y no se ha tocado el selector.
  if(document.getElementById('kmPackBox')&&window._kmUI&&!window._kmUI.quote){const K=_kmUIExtra();
    if(K.item){e[K.item.id]={label:K.item.label,amt:K.item.amt};total+=K.item.amt;}
    K.keepOld.forEach(x=>{e[x.id]={label:x.label,amt:Number(x.amount)||0};total+=Number(x.amount)||0;});
  }else{
  if(chk('exKmIlimitados')){e.exKmIlimitados={label:'Km ilimitados',amt:79.99};total+=79.99;}
  else if(chk('exBolsa1000')){e.exBolsa1000={label:'Bolsa +1.000 km',amt:59.99};total+=59.99;}
  else if(chk('exBolsa500')){e.exBolsa500={label:'Bolsa +500 km',amt:39.99};total+=39.99;}
  else if(chk('exBolsa200')){e.exBolsa200={label:'Bolsa +200 km',amt:24.99};total+=24.99;}
  const nkm=_parseKm(document.getElementById('exKmPrepagoN')?.value)||0;
  if(chk('exKmPrepago')&&nkm>0){const a=Math.round(nkm*0.15*100)/100;e.exKmPrepago={label:'Km sueltos ('+nkm+' km × 0,15€)',amt:a};total+=a;}
  }
  if(isFurg){
    [['exSeparadorCarga','Separador carga',14.99],['exRevestimientoSuelo','Revestimiento suelo',9.99],['exCorreasCinchas','Correas y cinchas',4.99],['exRampaCarga','Rampa de carga',9.99],['exFajaGuantes','Faja+guantes',4.99],['exCajaHerramientas','Caja herramientas',4.99],['exCarretillaPlegable','Carretilla plegable',4.99],['exEstantesInteriores','Estantes modulares',14.99],['exSeguroMercancias','Seguro mercancías',9.99],['exRotulacionFurg','Rotulación empresa',49],['exFacturacionMensual','Facturación mensual',9.99]].forEach(([id,label,rate])=>{if(chk(id)){const fixed=(id==='exRotulacionFurg'||id==='exFacturacionMensual');const a=fixed?rate:Math.round(rate*dur*100)/100;e[id]={label:label+(fixed?'':' ×'+_dl+'d'),amt:a};total+=a;}});
  }
  {const K=window._exKeep&&window._exKeep.a;if(K)Object.keys(e).forEach(id=>{if(K[id]){total+=K[id].amt-e[id].amt;e[id]={label:K[id].label||e[id].label,amt:K[id].amt};}});} // alquiler guardado sin cambiar fechas/horas: importe guardado
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const el=document.getElementById('exTotalAmt');if(el)el.textContent=fmtE(total);
  return{items:e,total:Math.round(total*100)/100};
}

function openContractForm(vId,bookingId){
  _clAgeOkReset(); // #193: confirmaciones de edad nuevas en cada contrato
  const v=V.find(x=>x.id===vId);if(!v)return;
  const b=(v.bookings||[]).find(x=>x.id===bookingId);if(!b)return;
  if(b.cancelled){uiAlert('Este alquiler está cancelado: no se puede generar el contrato. Si lo necesitas, descarga el recibo de cancelación.');return;}
  const co=getCompanyData();
  const cl=_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id);
  const today=new Date().toLocaleDateString('es-ES');
  const _dCt=_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),dur=_rentDaysU(_dCt); // días de los extras (regla de días)
  _exKeepSet(b);
  const fuelLevels=['Lleno (100%)','3/4','1/2','1/4','Reserva'];

  const isFurgoneta=(v.vehicle_type||'turismo').startsWith('l');
  // Fila de extra (lista técnica, como el asistente de alquiler): icono · nombre y nota · precio · marca redonda. Mismos ids, clase _exrow/_kmrow y data-* que leen _toggleExtra/_kmToggleStyled
  const _exC=(id,icon,label,price,note,km)=>'<div class="_exrow'+(km?' _kmrow':'')+' al-ex" data-exid="'+id+'" data-dur="'+dur+'" id="row_ex_'+id+'"><span class="i">'+ico(icon)+'</span><span class="t">'+label+(note?'<small>'+note+'</small>':'')+'</span><span class="p">'+price+'</span><div id="chk_ex_'+id+'" class="al-ck">&nbsp;</div><input type="checkbox" id="ex_'+id+'" style="display:none"/></div>';
  const _kmBase=Number(calcKmIncExacto(b.startDate,b.startTime||'',b.endDate,b.endTime||'',isFurgoneta))||0;
  openSheet(`<div class="stitle">Contrato de alquiler</div>
  <div class="ssub"><span id="ctSub">Paso 1: empresa y vehículo</span></div>
  <div class="wiz-bar">${['Empresa y vehículo','Cliente','Condiciones','Revisión'].map((l,i)=>'<div class="wiz-stp'+(i===0?' active':'')+'" id="ctS'+(i+1)+'"><div class="wiz-dot">'+String(i+1).padStart(2,'0')+'</div><div class="wiz-lbl">'+l+'</div></div>').join('')}</div>

  <div data-ct="1">
  <div class="al-h al-h0"><h3>Arrendador</h3>
    <button type="button" class="btn-sec tap44 ct-ed" id="ctFoldBtnAr" onclick="_ctFold('Ar')">Editar</button>
  </div>
  <div id="ctSumAr" class="ct-sum"></div>
  <div id="ctFldAr" style="display:none">
  <div class="d-f"><label class="q" for="ctArNombre">Nombre / razón social</label><input id="ctArNombre" value="${esc(co.nombre||'DEIROS')}" autocomplete="off"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctArNif">NIF / CIF</label><input id="ctArNif" value="${esc(co.nif||'')}" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="ctArTel">Teléfono</label><input id="ctArTel" value="${esc(co.telefono||'')}" inputmode="tel"/></div>
  </div>
  <div class="d-f"><label class="q" for="ctArDir">Domicilio</label><input id="ctArDir" value="${esc(co.direccion||'')}" autocomplete="off" data-adr="dom"/></div>
  <div class="d-f"><label class="q" for="ctArEmail">Email</label><input id="ctArEmail" value="${esc(co.email||'')}" inputmode="email"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctCiudad">Ciudad de firma</label><input id="ctCiudad" value="${esc(co.ciudad||'Madrid')}" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="ctFecha">Fecha</label><input id="ctFecha" value="${today}" autocomplete="off"/></div>
  </div>
  </div>

  <div class="al-h"><h3>Vehículo</h3>
    <button type="button" class="btn-sec tap44 ct-ed" id="ctFoldBtnV" onclick="_ctFold('V')">Editar</button>
  </div>
  <div id="ctSumV" class="ct-sum"></div>
  <div id="ctFldV" style="display:none">
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctVMake">Marca</label><input id="ctVMake" value="${esc(v.make||'')}" placeholder="Ej: Renault" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="ctVModel">Modelo</label><input id="ctVModel" value="${esc(v.make?(v.model||v.name):(v.model||v.name||''))}" placeholder="Ej: Clio" autocomplete="off"/></div>
  </div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctVPlate">Matrícula</label><input id="ctVPlate" class="m" value="${esc(v.plate)}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
    <div class="d-f"><label class="q" for="ctVFuel">Combustible</label><input id="ctVFuel" value="${esc(v.fuel||'')}" autocomplete="off"/></div>
  </div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctFuelLevel">Nivel entrega</label>
      <select id="ctFuelLevel">
        ${fuelLevels.map(f=>'<option'+(f===(co.fuelLevel||'Lleno (100%)')?' selected':'')+'>'+f+'</option>').join('')}
      </select>
    </div>
    <div class="d-f"><label class="q" for="ctVKm">Km entrega</label><input id="ctVKm" value="${esc(b.kmStart||v.km||'')}" inputmode="numeric"/></div>
  </div>
  </div>
  <div class="al-nav"><button class="btn-sec tap44" onclick="closeSheet()">Cancelar</button><button class="btn-pri tap44" onclick="_ctGo(2)">Siguiente ›</button></div>
  </div>

  <div data-ct="2" style="display:none">
  <div class="al-h al-h0"><h3>Arrendatario</h3></div>
  <div class="ct-cl">
    <div id="ctClCard" class="ct-clc">${_ctClCardHtml(cl)}</div>
    <button type="button" class="btn-sec tap44 ct-ed" onclick="_ctClPickToggle()">${ico('search')} ${cl?'Cambiar cliente':'Buscar cliente'}</button>
  </div>
  <div id="ctClPickBox" class="fg" style="display:none">${_clPickerHtml('ctClPick',cl?(cl.name||''):'',cl?(cl.id||''):'')}</div>
  <div id="ctClStatus" data-sd="${esc(b.startDate||'')}" data-ed="${esc(b.endDate||'')}" style="margin-bottom:10px"></div>
  <div oninput="_clStatusUpd('ctClPick')" onchange="_clStatusUpd('ctClPick')">
  <div class="d-f"><label class="q" for="ctClNombre">Nombre completo</label><input id="ctClNombre" value="${esc(b.clientName||cl?.name||'')}" autocomplete="off"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctClNif">NIF / DNI</label><input id="ctClNif" value="${esc(b.clientDni||cl?.dni||'')}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
    <div class="d-f"><label class="q" for="ctClTel">Teléfono</label><input id="ctClTel" value="${esc(b.clientPhone||cl?.phone||'')}" inputmode="tel"/></div>
  </div>
  <div class="d-f"><label class="q" for="ctClDir">Domicilio</label><input id="ctClDir" value="${esc(cl?.address||'')}" autocomplete="off" data-adr="dom"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctClNacionalidad">Nacionalidad</label><input id="ctClNacionalidad" value="${esc(cl?.nationality||'')}" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="ctClNac">Nacimiento</label><input id="ctClNac" value="${esc(safeDate(cl?.birthdate||''))}" type="date"/></div>
  </div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctClLic">Nº permiso</label><input id="ctClLic" value="${esc(cl?.license||'')}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
    <div class="d-f"><label class="q" for="ctClLicExp">Caducidad</label><input id="ctClLicExp" value="${esc(safeDate(cl?.licenseExp||''))}" type="date"/></div>
  </div>

  </div>
  <!-- Conductor adicional -->
  <div class="ct-xd">
    <label class="ct-ck">
      <input type="checkbox" id="ctHasExtra"${(b.hasExtraDriver||b.extraDriverName)?' checked':''} onchange="document.getElementById('ctExtraBlock').style.display=this.checked?'block':'none'"/>
      <span class="t">Conductor adicional<small>Con 26 años cumplidos, como el titular</small></span>
    </label>
    <div id="ctExtraBlock" style="display:${(b.hasExtraDriver||b.extraDriverName)?'block':'none'}" oninput="_clStatusUpd('ctEx2Pick')" onchange="_clStatusUpd('ctEx2Pick')">
      <div class="d-f"><span class="q">Buscar en clientes</span>${_clPickerHtml('ctEx2Pick',b.extraDriverName||'',b.extraDriverId||'')}</div>
      <div id="ctEx2Status" data-sd="${esc(b.startDate||'')}" data-ed="${esc(b.endDate||'')}" style="margin-bottom:8px"></div>
      <div class="d-f"><label class="q" for="ctEx2Nombre">Nombre</label><input id="ctEx2Nombre" value="${esc(b.extraDriverName||'')}" autocomplete="off"/></div>
      <div class="d-2">
        <div class="d-f"><label class="q" for="ctEx2Nif">NIF / DNI</label><input id="ctEx2Nif" value="${esc(b.extraDriverDni||'')}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
        <div class="d-f"><label class="q" for="ctEx2Birth">Nacimiento</label><input id="ctEx2Birth" value="${esc(safeDate(b.extraDriverBirth||''))}" type="date"/></div>
      </div>
      <div class="d-2">
        <div class="d-f"><label class="q" for="ctEx2Lic">Nº permiso</label><input id="ctEx2Lic" value="${esc(b.extraDriverLicense||'')}" autocomplete="off"/></div>
        <div class="d-f"><label class="q" for="ctEx2LicExp">Caducidad</label><input id="ctEx2LicExp" value="${esc(safeDate(b.extraDriverLicenseExp||''))}" type="date"/></div>
      </div>
    </div>
  </div>
  <div class="al-nav"><button class="btn-sec tap44" onclick="_ctGo(1)">‹ Atrás</button><button class="btn-pri tap44" onclick="_ctGo(3)">Siguiente ›</button></div>
  </div>

  <div data-ct="3" style="display:none">
  <div class="al-h al-h0"><span class="q ac">01</span><h3>Entrega y uso</h3></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctEntLugar">Lugar entrega</label><input id="ctEntLugar" value="${esc(b.deliveryPlace||co.ciudadEntrega||co.ciudad||'')}" autocomplete="off" data-adr="lug"/></div>
    <div class="d-f"><label class="q" for="ctDevLugar">Lugar devolución</label><input id="ctDevLugar" value="${esc(b.returnPlace||b.deliveryPlace||co.ciudadEntrega||co.ciudad||'')}" autocomplete="off" data-adr="lug"/></div>
  </div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctZona">Zona autorizada</label><input id="ctZona" value="${esc(co.zonaAut||'Territorio nacional')}" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="ctUso">Uso autorizado</label><input id="ctUso" value="${esc(co.uso||'Uso particular')}" autocomplete="off"/></div>
  </div>
  <div class="d-f"><span class="q">Edad mínima</span><input value="26 años cumplidos" readonly tabindex="-1"/></div>

  <div class="al-h"><span class="q ac">02</span><h3>Precio y fianza</h3></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctPrecioBase">Precio base</label><div class="d-pre"><span>€</span><input id="ctPrecioBase" value="${esc(b.amount||'')}" inputmode="decimal"/></div></div>
    <div class="d-f"><label class="q" for="ctFianza">Fianza</label><div class="d-pre"><span>€</span><input id="ctFianza" value="${esc(Number(b.fianza)>0?b.fianza:((b.platform||'sinapp')==='sinapp'?_fianzaDefault():'0'))}" inputmode="decimal"/></div></div>
  </div>
  <div class="d-f"><label class="q" for="ctPago">Forma de pago</label>
      <select id="ctPago">
        ${['Transferencia bancaria','Tarjeta de crédito/débito','Efectivo','Bizum'].map(x=>'<option'+(x===(co.formaPago||'')?' selected':'')+'>'+x+'</option>').join('')}
      </select>
  </div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctRecargoL">Recargo comb.</label><div class="d-pre ct-pu"><span>€</span><input id="ctRecargoL" value="${esc(co.recargoCombL||'2')}" inputmode="decimal"/><span class="ct-u">/litro</span></div></div>
    <div class="d-f"><label class="q" for="ctPenalLimp">Limpieza</label><div class="d-pre"><span>€</span><input id="ctPenalLimp" value="${esc(co.penalLimp||'60')}" inputmode="decimal"/></div></div>
  </div>

  <div class="al-h"><span class="q ac">03</span><h3>Kilómetros</h3></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="ctKmInc">Km base</label>
      <div class="al-suf"><input id="ctKmInc" value="${_kmBase}" inputmode="numeric" oninput="_ctKmUpdate()"/><span>km</span></div>
    </div>
    <div class="d-f"><label class="q" for="ctKmExtra">Km excedido</label><div class="d-pre ct-pu"><span>€</span><input id="ctKmExtra" value="${esc(_kmCtExcess(b,co))}" inputmode="decimal"/><span class="ct-u">/km</span></div></div>
  </div>
  <div class="d-kv ct-kt"><span>Km totales contratados</span><b id="ctKmTotalBadge">${_kmBase} km</b></div>

  <div class="al-h"><span class="q ac">04</span><h3>Extras</h3><span class="mono2">(${esc(_rentDaysTxt(_dCt))})</span></div>
  <span class="q al-q">Por día</span>
  <div class="al-exl">
    ${_exCatRows(EX_DIA_IDS,EX_TXT_CT).filter(r=>_exVisible(b.extras,r[0])).map(([id,icon,label,price,note])=>_exC(id,icon,label,price,note)).join('')}
  </div>
  <span class="q al-q">Fijo por alquiler</span>
  <div class="al-exl">
    ${_exCatRows(EX_FIJO1_IDS,EX_TXT_CT).filter(r=>_exVisible(b.extras,r[0])).map(([id,icon,label,price,note])=>_exC(id,icon,label,price,note)).join('')}${_exEntregaRow(dur,isFurgoneta)}${(b.extras||[]).some(x=>x&&x.id==='exEntregaAeropuerto')?_exC('exEntregaAeropuerto','plane','Entrega en aeropuerto/hotel/estación','59€','tarifa anterior · cobro único'):''}${_exCatRows(EX_FIJO2_IDS,EX_TXT_CT).map(([id,icon,label,price,note])=>_exC(id,icon,label,price,note)).join('')}
  </div>
  <span class="q al-q">Packs</span>
  <div class="al-exl">
    ${[
      ['exPackBebe','child-seat','Pack Bebé','34,99€','silla 0+/1, espejo retrovisor, parasol'],
      ['exPackVerano','sun','Pack Verano','44,99€','2 sillas playa, mesa, nevera, toallas, sombrilla, cubo+pala'],
      ['exPackInvierno','snow','Pack Invierno','24,99€','cadenas homologadas, rasqueta, alfombrillas impermeables'],
      ['exPackOcio','racket','Pack Ocio','4,99€/día','2 raquetas pádel/tenis + pelotas'],
      ['exPackCamping','tent','Pack Camping','49,99€','tienda 2p, 2 sacos, esterillas, linterna frontal'],
      ['exPackMascota','paw','Pack Mascota','19,99€','funda asiento trasero + arnés homologado'],
      ['exPackConfort','sparkle','Pack Confort','174,99€','depósito bonificado + conductor adicional + km ilimitados · mín. 5 días'],
    ].filter(r=>_exVisible(b.extras,r[0])).map(([id,icon,label,price,note])=>_exC(id,icon,label,price,note)).join('')}
  </div>
  <div class="al-q ct-kq"><span class="q">Paquetes de km extra</span><span class="mono2">base: <b id="ctKmBaseRef">${_kmBase}</b> km</span></div><span class="d-hint ct-ph">Elige un paquete o ninguno</span>
  ${_kmPackHtml()}
  <div class="al-ext"><span>Total extras</span><b id="exTotalAmt">0,00 €</b></div>

  <div class="al-h"><span class="q ac">05</span><h3>En el contrato</h3></div>
  <span class="q al-q ct-ok">Incluido sin coste adicional</span>
  <div class="al-l ct-inc">
    ${[(ico('key')+' Segundo juego de llaves custodiado durante todo el alquiler'),(ico('alert')+' Asistencia personal en carretera ante cualquier incidencia')].map(s=>'<div class="al-li">'+s+'</div>').join('')}
  </div>
  <span class="q al-q ct-pn">Penalizaciones</span><span class="d-hint ct-ph">Figuran siempre en el contrato</span>
  <div class="al-l ct-pen">
    ${[['broom','Devolución sucia','49€'],['odometer','Exceso de km (sobre base contratada)',String(_kmCtExcess(b,co)).replace('.',',')+'€/km'],['clock','Retraso (30 min de cortesía)','precio/día ÷ 4 por hora']].map(([i,l,p])=>'<div class="al-li"><span>'+ico(i)+' '+l+'</span><b>'+p+'</b></div>').join('')}
  </div>
  <div class="d-f al-mt"><label class="q" for="ctObs">Observaciones</label>
    <textarea id="ctObs" class="ct-ta" rows="2">${esc(b.notes||'')}</textarea>
  </div>
  <div class="al-nav"><button class="btn-sec tap44" onclick="_ctGo(2)">‹ Atrás</button><button class="btn-pri tap44" onclick="_ctGo(4)">Siguiente ›</button></div>
  </div>

  <div data-ct="4" style="display:none">
  <div id="ctSummary" class="al-sum"></div>
  <label class="ct-ck ct-sd">
    <input type="checkbox" id="ctSaveDefaults" checked/>
    <span class="t">Guardar datos de empresa para futuros contratos</span>
  </label>
  <div class="al-dz ct-cn"><button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>
  <div class="al-nav ct-nav3"><button class="btn-sec tap44" onclick="_ctGo(3)">‹ Atrás</button><button class="btn-sec tap44" onclick="_pdfSend('ct','${escJs(vId)}','${escJs(bookingId)}')">${ico('send')} Enviar</button><button class="btn-pri tap44" onclick="generateContractPDF('${escJs(vId)}','${escJs(bookingId)}')">${ico('doc')} Generar PDF</button></div>
  </div>`);
  _ctSumUpd('Ar');_ctSumUpd('V');_clStatusUpd('ctClPick');
  _kmUIInit(b,false);_kmPackRender(); // PR 21
  // Pre-check extras from the booking (b.extras array)
  if(b.extras&&b.extras.length){
    const _kmIds=['exBolsa200','exBolsa500','exBolsa1000','exKmIlimitados'];
    b.extras.forEach(function(ex){
      if(!ex||!ex.id)return;
      const cb=document.getElementById('ex_'+ex.id);
      if(cb&&!cb.checked){
        if(ex.id==='exKmPrepago'){const _n=document.getElementById('exKmPrepagoN');if(_n)_n.value=String(_kmPrepagoOf(b)||'');}
        if(ex.id==='exEntregaDomicilio')_exEntregaFill(ex);
        if(_kmIds.includes(ex.id))_kmToggleStyled(ex.id,dur);
        else _toggleExtra(ex.id,dur,isFurgoneta);
      }
    });
  }
  // Update km total badge after pre-checking extras
  _ctKmUpdate();
}

// ── Contrato en 4 pasos: solo muestra/oculta contenedores; no guarda nada ─────
function _ctVal(id){return (document.getElementById(id)?.value||'').trim();}
function _ctSumUpd(k){
  const el=document.getElementById('ctSum'+k);if(!el)return;
  // Resumen plegado en ficha técnica (rótulo mono | valor); mismos campos que antes
  const row=(a,b)=>b?'<div'+(String(b).length>18?' class="w2"':'')+'>'+a+'<b>'+esc(b)+'</b></div>':'';
  if(k==='Ar'){
    el.innerHTML='<div class="spec ct-sp">'+row('Nombre',_ctVal('ctArNombre'))+row('NIF',_ctVal('ctArNif'))+row('Domicilio',_ctVal('ctArDir'))+row('Teléfono',_ctVal('ctArTel'))+row('Email',_ctVal('ctArEmail'))+row('Firma en',_ctVal('ctCiudad')+(_ctVal('ctFecha')?' · '+_ctVal('ctFecha'):''))+'</div>';
  }else{
    el.innerHTML='<div class="spec ct-sp">'+row('Vehículo',(_ctVal('ctVMake')+' '+_ctVal('ctVModel')).trim())+row('Matrícula',_ctVal('ctVPlate'))+row('Combustible',_ctVal('ctVFuel'))+row('Nivel entrega',_ctVal('ctFuelLevel'))+row('Km entrega',_ctVal('ctVKm'))+'</div>';
  }
}
function _ctFold(k){
  const fld=document.getElementById('ctFld'+k),btn=document.getElementById('ctFoldBtn'+k),sum=document.getElementById('ctSum'+k);
  if(!fld)return;
  const open=fld.style.display==='none';
  fld.style.display=open?'':'none';
  if(sum)sum.style.display=open?'none':'';
  if(btn)btn.textContent=open?'Confirmar':'Editar';
  if(!open)_ctSumUpd(k);
}
// Bloqueos del paso 2 y del PDF: datos que faltan (titular y conductor adicional). La edad (menor de 26) no bloquea: la pregunta _ctAgeAsk (#193)
function _ctAgeCheck(sd){const v=id=>(document.getElementById(id)?.value||'').trim();const nac=v('ctClNac');if(!nac)return 'Falta la fecha de nacimiento del cliente: es obligatoria para comprobar la edad mínima (26 años).';if(document.getElementById('ctHasExtra')?.checked){const n1=v('ctEx2Nombre'),f1=v('ctEx2Nif');if(!n1&&!f1)return 'Conductor adicional: faltan el nombre y el NIF/DNI.';if(!n1)return 'Conductor adicional: falta el nombre.';if(!f1)return _clIsAnonName(n1)?'Conductor adicional: falta el NIF/DNI (el conductor adicional fue borrado).':'Conductor adicional: falta el NIF/DNI.';const n2=v('ctEx2Birth');if(!n2)return 'Conductor adicional: falta la fecha de nacimiento (obligatoria para comprobar la edad mínima).';}return '';}
async function _ctAgeAsk(sd){const v=id=>(document.getElementById(id)?.value||'').trim();if(!await _clAgeAsk(v('ctClNac'),sd,'El cliente'))return false;return !document.getElementById('ctHasExtra')?.checked||await _clAgeAsk(v('ctEx2Birth'),sd,'El conductor adicional');}
async function _ctValidate(cur){
  if(cur===2){const _am=_ctAgeCheck(document.getElementById('ctClStatus')?.dataset?.sd||'');if(_am){uiAlert(_am);return false;}}
  const need=cur===1?[['ctArNombre','ctFldAr','Ar'],['ctArNif','ctFldAr','Ar'],['ctArDir','ctFldAr','Ar']]
    :cur===2?[['ctClNombre'],['ctClNif']]:[];
  if(!need.length)return true;
  need.forEach(x=>_rwMark(x[0],false));
  const miss=need.filter(x=>!_ctVal(x[0]));
  if(!miss.length)return cur!==2||await _ctAgeAsk(document.getElementById('ctClStatus')?.dataset?.sd||''); // #193: datos completos → aviso de edad (menor de 26)
  miss.forEach(x=>_rwMark(x[0],true));
  // si el grupo está plegado, lo desplegamos para que se vean los campos marcados
  miss.forEach(x=>{if(x[1]){const f=document.getElementById(x[1]);if(f&&f.style.display==='none')_ctFold(x[2]);}});
  const first=document.getElementById(miss[0][0]);if(first)first.focus();
  uiAlert(cur===1?'Completa nombre, NIF y domicilio del arrendador':'Completa nombre y NIF del cliente');
  return false;
}
async function _ctGo(n){
  const _cur=(()=>{const d=[...document.querySelectorAll('#SC [data-ct]')].find(x=>x.style.display!=='none');return d?+d.getAttribute('data-ct'):1;})();
  if(n>_cur&&!await _ctValidate(_cur))return;
  ['Ar','V'].forEach(k=>{const f=document.getElementById('ctFld'+k);if(f&&f.style.display!=='none')_ctFold(k);});
  document.querySelectorAll('#SC [data-ct]').forEach(d=>{d.style.display=d.getAttribute('data-ct')===String(n)?'':'none';});
  [1,2,3,4].forEach(i=>{const e=document.getElementById('ctS'+i);if(e){e.classList.toggle('active',i===n);e.classList.toggle('done',i<n);}});
  const sub=document.getElementById('ctSub');
  if(sub)sub.textContent=['','Paso 1: empresa y vehículo','Paso 2: cliente','Paso 3: condiciones, km, fianza y extras','Paso 4: revisa y genera el PDF'][n];
  if(n===4){
    const row=(a,b)=>b?'<div class="d-kv"><span>'+a+'</span><b>'+esc(b)+'</b></div>':'';
    const ex=document.getElementById('exTotalAmt')?.textContent||'0,00 €';
    const extra=document.getElementById('ctHasExtra')?.checked?_ctVal('ctEx2Nombre'):'';
    const sd=document.getElementById('ctSummary');
    if(sd)sd.innerHTML=row('Arrendador',_ctVal('ctArNombre'))
      +row('Vehículo',(_ctVal('ctVMake')+' '+_ctVal('ctVModel')+' · '+_ctVal('ctVPlate')).trim())
      +row('Cliente',_ctVal('ctClNombre')+(_ctVal('ctClNif')?' ('+_ctVal('ctClNif')+')':''))
      +(extra?row('Conductor adicional',extra):'')
      +row('Precio base',_ctVal('ctPrecioBase')?_ctVal('ctPrecioBase')+' €':'')
      +row('Km incluidos',(document.getElementById('ctKmTotalBadge')?.textContent||'').trim())
      +row('Fianza',_ctVal('ctFianza')?_ctVal('ctFianza')+' €':'')
      +row('Pago',_ctVal('ctPago'))
      +'<div class="al-ext ct-te"><span>Total extras</span><b>'+esc(ex)+'</b></div>';
  }
  const sc=document.getElementById('SC');if(sc)sc.scrollTop=0;
}

// → js/pdf_excel.js: nombres de los PDF y guardado del PDF (PR 3 de la división; solo movido)

// ── Enviar al cliente (#96) ─────────────────────────────────────────────────
// Llamar y WhatsApp en un toque donde se ve el teléfono de un cliente, con mensajes ya escritos (solo datos que ya existen).
// Número: sin espacios ni signos; +34/0034 o 9 cifras españolas (6, 7, 8, 9) → 34XXXXXXXXX. Menos de 8 cifras: sin botones.
function _waNum(p){
  const s=String(p==null?'':p).split(/[\/,;]/)[0].trim();let d=s.replace(/\D/g,'');
  if(!s.startsWith('+')&&d.startsWith('00'))d=d.slice(2);
  else if(!s.startsWith('+')&&d.length===9&&/^[6789]/.test(d))d='34'+d;
  return d.length>=8&&d.length<=15?d:'';
}
function _waPhB(b){return b.clientPhone||((_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id)||{}).phone)||'';}
function _waPhQ(q){const c=(q.clientId&&CL.find(x=>x.id===q.clientId))||(q.clientName?_clFind({name:q.clientName},null):null);return (c&&c.phone)||'';}
// Botones: dos píldoras secundarias (fichas) o dos redondos de 44 px (fila de «Hoy»). Sin teléfono válido, nada.
function _waBtns(ph,k,id,sm){
  const n=_waNum(ph);if(!n)return '';
  const go=`_waPick('${escJs(k)}','${escJs(id)}')`;
  if(sm)return `<div class="wa-ic"><a class="d-ib" href="tel:+${n}" aria-label="Llamar" onclick="event.stopPropagation()">${ico('call')}</a><button type="button" class="d-ib" aria-label="WhatsApp" onclick="event.stopPropagation();${go}">${ico('chat')}</button></div>`;
  return `<div class="wa-two"><a class="btn-sec" href="tel:+${n}">${ico('call')} Llamar</a><button type="button" class="btn-sec" onclick="${go}">${ico('chat')} WhatsApp</button></div>`;
}
// Textos (tono Deiros: cercano, profesional y breve; firma fija). «Lugar de entrega:» y «Dónde:» llevan el lugar del alquiler
// (b.deliveryPlace / b.returnPlace, que por defecto es el de entrega); si está vacío, la línea queda vacía y Rafael la completa en la hoja
const _WA_FIRMA='Deiros · deiros.net';
function _waLug(s){return String(s==null?'':s).replace(/\s+/g,' ').trim();}
function _waDia(s){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||''));return m?new Date(+m[1],+m[2]-1,+m[3]).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}):'';}
function _waCu(d,t){const x=_waDia(d);return x?x+(t?' a las '+t:''):'';}
function _waHola(n){const f=String(n||'').trim().split(/\s+/)[0];return 'Hola'+(f?' '+f:'')+',';}
function _waJ(a){return a.filter(x=>x!==null&&x!==false).join('\n');}
function _waTxCf(b,v){
  const fz=Number(b.fianza)||0,i=_waCu(b.startDate,b.startTime),f=_waCu(b.endDate,b.endTime);
  return _waJ([_waHola(b.clientName)+' tu reserva con Deiros está confirmada.','',
    'Coche: '+v.name+(v.plate?' ('+v.plate+')':''),i&&'Recogida: '+i,f&&'Devolución: '+f,'Lugar de entrega: '+_waLug(b.deliveryPlace),
    'Total: '+fmtF(_bookingClientTotal(b))+' (IVA incluido)',fz>0&&'Fianza: '+fmtF(fz)+', se devuelve al terminar si todo está correcto.',
    '','Trae tu DNI y el carnet de conducir. Cualquier duda, escríbeme por aquí.','',_WA_FIRMA]);
}
function _waTxRd(b,v){
  const f=_waCu(b.endDate,b.endTime);
  return _waJ([_waHola(b.clientName)+' te recuerdo la devolución del '+v.name+(v.plate?' ('+v.plate+')':'')+':','',
    f&&'Cuándo: '+f,'Dónde: '+_waLug(b.returnPlace||b.deliveryPlace),'',
    'Devuélvelo con el mismo nivel de combustible con el que lo recogiste. Si necesitas más días, avísame y lo vemos.','',_WA_FIRMA]);
}
function _waTxFz(b,v){ // solo con fianza, coche devuelto (o fianza ya marcada devuelta) y sin retenerla entera
  const fz=Number(b.fianza)||0;if(fz<=0)return null;const st=_fianzaStatus(b);if(st==='retained'||!(b.returned||st==='returned'||st==='partial'))return null;
  const r=st==='partial'?Math.min(fz,Number(b.fianzaRetainedAmount)||0):0,why=String(b.fianzaRetainedReason||'').trim();
  return _waJ([r>0?_waHola(b.clientName)+' ya te hemos devuelto '+fmtF(fz-r)+' de la fianza del '+v.name+' ('+fmtF(fz)+'). Hemos retenido '+fmtF(r)+(why?' por: '+why+'.':'.')
      :_waHola(b.clientName)+' ya te hemos devuelto la fianza del '+v.name+': '+fmtF(fz)+'.','',
    'Gracias por alquilar con Deiros. Aquí nos tienes para la próxima.','',_WA_FIRMA]);
}
// #139 «Gracias + reseña» (alquiler Sin app devuelto): nombre, coche y enlace de reseñas de Ajustes; sin enlace, sin esa línea (la hoja avisa)
function _waTxGr(b,v){
  const u=_rvUrl();
  return _waJ([_waHola(b.clientName)+' gracias por alquilar con Deiros. Esperamos que el '+v.name+' te haya ido genial.','',
    'Si te ha gustado el servicio, ¿nos dejas una reseña en Google? Son 30 segundos y nos ayuda mucho'+(u?':':'.'),u||null,'',
    'Aquí nos tienes para la próxima.','',_WA_FIRMA]);
}
function _waTxQt(q,v){
  const i=_waCu(q.startDate,q.startTime),f=_waCu(q.endDate,q.endTime),d=_rentDaysTxt(_rentDays(q.startDate,q.startTime,q.endDate,q.endTime)),fz=Number(q.fianza)||0;
  return _waJ([_waHola(q.clientName)+' aquí tienes tu presupuesto de Deiros'+(q.num?' ('+q.num+')':'')+':','',
    v&&'Coche: '+v.name,i&&'Recogida: '+i,f&&'Devolución: '+f+(d?' ('+d+')':''),
    'Total: '+fmtF(Number(q.totalAmount)||0)+' (IVA incluido)',fz>0&&'Fianza: '+fmtF(fz)+', reembolsable.',
    '','Si te encaja, contéstame por aquí y te lo reservo.','',_WA_FIRMA]);
}
// Alquiler de referencia de un cliente: el que está en curso, si no el próximo, si no el último (sin cancelados)
function _waClBk(cl){
  const ids=new Set(cl.bookingIds||[]),h=todayStr(),A=[];
  V.forEach(v=>(v.bookings||[]).forEach(b=>{if(ids.has(b.id)&&!b.cancelled&&!b.cancellation)A.push({b,v});}));
  return A.find(x=>x.b.startDate<=h&&x.b.endDate>=h&&!x.b.returned)
    ||A.filter(x=>x.b.startDate>h).sort((x,y)=>x.b.startDate.localeCompare(y.b.startDate))[0]
    ||A.sort((x,y)=>y.b.startDate.localeCompare(x.b.startDate))[0]||null;
}
// Hoja pequeña encima de la que esté abierta (la ficha del alquiler sigue debajo): mensajes, texto editable y «Abrir WhatsApp»
var _waEl=null,_waT=[],_waN='';
function _waClose(){if(!_waEl)return;_waEl.forEach(e=>e.remove());_waEl=null;}
function _waPick(k,id){
  let ph='',name='',sub='',b=null,v=null,def='bl';_waT=[];
  if(k==='q'){
    const q=QT.find(x=>x.id===id);if(!q)return;v=V.find(x=>x.id===q.vehicleId)||null;
    ph=_waPhQ(q);name=q.clientName||'';sub=(v?v.name+' · ':'')+(q.num||'');_waT.push(['qt','Presupuesto',_waTxQt(q,v)]);def='qt';
  }else if(k==='o'){const o=OW.find(x=>x.id===id);if(!o)return;ph=o.phone||''; // propietario: chat directo, sin plantillas
  }else{
    if(k==='c'){const cl=CL.find(x=>x.id===id);if(!cl)return;ph=cl.phone;name=cl.name||'';const r=_waClBk(cl);if(r){b=r.b;v=r.v;}}
    else{V.forEach(x=>(x.bookings||[]).forEach(y=>{if(y.id===id){b=y;v=x;}}));if(!b)return;ph=_waPhB(b);name=b.clientName||'';}
    if(b){
      const fz=_waTxFz(b,v);sub=v.name+' · '+fmtDMY(b.startDate)+' → '+fmtDMY(b.endDate);
      _waT.push(['cf','Confirmación',_waTxCf(b,v)],['rd','Recordatorio',_waTxRd(b,v)]);if(fz!==null)_waT.push(['fz','Fianza devuelta',fz]);
      const gr=b.returned&&!b.cancelled&&!b.cancellation&&_platK(b.platform)==='sinapp';if(gr)_waT.push(['gr','Gracias + reseña',_waTxGr(b,v)]); // #139 solo Sin app (también 'direct'); no en Amovens ni Getaround
      def=(b.returned&&fz!==null)?'fz':gr?'gr':(b.delivered&&!b.returned)?'rd':'cf';
    }
  }
  const n=_waNum(ph);if(!n)return;_waN=n;_waT.push(['bl','En blanco','']);
  if(_waT.length===1){window.open('https://wa.me/'+n,'_blank','noopener');return;} // propietario, o cliente sin alquileres: directo, sin hoja
  _waClose();
  const o=document.createElement('div');o.className='ov open wa-ov';o.onclick=_waClose;
  const s=document.createElement('div');s.className='sheet wa-sh';s.setAttribute('role','dialog');s.setAttribute('aria-label','Mensaje de WhatsApp');
  s.innerHTML=`<div class="sh"></div>
    <div class="d-ch"><span class="q ac">WhatsApp</span><button type="button" class="d-ib" onclick="_waClose()" aria-label="Cerrar">${ico('close')}</button></div>
    <div><div class="d-ct al-ct">${esc(name||'Cliente')}</div><div class="d-meta al-mt6">${esc(ph)}${sub?' · '+esc(sub):''}</div></div>
    <div class="d-pills wa-p" role="group" aria-label="Mensaje">${_waT.map((t,i)=>`<button type="button" aria-pressed="false" onclick="_waSel(${i})">${t[1]}</button>`).join('')}</div>
    <button type="button" id="waNt" class="wa-nt" style="display:none" onclick="_waClose();openReviewSettings()">${ico('alert')}<span>Añade tu enlace de reseñas en Ajustes</span>${ico('chevron')}</button>
    <textarea id="waTx" class="wa-tx" rows="11" oninput="_waSync()" aria-label="Texto del mensaje"></textarea>
    <a id="waGo" class="btn-pri" target="_blank" rel="noopener" onclick="setTimeout(_waClose,400)">${ico('chat')} Abrir WhatsApp</a>`;
  document.body.append(o,s);_waEl=[o,s];
  _waSel(Math.max(0,_waT.findIndex(t=>t[0]===def)));
  requestAnimationFrame(()=>s.classList.add('open'));
}
function _waSel(i){
  const t=_waT[i];if(!t)return;const x=document.getElementById('waTx');
  if(x){x.value=t[2];const m=/^(Lugar de entrega|Dónde): $/m.exec(t[2]);if(m){const c=m.index+m[0].length;x.focus({preventScroll:true});x.setSelectionRange(c,c);}} // cursor donde se escribe el lugar
  document.querySelectorAll('.wa-p button').forEach((e,j)=>e.setAttribute('aria-pressed',String(j===i)));_waSync();
  const nt=document.getElementById('waNt');if(nt)nt.style.display=(t[0]==='gr'&&!_rvUrl())?'':'none'; // #139
  const P=document.querySelector('.wa-p'),pb=P&&P.children[i];if(pb){const r=pb.getBoundingClientRect(),q=P.getBoundingClientRect();if(r.right>q.right)P.scrollLeft+=r.right-q.right+8;else if(r.left<q.left)P.scrollLeft-=q.left-r.left+8;}
}
function _waSync(){
  const x=document.getElementById('waTx'),a=document.getElementById('waGo');if(!a)return;const t=x?x.value:'';
  a.href='https://wa.me/'+_waN+(t.trim()?'?text='+encodeURIComponent(t):'');
}
// Atrás del móvil con la hoja de WhatsApp abierta: cierra solo esa hoja (la de debajo sigue)
window.addEventListener('popstate',function(e){if(_waEl){e.stopImmediatePropagation();_waClose();history.pushState(null,'');}},true);

// → js/pdf_excel.js: «Enviar» PDF, recibo, estado de cuenta, anexo de ampliación y contrato de alquiler (PR 3 de la división; solo movido)

// → js/datos_clientes.js: comisión con decimales (PR 5 de la división; solo movido)
function _mgFillComm(){const el=document.getElementById('mgComision');if(!el)return;const id=document.getElementById('mgVehId')?.value||document.getElementById('mgVehSel')?.value;el.value=_fmtPct(_mgPct((V.find(v=>v.id===id)||{}).commission));}
function openMgmtContractForm(ownerId,vId){
  const owner=OW.find(o=>o.id===ownerId);if(!owner)return;
  const veh=vId?V.find(v=>v.id===vId):null;
  const ownerVehicles=V.filter(v=>!v.archived&&v.ownerId===ownerId);
  const co=getCompanyData();
  const today=new Date().toLocaleDateString('es-ES');
  const startDate=todayStr();
  const _finContrato=new Date();_finContrato.setFullYear(_finContrato.getFullYear()+1);
  const endDate=ymd(_finContrato);

  openSheet(`<div class="stitle">Contrato de gestión</div>
  <div class="ssub">Propietario: <strong>${esc(owner.name)}</strong>${owner.iban?' · IBAN registrado '+ico('check'):' · '+ico('alert')+' Sin IBAN'}</div>

  <div class="al-h al-h0"><span class="q ac">01</span><h3>El gestor</h3></div>
  <div class="d-f"><label class="q" for="mgGestorNombre">Nombre / empresa</label><input id="mgGestorNombre" value="${esc(co.nombre||'DEIROS')}" autocomplete="off"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="mgGestorNif">NIF / CIF</label><input id="mgGestorNif" value="${esc(co.nif||'')}" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="mgGestorTel">Teléfono</label><input id="mgGestorTel" value="${esc(co.telefono||'')}" inputmode="tel"/></div>
  </div>
  <div class="d-f"><label class="q" for="mgGestorDir">Domicilio</label><input id="mgGestorDir" value="${esc(co.direccion||'')}" autocomplete="off" data-adr="dom"/></div>
  <div class="d-f"><label class="q" for="mgGestorEmail">Email</label><input id="mgGestorEmail" value="${esc(co.email||'')}" inputmode="email"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="mgCiudad">Ciudad de firma</label><input id="mgCiudad" value="${esc(co.ciudad||'Madrid')}" autocomplete="off"/></div>
    <div class="d-f"><label class="q" for="mgFecha">Fecha</label><input id="mgFecha" value="${today}" autocomplete="off"/></div>
  </div>

  <div class="al-h"><span class="q ac">02</span><h3>El propietario</h3>${_sxEye(owner.dni||owner.phone||owner.iban)}</div>
  <div class="spec ct-sp ct-ow">
    <div class="w2">Nombre<b>${esc(owner.name)}</b></div>
    <div>DNI<b>${owner.dni?_sx('dni',owner.dni):'Sin DNI'}</b></div>
    <div>Teléfono<b>${owner.phone?_sx('tel',owner.phone):'—'}</b></div>
    ${owner.iban?`<div class="w2">IBAN<b>${_sx('iban',owner.iban)}</b></div>`:('<div class="w2 ct-er">'+ico('alert')+' IBAN no registrado</div>')}
  </div>
  <div class="d-f"><label class="q" for="mgOwnerDir">Domicilio del propietario</label><input id="mgOwnerDir" value="${esc(owner.address||'')}" autocomplete="off" data-adr="dom"/></div>

  <div class="al-h"><span class="q ac">03</span><h3>Vehículo</h3></div>
  ${veh?`<div class="spec ct-sp ct-ow">
    <div class="w2">Vehículo<b>${esc((veh.make?veh.make+' ':'')+veh.name)} · ${esc(veh.plate)}</b></div>
    ${veh.chassis?`<div class="w2">Bastidor<b>${esc(veh.chassis)}</b></div>`:('<div class="w2 ct-wn">'+ico('alert')+' Sin nº de bastidor</div>')}
  </div><input type="hidden" id="mgVehId" value="${esc(veh.id)}"/>`
  :ownerVehicles.length?`<div class="d-f"><label class="q" for="mgVehSel">Seleccionar vehículo</label>
    <select id="mgVehSel" onchange="_mgFillComm()">
      ${ownerVehicles.map(v=>'<option value="'+esc(v.id)+'">'+(v.make?v.make+' ':'')+esc(v.name)+' · '+esc(v.plate)+'</option>').join('')}
    </select></div>`
  :'<p class="d-hint err">Sin vehículos asignados a este propietario.</p>'}

  <div class="al-h"><span class="q ac">04</span><h3>Condiciones</h3></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="mgComision">Comisión</label><div class="d-pre ct-pu"><input id="mgComision" class="ct-pc" value="${_fmtPct(_mgPct(veh?veh.commission:(ownerVehicles[0]&&ownerVehicles[0].commission)))}" inputmode="decimal"/><span class="ct-u">%</span></div></div>
    <div class="d-f"><label class="q" for="mgPreaviso">Preaviso</label><div class="d-pre ct-pu"><input id="mgPreaviso" class="ct-pc" value="30" inputmode="numeric"/><span class="ct-u">días</span></div></div>
  </div>
  <div class="d-f"><label class="q" for="mgPlazo">Plazo de pago al propietario</label><input id="mgPlazo" value="10 primeros días del mes siguiente" autocomplete="off"/></div>
  <div class="d-2">
    <div class="d-f"><label class="q" for="mgInicioDate">Inicio</label><input id="mgInicioDate" type="date" value="${esc(safeDate(startDate))}"/></div>
    <div class="d-f"><label class="q" for="mgFinDate">Fin</label><input id="mgFinDate" type="date" value="${esc(safeDate(endDate))}"/></div>
  </div>
  <span class="d-hint ct-fh">Renovable</span>
  <div class="d-f"><label class="q" for="mgJurisdiccion">Ciudad jurisdicción</label><input id="mgJurisdiccion" value="${esc(co.ciudad||'Madrid')}" autocomplete="off"/></div>
  <div class="d-f"><label class="q" for="mgObs">Observaciones</label>
    <textarea id="mgObs" class="ct-ta" rows="2"></textarea>
  </div>

  <label class="ct-ck ct-sd">
    <input type="checkbox" id="mgSaveDefaults" checked/>
    <span class="t">Guardar datos del gestor para futuros contratos</span>
  </label>

  <div class="d-acts al-mt">
  <button class="btn-pri" onclick="generateMgmtContractPDF('${escJs(ownerId)}','${vId||''}')">${ico('clipboard')} Generar contrato PDF</button>
  <div class="al-dz ct-cn"><button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>
  </div>`);
}

// → js/pdf_excel.js: contrato de gestión (PR 3 de la división; solo movido)


// → js/datos_clientes.js: guardado en la nube, archivado, estado y utilidades (PR 5 de la división; solo movido)
// ═══════════════════════════════════════════════════════════ NAVIGATION
// _navSilent: navigate without touching history (used inside popstate handler)
function _navSilent(view){
  CV=view;AV=null;_enterAnim=true;
  document.querySelectorAll('.ni').forEach(n=>n.classList.remove('active'));
  document.querySelectorAll('[id^="nd-"]').forEach(d=>d.style.width='0');
  const ni=document.getElementById('ni-'+view);
  if(ni){ni.classList.add('active');const dot=document.getElementById('nd-'+view);if(dot)dot.style.width='4px';}
  document.getElementById('BN').style.display='flex';
  document.getElementById('FAB').style.display=(view==='vehicles'||view==='biz'||view==='owners'||view==='clients'||view==='quotes'||view==='rentals')?'flex':'none';
  render();
}
window.addEventListener('popstate',async function(){
  if(_hamburgerOpen){closeHamburger();history.pushState(null,'');return;}
  const sh=document.getElementById('SH');
  // 1. Sheet open → close it and re-push so next back stays in app
  if(sh&&sh.classList.contains('open')){
    await _shTryClose(); // pregunta si hay cambios sin guardar
    history.pushState(null,'');
    return;
  }
  // 2. Inside vehicle detail → back to section list
  if(AV){
    AV=null;
    document.getElementById('BN').style.display='flex';
    document.getElementById('FAB').style.display=(CV==='vehicles'||CV==='biz'||CV==='owners'||CV==='clients')?'flex':'none';
    render();
    history.pushState(null,'');
    return;
  }
  // 3. Sub-page (ownerProfile) → back to owners
  if(CV==='ownerProfile'){_navSilent('owners');history.pushState(null,'');return;}
  // 4. Any section → back to dashboard
  if(CV!=='dashboard'){_navSilent('dashboard');history.pushState(null,'');return;}
  // 5. Already at dashboard → push twice to create thick buffer against swipe-exit
  history.pushState(null,'');
  history.pushState(null,'');
});
function _isDesk(){return typeof window!=='undefined'&&!!(window.matchMedia?window.matchMedia('(min-width:768px)').matches:window.innerWidth>=768);}
function _syncDeskLayout(opts){
  const mainPage=document.getElementById('mainPage');
  const deskMain=document.getElementById('deskMain');
  const app=document.getElementById('app');
  if(!mainPage||!deskMain||!app)return;
  if(_isDesk()){
    if(mainPage.parentElement!==deskMain)deskMain.appendChild(mainPage);
    try{if(typeof closeHamburger==='function')closeHamburger();}catch(e){}
  }else if(mainPage.parentElement===deskMain){
    const bn=document.getElementById('BN');
    if(bn)app.insertBefore(mainPage,bn);else app.appendChild(mainPage);
  }
  if(opts&&opts.render===false)return;
  if(_loadedOK&&typeof CV==='string'&&CV&&typeof render==='function'){
    try{render();}catch(e){}
  }
}
(function(){
  const mq=window.matchMedia&&window.matchMedia('(min-width:768px)');
  if(!mq)return;
  const go=function(){_syncDeskLayout();};
  if(mq.addEventListener)mq.addEventListener('change',go);
  else if(mq.addListener)mq.addListener(go);
})();
function nav(view){
  CV=view;AV=null;_enterAnim=true;
  if(view==='contracts')_contractsTab='presupuestos';
  history.pushState(null,'');
  document.querySelectorAll('.ni').forEach(n=>n.classList.remove('active'));
  document.querySelectorAll('[id^="nd-"]').forEach(d=>d.style.width='0');
  const ni=document.getElementById('ni-'+view);
  if(ni){ni.classList.add('active');const dot=document.getElementById('nd-'+view);if(dot)dot.style.width='4px';}
  document.getElementById('BN').style.display='flex';
  document.getElementById('FAB').style.display=(view==='vehicles'||view==='biz'||view==='owners'||view==='clients'||view==='quotes'||view==='rentals')?'flex':'none';
  render();
}
function openV(id){AV=id;AT='calendar';calY=new Date().getFullYear();calM=new Date().getMonth();history.pushState(null,'');document.getElementById('BN').style.display='none';document.getElementById('FAB').style.display='none';render();}
function goBack(){AV=null;_fabLabel('Nuevo');document.getElementById('BN').style.display='flex';document.getElementById('FAB').style.display=(CV==='vehicles'||CV==='biz'||CV==='owners'||CV==='clients'||CV==='rentals')?'flex':'none';render();}
function fabClick(){if(CV==='vehicles')openAddV();else if(CV==='biz')openAddBiz();else if(CV==='owners')openAddOwner();else if(CV==='clients')openAddClient();else if(CV==='quotes')openNewQuote();else if(CV==='rentals')openNewRentalPicker();}
// Botón dorado de la píldora inferior (móvil): en las pantallas donde había FAB hace lo mismo que él (fabClick); en el resto, «Nuevo alquiler»
const _NI_NEW={vehicles:'vehículo',biz:'movimiento',owners:'propietario',clients:'cliente',quotes:'presupuesto',rentals:'alquiler'};
function niNewClick(){if(_NI_NEW.hasOwnProperty(CV))fabClick();else openNewRentalPicker();}
function _niNewSync(){const b=document.getElementById('NINEW');if(!b)return;const w=_NI_NEW.hasOwnProperty(CV)?_NI_NEW[CV]:'alquiler';if(b.dataset.w===w)return;b.dataset.w=w;b.querySelector('span').innerHTML='Nuevo<br>'+w;b.setAttribute('aria-label','Nuevo '+w);b.classList.toggle('lg',w.length>8);}

// ═══════════════════════════════════════════════════════════ RENDER
function render(){
  const el=document.getElementById('PC');
  if(AV)renderDetail(el);
  else if(CV==='dashboard')renderDash(el);
  else if(CV==='rentals')renderRentals(el);
  else if(CV==='vehicles')renderList(el);
  else if(CV==='contracts')renderContracts(el);
  else if(CV==='agenda'){agY=new Date().getFullYear();agM=new Date().getMonth();agMobStart='';renderAgenda(el);}
  else if(CV==='owners')renderOwners(el);
  else if(CV==='biz')renderBiz(el);
  else if(CV==='archive')renderArchive(el);
  else if(CV==='ownerProfile')renderOwnerProfile(el);
  else if(CV==='clients')renderClients(el);
  else if(CV==='recurring')renderRecurring(el);
  else if(CV==='analytics')renderAnalytics(el);
  else if(CV==='quotes')renderQuotes(el);
  else if(CV==='multas')renderMultas(el); // PR 9
  if(_enterAnim){_enterAnim=false;const _r=el.firstElementChild;if(_r)_r.classList.add('enter');}
  const TITLES={dashboard:['Resumen','FLEET MANAGER'],rentals:['Alquileres','EN CURSO Y PRÓXIMOS'],vehicles:['Flota','MIS VEHÍCULOS'],contracts:['Presupuestos','PRESUPUESTOS Y CONTRATOS'],agenda:['Agenda','DISPONIBILIDAD GLOBAL'],biz:['Negocio','GASTOS E INGRESOS GENERALES'],owners:['Propietarios','GESTIÓN Y LIQUIDACIONES'],archive:['Archivo','VEHÍCULOS INACTIVOS'],clients:['Clientes','HISTORIAL Y VALORACIONES'],analytics:['Analítica','COMPARATIVA Y ROI'],quotes:['Presupuestos','OFERTAS Y PROPUESTAS'],recurring:['Recurrentes','GASTOS PERIÓDICOS'],ownerProfile:[(_ownerProfileId&&OW.find(o=>o.id===_ownerProfileId)?.name)||'Propietario','PERFIL Y DATOS']};
  const [title,sub]=AV?[gV()?.name||'—',gV()?.plate||'']:(TITLES[CV]||['DEIROS','FLEET MANAGER']);
  const tt=document.getElementById('TT'),ts=document.getElementById('TS');
  if(tt)tt.textContent=title;if(ts)ts.textContent=sub;
  const _tb=document.querySelector('.topbar');if(_tb)_tb.classList.toggle('home',!AV&&CV==='dashboard');
  _niNewSync();
  // Mobile alert badge
  const urgents=getAlerts().filter(a=>a.urgent).length;
  const ni=document.getElementById('ni-dashboard');
  let badge=document.getElementById('alertBadge');
  if(urgents>0&&ni){if(!badge){badge=document.createElement('div');badge.id='alertBadge';badge.className='alert-dot';ni.appendChild(badge);}}
  else if(badge){badge.remove();}
  // Desktop sidebar sync
  if(_isDesk()){
    document.querySelectorAll('.desk-ni,.desk-ni-sm').forEach(n=>n.classList.remove('active'));
    const deskNi=document.getElementById('dni-'+CV);
    if(deskNi&&!AV)deskNi.classList.add('active');
    const dT=document.getElementById('deskTitle'),dS=document.getElementById('deskSub');
    if(dT)dT.textContent=title;if(dS)dS.textContent=sub;
    const dA=document.getElementById('deskActions');
    if(dA){
      if(CV==='vehicles'&&!AV)dA.innerHTML='<button class="desk-btn" onclick="openAddV()">＋ Nuevo vehículo</button>';
      else if(CV==='rentals')dA.innerHTML=('<button class="desk-btn-ghost" onclick="openContractWizard()">'+ico('doc')+' Contrato PDF</button><button class="desk-btn" onclick="openNewRentalPicker()">＋ Nuevo alquiler</button>');
      else if(CV==='contracts')dA.innerHTML=('<button class="desk-btn-ghost" onclick="openAddBiz()">＋ Movimiento</button><button class="desk-btn" onclick="openContractWizard()">'+ico('doc')+' Nuevo contrato</button>');
      else if(CV==='biz'&&!AV)dA.innerHTML=('<button class="desk-btn" onclick="openBizReportPicker()">'+ico('doc')+' Informe</button><button class="desk-btn" onclick="openAddBiz()">＋ Añadir movimiento</button>');
      else if(CV==='owners'&&!AV)dA.innerHTML='<button class="desk-btn" onclick="openAddOwner()">＋ Nuevo propietario</button>';
      else if(AV&&AT==='calendar')dA.innerHTML='<button class="desk-btn" onclick="openNewRental()">＋ Nuevo alquiler</button>';
      else if(AV&&AT==='finances')dA.innerHTML='<button class="desk-btn" onclick="openAddEntry()">＋ Movimiento</button>';
      else if(CV==='quotes'&&!AV)dA.innerHTML=('<button class="desk-btn-ghost" onclick="openFreeVehiclesSearch()">'+ico('search')+' Coches libres</button><button class="desk-btn" onclick="openNewQuote()">＋ Nuevo presupuesto</button>');
      else if(CV==='analytics')dA.innerHTML=('<button class="desk-btn" onclick="openAnalyticsReportPicker()">'+ico('doc')+' Informe PDF</button>');
      else dA.innerHTML='';
    }
    let dBadge=document.getElementById('deskAlertBadge');
    const dDash=document.getElementById('dni-dashboard');
    if(urgents>0&&dDash){if(!dBadge){dBadge=document.createElement('span');dBadge.id='deskAlertBadge';dBadge.className='desk-badge';dDash.appendChild(dBadge);}}
    else if(dBadge)dBadge.remove();
  }
}

// ═══════════════════════════════════════════════════════════ DASHBOARD
// inicio2 · ojo de «Resultado flota»: oculta o muestra las cifras del mes sin repintar y lo recuerda en este móvil (preferencia de pantalla, no es un dato)
function _dashEye(btn){const c=btn&&btn.closest('.dh-res');if(!c)return;const hid=!c.classList.contains('hid');c.classList.toggle('hid',hid);try{localStorage.setItem('deiros_dashHide',hid?'1':'0');}catch(e){}btn.setAttribute('aria-pressed',String(hid));btn.setAttribute('aria-label',hid?'Mostrar cifras':'Ocultar cifras');btn.innerHTML=ico(hid?'eye-off':'eye');}
function renderDash(el){
  const activeV=V.filter(v=>!v.archived);
  const isDesk=_isDesk();
  const now=new Date();
  const curM=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');

  // ── KPIs mes: misma base exacta que Negocio + Propietarios ──────────────
  // Para que cuadren: Negocio(mes) + Propietario(mes) = Bruto(mes)
  // Bruto(mes) = ingresos propios(mes) + ingresos gestión(mes) + BF_ingresos(mes)
  //            - gastos propios(mes) - gastos gestión(mes) - BF_gastos(mes)
  let mI=0,mE=0;
  // BF del mes
  mI+=BF.filter(e=>e.type==='income'&&!_isDepositInc(e)&&e.date.startsWith(curM)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  mE+=BF.filter(e=>e.type==='expense'&&e.date.startsWith(curM)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  // Vehículos: proRata + extras de alquiler (b.finance) del mes, excluyendo ampliaciones ya proRata'd
  activeV.forEach(v=>{
    const mF=_plFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>e.date&&e.date.startsWith(curM)&&!e._bfEntry));
    mI+=mF.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
    mE+=mF.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  });
  const mP=mI-mE;
  const mBks=activeV.reduce((s,v)=>s+(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation&&b.startDate.startsWith(curM)).length,0);

  // ── ALL-TIME totals ──
  const bizI=BF.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const bizE=BF.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  const vI=activeV.reduce((s,v)=>s+tInc(v),0);
  const vE=activeV.reduce((s,v)=>s+tExp(v),0);
  const tI=vI+bizI,tE=vE+bizE,tP=tI-tE;
  const totalDays=activeV.reduce((s,v)=>s+tDays(v),0);
  const totalBk=activeV.reduce((s,v)=>s+(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).length,0);
  const alerts=getAlerts();
  const MON_LABEL=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][now.getMonth()];

  // Platform data
  const pd={
    amovens:{label:'Amovens',icon:'<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--plat-amovens);vertical-align:middle;margin-right:5px"></span>',inc:0,n:0},
    getaround:{label:'Getaround',icon:'<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--plat-getaround);vertical-align:middle;margin-right:5px"></span>',inc:0,n:0},
    sinapp:{label:'Sin app',icon:'<span style="margin-right:5px">'+ico('handshake')+'</span>',inc:0,n:0},
    otros:{label:'Otros ingresos',icon:'',inc:0,n:null}
  };
  // Ingresos por plataforma: los MISMOS movimientos que «Ingresos mes» (negocio + prorrateo, ampliaciones, extras, cobros y penalizaciones de cada coche; sin fianzas),
  // cada uno en la plataforma de su alquiler y en el mes de su fecha; lo que no es de un alquiler de Amovens, Getaround o Sin app va a «Otros ingresos». inP('AAAA-MM') elige el periodo.
  // n = alquileres no cancelados con algún ingreso en el periodo (el cancelado suma su penalización, no cuenta). Céntimos ajustados para que las filas sumen justo el total.
  function _platInc(inP){
    const r={amovens:{label:'Amovens',inc:0,n:0},getaround:{label:'Getaround',inc:0,n:0},sinapp:{label:'Sin app',inc:0,n:0},otros:{label:'Otros ingresos',inc:0,n:null}};
    const bk={},seen=new Set();V.forEach(v=>(v.bookings||[]).forEach(b=>{if(b&&b.id)bk[b.id]=b;}));
    const add=(e,b)=>{const k=b?_platK(b.platform):'';const row=r[k]||r.otros;row.inc+=Number(e.amount)||0;if(r[k]&&!b.cancelled&&!b.cancellation&&!seen.has(b.id)){seen.add(b.id);row.n++;}};
    BF.forEach(e=>{if(e.type==='income'&&!_isDepositInc(e)&&inP(String(e.date||'').slice(0,7)))add(e,null);});
    activeV.forEach(v=>_getVehicleAllFinancesDisplay(v).forEach(e=>{if(e.type==='income'&&!e._bfEntry&&!_isDepositInc(e)&&e.date&&inP(String(e.date).slice(0,7)))add(e,bk[e.bookingId||e._bookingId]);}));
    const rs=Object.values(r),tc=Math.round(rs.reduce((s,p)=>s+p.inc,0)*100);rs.forEach(p=>{p.inc=Math.round(p.inc*100);});
    const big=rs.reduce((a,p)=>Math.abs(p.inc)>Math.abs(a.inc)?p:a,rs[0]);big.inc+=tc-rs.reduce((s,p)=>s+p.inc,0);rs.forEach(p=>{p.inc/=100;});
    return r;
  }
  {const _pi=_platInc(()=>true);Object.keys(pd).forEach(k=>{pd[k].inc=_pi[k].inc;pd[k].n=_pi[k].n;});} // escritorio: histórico (todas las fechas)
  const _pdv=Object.values(pd).filter(p=>p.n!==null||Math.abs(p.inc)>=0.005); // «Otros ingresos» solo si hay
  const platTotal=Object.values(pd).reduce((s,p)=>s+p.inc,0)||1;

  let h='<div class="anim">';
  const _PLUS='<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
  const _ARR='<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  // ── MES EN CURSO: ficha técnica con la cifra protagonista en Doto ──
  const _mpS=fmt(mP).split(','),_mpE=_mpS[0],_mpD=_mpS.length>1?','+_mpS.slice(1).join(','):'';
  let _hid=false;try{_hid=localStorage.getItem('deiros_dashHide')==='1';}catch(e){}
  const _mes=`<section class="dh-card hl dotbg dh-res${_hid?' hid':''}">
    <div class="dh-h"><span class="q ac">Resultado flota</span><span class="dh-hr"><span class="q">${MON_LABEL.slice(0,3).toUpperCase()} ${now.getFullYear()}</span><button type="button" class="dh-eye" onclick="_dashEye(this)" aria-pressed="${_hid}" aria-label="${_hid?'Mostrar cifras':'Ocultar cifras'}">${ico(_hid?'eye-off':'eye')}</button></span></div>
    <div class="dh-big mx${mP<0?' neg':mP>0?' c-ok':''}${_mpE.length>6?' l':''}">${esc(_mpE)}<small>${esc(_mpD)}</small></div><div class="dh-big mx dh-mk" aria-hidden="true">••••<small>€</small></div>
    <div class="dh-note">${mI>0?'<span class="dh-mv">Margen '+Math.round(mP/mI*100)+' % · </span><span class="dh-mk" aria-hidden="true">Margen •• % · </span>':''}${mBks} alq. este mes</div>
    <div class="spec">
      <div><i class="dt dt-ok"></i>INGRESOS MES<b class="lg">${fmt(mI)}</b><b class="lg dh-mk" aria-hidden="true">•••• €</b></div>
      <div><i class="dt dt-err"></i>GASTOS MES<b class="lg">${fmt(mE)}</b><b class="lg dh-mk" aria-hidden="true">•••• €</b></div>
      <div class="w2">VEHÍCULOS ACTIVOS<b>${activeV.length}</b></div>
    </div>
  </section>`;
  // Accesos (Coches libres · Fianzas · Por cobrar) y año acumulado: piezas sueltas para ordenarlas en móvil y escritorio
  const _acts=(()=>{let n=0;activeV.forEach(v=>(v.bookings||[]).forEach(b=>{if(!b.cancelled&&_fianzaStatus(b)==='pending')n++;}));
    const _pc=_porCobrar(),_pn=_pc.rows.length; // #137: lo que falta por cobrar (euros redondeados hacia arriba; la lista da los céntimos)
    return `<div class="dh-acts">
      <button type="button" class="dh-act" onclick="openFreeVehiclesSearch()"><span class="q">Disponibilidad</span><b>Coches libres ${ico('search')}</b></button>
      ${isDesk?`<button type="button" class="dh-act${n?' on wn':''}" onclick="openPendingDeposits()"><span class="q${n?' ac':''}">Fianzas</span><b><span class="n">${n}</span><span class="u">pendientes</span>${_ARR}</b></button>
      <button type="button" class="dh-act${_pn?' on wn':''}" onclick="openPorCobrar()" aria-label="Por cobrar: ${esc(fmtF(_pc.tot))}, ${_pn} alquiler${_pn!==1?'es':''}"><span class="q${_pn?' ac':''}">Por cobrar${_pn?' · '+_pn:''}</span><b><span class="n">${Math.ceil(_pc.tot-0.005).toLocaleString('es-ES')}</span><span class="u">€</span>${_ARR}</b></button>`
      :`<button type="button" class="dh-act dh-fpb${n?' on wn':''}" onclick="openPendingDeposits()" aria-label="Fianzas${n?', hay pendientes':''}"><span class="q${n?' ac':''}">Fianzas</span><b>${_ARR}</b></button>
      <button type="button" class="dh-act dh-fpb${_pn?' on wn':''}" onclick="openPorCobrar()" aria-label="Por cobrar${_pn?', hay pendientes':''}"><span class="q${_pn?' ac':''}">Por cobrar</span><b>${_ARR}</b></button>`}
    </div>`;})();
  const _yr=`<details class="dh-yr">
    <summary><span class="q">Año ${now.getFullYear()} · acumulado</span>${_PLUS}</summary>
    ${(()=>{
      const yr=now.getFullYear();
      const yrStr=String(yr);
      let yrI=0,yrE=0;
      yrI+=BF.filter(e=>e.type==='income'&&!_isDepositInc(e)&&e.date.startsWith(yrStr)).reduce((s,e)=>s+(Number(e.amount)||0),0);
      yrE+=BF.filter(e=>e.type==='expense'&&e.date.startsWith(yrStr)).reduce((s,e)=>s+(Number(e.amount)||0),0);
      activeV.forEach(v=>{
        const yF=_plFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&e.date&&e.date.startsWith(yrStr)));
        yrI+=yF.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
        yrE+=yF.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
      });
      const yrP=yrI-yrE;
      const yrBks=activeV.reduce((s,v)=>s+(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation&&b.startDate.startsWith(yrStr)).length,0);
      return '<div class="spec">'
        +'<div><i class="dt dt-ok"></i>INGRESOS '+yr+'<b>'+fmt(yrI)+'</b></div>'
        +'<div><i class="dt dt-err"></i>GASTOS '+yr+'<b>'+fmt(yrE)+'</b></div>'
        +'<div>BENEFICIO '+yr+'<b style="color:'+(yrP>0?'var(--color-ok)':yrP<0?'var(--red)':'var(--text)')+'">'+fmt(yrP)+'</b>'+(yrI>0?'<span class="dh-sub">Margen '+Math.round(yrP/yrI*100)+' %</span>':'')+'</div>'
        +'<div>ALQUILERES '+yr+'<b>'+yrBks+'</b></div>'
        +'</div>';
    })()}
  </details>`;


  // Active rentals right now
  const hoy=todayStr();
  const activeRentals=[];
  activeV.forEach(v=>{
    (v.bookings||[]).forEach(b=>{
      if(b.startDate<=hoy&&b.endDate>=hoy&&!b.returned&&!b.cancelled&&!b.cancellation){
        activeRentals.push({...b,vname:v.name,vcolor:v.color,vid:v.id});
      }
    });
  });
  activeRentals.sort((a,b)=>a.endDate.localeCompare(b.endDate));

  // ── HOY: entregas y devoluciones de hoy + devoluciones atrasadas (últimos 14 días) sin marcar; sin cancelados.
  //    Botones = los de la ficha del coche: abren el coche (openV) y llaman a toggleDelivery / toggleReturn (hoja «Registrar devolución»)
  const _hoyR=[],_h14=addDays(hoy,-14);
  activeV.forEach(v=>(v.bookings||[]).forEach(b=>{
    if(b.cancelled||b.cancellation)return;
    if(b.startDate===hoy&&!(b.delivered&&b.endDate===hoy))_hoyR.push({b,v,k:0,t:b.startTime||''});
    else if(b.endDate===hoy)_hoyR.push({b,v,k:1,t:b.endTime||''});
    else if(b.endDate<hoy&&b.endDate>=_h14&&!b.returned)_hoyR.push({b,v,k:2,t:b.endDate+(b.endTime||'')});
  }));
  _hoyR.sort((x,y)=>x.k-y.k||x.t.localeCompare(y.t));
  const _hoyN=_hoyR.filter(x=>x.k===0?!x.b.delivered:!x.b.returned).length;
  const _hoyBtn=(fn,b,v,ic,l)=>`<button type="button" class="btn-sec hoy-b" onclick="event.stopPropagation();openV('${escJs(v.id)}');${fn}('${escJs(b.id)}')">${ico(ic)} ${l}</button>`;
  const _hoyH=`<section class="dh-sec hoy">
    <div class="dh-sh"><h2>Hoy</h2><span class="q${_hoyN?' ac':''}">${String(_hoyN).padStart(2,'0')}</span></div>
    ${_hoyR.length?`<div class="dh-list">${_hoyR.map(({b,v,k})=>{
      const _late=k===2?Math.round((new Date(hoy)-new Date(b.endDate))/864e5):0;
      const _done=k===0?b.delivered:b.returned;
      const _chip=k===2?'<span class="chip chip-err">Atrasada '+_late+'d</span>':'<span class="chip '+(_done?'chip-gray':'chip-warn')+'">'+(k===0?'Entrega':'Devolución')+'</span>';
      const _when=k===2?esc(fmtDMY(b.endDate).slice(0,5))+(b.endTime?' '+esc(b.endTime):''):esc((k===0?b.startTime:b.endTime)||'');
      const _fz=(k===2&&_fianzaStatus(b)==='pending')?`<div class="s fz">${ico('lock')} Fianza pendiente · ${fmtF(b.fianza)}</div>`:'';
      const _act=k===0?(b.delivered?'<span class="chip chip-ok">Entregado</span>':_hoyBtn('toggleDelivery',b,v,'car','Entregar'))
        :(b.returned?'<span class="chip chip-ok">Devuelto</span>':_hoyBtn('toggleReturn',b,v,'key','Devolver'));
      return `<div class="dh-row" onclick="openV('${escJs(v.id)}');setTimeout(()=>showBookingById('${escJs(b.id)}'),200)" role="button" tabindex="0">
        <i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
        <div style="min-width:0"><div class="t ell">${esc(v.name)}${b.clientName?' · '+esc(b.clientName):''}</div><div class="s">${_chip}${_when?'<span>'+_when+'</span>':''}</div>${_fz}</div>
        <div class="r">${_act}${_waBtns(_waPhB(b),'b',b.id,1)}</div>
      </div>`;}).join('')}</div>`:'<p class="hoy-e">Nada para hoy: sin entregas ni devoluciones pendientes.</p>'}
  </section>`;

  if(!activeV.length){
    h+=_mes+_acts+_yr;
    h+=`<div class="empty"><div class="ei">${ico('car')}</div><div class="et">Sin vehículos</div><div class="es">Ve a Flota y añade tu primer coche</div></div>`;
    h+='</div>';el.innerHTML=h;return;
  }

  if(isDesk){
    h+=_mes+_acts+_hoyH+_yr; // inicio2: el resultado del mes arriba y la disponibilidad debajo; luego lo del día
    // ── DESKTOP: 2-column layout: [chart+platforms 3fr] [alerts+activity 1.4fr]
    h+=`<div style="display:grid;grid-template-columns:3fr 1.4fr;gap:24px;align-items:start;margin-bottom:28px">`;

    // ── COL 1: Chart on top, platforms below ─────────────────────────────
    h+=`<div>
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px;margin-bottom:16px">
        ${buildGlobalChart()}
      </div>
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px">
        <div class="sec" style="margin-bottom:16px">RENTABILIDAD POR PLATAFORMA</div>
        <div style="display:grid;grid-template-columns:repeat(${_pdv.length},1fr);gap:16px">
          ${_pdv.map(p=>{
            const pct=Math.round(p.inc/platTotal*100);
            return `<div style="background:var(--bg3);border-radius:12px;padding:16px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
                <span style="font-size:14px;font-weight:700">${p.icon}${esc(p.label)}</span>
              </div>
              <div style="font-family:var(--mono);font-size:22px;font-weight:800;color:var(--green);margin-bottom:4px">${fmt(p.inc)}</div>
              <div style="font-size:12px;color:var(--text3);margin-bottom:10px">${p.n===null?'Sin plataforma':p.n+' alquileres'}</div>
              <div style="height:6px;background:var(--bg4);border-radius:3px;overflow:hidden">
                <div style="height:100%;width:${Number(pct)}%;background:var(--amber);border-radius:3px"></div>
              </div>
              <div style="font-size:12px;color:var(--amber);margin-top:4px;font-weight:600">${pct}% del total</div>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>`;

    // ── COL 2: Alerts + Recent activity ──────────────────────────────────
    h+=`<div style="display:flex;flex-direction:column;height:calc(100vh - 250px)">`;
    if(activeRentals.length){
      h+=`<div style="background:var(--bg2);border:1px solid var(--acc-b);border-radius:14px;padding:20px;margin-bottom:16px">
        <div class="sec" style="color:var(--amber);margin-bottom:14px">${ico('key')} EN ALQUILER AHORA (${activeRentals.length})</div>
        ${activeRentals.map(b=>`<button type="button" onclick="openV('${escJs(b.vid)}')" style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);cursor:pointer" class="as-btn">
          <div>
            <div style="font-size:13px;font-weight:600">${esc(b.vname)}</div>
            <div style="font-size:12px;color:var(--text3);margin-top:2px">${b.clientName?(ico('user')+' ')+esc(b.clientName):''}</div>
          </div>
          <div style="text-align:right">
            <div style="font-family:var(--mono);font-size:12px;font-weight:700;color:var(--green)">${fmt(b.amount)}</div>
            <div style="font-size:12px;color:var(--amber)">hasta ${esc(fmtDMY(b.endDate))}</div>
          </div>
        </button>`).join('')}
      </div>`;
    }
    if(alerts.length){
      h+=`<div style="background:var(--bg2);border:1px solid var(--err-b);border-radius:14px;padding:20px;margin-bottom:16px">
        <div class="sec" style="color:var(--text);margin-bottom:14px">${ico('bell')} ALERTAS (${alerts.length})</div>
        ${_alGrupos(alerts.slice(0,8)).map(g=>`<div class="al-g" data-vid="${esc(g.vid)}"><button type="button" class="as-btn al-gh" onclick="openV('${escJs(g.vid)}')">${ico('car')} ${esc(g.vname)}<span class="q">${g.items.length} alerta${g.items.length>1?'s':''}</span></button>`+g.items.map(a=>`<div class="al-gi" style="padding:9px 0;border-bottom:1px solid var(--border)">
          <button type="button" onclick="openV('${escJs(a.vid)}')" style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer" class="as-btn">
            <div style="font-size:12px;color:var(--text2);min-width:0">${a.ico?ico(a.ico)+' ':''}${esc(a.label)}</div>
            <span style="font-family:var(--mono);font-size:12px;font-weight:700;padding:3px 8px;border-radius:6px;white-space:nowrap;background:${a.expired?'var(--err-s)':'var(--warn-s)'};color:${a.expired?'var(--red)':'var(--color-warn)'}">${esc(_alChip(a))}</span>
          </button>
          ${_alActs(a)}
        </div>`).join('')+`</div>`).join('')}
      </div>`;
    }
    h+='<div style="flex:1;min-height:0;display:flex;flex-direction:column;">'+buildDashRightPanel(activeV)+'</div>';
    h+=`</div>`;

    h+=`</div>`; // end 2-col grid

    // ── PRÓXIMOS ALQUILERES ───────────────────────────────────────────────
    const nowStr=todayStr();
    const upcoming2=[];
    activeV.forEach(v=>(v.bookings||[]).forEach(b=>{if(b.startDate>nowStr&&!b.cancelled&&!b.cancellation)upcoming2.push({...b,vname:v.name,vcolor:v.color||'var(--c-own)',vid:v.id});}));
    upcoming2.sort((a,b)=>a.startDate.localeCompare(b.startDate));
    if(upcoming2.length){
      h+=`<div class="sec" style="margin-top:4px">${ico('clipboard')} PRÓXIMOS ALQUILERES</div>
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden;margin-bottom:16px">
        ${upcoming2.slice(0,8).map((b,i)=>{
          const p=PLATS[b.platform];
          const daysUntil=Math.ceil((new Date(b.startDate)-new Date(nowStr))/864e5);
          const dur=_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),'c');
          return '<button type="button" onclick="openV(\''+escJs(b.vid)+'\');setTimeout(()=>showBooking(\''+escJs(b.startDate)+'\'),200)" style="display:flex;align-items:center;gap:12px;padding:11px 14px;cursor:pointer;border-bottom:'+(i<upcoming2.slice(0,8).length-1?'1px solid var(--border)':'none')+'" onmouseover="this.style.background=\'var(--bg3)\'" onmouseout="this.style.background=\'\'" class="as-btn">'
            +'<div style="width:4px;height:36px;border-radius:2px;background:'+safeColor(b.vcolor)+';flex-shrink:0"></div>'
            +'<div style="flex:1;min-width:0">'
            +'<div style="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(b.vname)+(b.clientName?' · '+esc(b.clientName):'')+'</div>'
            +'<div style="font-size:12px;color:var(--text3);margin-top:2px">'+esc(fmtDMY(b.startDate))+' → '+esc(fmtDMY(b.endDate))+' · '+dur+(p?' · '+esc(p.label):'')+'</div>'
            +'</div>'
            +'<div style="text-align:right;flex-shrink:0">'
            +'<div style="font-family:var(--mono);font-size:13px;font-weight:700;color:var(--green)">'+fmtF(b.amount)+'</div>'
            +'<div style="font-size:12px;color:'+(daysUntil<=3?'var(--amber)':'var(--text3)')+';margin-top:2px">En '+daysUntil+'d</div>'
            +'</div>'
            +'</button>';
        }).join('')}
      </div>`;
    }
  } else {
    // ── MOBILE: single column ─────────────────────────────────────────────
    h+=_mes+_acts; // inicio2: el resultado del mes arriba (como el saldo de una cuenta) y debajo la disponibilidad (Coches libres · Fianzas · Por cobrar)
    const _n2=n=>String(n).padStart(2,'0');
    // ── ALERTAS: desplegable, plegado por defecto y recuerda si se deja abierto. Con vencidas: número y rótulo en rojo («· N vencida(s)»)
    //    y se abre solo una vez por cada vencida nueva (firma en deiros_dashAlSeen); si Rafael lo cierra, no vuelve a abrirse hasta que venza otra ──
    if(alerts.length){
      const _alV=alerts.filter(a=>a.expired),_alSig=_alV.map(a=>a.vid+':'+(a.kmAlert?'km':a.label)).sort().join('|');
      let _alO=false,_alS='';try{_alO=localStorage.getItem('deiros_dashAlOpen')==='1';_alS=localStorage.getItem('deiros_dashAlSeen')||'';}catch(e){}
      if(_alSig&&_alSig!==_alS)_alO=true;
      h+=`<details class="dh-yr dh-al"${_alO?' open':''} data-sig="${esc(_alSig)}" ontoggle="try{localStorage.setItem('deiros_dashAlOpen',this.open?'1':'0');localStorage.setItem('deiros_dashAlSeen',this.dataset.sig)}catch(e){}">
        <summary><span class="q${_alV.length?' err':''}">Alertas${_alV.length?' · '+_alV.length+' vencida'+(_alV.length>1?'s':''):''}</span><span class="dh-nn"><span class="q ${_alV.length?'err':'ac c-warn'}">${_n2(alerts.length)}</span>${_PLUS}</span></summary>
        <div class="dh-list">${(()=>{let _ai=0;return _alGrupos(alerts.slice(0,5)).map(g=>`<div class="al-g" data-vid="${esc(g.vid)}"><button type="button" class="as-btn al-gh" onclick="openV('${escJs(g.vid)}')">${ico('car')} ${esc(g.vname)}<span class="q">${g.items.length} alerta${g.items.length>1?'s':''}</span></button>`+g.items.map(a=>{_ai++;return `<div class="dh-row al-gi" onclick="openV('${escJs(a.vid)}')" role="button" tabindex="0">
          <span class="q">${_n2(_ai)}</span>
          <div style="min-width:0"><div class="s">${a.ico?ico(a.ico)+' ':''}${esc(a.label)}</div></div>
          <span class="chip ${a.expired?'chip-err':'chip-warn'}">${esc(_alChip(a))}</span>
          ${_alActs(a)}
        </div>`;}).join('')+`</div>`).join('');})()}</div>
      </details>`;
    }
    h+=_hoyH; // y lo del día: entregas y devoluciones de hoy y atrasadas
    // ── ALQUILERES EN CURSO: desplegable compacto (abierto por defecto; recuerda si Rafael lo cierra), filas de una o dos líneas ──
    if(activeRentals.length){
      let _ro=true;try{_ro=localStorage.getItem('deiros_dashRentOpen')!=='0';}catch(e){}
      h+=`<details class="dh-yr dh-now"${_ro?' open':''} ontoggle="try{localStorage.setItem('deiros_dashRentOpen',this.open?'1':'0')}catch(e){}">
        <summary><span class="q">En alquiler ahora</span><span class="dh-nn"><span class="q ac">${_n2(activeRentals.length)}</span>${_PLUS}</span></summary>
        <div class="dh-list">${activeRentals.map(b=>{const _d=Math.max(0,Math.ceil((new Date(b.endDate)-new Date(hoy))/864e5));return `<button type="button" class="as-btn dh-row" onclick="openV('${escJs(b.vid)}')">
          <i class="dh-dot"${b.vcolor?' style="background:'+safeColor(b.vcolor)+'"':''}></i>
          <div style="min-width:0"><div class="t ell">${esc(b.vname)}</div><div class="s">${b.clientName?`<span>${esc(b.clientName)}</span>`:''}<span>${b.clientName?'· ':''}hasta ${esc(fmtDMY(b.endDate).slice(0,5))}</span></div></div>
          <div class="r"><b>${fmt(b.amount)}</b><span class="chip ${_d<=2?'chip-warn':'chip-gray'}" title="Termina en ${_d} días">${_d}D</span></div>
        </button>`;}).join('')}</div>
      </details>`;
    }
    // ── PRÓXIMOS ALQUILERES ───────────────────────────────────────────────
    const nowStr=todayStr();
    const upcoming2=[];
    activeV.forEach(v=>(v.bookings||[]).forEach(b=>{if(b.startDate>nowStr&&!b.cancelled&&!b.cancellation)upcoming2.push({...b,vname:v.name,vcolor:v.color||'',vid:v.id});}));
    upcoming2.sort((a,b)=>a.startDate.localeCompare(b.startDate));
    if(upcoming2.length){
      h+=`<section class="dh-sec"><div class="dh-sh"><h2>Próximos alquileres</h2><span class="q">${_n2(Math.min(8,upcoming2.length))}</span></div>
      <div class="dh-list">
        ${upcoming2.slice(0,8).map((b,i)=>{
          const p=PLATS[b.platform];
          const daysUntil=Math.ceil((new Date(b.startDate)-new Date(nowStr))/864e5);
          const dur=_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),'c');
          return '<button type="button" class="as-btn dh-row" onclick="openV(\''+escJs(b.vid)+'\');setTimeout(()=>showBooking(\''+escJs(b.startDate)+'\'),200)">'
            +'<i class="dh-dot"'+(b.vcolor?' style="background:'+safeColor(b.vcolor)+'"':'')+'></i>'
            +'<div style="min-width:0">'
            +'<div class="t ell">'+esc(b.vname)+(b.clientName?' · '+esc(b.clientName):'')+'</div>'
            +'<div class="s">'+esc(fmtDMY(b.startDate))+' → '+esc(fmtDMY(b.endDate))+' · '+dur+(p?' · '+esc(p.label):'')+'</div>'
            +'</div>'
            +'<div class="r"><b>'+fmtF(b.amount)+'</b><span class="chip '+(daysUntil<=3?'chip-amber':'chip-gray')+'">En '+daysUntil+'d</span></div>'
            +'</button>';
        }).join('')}
      </div></section>`;
    }
    h+=_yr; // inicio2: el año acumulado, tras En alquiler ahora y Próximos (el mes ya va arriba)
    const _fo=k=>{try{return localStorage.getItem(k)==='1';}catch(e){return false;}}; // plegados por defecto; recuerdan si se dejan abiertos
    const _ft=k=>` ontoggle="try{localStorage.setItem('${k}',this.open?'1':'0')}catch(e){}"`;
    if(BF.length||activeV.length)h+=`<details class="dh-yr"${_fo('deiros_dashEvoOpen')?' open':''}${_ft('deiros_dashEvoOpen')}><summary><span class="q">Evolución · mensual</span>${_PLUS}</summary>${buildGlobalChart()}</details>`;
    // Platform data filtered by period
    function _platData(period){
      const n=new Date();const y=n.getFullYear();const mo=n.getMonth();
      const ym=y+'-'+String(mo+1).padStart(2,'0');
      const qStart=y+'-'+String(Math.floor(mo/3)*3+1).padStart(2,'0');
      const qEnd=y+'-'+String(Math.floor(mo/3)*3+3).padStart(2,'0');
      return _platInc(m=>period==='monthly'?m===ym:period==='quarterly'?(m>=qStart&&m<=qEnd):period==='annual'?m.startsWith(String(y)):true);
    }
    const pdP=_platData(_dashPlatPeriod);
    const platTotalP=Math.max(1,...Object.values(pdP).map(p=>p.inc));
    h+=`<details class="dh-yr"${_fo('deiros_dashPlatOpen')?' open':''}${_ft('deiros_dashPlatOpen')}><summary><span class="q">Rentabilidad · plataforma</span>${_PLUS}</summary>
    <div class="dh-seg" role="group" aria-label="Periodo">
      ${['monthly','quarterly','annual'].map(p=>{const a=_dashPlatPeriod===p;const L={monthly:'Mes',quarterly:'Trimestre',annual:'Año'};return '<button type="button" aria-pressed="'+a+'" onclick="_dashPlatPeriod=\''+p+'\';renderDash(document.getElementById(\'PC\'))">'+L[p]+'</button>';}).join('')}
    </div>
    <div class="dh-card">
      ${Object.values(pdP).filter(p=>p.n!==null||Math.abs(p.inc)>=0.005).map(p=>{const pct=Math.round(p.inc/platTotalP*100);return '<div class="dh-pl"><div class="dh-plh"><span class="t">'+esc(p.label)+'<span class="q">'+(p.n===null?'sin plataforma':p.n+' alq.')+'</span></span><b>'+fmt(p.inc)+'</b></div><div class="dh-bar"><i style="width:'+Number(pct)+'%"></i></div></div>';}).join('')}
    </div></details>`;
    const own=activeV.filter(v=>v.vtype!=='managed');
    const managed=activeV.filter(v=>v.vtype==='managed');
  }
  h+='</div>';el.innerHTML=h;
}

function vcardH(v){
  const vI=tInc(v),vE=tExp(v),vP=vI-vE,vD=tDays(v);
  const total=vI+vE;
  const iPct=total>0?Math.max(0,Math.min(100,vI/total*100)):50;
  const ePct=total>0?Math.max(0,Math.min(100,vE/total*100)):50;
  const isM=v.vtype==='managed';
  const comm=isM?((v.commission==null||v.commission===''?30:Number(v.commission))):null;
  const share=isM?_settleTotals(v,_getVehicleAllFinances(v)).mgr:null;
  // Balance en Doto: entero sin separador de miles + céntimos en mono (mismo importe que antes: vP)
  const _bS=fmtF(vP).split(','),_bE=(vP>=0?'+':'')+_bS[0].replace(/\./g,''),_bD=_bS.length>1?','+_bS.slice(1).join(','):'';
  const _cv=_gxCover(v); // portada de la galería (#123) o, si no hay, la foto antigua
  return `<button type="button" class="as-btn vcard vk fl-k${_cv?' cv':''}" onclick="openV('${escJs(v.id)}')">${_cv?'<img class="fl-cv" src="'+esc(_cv)+'" alt="">':''}
    <div class="d-ch"><span class="dh-cl"><i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i><span class="q">${vtypeLabel(v.vehicle_type||'turismo')}</span></span>${isM?'<span class="chip">'+ico('handshake')+' Gestión</span>':''}</div>
    <div class="d-ct fl-n">${esc(v.name)}</div>
    <div class="d-meta fl-p">${esc(v.plate)}${v.model?' · '+esc(v.model):''}${v.year?' · '+esc(v.year):''}</div>
    <div class="fl-bal"><span class="q">Balance</span><div class="d-n n3${vP<0?' neg':vP>0?' c-ok':''}">${esc(_bE)}<small>${esc(_bD)}</small></div></div>
    <div class="spec vk-s">
      <div><i class="dt dt-ok"></i>INGRESOS<b>${fmt(vI)}</b></div>
      <div><i class="dt dt-err"></i>GASTOS<b>${fmt(vE)}</b></div>
      <div>DÍAS<b>${vD}d</b></div>
    </div>
    <div class="vk-bar"><i style="width:${Number(iPct)}%"></i><i style="width:${Number(ePct)}%"></i></div>
    ${isM?`<div class="vk-ln"><span class="q">Comisión Deiros · ${_fmtPct(comm)}%</span><b style="color:${share>0?'var(--color-ok)':share<0?'var(--red)':'var(--text)'}">${fmtF(share)}</b></div>`:''}
  </button>`;
}

// ═══════════════════════════════════════════════════════════ FLEET LIST
function setFlotaOwnership(id){
  _filterOwnership=id;
  ['','own','managed'].forEach(vid=>{
    const key=vid===''?'all':vid;
    const el=document.getElementById('vtp-own-'+key);
    if(!el)return;
    el.setAttribute('aria-pressed',String(vid===id));
  });
  _flFbtnSync();
  renderListBody();
}
function setFlotaVtype(id){
  _filterVtype=id;
  // Update pill styles via DOM — no re-render
  const allIds=['all',...VTYPES.map(t=>t.id)];
  allIds.forEach(vid=>{
    const el=document.getElementById('vtp-'+(vid==='all'?'all':vid));
    if(!el)return;
    el.setAttribute('aria-pressed',String((vid==='all'&&!id)||(vid===id)));
  });
  _flFbtnSync();
  renderListBody();
}
// Botón «Filtros» de Flota: borde de acento y punto cuando hay algún filtro activo (solo aspecto)
function _flFbtnSync(){const b=document.getElementById('flFbtn');if(b)b.classList.toggle('on',!!(_filterVtype||_filterOwnership));}
function renderListBody(){
  const res=document.getElementById('flota-results'); if(!res)return;
  const activeV=V.filter(v=>!v.archived);
  const q=_searchFlota.toLowerCase().trim();
  const filtered=activeV.filter(v=>(!q||v.name.toLowerCase().includes(q)||v.plate.toLowerCase().includes(q)||(v.model||'').toLowerCase().includes(q))&&(!_filterVtype||(v.vehicle_type||'turismo')===_filterVtype)&&(!_filterOwnership||((_filterOwnership==='own'&&v.vtype!=='managed')||(_filterOwnership==='managed'&&v.vtype==='managed'))));
  const own=filtered.filter(v=>v.vtype!=='managed');
  const managed=filtered.filter(v=>v.vtype==='managed');
  const mode=_vListMode;
  try{localStorage.setItem('deiros_flotaView',mode);}catch(e){}
  // update toggle highlight without re-rendering it
  ['extended','compact','grid'].forEach(m=>{
    const d=document.getElementById('vtog-'+m);
    if(d)d.setAttribute('aria-pressed',String(m===mode));
  });
  let h='';
  if(!activeV.length){h+=`<div class="d-empty fl-em">${ico('car')}<h3>Sin vehículos</h3><p>Pulsa «Nuevo vehículo» para añadir el primero.</p></div>`;}
  else if(!filtered.length){h+=`<div class="d-empty fl-em">${ico('search')}<h3>Sin resultados</h3><p>Prueba con otra búsqueda o quita los filtros.</p></div>`;}
  else{
    const _n2=n=>String(n).padStart(2,'0');
    const _dot=v=>'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>';
    const _sh=(t,n)=>`<div class="d-sh vk-sh"><h2>${t}</h2><span class="q">${_n2(n)}</span></div>`;
    if(mode==='grid'){
      // Grid: 2 columnas de fichas neutras con el punto del color del coche
      const drawGrid=(list,t)=>{
        if(!list.length)return;
        h+=_sh(t,list.length)+`<div class="vg-g">`;
        list.forEach(v=>{
          const vI=tInc(v),vE=tExp(v),vP=vI-vE;
          h+=`<button type="button" class="as-btn vg" onclick="openV('${escJs(v.id)}')">${(c=>c?'<img class="vg-cv" src="'+esc(c)+'" alt="">':'')(_gxCover(v))}
            <div class="vg-n">${_dot(v)}<span>${esc(v.name)}</span></div>
            <div class="vk-p">${esc(v.plate)}${v.model?' · '+esc(v.model):''}</div>
            <div class="spec"><div class="w2">INGRESOS<b>${fmt(vI)}</b></div><div class="w2">BALANCE<b style="color:${vP>0?'var(--color-ok)':vP<0?'var(--red)':'var(--text)'}">${fmt(vP)}</b></div></div>
          </button>`;
        });
        h+=`</div>`;
      };
      drawGrid(own,'Flota propia');
      drawGrid(managed,'En gestión');
    } else if(mode==='compact'){
      // Compact: en móvil, lista técnica (filas con línea); en escritorio, tabla
      const hoy=todayStr();
      const getVStatus=v=>{
        const bks=(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation);
        const inProgress=bks.find(b=>!b.returned&&b.startDate<=hoy&&b.endDate>=hoy);
        if(inProgress)return{chip:`<span class="chip chip-amber">${ico('key')}<span>${esc(inProgress.clientName||'En alquiler')}</span></span>`,row:`<span class="chip chip-amber">Alquilado</span><span class="fl-cl">${esc(inProgress.clientName||'En alquiler')}</span>`,sort:1};
        const nextB=bks.filter(b=>b.startDate>hoy).sort((a,b2)=>a.startDate.localeCompare(b2.startDate))[0];
        if(nextB){const dUntil=_daysUntil(nextB.startDate);return{chip:`<span class="chip chip-blue">${ico('calendar')}<span>En ${dUntil}d</span></span>`,row:`<span class="chip chip-blue">En ${dUntil}d</span><span class="fl-cl">Libre hasta ${esc(fmtDMY(nextB.startDate))}</span>`,sort:2};}
        return{chip:`<span class="chip chip-green">${ico('check')}<span>Disponible</span></span>`,row:`<span class="chip chip-green">Disponible</span>`,sort:3};
      };
      const drawCompactSection=(list,t)=>{
        if(!list.length)return;
        if(window.innerWidth<768){
          h+=_sh(t,list.length)+`<div class="d-list vr-l">`;
          list.forEach(v=>{
            const vI=tInc(v),vP=vI-tExp(v);
            h+=`<button type="button" class="as-btn d-row dh-row fl-r" onclick="openV('${escJs(v.id)}')">
              ${_dot(v)}
              <div style="min-width:0"><div class="t ell fl-n">${esc(v.name)}</div><div class="s ell">${esc(v.plate)}${v.model?' · '+esc(v.model):''}</div><div class="vr-c">${getVStatus(v).row}</div></div>
              <div class="r"><b>${fmt(vI)}</b><span class="vr-b" style="color:${vP>0?'var(--color-ok)':vP<0?'var(--red)':'var(--text2)'}">${vP>=0?'+':''}${fmt(vP)}</span></div>
            </button>`;
          });
          h+=`</div>`;
          return;
        }
        h+=_sh(t,list.length);
        h+=`<div style="background:var(--bg2);border:1px solid var(--border2);border-radius:var(--r-card);overflow:hidden;margin-bottom:16px">
          <table class="fleet-tbl" style="width:100%">
            <thead><tr>
              <th>VEHÍCULO</th>
              <th>ESTADO</th>
              <th style="text-align:right">INGRESOS</th>
              <th style="text-align:right">BALANCE</th>
              <th></th>
            </tr></thead>
            <tbody>`;
        list.forEach((v,i)=>{
          const vI=tInc(v),vP=vI-tExp(v);
          const {chip}=getVStatus(v);
          h+=`<tr class="ftr" onclick="openV('${escJs(v.id)}')" role="button" tabindex="0">
            <td>
              <div style="display:flex;align-items:center;gap:10px">
                ${_dot(v)}
                <div>
                  <div style="font-weight:700;font-size:13px">${esc(v.name)}</div>
                  <div style="font-family:var(--mono);font-size:12px;color:var(--text2)">${esc(v.plate)}${v.model?' · '+esc(v.model):''}</div>
                </div>
              </div>
            </td>
            <td>${chip}</td>
            <td style="text-align:right;font-family:var(--mono);font-size:13px;font-weight:500;color:var(--text)">${fmt(vI)}</td>
            <td style="text-align:right;font-family:var(--mono);font-size:13px;font-weight:500;color:${vP>0?'var(--color-ok)':vP<0?'var(--red)':'var(--text)'}">${vP>=0?'+':''}${fmt(vP)}</td>
            <td style="color:var(--text2);font-size:14px;padding-right:14px">›</td>
          </tr>`;
        });
        h+=`</tbody></table></div>`;
      };
      drawCompactSection(own,'Flota propia');
      drawCompactSection(managed,'En gestión');
    } else {
      // Extended (default): tarjetas apiladas al hacer scroll (sticky con desfase, solo en móvil)
      if(own.length){h+=_sh('Flota propia',own.length)+'<div class="vstack">';own.forEach(v=>{h+=vcardH(v);});h+='</div>';}
      if(managed.length){h+=_sh('En gestión',managed.length)+'<div class="vstack">';managed.forEach(v=>{h+=vcardH(v);});h+='</div>';}
    }
  }
  res.innerHTML=h;
}
function renderList(el){
  if(!document.getElementById('flota-results')){
    const mode=_vListMode;
    el.innerHTML=`<div class="anim">
  <input type="text" id="searchFlotaInput" class="fx-s" placeholder="Buscar vehículo..." value="${esc(_searchFlota)}"
    oninput="_searchFlota=this.value;renderListBody()"/>
  <div class="fx-f fx-row">
    <button type="button" id="flFbtn" class="fbtn${(_filterVtype||_filterOwnership)?' on':''}" aria-expanded="${_flotaFiltersOpen}" onclick="_flotaFiltersOpen=!_flotaFiltersOpen;document.getElementById('flotaFilterPanel').style.display=_flotaFiltersOpen?'block':'none';this.setAttribute('aria-expanded',String(_flotaFiltersOpen))">
      ${ico('filter')} Filtros
    </button>
    <div class="vtog" role="group" aria-label="Vista">
      <button type="button" id="vtog-extended" onclick="_vListMode='extended';renderListBody()" aria-pressed="${mode==='extended'}" aria-label="Tarjetas">${ico('menu')}</button>
      <button type="button" id="vtog-compact" onclick="_vListMode='compact';renderListBody()" aria-pressed="${mode==='compact'}" aria-label="Lista">≡</button>
      <button type="button" id="vtog-grid" onclick="_vListMode='grid';renderListBody()" aria-pressed="${mode==='grid'}" aria-label="Cuadrícula">⊞</button>
    </div>
  </div>
  <div id="flotaFilterPanel" class="fx-fp" style="display:${_flotaFiltersOpen?'block':'none'}">
    <div class="q">Propiedad</div>
    <div class="pills">
      <button type="button" class="as-btn pill" id="vtp-own-all" onclick="setFlotaOwnership('')" aria-pressed="${!_filterOwnership}">Todos</button>
      <button type="button" class="as-btn pill" id="vtp-own-own" onclick="setFlotaOwnership('own')" aria-pressed="${_filterOwnership==='own'}">${ico('car')} Propio</button>
      <button type="button" class="as-btn pill" id="vtp-own-managed" onclick="setFlotaOwnership('managed')" aria-pressed="${_filterOwnership==='managed'}">${ico('handshake')} Gestión</button>
    </div>
    <div class="q">Tipo de vehículo</div>
    <div class="pills">
      <button type="button" class="as-btn pill" id="vtp-all" onclick="setFlotaVtype('')" aria-pressed="${!_filterVtype}">Todos</button>
      ${VTYPES.map(t=>`<button type="button" class="as-btn pill" id="vtp-${t.id}" onclick="setFlotaVtype('${escJs(t.id)}')" aria-pressed="${_filterVtype===t.id}">${ico(t.icon)} ${t.label}</button>`).join('')}
    </div>
  </div>
  <div id="flota-results"></div></div>${_isDesk()?'</div><div id="flota-right-panel">'+buildFlotaRightPanel()+'</div></div>':''}`;
  }
  renderListBody();
}

// ═══════════════════════════════════════════════════════════ DETAIL
function renderDetail(el){
  const v=gV();if(!v){nav('vehicles');return;}
  const isM=v.vtype==='managed';
  // Cabecera del coche en una línea (el nombre y la matrícula ya están en la barra, D1): punto + tipo · modelo · año · chip GESTIÓN (solo en gestión); pestañas en selector segmentado
  let h=`<div class="anim"><button type="button" class="as-btn back fl-back" onclick="goBack()"><span style="font-size:18px">${ico('arrow-left')}</span>Volver</button>
  <div class="fl-hd"><span class="dh-cl"><i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i><span class="q">${vtypeLabel(v.vehicle_type||'turismo')}</span></span><span class="d-meta">${[v.model,v.year].filter(Boolean).map(x=>esc(x)).join(' · ')}</span>${isM?'<span class="chip">'+ico('handshake')+' Gestión</span>':''}</div>
  <div class="d-seg fl-tabs" role="group" aria-label="Ficha del vehículo">
    <button type="button" aria-pressed="${AT==='calendar'}" onclick="switchTab('calendar')">${ico('calendar')} Alquileres</button>
    <button type="button" aria-pressed="${AT==='finances'}" onclick="switchTab('finances')">${ico('euro')} Finanzas</button>
    <button type="button" aria-pressed="${AT==='info'}" onclick="switchTab('info')">${ico('info')} Info</button>
  </div>`;
  if(AT==='calendar')h+=renderCal(v);
  else if(AT==='finances')h+=renderFin(v);
  else h+=renderInfo(v);
  h+='</div>';el.innerHTML=h;
  _gxMount(v.id);
}
function switchTab(t){AT=t;renderDetail(document.getElementById('PC'));document.getElementById('mainPage').scrollTop=0;}

// ═══════════════════════════════════════════════════════════ CALENDAR TAB
function renderCal(v){
  const today=new Date();
  const firstDay=new Date(calY,calM,1).getDay();
  const dim=new Date(calY,calM+1,0).getDate();
  const offset=(firstDay+6)%7;
  const isD=_isDesk();
  const monthKey=calY+'-'+String(calM+1).padStart(2,'0');

  let rC=0;
  rC=new Set((v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).flatMap(_daysInBooking).filter(k=>k.slice(0,7)===monthKey)).size;

  const dayBars={};
  (v.bookings||[]).forEach(b=>{
    const col=safeColor(b.cancelled?'var(--border2)':({amovens:'var(--plat-amovens)',getaround:'var(--plat-getaround)',sinapp:'var(--plat-sinapp)'}[_platK(b.platform)]||'var(--plat-otra)')); // barra de «alquilado» con el color de la plataforma
    _eachDate(b.startDate,b.endDate).forEach(k=>{
      if(!dayBars[k])dayBars[k]=[];
      dayBars[k].push({col,isStart:k===b.startDate,isEnd:k===b.endDate,id:b.id,startDate:b.startDate,startTime:b.startTime||'09:00',endTime:b.endTime||'09:00',client:b.clientName||'',cancelled:b.cancelled});
    });
  });

  // ── Mini calendar ─────────────────────────────────────────────────────
  const miniCal=`<div>
    <div class="cal-hd">
      <button type="button" class="dh-rb" onclick="calPrev()" aria-label="Mes anterior">‹</button>
      <div class="cal-m">
        <b>${MON_ES[calM]} ${calY}</b>
        <span class="q ac">${rC} días alquilados</span>
      </div>
      <button type="button" class="dh-rb" onclick="calNext()" aria-label="Mes siguiente">›</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-bottom:2px">
      ${['L','M','X','J','V','S','D'].map(d=>`<div class="cal-wd">${d}</div>`).join('')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px">
      ${'<div></div>'.repeat(offset)}
      ${Array.from({length:dim},(_,i)=>i+1).map(d=>{
        const k=dKey(d),s=dayStatus(v,k);
        const isT=d===today.getDate()&&calM===today.getMonth()&&calY===today.getFullYear();
        const bars=dayBars[k]||[];
        let bd='var(--border)',sc='';
        if(s==='maintenance'){bd='var(--info-b)';sc=' m';}
        else if(s==='blocked'){bd='var(--err-b)';sc=' b';}
        const fn=s==='rented'?`showBooking('${escJs(k)}')`:`toggleDay('${escJs(k)}')`;
        const lineHtml=bars.slice(0,3).map((b,i)=>{
          let lp=0,rp=0;
          if(b.isStart){const t=b.startTime.split(':');lp=Math.round((parseInt(t[0])*60+parseInt(t[1]||0))/(24*60)*100);}
          if(b.isEnd){const t=b.endTime.split(':');rp=100-Math.round((parseInt(t[0])*60+parseInt(t[1]||0))/(24*60)*100);}
          const rL=b.isStart?'3px':'0';const rR=b.isEnd?'3px':'0';
          const top=50-(bars.length-1)*3+i*6;
          return `<div style="position:absolute;top:calc(${top}% - 2px);left:${lp}%;right:${rp}%;height:3px;background:${safeColor(b.col)};border-radius:${rL} ${rR} ${rR} ${rL}"></div>`;
        }).join('');
        return `<button type="button" class="as-btn tap44 calcell${isT?' t':''}${sc}" onclick="${fn}" style="border-color:${isT?'var(--amber)':bd}">
          <span class="cal-d">${d}</span>
          ${lineHtml}
        </button>`;
      }).join('')}
    </div>
    <div class="cal-lg" aria-label="Colores por plataforma">
      <span><i style="background:var(--plat-amovens)"></i>Amovens</span><span><i style="background:var(--plat-getaround)"></i>Getaround</span><span><i style="background:var(--plat-sinapp)"></i>Sin app</span><span><i style="background:var(--plat-otra)"></i>Otra</span>
    </div>
    <div class="cal-mp">
      <span class="q">Marcar días</span>
      ${Object.entries(MAN_ST).map(([k,cv])=>`<button type="button" class="manpill mp-${k==='blocked'?'b':'m'}" onclick="setManSel('${escJs(k)}')" aria-pressed="${calSel===k}">${cv.label}</button>`).join('')}
      <button type="button" class="btn-sec tap44 bl-rg" id="blRangoBtn" onclick="openBloqueoRango()">${ico('calendar')} Varios días…</button>
    </div>
  </div>`;

  // ── Booking list — current month + multi-month bookings ───────────────
  const allBk=(v.bookings||[]).filter(b=>{
    // Include if booking overlaps with current month
    return b.startDate.slice(0,7)===monthKey||b.endDate.slice(0,7)===monthKey||
      (b.startDate<monthKey+'-01'&&b.endDate>monthKey+'-31');
  }).slice().sort((a,b2)=>b2.startDate.localeCompare(a.startDate));

  let listHtml='';
  if(!allBk.length){
    listHtml=('<div class="d-empty fl-em">'+ico('calendar')+'<h3>Sin alquileres este mes</h3><p>Pulsa «Nuevo alquiler» o cambia de mes.</p></div>');
  } else {
    allBk.forEach(b=>{
      const dur=_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),'c');
      if(b.paid&&!b.cobrado)b.cobrado=true; // normalize legacy field
      const _cb=_bkCobro(b); // #137: estado del cobro (cantidad recibida frente al total), el mismo de la ficha y de «Por cobrar»
      const p=PLATS[b.platform]||{label:b.platform||'Sin app',icon:ico('handshake')};
      // ── Estado basado en toggles reales ──────────────────────────────────
      const _todayS=todayStr();
      const _tomorrowS=addDays(_todayS,1);
      let col,lbl;
      if(b.cancelled){
        col='var(--text2)';lbl=(ico('ban')+' Cancelado');
      } else if(!b.delivered){
        col='var(--blue)';lbl=(ico('calendar')+' Programado');
      } else if(b.returned){
        if(_cb.falta>0&&!_cb.plat){col='var(--color-warn)';lbl=(ico('hourglass')+(_cb.st==='par'?' Parcial':' Pendiente de cobro'));}
        else{col='var(--text3)';lbl=(ico('check-circle')+' Finalizado');}
      } else {
        // Entregado pero no devuelto = en curso
        if(b.endDate===_todayS){col='var(--color-warn)';lbl=(ico('alert')+' Termina hoy');}
        else if(b.endDate===_tomorrowS){col='var(--color-warn)';lbl=(ico('clock')+' Termina mañana');}
        else{col='var(--green)';lbl=(ico('car')+' En curso');}
      }
      const total=_bookingClientTotal(b);
      const kmInfo=b.kmStart&&b.kmEnd?_kmTxt(Math.abs((b.kmEnd||0)-(b.kmStart||0))):'';
      const multiMonth=b.startDate.slice(0,7)!==b.endDate.slice(0,7);
      const bId=b.id, bSd=b.startDate;
      listHtml+=
        '<div class="fl-bk" onclick="showBookingById(\''+escJs(bId)+'\')" role="button" tabindex="0">'+
        // Fila fina: cliente e importe · fechas y horas con la duración, estado (chip con icono) · teléfono o plataforma
        '<div class="fl-bh"><span class="t">'+esc(b.clientName||'Sin nombre')+'</span><b>'+fmtF(total)+'</b></div>'+
        '<div class="fl-bs"><span>'+esc(fmtDMY(b.startDate).slice(0,5))+(b.startTime?' '+esc(b.startTime):'')+' → '+esc(fmtDMY(b.endDate).slice(0,5))+(b.endTime?' '+esc(b.endTime):'')+' · '+dur+'</span><span class="chip" style="color:'+safeColor(col)+'">'+lbl+'</span></div>'+
        '<div class="fl-bm">'+esc(b.clientPhone?_sxM('tel',b.clientPhone):p.label)+(b.clientPhone?' · '+esc(p.label):'')+(multiMonth?' · +2 meses':'')+(total>Number(b.amount||0)?' · '+fmtF(b.amount)+' base':'')+'</div>'+
        // Action buttons
        '<div class="g8 ck-a">'+
          '<button class="tap44'+(b.delivered?' on ok':'')+'" onclick="event.stopPropagation();Promise.resolve(toggleDelivery(\''+escJs(bId)+'\')).then(()=>renderDetail(document.getElementById(\'PC\')))">'+
            (b.delivered?(ico('car')+' Entregado'):(ico('car')+' Entregar'))+'</button>'+
          '<button class="tap44'+(b.returned?' on ok':'')+'" onclick="event.stopPropagation();toggleReturn(\''+escJs(bId)+'\')">'+
            (b.returned?(ico('check-circle')+' Devuelto'):(ico('key')+' Devolver'))+'</button>'+
          '<button class="tap44'+(_cb.st==='cob'?' on ok':'')+'" onclick="event.stopPropagation();Promise.resolve(togglePayStatus(\''+escJs(bId)+'\')).then(()=>renderDetail(document.getElementById(\'PC\')))">'+
            (_cb.st==='cob'?(ico('coins')+' Cobrado'):(ico('coins')+' Cobrar'))+'</button>'+
        '</div>'+
        // Km, fianza y cobros: líneas mono finas
        // Km incluidos (al vuelo, hasta el fin vigente: con las ampliaciones; solo Sin app) y, con km de vuelta, los recorridos
        (()=>{const _ki=_bkKmShow(b)?_bkKmInc(v,b):undefined;
          const _inc=_ki===undefined?'':_ki===null?'<span>'+ico('infinity')+' Km ilimitados</span>':'<span>'+ico('odometer')+' '+_kmTxt(_ki)+' incl.</span>';
          const _rec=kmInfo?'<span>'+(_inc?'':ico('odometer')+' ')+kmInfo+' recorridos</span>':'';
          return _inc||_rec?'<div class="fl-bl fl-km">'+_inc+_rec+'</div>':'';})()+
        (()=>{
          const _ab=Number(b.abonoReserva||0);
          const _fi=Number(b.fianza||0);
          if(!_ab&&!_fi)return '';
          const _tt=_bookingClientTotal(b)-_fzRetInc(b)+_fi; // #195: lo retenido ya está en la fianza
          const _pd=_cb.falta; // #137: lo que falta del alquiler (la fianza va aparte), como la ficha y «Por cobrar»
          let row='';
          if(_fi>0)row+='<div class="fl-bl">'
            +('<span>'+ico('lock')+' Fianza: ')+fmtF(_fi)+'</span>'
            +'<span>Total c/fianza: '+fmtF(_tt)+'</span>'
            +'</div>';
          if(_ab>0)row+='<div class="fl-bl">'
            +('<span style="color:var(--color-ok)">'+ico('card')+' Recibido: ')+fmtF(_ab)+'</span>'
            +(_pd>0
              ?'<span style="color:var(--color-warn)">Pendiente: '+fmtF(_pd)+'</span>'
              :('<span style="color:var(--color-ok)">'+ico('check')+' Liquidado</span>'))
            +'</div>';
          return row;
        })()+
        '</div>';
    });
  }

  // ── Final layout ──────────────────────────────────────────────────────
  const calPanel=`
  <button class="btn-pri fl-nr" onclick="openNewRental()">${ico('car')} Nuevo alquiler</button>
  ${isD
    ? `<div style="display:grid;grid-template-columns:33% 1fr;gap:16px;align-items:start">
        <div style="position:sticky;top:16px">${miniCal}</div>
        <div style="max-height:calc(100vh - 180px);overflow-y:auto;padding-right:4px">
          <div class="al-h fl-lh"><h3>Alquileres de ${MON_ES[calM].toLowerCase()}</h3><span class="q">${String(allBk.length).padStart(2,'0')}</span></div>
          <div class="fl-bl0">${listHtml}</div>
        </div>
      </div>`
    : `<div>
        <div class="d-card cal-card">${miniCal}</div>
        <div class="al-h fl-lh"><h3>Alquileres de ${MON_ES[calM].toLowerCase()}</h3><span class="q">${String(allBk.length).padStart(2,'0')}</span></div>
        <div class="fl-bl0">${listHtml}</div>
      </div>`
  }`;

  return calPanel;
}


function isDayManual(dateStr){
  const v=gV();if(!v)return false;
  return !!(v.manual&&v.manual[dateStr]);
}


function dKey(d){return calY+'-'+String(calM+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function setManSel(k){calSel=k;renderDetail(document.getElementById('PC'));}
function calPrev(){if(calM===0){calM=11;calY--;}else calM--;renderDetail(document.getElementById('PC'));}
function calNext(){if(calM===11){calM=0;calY++;}else calM++;renderDetail(document.getElementById('PC'));}

// ── PR 11 · Alertas agrupadas por coche, con «Hecho» y «Recordármelo en una semana» ──
function _alActs(a){
  const v=escJs(a.vid),k=escJs(a.key||'');
  return '<div class="al-ac">'
    +'<button type="button" class="btn-sec tap44 al-bh" onclick="event.stopPropagation();openMantHecho(\''+v+'\',\''+k+'\')" aria-label="Hecho: '+esc(a.label)+' · '+esc(a.vname)+'">'+ico('check')+' Hecho</button>'
    +'<button type="button" class="btn-sec tap44 al-bs" onclick="event.stopPropagation();alertSnooze(\''+v+'\',\''+k+'\')" aria-label="Recordármelo en una semana: '+esc(a.label)+' · '+esc(a.vname)+'">'+ico('clock')+' Recordármelo en una semana</button>'
    +'</div>';
}
function alertSnooze(vid,key){
  const v=V.find(x=>x.id===vid);if(!v||!AL_SNZ_KEYS.includes(key))return;
  if(!v.alertSnooze||typeof v.alertSnooze!=='object'||Array.isArray(v.alertSnooze))v.alertSnooze={};
  v.alertSnooze[key]=addDays(todayStr(),7);
  save();render();
  _saveToast('Te lo recordaré el '+fmtDMY(v.alertSnooze[key])+'. Mientras tanto lo verás en la ficha del coche.','ok');
}
function alertUnsnz(vid,key){
  const v=V.find(x=>x.id===vid);if(!v)return;
  _alSnzClear(v,key);save();
  if(AV===vid)renderDetail(document.getElementById('PC'));else render();
}

// ── PR 11 · «Mantenimiento hecho» en un solo paso (M3) ──
const MH_TIPOS=[['itv','ITV'],['seguro','Seguro'],['revision','Revisión / aceite'],['otro','Otro']];
const MH_CAT={itv:'ITV',seguro:'Seguro',revision:'Mantenimiento periódico',otro:'Mantenimiento'};
let _mhVid=null,_mhTipo='revision';
function openMantHecho(vid,key){
  const v=V.find(x=>x.id===vid);if(!v)return;
  _mhVid=vid;
  _mhTipo=key==='itv'?'itv':key==='seguro'?'seguro':'revision';
  const man=v.vtype==='managed'&&v.ownerId;
  const km=Number(v.km)||0;
  const lblNext={itv:'Próxima ITV (fecha)',seguro:'Próximo vencimiento del seguro (fecha)',revision:'Próxima revisión (fecha)',otro:'Próxima revisión (fecha)'};
  openSheet(`<div class="stitle">${ico('wrench')} Mantenimiento hecho</div>
    <div class="ssub">${esc(v.name)}${v.plate?' · '+esc(v.plate):''} · apunta en un solo paso la fecha, los km, la próxima revisión y el gasto</div>
    <div class="d-f"><label class="q" for="mhTipo">Tipo</label><select id="mhTipo" onchange="_mhTipoChg()">${MH_TIPOS.map(([k,l])=>`<option value="${k}"${k===_mhTipo?' selected':''}>${l}</option>`).join('')}</select></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="mhFecha">Fecha</label><input id="mhFecha" type="date" value="${esc(todayStr())}"/></div>
      <div class="d-f"><label class="q" for="mhKm">Km actuales</label><input id="mhKm" type="text" inputmode="numeric" value="${km?km:''}" placeholder="Km del coche"/><div class="d-hint">${km?'Ahora: '+km.toLocaleString('es-ES')+' km. ':''}Si es mayor, se actualiza el cuentakilómetros.</div></div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="mhNext" id="mhNextL">${lblNext[_mhTipo]}</label><input id="mhNext" type="date"/><div class="d-hint">Opcional</div></div>
      <div class="d-f" id="mhNextKmW"><label class="q" for="mhNextKm">Próxima revisión (km)</label><input id="mhNextKm" type="text" inputmode="numeric" placeholder="Ej: 108000"/><div class="d-hint">Opcional, solo para el historial</div></div>
    </div>
    <div class="al-h" style="margin-top:6px"><h3>Gasto</h3><span class="q">opcional</span></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="mhImp">Importe</label><div class="d-pre"><span>€</span><input id="mhImp" type="number" step="0.01" min="0" placeholder="0.00" inputmode="decimal"/></div></div>
      <div class="d-f"><label class="q" for="mhNota">Nota o taller</label><input id="mhNota" placeholder="Opcional" autocomplete="off"/></div>
    </div>
    ${man?`<p class="d-note mh-own" id="mhOwn">${ico('handshake')} Coche en gestión: el mantenimiento, las reparaciones, la ITV y el seguro los paga el propietario. Este gasto queda anotado en el coche, pero no se descuenta en su liquidación ni cuenta como gasto tuyo en Negocio.</p>`:''}
    <p class="d-hint" id="mhRev">${_mhTipo==='revision'?'Al guardar, los km actuales quedan como km del último mantenimiento y el aviso por km vuelve a contar desde aquí.':''}</p>
    <div class="d-acts al-end"><button class="btn-pri tap44" onclick="saveMantHecho()">${ico('save')} Guardar</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
  _mhTipoChg();
}
function _mhTipoChg(){
  const s=document.getElementById('mhTipo');if(!s)return;
  _mhTipo=s.value;
  const l=document.getElementById('mhNextL');
  if(l)l.textContent={itv:'Próxima ITV (fecha)',seguro:'Próximo vencimiento del seguro (fecha)'}[_mhTipo]||'Próxima revisión (fecha)';
  const w=document.getElementById('mhNextKmW');if(w)w.style.display=(_mhTipo==='itv'||_mhTipo==='seguro')?'none':'';
  const r=document.getElementById('mhRev');if(r)r.textContent=_mhTipo==='revision'?'Al guardar, los km actuales quedan como km del último mantenimiento y el aviso por km vuelve a contar desde aquí.':'';
}
function saveMantHecho(){
  const v=V.find(x=>x.id===_mhVid);if(!v)return;
  const g=id=>{const e=document.getElementById(id);return e?String(e.value||'').trim():'';};
  const tipo=MH_TIPOS.some(t=>t[0]===g('mhTipo'))?g('mhTipo'):'revision';
  const fecha=safeDate(g('mhFecha'))||todayStr();
  const kmRaw=g('mhKm');
  const km=kmRaw?_parseKm(kmRaw):null;
  if(kmRaw&&(!_kmOrAlert(km)||km<0)){if(km<0)uiAlert('Km no válidos');return;}
  const nextKmRaw=(tipo==='revision'||tipo==='otro')?g('mhNextKm'):'';
  const nextKm=nextKmRaw?_parseKm(nextKmRaw):null;
  if(nextKmRaw&&!_kmOrAlert(nextKm))return;
  const next=safeDate(g('mhNext'))||'';
  const impRaw=g('mhImp').replace(',','.');
  const imp=impRaw?parseFloat(impRaw):0;
  if(impRaw&&(!isFinite(imp)||imp<0)){uiAlert('Introduce un importe válido');return;}
  const nota=g('mhNota');
  // Cuentakilómetros: solo sube
  if(km!=null&&km>(Number(v.km)||0))v.km=km;
  if(tipo==='itv'){if(next)v.itv_date=next;_alSnzClear(v,'itv');}
  else if(tipo==='seguro'){if(next)v.insurance_date=next;_alSnzClear(v,'seguro');}
  else if(tipo==='revision'){
    const base=km!=null?km:(Number(v.km)||0);
    if(base>0)v.maint_km=String(base);
    if(next)v.maint_date=next;
    _alSnzClear(v,'revision');_alSnzClear(v,'km');
  }
  if(imp>0){
    if(!v.finances)v.finances=[];
    const e={id:uid(),type:'expense',date:fecha,category:MH_CAT[tipo],amount:Math.round(imp*100)/100,description:nota};
    if(tipo==='revision'||tipo==='otro'){
      e.maint={work:nota||MH_TIPOS.find(t=>t[0]===tipo)[1],km:km!=null?km:null,nextKm:nextKm||null,nextDate:next,shop:nota};
    }
    v.finances.push(e);
  }
  save();closeSheet();
  if(AV===v.id)renderDetail(document.getElementById('PC'));else render();
  _saveToast('Mantenimiento guardado'+(imp>0?' con su gasto de '+fmt(imp):'')+'.','ok');
}
// ── PR 11 · Bloquear varios días seguidos (M4) ──
const BL_MAX_DIAS=366;
function openBloqueoRango(){
  const v=gV();if(!v)return;
  const mm=calY+'-'+String(calM+1).padStart(2,'0');
  const hoy=todayStr();
  const desde=hoy.slice(0,7)===mm?hoy:mm+'-01';
  openSheet(`<div class="stitle">${ico('calendar')} Bloquear varios días</div>
    <div class="ssub">${esc(v.name)} · marca o libera de una vez todos los días desde una fecha hasta otra</div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="blDesde">Desde</label><input id="blDesde" type="date" value="${esc(desde)}"/></div>
      <div class="d-f"><label class="q" for="blHasta">Hasta</label><input id="blHasta" type="date" value="${esc(desde)}"/></div>
    </div>
    <div class="d-f"><span class="q" id="blTipoL">Marcar como</span><div class="d-seg" role="group" aria-labelledby="blTipoL">
      <button type="button" class="tap44" id="blM" aria-pressed="${calSel!=='blocked'}" onclick="_blTipo('maintenance')">Mantenimiento</button>
      <button type="button" class="tap44" id="blB" aria-pressed="${calSel==='blocked'}" onclick="_blTipo('blocked')">Bloqueado</button></div></div>
    <p class="d-hint">Los días con un alquiler no se cambian: se quedan como están y se te avisa. Para marcar o quitar un solo día, sigue tocando el día en el calendario.</p>
    <div id="blMsg" class="d-hint" role="status"></div>
    <div class="d-acts al-end"><button class="btn-pri tap44" id="blGo" onclick="aplicarBloqueoRango(false)">${ico('check')} Marcar días</button>
    <button class="btn-sec tap44" id="blUn" onclick="aplicarBloqueoRango(true)">${ico('undo')} Desbloquear rango</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}
function _blTipo(t){const m=document.getElementById('blM'),b=document.getElementById('blB');if(m)m.setAttribute('aria-pressed',String(t==='maintenance'));if(b)b.setAttribute('aria-pressed',String(t==='blocked'));}
function aplicarBloqueoRango(quitar){
  const v=gV();if(!v)return;
  const msg=t=>{const m=document.getElementById('blMsg');if(m){m.textContent=t;m.classList.add('err');}else uiAlert(t);};
  const a=safeDate((document.getElementById('blDesde')||{}).value||''),b=safeDate((document.getElementById('blHasta')||{}).value||'');
  if(!a||!b){msg('Elige la fecha de inicio y la de fin.');return;}
  if(b<a){msg('La fecha de fin tiene que ser igual o posterior a la de inicio.');return;}
  const dias=_eachDate(a,b);
  if(dias.length>BL_MAX_DIAS){msg('El rango es demasiado largo: como mucho '+BL_MAX_DIAS+' días cada vez.');return;}
  const tipo=(document.getElementById('blB')||{}).getAttribute&&document.getElementById('blB').getAttribute('aria-pressed')==='true'?'blocked':'maintenance';
  if(!v.calendar)v.calendar={};
  const rs=rentedSet(v);
  const ocupados=dias.filter(k=>rs.has(k));
  const libres=dias.filter(k=>!rs.has(k));
  let n=0;
  libres.forEach(k=>{
    if(quitar){if(v.calendar[k]==='maintenance'||v.calendar[k]==='blocked'){delete v.calendar[k];n++;}}
    else if(v.calendar[k]!==tipo){v.calendar[k]=tipo;n++;}
  });
  save();closeSheet();renderDetail(document.getElementById('PC'));
  const et=tipo==='blocked'?'bloqueados':'en mantenimiento';
  let t=quitar?(n?n+' día'+(n>1?'s':'')+' desbloqueado'+(n>1?'s':'')+'.':'No había días bloqueados en ese rango.'):(n+' día'+(n===1?'':'s')+' marcado'+(n===1?'':'s')+' '+et+'.');
  if(ocupados.length)t+=' '+ocupados.length+' día'+(ocupados.length>1?'s':'')+' con alquiler no se ha'+(ocupados.length>1?'n':'')+' cambiado ('+ocupados.slice(0,4).map(fmtDMY).join(', ')+(ocupados.length>4?'…':'')+').';
  _saveToast(t,ocupados.length?'warn':'ok');
}

function toggleDay(k){const v=gV();if(!v)return;if(!v.calendar)v.calendar={};const cur=v.calendar[k]||'available';if(cur===calSel)delete v.calendar[k];else v.calendar[k]=calSel;save();renderDetail(document.getElementById('PC'));}
// Abre la ficha de cualquier alquiler por su ID, independientemente del vehículo activo
function showBookingById(bookingId){
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb)return;
  AV=_bv.id; // asegura que el vehículo activo es el correcto
  showBooking(_bb.startDate,bookingId);
}
function showBooking(k,_overrideId){
  const v=gV();if(!v)return;
  // Busca por ID (override o si k es un ID), luego por fecha (incluye devueltos para ver historial)
  const b=(_overrideId&&(v.bookings||[]).find(b=>b.id===_overrideId))
         ||(v.bookings||[]).find(b=>b.id===k)
         ||(v.bookings||[]).find(b=>!b.returned&&k>=b.startDate&&k<=b.endDate)
         ||(v.bookings||[]).find(b=>k>=b.startDate&&k<=b.endDate);
  if(!b)return;
  const p=PLATS[b.platform];const dur=_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime));
  // Estado → chip y UN botón principal (D5). Solo presentación: los onclick son los mismos de los botones de siempre
  const _id=escJs(b.id),_hoy=todayStr();
  const _cb=_bkCobro(b); // #137: «Por cobrar» si falta cobro del alquiler (no en Amovens/Getaround, que cobra la plataforma)
  const _st=b.cancelled?'can':b.returned?((_cb.falta>0&&!_cb.plat)?'cob':'fin'):(b.startDate>_hoy?'pro':(!b.delivered&&b.startDate===_hoy)?'ent':'cur');
  const _stChip={pro:'<span class="chip chip-blue">Próximo</span>',ent:'<span class="chip chip-warn">Entrega hoy</span>',cur:'<span class="chip chip-green">En curso</span>',cob:'<span class="chip chip-err">Por cobrar</span>',fin:'<span class="chip chip-gray">Terminado</span>',can:'<span class="chip chip-gray">Cancelado</span>'}[_st];
  const _pri={pro:[`closeSheet();openContractForm('${escJs(v.id)}','${_id}')`,'doc','Contrato'],
    ent:[`toggleDelivery('${_id}');closeSheet();renderDetail(document.getElementById('PC'))`,'car','Marcar entregado'],
    cur:[`toggleReturn('${_id}')`,'key','Registrar devolución'],
    cob:[`_cbFill('${_id}','alq')`,'coins','Cobrar '+fmtF(_cb.falta)], // #218: rellena lo que falta del alquiler en «Nuevo cobro» (se guarda con su forma)
    fin:[`generateReceiptPDF('${_id}')`,'receipt','Recibo']}[_st];
  // Total (Doto): el mismo _bookingClientTotal que antes se mostraba como «total» en Ingresos y gastos; céntimos en mono
  const _tV=_bookingClientTotal(b),_tS=fmtF(_tV).split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';
  const _PL='<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
  const _hasKm=!!(b.kmStart||b.kmEnd);
  openSheet(`<div class="d-ch al-ch"><span class="q ac">Detalle del alquiler</span><span class="sx-r">${_stChip}${_sxEye(b.clientPhone||b.clientDni)}</span></div>
    <div class="d-ct al-ct">${esc(b.clientName||'Sin cliente')}</div>
    <div class="d-meta al-mt6">${esc(v.name)} · ${esc(v.plate)}${b.clientPhone?' · '+_sx('tel',b.clientPhone):''}${b.clientDni?' · '+_sx('dni',b.clientDni):''}</div>
    ${_waBtns(_waPhB(b),'b',b.id)}
    ${b.cancelled?`<div class="al-cx">
      <div>${b.cancellation?.by==='client'?'Cancelado por el <strong>cliente</strong>':'Cancelado por <strong>DEIROS</strong>'}${b.cancellation?.date?' · '+esc(fmtDMY(safeDate(b.cancellation.date))):''}</div>
      ${(b.cancellation?.penalty>0)?`<div class="al-cxp" style="color:${b.cancellation.by==='client'?'var(--green)':'var(--amber)'}">Penalización ${fmtF(b.cancellation.penalty)} — ${b.cancellation.by==='client'?'a favor de DEIROS (ingreso)':_isAmvBk(b)?'cobrada por Amovens (coste)':'a favor del cliente (coste)'}</div>`:''}
      <button class="btn-sec" onclick="restoreBooking('${escJs(b.id)}')">${ico('undo')} Restablecer</button>
    </div>`:''}
    <div class="d-route al-rt">
      <div class="e"><span class="q">Inicio</span><b>${esc(b.startTime||'—')}</b><small>${esc(fmtDMY(b.startDate))}</small></div>
      <div class="l"><span class="chip no-dot">${esc(dur)}</span></div>
      <div class="e"><span class="q">Fin</span><b>${esc(b.endTime||'—')}</b><small>${esc(fmtDMY(b.endDate))}</small></div>
    </div>
    <div class="spec al-sp">
      <div${_hasKm?'':' class="w2"'}>Plataforma<b>${esc(p?.label||b.platform)}</b></div>
      ${_hasKm?`<div>Km entrega<b>${b.kmStart?esc(Number(b.kmStart).toLocaleString('es-ES')+' km'):'—'}</b></div>
      ${b.kmEnd?`<div>Km devolución<b>${esc(Number(b.kmEnd).toLocaleString('es-ES')+' km')}</b></div>`:''}
      ${(b.kmStart&&b.kmEnd)?`<div>Recorridos<b>${(b.kmEnd-b.kmStart).toLocaleString('es-ES')} km</b></div>`:''}`:''}
      ${!_bkKmShow(b)?'':(()=>{const k=_bkKmInc(v,b),am=(b.finance||[]).some(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci'));return '<div class="w2">Km incluidos<b>'+(k===null?'Ilimitados':esc(_kmTxt(k)))+'</b>'+(am&&k!==null?'<span class="dh-sub">con la ampliación</span>':'')+'</div>';})()}
    </div>
    ${b.notes?`<p class="d-note al-nt">${esc(b.notes)}</p>`:''}
    <div class="d-tot al-tot">
      <span class="q">Total</span>
      <div class="d-n n2${_tV<0?' neg':''}">${esc(_tE)}<small>${esc(_tD)}</small></div>
      <p>IVA incluido</p>
    </div>
    ${_pri?`<button class="btn-pri al-pri" onclick="${_pri[0]}">${ico(_pri[1])} ${_pri[2]}</button>`:''}
    <div class="al-tg" role="group" aria-label="Estado">
      <button class="${b.delivered?'on ok':''}" onclick="Promise.resolve(toggleDelivery('${escJs(b.id)}')).then(r=>{if(r!==false){closeSheet();renderDetail(document.getElementById('PC'))}})">${b.delivered?(ico('car')+' Entregado '+ico('check')):(ico('car')+' Marcar entregado')}</button>
      <button class="${b.returned?'on ok':''}" onclick="toggleReturn('${escJs(b.id)}')">${b.returned?(ico('check-circle')+' Devuelto '+ico('check')):(ico('key')+' Marcar devuelto')}</button>
    </div>
    ${(()=>{
      const _c=_bkCobro(b),_bid=escJs(b.id); // #137: una sola forma de cobrar, la cantidad recibida; «Todo» y «Solo alquiler» la escriben de un toque
      const _abono=_c.rec;
      const _cobSinImp=_c.old;
      const _fianza=_c.fz;
      const _totAlq=_c.alq;
      const _todo=Math.round((_totAlq+_fianza)*100)/100;
      const _hasFianza=_fianza>0;
      const _hasAbono=_abono>0||_hasFianza||_cobSinImp||(!!_c.plat&&_c.st==='pen');
      const _fT=_cbFalta(b); // #218: lo que falta (atajos que rellenan el importe)
      const _chip={cob:'<span class="chip chip-ok">'+ico('check-circle')+' Cobrado</span>',par:'<span class="chip chip-warn">'+ico('hourglass')+' Parcial</span>',
        pen:_c.plat?'<span class="chip chip-gray">'+ico('card')+' Lo cobra '+esc(_c.plat)+'</span>':'<span class="chip chip-warn">'+ico('hourglass')+' Pendiente</span>',nada:'<span class="chip chip-gray">Sin importe</span>'}[_c.st];
      return `<section class="al-s">
        <div class="al-h"><h3>Cobros y fianza</h3>${_chip}</div>
        <div class="d-f">${_cbFormHtml(b)}
          ${_fT.todo>0?`<div class="r2 al-two al-cq">
            <button type="button" class="tap44 btn-sec" onclick="_cbFill('${_bid}','todo')">Todo <b>${fmtF(_fT.todo)}</b></button>
            ${_hasFianza&&_fT.alq>0&&_fT.alq!==_fT.todo?`<button type="button" class="tap44 btn-sec" onclick="_cbFill('${_bid}','alq')">Solo alquiler <b>${fmtF(_fT.alq)}</b></button>`:''}
          </div>`:''}
          ${_cbListHtml(b)}
        </div>
        ${_hasAbono?`${(()=>{
          // Distribución: primero cubre el alquiler y luego la fianza; la fianza no cuenta para «Cobrado» ni para «Por cobrar»
          const _alqPend=_c.falta;
          const _fiaPag=_hasFianza?Math.max(0,Math.min(_abono-_c.cub,_fianza)):0;
          const _fiaPend=Math.max(0,_fianza-_fiaPag);
          const _plat0=!!_c.plat&&_c.st==='pen';
          return `<div class="spec al-sp">
              <div>Alquiler<b>${fmtF(_totAlq)}</b><span class="dh-sub" style="color:${_cobSinImp||_plat0?'var(--text2)':_alqPend===0?'var(--color-ok)':'var(--color-warn)'}">${_cobSinImp?'sin cantidad':_plat0?'lo cobra '+esc(_c.plat):_alqPend===0?(ico('check')+' cubierto'):'falta '+fmtF(_alqPend)}</span></div>
              ${_hasFianza?`<div>Fianza<b>${fmtF(_fianza)}</b><span class="dh-sub" style="color:${_fiaPend===0?'var(--color-ok)':'var(--text2)'}">${_fiaPend===0?(ico('check')+' incluida'):_fiaPag>0?'incluida '+fmtF(_fiaPag):'no incluida'}</span></div>`:''}
              <div${_hasFianza?' class="w2"':''}>Recibido<b style="color:var(--color-ok)">${_cobSinImp?'Cobrado':fmtF(_abono)}</b></div>
            </div>
            <div class="d-tot al-pd"><span class="q">Falta por cobrar</span><b style="color:${_cobSinImp||_plat0?'var(--text2)':_alqPend>0?'var(--red)':'var(--color-ok)'}">${_cobSinImp||_plat0?'—':fmtF(_alqPend)}</b>
              ${_cobSinImp?`<p>Marcado como cobrado sin cantidad. Toca «Todo» o escribe la cantidad, elige la forma y pulsa Guardar para registrarla.</p>`:''}
              ${_plat0?`<p>Lo cobra ${esc(_c.plat)}: no cuenta en «Por cobrar».</p>`:''}
              ${_hasFianza&&_fiaPend>0&&!_cobSinImp&&_fianzaStatus(b)==='pending'?`<p>Fianza: ${fmtF(_fiaPend)} no incluida en lo recibido. Si la cobras aparte, no hace falta apuntarla aquí.</p>`:''}
            </div>
            ${_abono>0||_cobSinImp?`<button type="button" class="tap44 btn-sec al-cq" onclick="_bkCobrar('${_bid}','cero')">${ico('undo')} Quitar cobro</button>`:''}`;
        })()}`:''}
        ${_hasFianza?(()=>{
          const _st=_fianzaStatus(b);
          const _L={pending:'Pendiente',returned:'Devuelta',retained:'Retenida',partial:'Retenida en parte'}[_st];
          const _C={pending:'chip-warn',returned:'chip-ok',retained:'chip-gray',partial:'chip-warn'}[_st];
          const _id=escJs(b.id);
          return `<div class="al-fz">
            <div class="al-fzs"><span class="q">Fianza reembolsable</span><span class="chip ${_C}">${_L}</span></div>
            ${_st==='retained'||_st==='partial'?`<div class="al-sm">Retenido ${fmtF(b.fianzaRetainedAmount)}${b.fianzaRetainedReason?' · '+esc(b.fianzaRetainedReason):''}</div>`:''}
            <div class="d-seg al-seg" role="group" aria-label="Estado de la fianza">
              <button type="button" aria-pressed="${_st==='pending'}"${_st!=='pending'?` onclick="setBookingFianzaStatus('${_id}','pending')"`:''}>Pendiente</button>
              <button type="button" aria-pressed="${_st==='returned'}"${_st!=='returned'?` onclick="setBookingFianzaStatus('${_id}','returned')"`:''}>Devuelta</button>
              <button type="button" aria-pressed="${_st==='retained'}"${_st!=='retained'?` onclick="retainFianzaFull('${_id}')"`:''}>Retenida</button>
            </div>
            <details class="d-acc al-acc"${_st==='partial'?' open':''}><summary><span class="t">Retener una parte</span>${_PL}</summary><div>
              <div class="al-fzr">
                <div class="d-pre"><span>€</span><input id="fzAmt_${esc(b.id)}" type="number" min="0" step="0.01" inputmode="decimal" value="${_st==='partial'?esc(b.fianzaRetainedAmount):''}" placeholder="Importe"/></div>
                <input id="fzRsn_${esc(b.id)}" type="text" maxlength="300" value="${_st==='partial'?esc(b.fianzaRetainedReason||''):''}" placeholder="Motivo"/>
              </div>
              <button class="tap44 btn-dang" onclick="retainFianzaPart('${_id}')">Retener parte</button>
            </div></details>
          </div>`;
        })():''}
      </section>`;
    })()}
    ${_ivaFichaHtml(b)}
    ${(()=>{
      const fi=b.finance||[];const fI=fi.filter(f=>f.type==='income'&&!f._autoExtra);const fE=fi.filter(f=>f.type==='expense');
      const tI=fI.reduce((s,f)=>s+Number(f.amount),0);const tE=fE.reduce((s,f)=>s+Number(f.amount),0);
      const fmt2=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n);
      let h='<section class="al-s"><div class="al-h"><h3>Ingresos y gastos</h3>'
        +'<button type="button" onclick="repairBookingFinances(\''+escJs(b.id)+('\')" title="Sincronizar finanzas del vehículo" class="as-btn as-btn-in bk-sync">'+ico('repeat')+'</button></div>')
        +'<div class="al-l">'
        +'<div class="al-li"><span>Base alquiler</span><b>+'+fmt2(b.amount)+'</b></div>'
        +(()=>{
          const _autoExtraSum=(b.finance||[]).filter(f=>f._autoExtra).reduce((s,f)=>s+Number(f.amount),0);
          const _extrasArrSum=(b.extras||[]).reduce((s,e)=>s+Number(e.amount||0),0);
          const _extTotal=_autoExtraSum>0?_autoExtraSum:_extrasArrSum;
          return _extTotal>0?'<div class="al-li"><span>Extras contrato</span><b>+'+fmt2(_extTotal)+'</b></div>':'';
        })();
      if(fI.length){h+='<span class="q ok al-q">Ingresos adicionales</span>';fI.forEach(f=>{h+='<div class="al-mv"><div class="t">'+esc(f.concept)+'<span>'+esc(fmtDMY(f.date))+(f.notes?' · '+esc(f.notes):'')+'</span></div><b class="ok">+'+fmt2(f.amount)+'</b><button type="button" onclick="delBookingFinance(\''+escJs(b.id)+'\',\''+escJs(f.id)+'\')" role="button" aria-label="Borrar movimiento" class="as-btn as-btn-in al-x">×</button></div>';});h+='<div class="al-st ok">Total: +'+fmt2(tI)+'</div>';}
      if(fE.length){h+='<span class="q err al-q">Gastos</span>';fE.forEach(f=>{h+='<div class="al-mv"><div class="t">'+esc(f.concept)+'<span>'+esc(fmtDMY(f.date))+(f.notes?' · '+esc(f.notes):'')+'</span></div><b class="err">-'+fmt2(f.amount)+'</b><button type="button" onclick="delBookingFinance(\''+escJs(b.id)+'\',\''+escJs(f.id)+'\')" role="button" aria-label="Borrar movimiento" class="as-btn as-btn-in al-x">×</button></div>';});h+='<div class="al-st err">Total: -'+fmt2(tE)+'</div>';}
      h+='</div><div class="d-tot al-res">'
        +'<span class="q">Resultado del alquiler</span>'
        +(()=>{
          const _t=_bookingRealTotal(b);
          return '<b style="color:'+(_t>0?'var(--color-ok)':_t<0?'var(--red)':'var(--text)')+'">'+fmt2(_t)+'</b>';
        })()
        +'</div>';
      h+='<div class="d-acts"><div class="two">';
      h+='<button class="_bfbtn btn-sec" data-bfid="'+esc(b.id)+'" data-bftype="income">+ Ingreso adicional</button>';
      h+='<button class="_bfbtn btn-sec" data-bfid="'+esc(b.id)+'" data-bftype="expense">+ Gasto</button>';
      h+='</div></div></section>';return h;
    })()}
    ${b.delivered?`<section class="al-s" id="fxSec" data-bid="${esc(b.id)}"></section>`:''}
    ${b.delivered||b.danos?`<section class="al-s">${_dnHtml(b.id,'entrega','todo')}</section>`:''}
    ${_fiFichaHtml(b)}
    <section class="al-s">
      <div class="al-h"><h3>Más acciones</h3></div>
      <div class="d-acts"><div class="two al-two">
        <button class="btn-sec" onclick="editBooking('${escJs(b.id)}')">${ico('edit')} Editar</button>
        <button class="btn-sec" onclick="closeSheet();setTimeout(function(){openExtendBooking('${escJs(b.id)}');},200)">${ico('calendar')} Ampliar</button>
        ${_st!=='pro'?`<button class="btn-sec" onclick="closeSheet();openContractForm('${escJs(v.id)}','${escJs(b.id)}')">${ico('doc')} Contrato</button>`:''}
        ${_st!=='fin'?`<button class="btn-sec" onclick="generateReceiptPDF('${escJs(b.id)}')">${ico('receipt')} Recibo</button>`:''}
        <button class="btn-sec${_st!=='pro'&&_st!=='fin'?' al-w':''}" onclick="_pdfSend('rc','${escJs(b.id)}')">${ico('send')} Enviar recibo</button>
        ${(!b.cancelled&&!b.cancellation&&safeDate(b.startDate)&&safeDate(b.endDate))?`<button type="button" class="btn-sec tap44 al-w ics-one" id="icsOneBtn" onclick="_icsExportBooking('${escJs(b.id)}')">${ico('calendar')} Añadir al calendario</button>`:''}
        ${(b.finance||[]).some(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci'))?`<button class="btn-sec al-w" onclick="generateExtensionPDF('${escJs(b.id)}')">${ico('clipboard')} Anexo de ampliación</button><button class="btn-sec al-w" onclick="_pdfSend('ax','${escJs(b.id)}')">${ico('send')} Enviar anexo</button>`:''}
      </div></div>
      <div class="al-dz">
        ${!b.cancelled?`<button class="btn-txt err" onclick="openCancelBooking('${escJs(b.id)}')">${ico('ban')} Cancelar alquiler</button>`:''}
        <button class="btn-txt err" onclick="deleteBooking('${escJs(b.id)}',this)">${ico('trash')} Eliminar</button>
      </div>
    </section>`);
  if(b.delivered)_fxFichaFill(b.id);
}

// ─── CANCELACIÓN DE ALQUILER ──────────────────────────────────────────────
function openCancelBooking(bookingId){
  const v=gV();if(!v)return;
  const b=(v.bookings||[]).find(x=>x.id===bookingId);if(!b)return;
  closeSheet();
  openSheet(`
    <div class="stitle">Cancelar alquiler</div>
    <div class="d-meta al-mb">${b.clientName?esc(b.clientName)+' · ':''}${esc(fmtDMY(b.startDate))} → ${esc(fmtDMY(b.endDate))}</div>

    <div class="d-f"><span class="q">¿Quién cancela?</span>
    <div class="d-seg" role="group" id="cancelByGroup">
      <button type="button" id="cancelByMe" aria-pressed="false" onclick="_setCancelBy('deiros')">${ico('home')} Yo (DEIROS)</button>
      <button type="button" id="cancelByClient" aria-pressed="false" onclick="_setCancelBy('client')">${ico('user')} El cliente</button>
    </div></div>

    <div class="d-f"><span class="q">¿Hay penalización?</span>
    <div class="d-seg" role="group">
      <button type="button" id="cancelPenNo" aria-pressed="false" onclick="_setCancelPenalty(false)">Sin penalización</button>
      <button type="button" id="cancelPenYes" aria-pressed="false" onclick="_setCancelPenalty(true)">Con penalización</button>
    </div></div>

    <div id="cancelPenaltyBlock" style="display:none">
      <div class="d-f"><label class="q" for="cancelPenaltyAmt">Importe de la penalización</label>
        <div class="d-pre"><span>€</span><input type="number" id="cancelPenaltyAmt" min="0" step="0.01" inputmode="decimal" placeholder="0,00"/></div>
        <div id="cancelPenaltyNote" class="d-hint" style="display:none"></div>
      </div>
    </div>

    <div class="d-acts al-end">
    <button onclick="submitCancelBooking('${escJs(bookingId)}')" class="btn-dang">
      ${ico('ban')} Confirmar cancelación
    </button>
    <button onclick="closeSheet()" class="btn-txt">Volver</button>
    </div>
  `);
  // Estado inicial
  window._cancelBy=null;
  window._cancelPenalty=false;
}

function _setCancelBy(who){
  window._cancelBy=who;
  const isDeiros=who==='deiros';
  const meBtn=document.getElementById('cancelByMe');
  const clBtn=document.getElementById('cancelByClient');
  if(meBtn)meBtn.setAttribute('aria-pressed',String(isDeiros));
  if(clBtn)clBtn.setAttribute('aria-pressed',String(!isDeiros));
  // Actualizar nota de penalización si ya está visible
  _updateCancelPenaltyNote();
}

function _setCancelPenalty(hasPenalty){
  window._cancelPenalty=hasPenalty;
  const noBtn=document.getElementById('cancelPenNo');
  const yesBtn=document.getElementById('cancelPenYes');
  const block=document.getElementById('cancelPenaltyBlock');
  if(noBtn)noBtn.setAttribute('aria-pressed',String(!hasPenalty));
  if(yesBtn)yesBtn.setAttribute('aria-pressed',String(hasPenalty));
  if(block) block.style.display=hasPenalty?'block':'none';
  _updateCancelPenaltyNote();
}

function _updateCancelPenaltyNote(){
  const note=document.getElementById('cancelPenaltyNote');
  if(!note)return;
  const who=window._cancelBy;
  const hasPenalty=window._cancelPenalty;
  if(!hasPenalty||!who){note.style.display='none';return;}
  if(who==='client'){
    note.textContent='El cliente paga la penalización → se registrará como ingreso para DEIROS.';
    note.style.color='var(--green)';
  } else {
    note.textContent='DEIROS paga la penalización al cliente → se registrará como gasto del alquiler.';
    note.style.color='var(--amber)';
  }
  note.style.display='block';
}

function submitCancelBooking(bookingId){
  // Busca en TODOS los vehículos (igual que toggleDelivery)
  let _cv=null,_cb=null;
  V.forEach(v=>{const b=(v.bookings||[]).find(x=>x.id===bookingId);if(b){_cv=v;_cb=b;}});
  if(!_cv||!_cb){uiAlert('No se encontró el alquiler.');return;}

  const who=window._cancelBy;
  if(!who){uiAlert('Selecciona quién cancela el alquiler.');return;}

  const hasPenalty=window._cancelPenalty;
  const penAmt=hasPenalty?Number(document.getElementById('cancelPenaltyAmt')?.value||0):0;
  if(hasPenalty&&!(penAmt>0)){uiAlert('Introduce el importe de la penalización.');return;}

  const today=todayStr();

  // Marcar booking como cancelado
  _cb.cancelled=true;
  _cb.cancellation={by:who,penalty:penAmt,date:today};

  // Si hay penalización, registrarla en finances del booking
  if(penAmt>0){
    if(!_cb.finance)_cb.finance=[];
    const penEntry={
      id:'pen_'+Date.now(),
      date:today,
      concept:who==='client'?'Penalización cancelación (cliente)':'Penalización cancelación (DEIROS)',
      amount:penAmt,
      type:who==='client'?'income':'expense',
      notes:'Cancelación '+today,
      _cancellation:true,
    };
    _cb.finance.push(penEntry);
    if(!_cv.finances)_cv.finances=[];
    _cv.finances.push({...penEntry,id:'vpen_'+Date.now(),bookingId:bookingId,vehicleId:_cv.id});
  }

  // Guardar inmediatamente sin debounce para garantizar persistencia
  _invalidateRsCache();
  _dirty=true;_dirtySeq++;
  clearTimeout(_saveTimer);
  _saveToCloud();   // llamada directa, no debounced
  closeSheet();
  renderDetail(document.getElementById('PC'));
}

async function restoreBooking(bookingId){
  let _cv=null,_cb=null;
  V.forEach(v=>{const b=(v.bookings||[]).find(x=>x.id===bookingId);if(b){_cv=v;_cb=b;}});
  if(!_cv||!_cb)return;
  const _rc=_findBookingConflict(_cv,_cb.startDate,_cb.startTime,_cb.endDate,_cb.endTime,_cb.id); // PR 2: sin solapes al deshacer una cancelación
  if(_rc){const o=_qtOccTxt(_rc);uiAlert('No se ha restablecido.\n'+(_cv.name||'El vehículo')+': '+o.t+'\nPara restablecerlo, '+(_rc.calendarBlock?o.g:'elimina o cambia antes ese alquiler')+'.');return;}
  if(!await uiConfirm('¿Restablecer el alquiler? Se eliminará el estado de cancelación y su penalización.'))return;

  if(_cb.finance) _cb.finance=_cb.finance.filter(f=>!f._cancellation);
  if(_cv.finances) _cv.finances=_cv.finances.filter(f=>!(f._cancellation&&f.bookingId===bookingId));
  delete _cb.cancelled;
  delete _cb.cancellation;

  _invalidateRsCache();
  _dirty=true;_dirtySeq++;
  clearTimeout(_saveTimer);
  _saveToCloud();
  closeSheet();
  renderDetail(document.getElementById('PC'));
}

function editBooking(id){
  _clAgeOkReset(); // #193
  const v=gV();if(!v)return;
  const b=(v.bookings||[]).find(b=>b.id===id);if(!b)return;
  _plat=_platK(b.platform||'amovens');
  const activeV=V.filter(x=>!x.archived);
  const _dEd=_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),dur=_rentDaysU(_dEd); // días de los extras (regla de días)
  _exKeepSet(b);
  const isFurgEdit=(v.vehicle_type||'turismo').startsWith('l');
  const _clE=_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id);
  closeSheet();
  // Fila de extra (lista técnica, como el asistente de alquiler). Mismos ids, clases _exrow/_kmrow y data-* que leen _toggleExtra/_kmToggleStyled
  const _exR=(eid,icon,label,price,km,note)=>'<div class="_exrow'+(km?' _kmrow':'')+' al-ex" data-exid="'+eid+'" data-dur="'+dur+'" id="row_ex_'+eid+'"><span class="i">'+ico(icon)+'</span><span class="t">'+label+(note?'<small>'+note+'</small>':'')+'</span><span class="p">'+price+'</span><div id="chk_ex_'+eid+'" class="al-ck">&nbsp;</div><input type="checkbox" id="ex_'+eid+'" style="display:none"/></div>';
  openSheet(`<div class="stitle">Editar alquiler</div><div class="ssub">${esc(fmtDMY(b.startDate))} → ${esc(fmtDMY(b.endDate))}</div>
    <div class="d-f"><label class="q" for="rNewVehicle">Vehículo</label>
      <select id="rNewVehicle">
        ${activeV.map(vx=>`<option value="${esc(vx.id)}"${vx.id===v.id?' selected':''}>${esc(vx.name)} · ${esc(vx.plate)}</option>`).join('')}
      </select>
    </div>
    <div class="d-f"><span class="q">Plataforma</span>
    <div class="d-seg al-plat" role="group" aria-label="Plataforma">
      ${PLAT_QUICK.map(k=>{const p=PLATS[k];return `<button type="button" class="${k===_plat?'sel':''}" id="po_${k}" onclick="selPlat('${escJs(k)}')">${esc(p.label)}</button>`;}).join('')}
    </div>
    <input id="platCustom" type="text" placeholder="Otra fuente (Wallapop, Instagram...)" autocomplete="off"
      value="${esc((!PLATS[_plat]&&_plat!=='sinapp')?_plat:'')}"
      oninput="_updatePlatFromCustom(this.value)"/>
    </div>
    <div class="d-f"><span class="q">Inicio</span>
      <div class="d-2"><input type="date" id="rSD" value="${esc(safeDate(b.startDate))}" oninput="_recalcRentalExtras()"/><input type="time" id="rST" value="${esc(safeTime(b.startTime))}" oninput="_recalcRentalExtras()"/></div></div>
    <div class="d-f"><span class="q">Fin</span>
      <div class="d-2"><input type="date" id="rED" value="${esc(safeDate(b.endDate))}" oninput="_recalcRentalExtras()"/><input type="time" id="rET" value="${esc(safeTime(b.endTime))}" oninput="_recalcRentalExtras()"/></div></div>${_durPills('rSD','rST','rED','rET')}
    <div class="d-f"><div class="d-2 ex-2">
      <div class="d-f"><label class="q" for="rPriceDay">Precio/día</label>
        <div class="d-pre"><span>€</span><input type="number" id="rPriceDay" value="${esc(b.priceDay||'')}" step="0.01" inputmode="decimal" placeholder="Tarifa" oninput="_recalcRentalExtras()"/></div></div>
      <div class="d-f"><label class="q" for="rAmt">Importe alquiler</label>
        <div class="d-pre"><span>€</span><input type="number" id="rAmt" value="${esc(b.amount)}" step="0.01" inputmode="decimal"${(b.finance||[]).some(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci'))?' data-amp="1"':''}/></div></div>
      </div><p class="d-hint" id="rAmtHint" aria-live="polite"></p></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="rDelP">Lugar de entrega</label><input id="rDelP" type="text" placeholder="Dirección o punto" autocomplete="off" data-adr="lug" value="${esc(b.deliveryPlace||'')}" oninput="_bkPlaceSync(this)"/></div>
      <div class="d-f"><label class="q" for="rRetP">Lugar de devolución</label><input id="rRetP" type="text" placeholder="Igual que la entrega" autocomplete="off" data-adr="lug" value="${esc(b.returnPlace||'')}" data-same="${!b.returnPlace||b.returnPlace===b.deliveryPlace?'1':'0'}" oninput="_bkPlaceSync(this)"/></div>
    </div>
    <div class="d-f"><label class="q" for="rFianza">Fianza</label>
      <div class="d-pre"><span>€</span><input type="number" id="rFianza" value="${esc(b.fianza||'')}" step="0.01" inputmode="decimal" placeholder="0"/></div>
      <span class="d-hint">Reembolsable</span></div>
    <div class="d-f"><label class="q" for="rPay">Método de pago</label><select id="rPay"${_ivaPartsOk(b.payParts)?' disabled':''}>${_ivaOpts(_ivaPayOk(b.payMethod))}</select><span class="d-hint">${_ivaPartsOk(b.payParts)?'Pago dividido: se cambia en la ficha del alquiler':'Sin indicar = sin IVA. Cada extra y cada ampliación se cambian en la ficha'}</span></div>
    <div class="al-h"><h3>Kilómetros</h3></div>
    <div class="d-2">
      <div class="al-suf"><input type="text" id="rKmStart" placeholder="Km inicio" inputmode="numeric" value="${esc(b.kmStart||'')}"/><span>km</span></div>
      <div class="al-suf"><input type="text" id="rKmEnd" placeholder="Km fin" inputmode="numeric" value="${esc(b.kmEnd||'')}"/><span>km</span></div>
    </div>
    <div class="al-h"><h3>Cliente</h3></div>
    <input id="rCN" type="hidden" value="${esc(b.clientName||'')}"/>
    <input id="rCP" type="hidden" value="${esc(b.clientPhone||'')}"/>
    <input id="rCDNI" type="hidden" value="${esc(b.clientDni||'')}"/>
    <div oninput="_clStatusUpd('rClientPicker')" onchange="_clStatusUpd('rClientPicker')">
    <div class="fg">${_clPickerHtml('rClientPicker',b.clientName||_clE&&_clE.name||'',_clE&&_clE.id||'')}</div>
    ${b.clientName?`<div class="eb-cl">
      <div class="eb-cn">${ico('user')} ${esc(b.clientName)}${b.clientDni?' · '+esc(b.clientDni):''}${b.clientPhone?' · '+esc(b.clientPhone):''}</div>
      <button type="button" class="btn-txt err" onclick="unlinkBookingClient('${escJs(b.id)}')">${ico('unlink')} Desvincular</button>
    </div>`:'<div style="margin-bottom:8px"></div>'}
    <div class="d-2">
      <div class="d-f"><label class="q" for="rCPvis">Teléfono</label><input id="rCPvis" placeholder="+34 600..." type="tel" inputmode="tel" value="${esc(b.clientPhone||_clE?.phone||'')}" oninput="document.getElementById('rCP').value=this.value"/></div>
      <div class="d-f"><label class="q" for="rCDNIvis">DNI / NIE</label><input id="rCDNIvis" placeholder="12345678A" type="text" autocomplete="off" oninput="document.getElementById('rCDNI').value=this.value.toUpperCase();this.value=this.value.toUpperCase()" value="${esc(b.clientDni||_clE?.dni||'')}"/></div>
    </div>
    <div id="rClStatus" style="margin:-4px 0 10px"></div>
    ${_clMoreHtml(_clE)}
    </div>
    <div class="d-f"><label class="q" for="rNotes">Notas</label><input id="rNotes" placeholder="Notas..." type="text" autocomplete="off" value="${esc(b.notes||'')}"/></div>
    <div class="al-h"><h3>Extras</h3><span class="mono2" id="rExDurLabel">(${esc(_rentDaysTxt(_dEd))})</span></div>
    <span class="q al-q">Por día</span>
    <div class="al-exl">
      ${_exCatRows(EX_DIA_IDS,EX_TXT_AL).filter(r=>_exVisible(b.extras,r[0])).map(([eid,icon,label,price,note])=>_exR(eid,icon,label,price,false,note)).join('')}
    </div>
    <span class="q al-q">Fijo por alquiler</span>
    <div class="al-exl">
      ${_exCatRows(EX_FIJO1_IDS,EX_TXT_AL).filter(r=>_exVisible(b.extras,r[0])).map(([eid,icon,label,price])=>_exR(eid,icon,label,price)).join('')}${_exEntregaRow(dur,isFurgEdit)}${(b.extras||[]).some(x=>x&&x.id==='exEntregaAeropuerto')?_exR('exEntregaAeropuerto','plane','Entrega aeropuerto/hotel (anterior)','59€'):''}${_exCatRows(EX_FIJO2_IDS,EX_TXT_AL).map(([eid,icon,label,price])=>_exR(eid,icon,label,price)).join('')}
    </div>
    <span class="q al-q">Packs</span>
    <div class="al-exl">
      ${[['exPackBebe','child-seat','Pack Bebé','34,99€'],['exPackVerano','sun','Pack Verano','44,99€'],['exPackInvierno','snow','Pack Invierno','24,99€'],['exPackOcio','racket','Pack Ocio','4,99€/día'],['exPackCamping','tent','Pack Camping','49,99€'],['exPackMascota','paw','Pack Mascota','19,99€'],['exPackConfort','sparkle','Pack Confort','174,99€']].filter(r=>_exVisible(b.extras,r[0])).map(([eid,icon,label,price])=>_exR(eid,icon,label,price)).join('')}
    </div>
    <span class="q al-q" id="rExKmLbl">KM — ${calcKmIncExacto(b.startDate,safeTime(b.startTime),b.endDate,safeTime(b.endTime),isFurgEdit)} km incluidos (${esc(_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime)))})</span>
    ${_kmPackHtml()}
    </div>
    <div class="al-ext"><span>Total extras</span><b id="exTotalAmt">0,00 €</b></div>
    <div class="al-nav"><button class="btn-sec tap44" onclick="closeSheet()">Cancelar</button><button class="btn-pri tap44" onclick="submitEditBooking('${escJs(id)}')">${ico('save')} Guardar cambios</button></div>`);
  _clStatusUpd('rClientPicker');_rTarUpd(true); // #tarifa: pista con la tarifa (el importe guardado no cambia)
  _kmUIInit(b,false);_kmPackRender();_calcExtrasTotal(dur,isFurgEdit); // PR 21
  // Pre-check extras already on the booking
  if(b.extras&&b.extras.length){
    const _kmIds=['exBolsa200','exBolsa500','exBolsa1000','exKmIlimitados'];
    b.extras.forEach(function(ex){
      if(!ex||!ex.id)return;
      const cb=document.getElementById('ex_'+ex.id);
      if(cb&&!cb.checked){
        if(ex.id==='exKmPrepago'){const _n=document.getElementById('exKmPrepagoN');const _m=/\((\d+)\s*km/.exec(ex.label||'');if(_n)_n.value=_m?_m[1]:String(Math.round((Number(ex.amount)||0)/0.15));}
        if(ex.id==='exEntregaDomicilio')_exEntregaFill(ex);
        if(_kmIds.includes(ex.id))_kmToggleStyled(ex.id,dur);
        else _toggleExtra(ex.id,dur,false);
      }
    });
  }
}


// ═══════════════════════════════════════════════════════ PRO-RATA HELPER
// Splits a rental spanning multiple months into one finance entry per month
function _localDateStr(y,m,d){return y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function _parseDateLocal(s){const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);}
function _daysInRange(aDate,bDate){return Math.round((bDate-aDate)/864e5)+1;}
function _daysUntil(s){const d=safeDate(s);return d?Math.round((_parseDateLocal(d)-_parseDateLocal(todayStr()))/864e5):NaN;} // días de calendario de hoy a la fecha 'aaaa-mm-dd', en hora local (new Date('aaaa-mm-dd') es medianoche UTC)

function proRataEntries(sd, ed, amt, platform, notes, bookingId){
  const startStr=safeDate(sd), endStr=safeDate(ed);
  if(!startStr||!endStr||startStr>endStr)return [];
  const p=PLATS[platform]||{label:platform,icon:''};
  const totalDays=daysBetween(startStr,endStr);
  if(!Number.isFinite(totalDays)||totalDays<=0)return [];
  const entries=[];

  // Parse purely in local time — no UTC conversion
  const start=_parseDateLocal(startStr);
  const end=_parseDateLocal(endStr);
  if(isNaN(start.getTime())||isNaN(end.getTime()))return [];

  // Walk month by month. Tope: una fecha lejana (año 1 → 9999) no puede dejar el bucle vivo.
  let curYear=start.getFullYear();
  let curMonth=start.getMonth();
  let guard=0;

  while(guard++<1200){
    if(!Number.isFinite(curYear)||!Number.isFinite(curMonth)||isNaN(end.getTime()))break;
    // First day of rental inside this month (local)
    const mFirst=new Date(curYear,curMonth,1);
    const mLast=new Date(curYear,curMonth+1,0); // last day of month
    if(isNaN(mFirst.getTime())||isNaN(mLast.getTime()))break;

    const rangeStart=start>mFirst?start:mFirst;  // max(start, mFirst)
    const rangeEnd=end<mLast?end:mLast;            // min(end, mLast)

    const daysInMonth=_daysInRange(rangeStart,rangeEnd);
    const ratio=daysInMonth/totalDays;
    const mAmt=parseFloat((amt*ratio).toFixed(10)); // full precision, no rounding
    const mLabel=(MON_ES[curMonth]||'')+' '+curYear;
    // Date string in local time — no toISOString() to avoid UTC shift
    const dateStr=_localDateStr(rangeStart.getFullYear(),rangeStart.getMonth(),rangeStart.getDate());
    const desc=p.label+' · '+dStr(startStr)+'→'+dStr(endStr)+' ('+totalDays+'d'+(totalDays!==daysInMonth?', '+daysInMonth+'d en '+mLabel:'')+')'+(notes?' · '+notes:'');

    entries.push({
      id:uid(),
      type:'income',
      date:dateStr,
      category:'Alquiler',
      amount:mAmt,
      description:desc,
      autoFromBooking:true,
      bookingId:bookingId,
    });

    // Stop if we've covered the end month
    if(curYear===end.getFullYear()&&curMonth===end.getMonth())break;
    // Move to next month
    const prevY=curYear, prevM=curMonth;
    curMonth++;
    if(curMonth>11){curMonth=0;curYear++;}
    if(curYear===prevY&&curMonth===prevM)break;
  }

  // Fix rounding so entries always sum exactly to amt
  const sum=entries.reduce((s,e)=>s+e.amount,0);
  const diff=amt-sum;
  if(Math.abs(diff)>0.001&&entries.length>0)entries[entries.length-1].amount=entries[entries.length-1].amount+diff;

  return entries;
}

// Devuelve el alquiler de v que se solapa con el rango dado (ignora devueltos/cancelados y excludeId)
function _findBookingConflict(v,sd,st,ed,et,excludeId){
  const ns=new Date(sd+'T'+st),ne=new Date(ed+'T'+et);
  // Días de calendario en mantenimiento/bloqueado (solo esos estados: los días 'rented'/'occupied' del propio alquiler no chocan)
  const _bd=_eachDate(sd,ed).find(k=>{const c=v&&v.calendar&&v.calendar[k];return c==='maintenance'||c==='blocked';});
  if(_bd)return{calendarBlock:true,date:_bd,status:v.calendar[_bd]};
  return ((v&&v.bookings)||[]).find(b=>{
    if(excludeId&&b.id===excludeId)return false;
    if(b.returned)return false; // devuelto anticipadamente → disponible
    if(b.cancelled||b.cancellation)return false; // cancelado → días libres
    const bs=new Date(b.startDate+'T'+b.startTime),be=new Date(b.endDate+'T'+b.endTime);
    return ns<be&&ne>bs;
  });
}

// Texto del conflicto devuelto por _findBookingConflict (alquiler o día bloqueado/mantenimiento)
function _conflictText(c){
  if(c.calendarBlock)return'Día '+c.date+' en '+(c.status==='maintenance'?'mantenimiento':'bloqueado');
  return c.startDate+' '+c.startTime+' → '+c.endDate+' '+c.endTime;
}

async function submitEditBooking(id){
  const v=gV();if(!v)return;
  const b=(v.bookings||[]).find(b=>b.id===id);if(!b)return;
  const sd=document.getElementById('rSD').value,st=document.getElementById('rST').value;
  const ed=document.getElementById('rED').value,et=document.getElementById('rET').value;
  const amt=parseFloat(document.getElementById('rAmt').value);
  if(!sd||!ed||!st||!et){uiAlert('Completa las fechas y horas');return;}
  const ns=new Date(sd+'T'+st),ne=new Date(ed+'T'+et);
  if(ne<=ns){uiAlert('La fecha/hora de fin debe ser posterior al inicio');return;}
  if(isNaN(amt)||amt<0){uiAlert('Introduce un importe válido');return;}
  {const _ah=_ampHasta(b);if(_ah&&ed<_ah){uiAlert('Este alquiler tiene una ampliación hasta el '+fmtDMY(_ah)+'. Para terminarlo antes, borra primero esa ampliación en «Ingresos y gastos» del alquiler.');return;}} // fix2b
  const _clD=_clFormVals('rClientPicker');_clD.dni=(_clD.dni||'').toUpperCase();
  const _pkE=document.getElementById('rClientPicker')?.dataset?.clId||'';
  const _curE=(_pkE&&CL.find(x=>x.id===_pkE))||CL.find(x=>Array.isArray(x.bookingIds)&&x.bookingIds.includes(id))||null;
  // #193: menor de 26 (titular o conductor adicional guardado) = aviso con confirmación; sin fecha deja guardar, como antes
  {if(!await _clAgeAsk(String(_clD.birthdate||'').trim()||(_curE&&_curE.birthdate)||'',sd,'El cliente'))return;
   if(b.hasExtraDriver||b.extraDriverName){const _xf=b.extraDriverId&&CL.find(x=>x.id===b.extraDriverId);if(!await _clAgeAsk(b.extraDriverBirth||(_xf&&_xf.birthdate)||'',sd,'El conductor adicional'))return;}}

  const newVehicleId=document.getElementById('rNewVehicle')?.value||v.id;
  const targetV=V.find(x=>x.id===newVehicleId)||v;
  const movingVehicle=targetV.id!==v.id;

  // Check overlap in the target vehicle (excluding this booking)
  const conflict=_findBookingConflict(targetV,sd,st,ed,et,id);
  if(conflict){uiAlert('Conflicto en '+targetV.name+':\n'+_conflictText(conflict));return;}

  const kmStart=_kmFromInput(document.getElementById('rKmStart')?.value,b.kmStart);
  const kmEnd=_kmFromInput(document.getElementById('rKmEnd')?.value,b.kmEnd);
  if(!_kmOrAlert(kmStart)||!_kmOrAlert(kmEnd))return;
  {const _n=document.getElementById('exKmPrepagoN'),_c=document.getElementById('ex_exKmPrepago');
    if(_c&&_c.checked&&_n&&String(_n.value||'').trim()&&!_kmOrAlert(_parseKm(_n.value)))return;}
  // Km de fin < inicio: se bloquea solo si el par ha cambiado (un alquiler antiguo con el par ya guardado puede seguir editándose)
  if(_kmEndBelowStart(kmStart,kmEnd)&&!(kmStart===(b.kmStart==null?null:_parseKm(b.kmStart))&&kmEnd===(b.kmEnd==null?null:_parseKm(b.kmEnd)))){uiAlert('Los km de fin no pueden ser menores que los de inicio');return;}

  // DNI escrito: si es de otra ficha, se decide ANTES de tocar el alquiler (cancelar = no cambia nada)
  const _chgE=await _clDniChange(_curE?_curE.id:_pkE,_clD.dni,{bId:id,startDate:sd,requireBirth:false});
  if(!_chgE.ok)return;

  // Update booking fields
  b.startDate=sd;b.startTime=st;b.endDate=ed;b.endTime=et;
  b.platform=_plat;b.amount=amt;
  // Cliente: lo escrito va al alquiler; la ficha se crea/completa y el alquiler queda solo en ella (sin cliente: se desenlaza)
  if(_chgE.other){
    b.clientName=_chgE.other.name||'';b.clientPhone=_chgE.other.phone||'';b.clientDni=(_chgE.other.dni||'').toUpperCase();
  }else{
    b.clientName=_clD.name||'';b.clientPhone=_clD.phone||'';b.clientDni=_clD.dni;
    const _fcE=await _clUpsert(Object.assign({},_clD,{id:_pkE}),{bId:id});
    if(!_fcE)CL.forEach(c=>{if(Array.isArray(c.bookingIds))c.bookingIds=c.bookingIds.filter(x=>x!==id);});
    // Si se canceló «Actualizar la ficha…», el alquiler conserva el DNI de su ficha
    else if(_clKey(_fcE.dni)&&_clKey(_fcE.dni)!==_clKey(b.clientDni)){b.clientDni=(_fcE.dni||'').toUpperCase();uiAlert('El DNI se queda como el de la ficha del cliente (no se actualizó la ficha).');}
  }
  b.notes=(document.getElementById('rNotes')?.value||'').trim();
  b.deliveryPlace=(document.getElementById('rDelP')?.value||'').trim();b.returnPlace=(document.getElementById('rRetP')?.value||'').trim()||b.deliveryPlace;
  {const _fz0=Number(b.fianza)||0,_cc0=_fzCc(b);b.fianza=parseFloat(document.getElementById('rFianza')?.value||'0')||0;if(b.fianza!==_fz0)_fzRetSync(b,'',_cc0);} // #195 · fix1b: con los cargos ya pagados (A8)
  b.kmStart=kmStart;b.kmEnd=kmEnd;
  const _pdEdit=parseFloat(document.getElementById('rPriceDay')?.value);if(!isNaN(_pdEdit)&&_pdEdit>0)b.priceDay=_pdEdit;else if(b.priceDay)b.priceDay=null; // #tarifa: vaciar = sin precio/día a mano

  // Read selected extras from the form
  if(window._exKeep&&window._exKeep.k!==[safeDate(sd),safeTime(st),safeDate(ed),safeTime(et)].join('|'))window._exKeep=null;
  const _editDur=_rentDaysU(_rentDays(sd,st,ed,et));
  const _extDataEdit=_calcExtrasTotal(_editDur,(targetV.vehicle_type||'').startsWith('l'));
  if(!window._exKeep)_ampExRestar(b,_extDataEdit); // fix2b: fechas cambiadas: los extras por día de los días ampliados ya están en su «Ampliación»
  // Método de pago (IVA): el del alquiler lo escrito en el formulario; cada extra conserva el suyo y uno nuevo empieza con el del alquiler
  const _payE=_ivaPartsOk(b.payParts)?_ivaPayOk(b.payMethod):_ivaPayOk(document.getElementById('rPay')?.value); // con pago dividido manda la ficha
  if(_payE)b.payMethod=_payE;else delete b.payMethod;
  const _oldEx=Array.isArray(b.extras)?b.extras:[];
  const _extArrEdit=Object.entries(_extDataEdit.items).map(([eid,ex])=>{const _o=_oldEx.find(x=>x&&x.id===eid),_pm=_o?_ivaPayOk(_o.payMethod):_payE;return Object.assign({id:eid,label:ex.label,amount:ex.amt},_pm?{payMethod:_pm}:{},_o&&_ivaPartsOk(_o.payParts)?{payParts:_o.payParts}:{});});
  b.extras=_extArrEdit;
  {const S=window._kmUI;if(S&&!S.quote&&S.touched&&S.sel!=null)b.kmV=2;} // PR 21: al elegir un paquete nuevo, el alquiler pasa a las reglas nuevas

  // Remove old finance entries (pro-rata + autoExtra) from source vehicle
  const oldIds=b.financeIds||(b.financeId?[b.financeId]:[]);
  v.finances=(v.finances||[]).filter(f=>!oldIds.includes(f.id)&&f.bookingId!==id&&f._bookingId!==id);
  // Remove old _autoExtra entries from booking finance
  if(!b.finance)b.finance=[];
  b.finance=b.finance.filter(f=>!f._autoExtra);

  if(movingVehicle){
    // Remove booking from old vehicle
    v.bookings=v.bookings.filter(bk=>bk.id!==id);
    // Also clean autoExtra entries in old vehicle finances
    v.finances=(v.finances||[]).filter(f=>f._bookingId!==id);
    // Add booking to new vehicle
    if(!targetV.bookings)targetV.bookings=[];
    targetV.bookings.push(b);
    _invalidateRsCache();
  }

  // Recreate pro-rata finance entries in target vehicle (base + ampliaciones de b.finance)
  if(!targetV.finances)targetV.finances=[];
  _syncBookingToVFinances(targetV,b);

  // Add extras finance entries
  _extArrEdit.forEach(function(ex){
    b.finance.push({id:uid(),type:'income',concept:ex.label,amount:ex.amount,date:sd,notes:'Extra contratado',_autoExtra:true});
    targetV.finances.push({id:uid(),type:'income',date:sd.slice(0,7)+'-01',category:ex.label,amount:ex.amount,description:ex.label+' · '+(b.clientName||'')+' · '+(targetV.plate||''),_bookingId:id,_autoExtra:true});
  });

  if(kmEnd&&kmEnd>0)targetV.km=String(kmEnd);

  if(movingVehicle){
    // Switch active vehicle to the destination and refresh
    AV=targetV.id;
    save();closeSheet();
    openV(targetV.id);
  } else {
    save();closeSheet();renderDetail(document.getElementById('PC'));
  }
}

async function deleteBooking(id,btn){
  // #105: las fotos se cuentan también en la nube y en el móvil (aunque no se hayan abierto en esta sesión), con tiempo límite
  const v=gV();if(!v)return;
  const _b0=(v.bookings||[]).find(b=>b.id===id);
  if(btn){btn.disabled=true;btn.textContent='Comprobando fotos…';}
  let _fx0={n:0,ok:false};try{_fx0=await _fxCountAll([id]);}catch(e){}
  if(btn){if(!document.body.contains(btn)||!document.getElementById('SH').classList.contains('open'))return; // ficha cerrada mientras se comprobaba: no se borra
    btn.disabled=false;btn.innerHTML=ico('trash')+' Eliminar';}
  const _fxN=Math.max(_fx0.n,_fxCount(id));
  if(_fxN&&!await uiConfirm('Se borrarán también las '+_fxN+' fotos de entrega y devolución.\n\n¿Eliminar el alquiler?'))return;
  if(!_fxN&&!_fx0.ok&&_b0&&(_b0.delivered||_b0.returned)&&!await uiConfirm('No se ha podido comprobar si tiene fotos de entrega o devolución (sin conexión o la nube no responde). Si las tiene, se borrarán también.\n\n¿Eliminar el alquiler?'))return;
  if(btn)closeSheet();
  const b=(v.bookings||[]).find(b=>b.id===id);
  if(b){
    // Remove all linked finance entries (single financeId or array financeIds)
    const ids=b.financeIds||( b.financeId?[b.financeId]:[] );
    v.finances=(v.finances||[]).filter(f=>!ids.includes(f.id)&&f.bookingId!==id&&f._bookingId!==id);
  }
  v.bookings=(v.bookings||[]).filter(b=>b.id!==id);
  _fxDropBooking([id]);
  save();renderDetail(document.getElementById('PC'));
}

// ═══════════════════════════════════════════════════════════ NEW RENTAL
function _fabLabel(t){const f=document.getElementById('FAB');if(f){f.title=t;f.setAttribute('aria-label',t);}}
function openNewRentalPicker(clId){ // #139 clId: ficha ya elegida (botón «Nuevo alquiler» de la ficha del cliente); sin él, como siempre
  const _pc=(typeof clId==='string'&&CL.find(c=>c.id===clId))||null;clId=_pc?_pc.id:'';
  _fabLabel('Nuevo alquiler');
  const act=V.filter(v=>!v.archived);
  if(!act.length){
    openSheet(`<div class="stitle">Nuevo alquiler</div><div class="empty"><div class="ei">${ico('car')}</div><div class="et">Sin vehículos — añade uno en Flota</div></div>`);
    return;
  }
  if(act.length===1){_newRentalFor(act[0].id,clId);return;}
  const today=todayStr();
  const info=act.map(v=>{
    const bks=(v.bookings||[]).filter(b=>!b.cancelled);
    const activeB=bks.find(b=>b.startDate<=today&&b.endDate>=today);
    const nextB=bks.filter(b=>b.startDate>today).sort((a,b2)=>a.startDate.localeCompare(b2.startDate))[0];
    return {v,activeB,nextB};
  });
  // Libres hoy primero (sort estable: se mantiene el orden original dentro de cada grupo)
  info.sort((a,b)=>(a.activeB?1:0)-(b.activeB?1:0));
  let h=`<div class="stitle">Nuevo alquiler</div><div class="ssub">¿Para qué vehículo?${_pc?' · '+esc(_pc.name||'Sin nombre'):''}</div>`;
  if(act.length>6)h+=`<input type="search" id="nrPickSearch" placeholder="Buscar por nombre o matrícula" autocomplete="off" oninput="_filterNewRentalPicker(this.value)" style="margin-bottom:10px"/>`;
  h+=`<div id="nrPickList" style="display:flex;flex-direction:column;gap:8px">`;
  info.forEach(({v,activeB,nextB})=>{
    const statusTxt=activeB?`<span class="chip chip-amber">${ico('key')}<span>En alquiler · ${esc(activeB.clientName||'cliente')}</span></span>`:nextB?`<span class="chip chip-blue"><span>Libre hoy · próx. ${esc(fmtDMY(nextB.startDate))}</span></span>`:`<span class="chip chip-green">${ico('check')}<span>Libre</span></span>`;
    const q=((v.name||'')+' '+(v.plate||'')).toLowerCase();
    h+=`<button type="button" class="as-btn nr-pick pk" data-q="${esc(q)}" onclick="_newRentalFor('${escJs(v.id)}','${escJs(clId)}')">
      <i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
      <div class="pk-b">
        <div class="pk-n">${esc(v.name)}</div>
        <div class="pk-p">${esc(v.plate)}${esc(v.model?' · '+v.model:'')}</div>
        <div class="pk-s">${statusTxt}</div>
      </div>
      <span class="pk-ar" aria-hidden="true">›</span>
    </button>`;
  });
  h+=`</div>`;
  openSheet(h);
}
function _filterNewRentalPicker(q){
  q=(q||'').trim().toLowerCase();
  document.querySelectorAll('#nrPickList .nr-pick').forEach(el=>{el.style.display=(!q||(el.dataset.q||'').includes(q))?'flex':'none';});
}
// Indicador: alta abierta desde Alquileres → al registrar o cancelar se vuelve a Alquileres
let _nrFromRentals=false;
function _newRentalFor(id,clId){closeSheet();_fabLabel('Nuevo');_nrFromRentals=false;openV(id);openNewRental();if(clId)_clPickerSelect('rClientPicker',clId);_nrFromRentals=true;} // #139 clId: como si se eligiera en el buscador
// Registrar: envuelve submitRental() sin modificarlo; vuelve solo si se creó el alquiler
(function(){
  const _submitOrig=submitRental;
  submitRental=async function(){
    const keep=_nrFromRentals;
    const v=gV();const n0=v?(v.bookings||[]).length:0;
    _nrFromRentals=false; // el closeSheet() interno de submitRental no debe disparar goBack
    await _submitOrig.apply(this,arguments);
    if(!keep)return;
    const v2=gV();
    if(v2&&(v2.bookings||[]).length>n0)goBack();
    else _nrFromRentals=true; // validación fallida: el formulario sigue abierto
  };
  // Cancelar / cerrar hoja (botón, overlay, deslizar, atrás): vuelve a Alquileres
  const _closeOrig=closeSheet;
  closeSheet=function(){
    _closeOrig.apply(this,arguments);
    if(!_nrFromRentals)_fabLabel('Nuevo'); // cerrar el selector sin elegir también restaura la etiqueta
    if(_nrFromRentals){_nrFromRentals=false;goBack();}
  };
})();

function openNewRental(){
  _clAgeOkReset(); // #193
  _plat='amovens';
  const today=todayStr();
  const hh=String(new Date().getHours()).padStart(2,'0')+':00';
  const h1=String((new Date().getHours()+1)%24).padStart(2,'0')+':00';
  _exKeepSet(null);
  const _vNR=gV();const isFurgNR=(_vNR?.vehicle_type||'turismo').startsWith('l');const durNR=1;
  // Fila de extra (lista técnica): icono · nombre · precio · marca redonda. Mismos ids, clases _exrow/_kmrow y data-* que leen _toggleExtra/_kmToggleStyled
  const _exR=(id,icon,label,price,km,note)=>'<div class="_exrow'+(km?' _kmrow':'')+' al-ex" data-exid="'+id+'" data-dur="'+durNR+'" id="row_ex_'+id+'"><span class="i">'+ico(icon)+'</span><span class="t">'+label+(note?'<small>'+note+'</small>':'')+'</span><span class="p">'+price+'</span><div id="chk_ex_'+id+'" class="al-ck">&nbsp;</div><input type="checkbox" id="ex_'+id+'" style="display:none"/></div>';
  openSheet(`<div class="stitle">Nuevo alquiler</div><div class="ssub" id="rwSub">Paso 1: lo imprescindible</div>
    <div class="wiz-bar">${['Datos','Extras','Resumen'].map((l,i)=>'<div class="wiz-stp'+(i===0?' active':'')+'" id="rwS'+(i+1)+'"><div class="wiz-dot">'+String(i+1).padStart(2,'0')+'</div><div class="wiz-lbl">'+l+'</div></div>').join('')}</div>
    <div data-rw="1">
    <div class="d-f"><span class="q">Plataforma</span>
    <div class="d-seg al-plat" role="group" aria-label="Plataforma">
      ${Object.entries(PLATS).map(([k,p])=>`<button type="button" class="${k==='amovens'?'sel':''}" id="po_${k}" onclick="selPlat('${escJs(k)}')">${esc(p.label)}</button>`).join('')}
    </div></div>
    <div class="d-f"><span class="q">Inicio</span>
      <div class="d-2"><input type="date" id="rSD" value="${esc(safeDate(today))}" oninput="_recalcRentalExtras()"/><input type="time" id="rST" value="${esc(safeTime(hh))}" oninput="_recalcRentalExtras()"/></div></div>
    <div class="d-f"><span class="q">Fin</span>
      <div class="d-2"><input type="date" id="rED" value="${esc(safeDate(today))}" oninput="_recalcRentalExtras()"/><input type="time" id="rET" value="${esc(safeTime(h1))}" oninput="_recalcRentalExtras()"/></div></div>${_durPills('rSD','rST','rED','rET')}
    <div class="d-f"><div class="d-2 ex-2">
      <div class="d-f"><label class="q" for="rPriceDay">Precio/día</label>
        <div class="d-pre"><span>€</span><input type="number" id="rPriceDay" step="0.01" inputmode="decimal" placeholder="Tarifa" oninput="_recalcRentalExtras()"/></div></div>
      <div class="d-f"><label class="q" for="rAmt">Importe</label>
        <div class="d-pre"><span>€</span><input type="number" id="rAmt" placeholder="0.00" step="0.01" inputmode="decimal"/></div></div>
      </div><p class="d-hint" id="rAmtHint" aria-live="polite">Sin app y precio/día vacío: tarifa por tramos de la web</p></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="rDelP">Lugar de entrega</label><input id="rDelP" type="text" placeholder="Dirección o punto" autocomplete="off" data-adr="lug" oninput="_bkPlaceSync(this)"/></div>
      <div class="d-f"><label class="q" for="rRetP">Lugar de devolución</label><input id="rRetP" type="text" placeholder="Igual que la entrega" autocomplete="off" data-adr="lug" data-same="1" oninput="_bkPlaceSync(this)"/></div>
    </div>
    <div class="d-f"><label class="q" for="rFianza">Fianza</label>
      <div class="d-pre"><span>€</span><input type="number" id="rFianza" step="0.01" inputmode="decimal" placeholder="${esc(_fianzaDefault())}"/></div>
      <span class="d-hint">Vacío: ${esc(_fianzaDefault())} € si es sin app, 0 en plataformas</span></div>
    <div class="d-f"><label class="q" for="rPay">Método de pago</label><select id="rPay">${_ivaOpts('')}</select><span class="d-hint">Sin indicar = sin IVA. Los extras empiezan con este método; se cambian en la ficha</span></div>
    <div class="al-h"><h3>Cliente</h3><span class="mono2">Opcional</span></div>
    <input id="rCN" type="hidden"/>
    <input id="rCP" type="hidden"/>
    <input id="rCDNI" type="hidden"/>
    <div oninput="_clStatusUpd('rClientPicker')" onchange="_clStatusUpd('rClientPicker')">
    <div class="fg">${_clPickerHtml('rClientPicker','')}</div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="rCPvis">Teléfono</label><input id="rCPvis" placeholder="+34 600..." type="tel" inputmode="tel" oninput="document.getElementById('rCP').value=this.value"/></div>
      <div class="d-f"><label class="q" for="rCDNIvis">DNI / NIE</label><input id="rCDNIvis" placeholder="12345678A" type="text" autocomplete="off" oninput="document.getElementById('rCDNI').value=this.value.toUpperCase();this.value=this.value.toUpperCase()"/></div>
    </div>
    <div id="rClStatus" style="margin:-4px 0 10px"></div>
    ${_clMoreHtml(null)}
    </div>
    <div class="al-nav"><button class="btn-sec tap44" onclick="closeSheet()">Cancelar</button><button class="btn-pri tap44" onclick="_rwGo(2)">Siguiente ›</button></div>
    </div>
    <div data-rw="2" style="display:none">
    <div class="al-h al-h0"><h3>Kilómetros</h3><span class="mono2">Opcional</span></div>
    <div class="d-2">
      <div class="al-suf"><input type="text" id="rKmStart" placeholder="Km inicio" inputmode="numeric"/><span>km</span></div>
      <div class="al-suf"><input type="text" id="rKmEnd" placeholder="Km fin" inputmode="numeric"/><span>km</span></div>
    </div>
    <div class="d-f al-mt"><label class="q" for="rNotes">Notas</label><input id="rNotes" placeholder="Notas..." type="text" autocomplete="off"/></div>
    <div class="al-h"><h3>Extras</h3><span class="mono2" id="rExDurLabel">(${durNR} día)</span></div>
    <span class="q al-q">Por día</span>
    <div class="al-exl">
      ${_exCatRows(EX_DIA_IDS,EX_TXT_AL).filter(r=>_exVisible(null,r[0])).map(([id,icon,label,price,note])=>_exR(id,icon,label,price,false,note)).join('')}
    </div>
    <span class="q al-q">Fijo por alquiler</span>
    <div class="al-exl">
      ${_exCatRows(EX_FIJO1_IDS,EX_TXT_AL).filter(r=>_exVisible(null,r[0])).map(([id,icon,label,price])=>_exR(id,icon,label,price)).join('')}${_exEntregaRow(durNR,isFurgNR)}${_exCatRows(EX_FIJO2_IDS,EX_TXT_AL).map(([id,icon,label,price])=>_exR(id,icon,label,price)).join('')}
    </div>
    <span class="q al-q">Packs</span>
    <div class="al-exl">
      ${[['exPackBebe','child-seat','Pack Bebé','34,99€'],['exPackVerano','sun','Pack Verano','44,99€'],['exPackInvierno','snow','Pack Invierno','24,99€'],['exPackOcio','racket','Pack Ocio','4,99€/día'],['exPackCamping','tent','Pack Camping','49,99€'],['exPackMascota','paw','Pack Mascota','19,99€']].map(([id,icon,label,price])=>_exR(id,icon,label,price)).join('')}
    </div>
    <span class="q al-q" id="rExKmLbl">KM — ${calcKmInc(durNR,isFurgNR)} km incluidos (${durNR} día)</span>
    ${_kmPackHtml()}
    </div>
    <div class="al-ext"><span>Total extras</span><b id="exTotalAmt">0,00 €</b></div>
    <div class="al-nav"><button class="btn-sec tap44" onclick="_rwGo(1)">‹ Atrás</button><button class="btn-pri tap44" onclick="_rwGo(3)">Siguiente ›</button></div>
    </div>
    <div data-rw="3" style="display:none">
      <div id="rwSummary" class="al-sum"></div>
      <div class="al-nav"><button class="btn-sec tap44" onclick="_rwGo(2)">‹ Atrás</button><button class="btn-pri tap44" onclick="submitRental()">${ico('check-circle')} Registrar alquiler</button></div>
    </div>`);
_kmUIInit(null,false);_kmPackRender();_kmPackDaysUpd(); // PR 21
}
function _rwMark(id,bad){const e=document.getElementById(id);if(!e)return;e.style.borderColor=bad?'var(--red)':'';}
function _rwValidate1(){
  const g=id=>document.getElementById(id)?.value;
  ['rSD','rST','rED','rET','rAmt'].forEach(id=>_rwMark(id,false));
  const miss=['rSD','rST','rED','rET'].filter(id=>!g(id));
  if(miss.length){miss.forEach(id=>_rwMark(id,true));uiAlert('Completa las fechas y horas');return false;}
  if(new Date(g('rED')+'T'+g('rET'))<=new Date(g('rSD')+'T'+g('rST'))){['rED','rET'].forEach(id=>_rwMark(id,true));uiAlert('La fecha/hora de fin debe ser posterior al inicio');return false;}
  const amt=parseFloat(g('rAmt'));
  if(isNaN(amt)||amt<0){_rwMark('rAmt',true);uiAlert('Introduce un importe válido');return false;}
  return true;
}
function _rwGo(n){
  const cur=[1,2,3].find(i=>document.querySelector('#SC [data-rw="'+i+'"]')?.style.display!=='none')||1;
  if(n>cur&&!_rwValidate1())return;
  document.querySelectorAll('#SC [data-rw]').forEach(d=>{d.style.display=d.getAttribute('data-rw')===String(n)?'':'none';});
  [1,2,3].forEach(i=>{const e=document.getElementById('rwS'+i);if(e){e.classList.toggle('active',i===n);e.classList.toggle('done',i<n);}});
  const sub=document.getElementById('rwSub');
  if(sub)sub.textContent=['','Paso 1: lo imprescindible','Paso 2: km, notas y extras','Paso 3: revisa y registra'][n];
  if(n===3){
    const g=id=>document.getElementById(id)?.value||'';
    const cl=(document.getElementById('rClientPicker')?.value||'').trim();
    const amt=parseFloat(g('rAmt'))||0;
    const ex=parseFloat((document.getElementById('exTotalAmt')?.textContent||'0').replace(/\./g,'').replace(',','.').replace(/[^0-9.\-]/g,''))||0;
    const f=x=>x.toFixed(2).replace('.',',')+' €';
    const _tS=f(amt+ex).split(','),_kv=(k,val)=>'<div class="d-kv"><span>'+k+'</span><b>'+val+'</b></div>';
    document.getElementById('rwSummary').innerHTML=_kv('Plataforma',esc((PLATS[_plat]&&PLATS[_plat].label)||_plat))+_kv('Inicio',esc(fmtDMY(g('rSD')))+' '+esc(g('rST')))+_kv('Fin',esc(fmtDMY(g('rED')))+' '+esc(g('rET')))+(g('rDelP').trim()?_kv('Entrega en',esc(g('rDelP').trim())):'')+(g('rRetP').trim()&&g('rRetP').trim()!==g('rDelP').trim()?_kv('Devolución en',esc(g('rRetP').trim())):'')+(cl?_kv('Cliente',esc(cl)):'')+_kv('Importe',f(amt))+_kv('Extras',f(ex))+'<div class="d-tot al-tot"><span class="q">Total</span><div class="d-n n2">'+esc(_tS[0])+'<small>'+esc(','+_tS.slice(1).join(','))+'</small></div><p>IVA incluido</p></div>';
  }
  const sc=document.getElementById('SC');if(sc)sc.scrollTop=0;
}
function _recalcRentalExtras(){
  _clStatusUpd('rClientPicker'); // avisos de edad/carnet dependen de las fechas
  const sd=document.getElementById('rSD')?.value;
  const ed=document.getElementById('rED')?.value;
  if(!sd||!ed)return;
  const _t1=safeTime(document.getElementById('rST')?.value),_t2=safeTime(document.getElementById('rET')?.value),_rr=_rentDays(sd,_t1,ed,_t2),dur=_rentDaysU(_rr);
  if(window._exKeep&&window._exKeep.k!==[safeDate(sd),_t1,safeDate(ed),_t2].join('|'))window._exKeep=null; // fechas u horas cambiadas: los extras se recalculan
  document.querySelectorAll('#SC ._exrow[data-dur]').forEach(r=>r.setAttribute('data-dur',dur));
  const lbl=document.getElementById('rExDurLabel');
  if(lbl)lbl.textContent='('+_rentDaysTxt(_rr)+')';
  const kmLbl=document.getElementById('rExKmLbl');
  const v=gV();const isFurg=(v?.vehicle_type||'turismo').startsWith('l');
  if(kmLbl)kmLbl.textContent='KM — '+calcKmIncExacto(sd,_t1,ed,_t2,isFurg)+' km incluidos ('+_rentDaysTxt(_rr)+')';
  const kmIn=document.getElementById('exKmPrepagoN');
  if(kmIn)kmIn.setAttribute('oninput','_calcExtrasTotal('+dur+','+isFurg+')');
  _kmPackDaysUpd(); // PR 21
  _calcExtrasTotal(dur,isFurg);

  _rTarUpd(); // importe del alquiler (#tarifa)
}
// #tarifa (18/12/2026): importe del alquiler en el alta y al editar. Solo en alquileres Sin app (también plataforma vacía o 'direct'): precio/día vacío = TARIFA
// por tramos (_tarifa); escrito = días × precio + horas ÷ 6 (calcRentalPrice, como siempre). En Amovens, Getaround y otras plataformas no hay tarifa: se queda
// lo de siempre (precio/día escrito, o 30 € turismo / 45 € furgoneta). El importe se rellena solo mientras no se escriba a mano (data-autoCalc='1', borde
// discontinuo como en «Ampliar»); escrito a mano manda, y la pista enseña lo calculado con «Usar …». noFill: solo la pista (al escribir el importe, o al abrir «Editar»).
// Alquiler con ampliaciones (data-amp): el importe es el del periodo inicial, sin «Usar».
function _rTarUpd(noFill){
  const g=id=>document.getElementById(id),hint=g('rAmtHint'),amtEl=g('rAmt'),pdEl=g('rPriceDay');if(!hint||!amtEl)return;
  const sd=safeDate(g('rSD')?.value),st=safeTime(g('rST')?.value),ed=safeDate(g('rED')?.value),et=safeTime(g('rET')?.value);
  const vs=g('rNewVehicle')?.value,v=(vs&&V.find(x=>x.id===vs))||gV(),isF=String(v?.vehicle_type||'turismo').startsWith('l');
  const pdM=parseFloat(pdEl?.value)>0?parseFloat(pdEl.value):0,n2=x=>String(Math.round(x*100)/100).replace('.',','),sinApp=_platK(_plat||'sinapp')==='sinapp';
  if(!sd||!st||!ed||!et){hint.textContent='';return;}
  const tf=_tarifa(sd,st,ed,et,isF,v),pdDef=sinApp?0:(isF?45:30),r=pdM||pdDef?calcRentalPrice(sd,st,ed,et,pdM||pdDef):tf;
  if(pdEl)pdEl.placeholder=sinApp?n2(tf.pd):String(pdDef);
  if(!(r.total>0)){hint.textContent='';return;}
  if(!noFill&&(!amtEl.value||amtEl.dataset.autoCalc==='1')){amtEl.value=r.total.toFixed(2);amtEl.dataset.autoCalc='1';}
  amtEl.classList.toggle('ex-calc',amtEl.dataset.autoCalc==='1');
  if(amtEl.dataset.amp==='1'){hint.textContent='Tiene ampliaciones: este importe es el del periodo inicial (las ampliaciones van aparte).';return;}
  const calc=(pdM?'Precio/día a mano · '+n2(pdM)+' €/día':pdDef?'Precio/día por defecto · '+pdDef+' €/día':tf.nombre)+' · '+_rentDaysTxt(_rentDays(sd,st,ed,et))+' = '+fmtF(r.total);
  const mano=String(amtEl.value).trim()===''||Math.abs((parseFloat(amtEl.value)||0)-r.total)>=0.005;
  hint.innerHTML=mano?esc('Importe a mano. '+calc)+' <button type="button" class="btn-txt" onclick="_rAmtTar()">Usar '+esc(fmtF(r.total))+'</button>':esc(calc);
}
// «Usar …»: el importe vuelve a ser el calculado y se recalcula solo otra vez
function _rAmtTar(){const a=document.getElementById('rAmt');if(!a)return;a.value='';a.dataset.autoCalc='1';_rTarUpd();}
// Cuando el usuario edita manualmente el importe, desactivar autoCalc (#tarifa: y la pista dice «Importe a mano» con «Usar …»)
document.addEventListener('input',function(e){if(e.target&&e.target.id==='rAmt'){e.target.dataset.autoCalc='0';_rTarUpd(true);}});
function selPlat(k){
  _plat=k;
  PLAT_QUICK.forEach(p=>{const el=document.getElementById('po_'+p);if(el)el.classList.toggle('sel',p===k);});
  const custom=document.getElementById('platCustom');
  if(custom){
    if(!PLATS[k]){custom.value=k;}
    else{custom.value='';}
  }
  _rTarUpd(); // #tarifa: la tarifa solo vale en Sin app
}
// Lugar de devolución = lugar de entrega mientras no se toque (#96). Si se escribe otro, deja de seguirlo; si se vacía o se iguala, vuelve a seguirlo
function _bkPlaceSync(el){
  const d=document.getElementById('rDelP'),r=document.getElementById('rRetP');if(!d||!r)return;
  if(el===r){r.dataset.same=(!r.value.trim()||r.value===d.value)?'1':'0';return;}
  if(r.dataset.same==='1')r.value=d.value;
}
// #147 Duración rápida (alta y edición de alquiler, presupuesto): rellena el fin con la fecha de inicio + N días (como daysBetween: 1 día = 1 noche)
// o 30 días exactos («1 mes», #tarifa), y la hora de fin = la de inicio (N x 24 h exactas); lanza input y change como al escribirla a mano. Sin inicio: hoy.
const _DUR=[['1 día',1,0],['2 días',2,0],['3 días',3,0],['1 semana',7,0],['2 semanas',14,0],['1 mes',30,0]]; // #tarifa: «1 mes» = 30 días exactos (misma hora), el bloque de mes de la TARIFA
function _durPills(s,st,e,et){return '<div class="d-pills dur" role="group" aria-label="Duración rápida" data-ids="'+[s,st,e,et].join(' ')+'">'+_DUR.map(d=>'<button type="button" onclick="_durSet(this,'+d[1]+','+d[2]+')">'+d[0]+'</button>').join('')+'</div>';}
// Mismo día del mes siguiente; si ese mes no lo tiene (31/01), su último día (28/02 o 29/02)
function _addMonths(str,n){const p=String(str||'').split('-'),y=+p[0],m=+p[1],d=+p[2];if(!y||!m||!d)return '';return ymd(new Date(y,m-1+n,Math.min(d,new Date(y,m+n,0).getDate())));}
function _durSet(btn,days,months){
  const g=btn.parentNode.dataset.ids.split(' ').map(i=>document.getElementById(i)),sd=g[0],st=g[1],ed=g[2],et=g[3];if(!sd||!ed)return;
  const fire=el=>['input','change'].forEach(t=>el.dispatchEvent(new Event(t,{bubbles:true})));
  if(!sd.value){sd.value=todayStr();fire(sd);}
  ed.value=months?_addMonths(sd.value,months):addDays(sd.value,days);
  if(st&&et&&st.value)et.value=st.value;
  fire(ed);
}
function _updatePlatFromCustom(val){
  const v=val.trim().toLowerCase().replace(/\s+/g,'');
  _plat=v||'sinapp';
  PLAT_QUICK.forEach(p=>{const el=document.getElementById('po_'+p);if(el)el.classList.toggle('sel',false);});
  _rTarUpd(); // #tarifa
}
async function submitRental(){
  const v=gV();if(!v)return;
  const sd=document.getElementById('rSD').value,st=document.getElementById('rST').value;
  const ed=document.getElementById('rED').value,et=document.getElementById('rET').value;
  const amt=parseFloat(document.getElementById('rAmt').value);
  // Cliente: lo escrito en el formulario (al elegir una ficha se rellena con sus datos y se puede corregir)
  const _clD=_clFormVals('rClientPicker');
  let clientName=_clD.name||'',clientPhone=_clD.phone||'',clientDni=(_clD.dni||'').toUpperCase();
  const notes=(document.getElementById('rNotes')?.value||'').trim();
  const deliveryPlace=(document.getElementById('rDelP')?.value||'').trim(),returnPlace=(document.getElementById('rRetP')?.value||'').trim()||deliveryPlace;
  const kmStart=_parseKm(document.getElementById('rKmStart')?.value);
  const kmEnd=_parseKm(document.getElementById('rKmEnd')?.value);
  if(!sd||!ed||!st||!et){uiAlert('Completa las fechas y horas');return;}
  if(!_kmOrAlert(kmStart)||!_kmOrAlert(kmEnd))return;
  {const _n=document.getElementById('exKmPrepagoN'),_c=document.getElementById('ex_exKmPrepago');
    if(_c&&_c.checked&&_n&&String(_n.value||'').trim()&&!_kmOrAlert(_parseKm(_n.value)))return;}
  if(_kmEndBelowStart(kmStart,kmEnd)){uiAlert('Los km de fin no pueden ser menores que los de inicio');return;}
  const ns=new Date(sd+'T'+st),ne=new Date(ed+'T'+et);
  if(ne<=ns){uiAlert('La fecha/hora de fin debe ser posterior al inicio');return;}
  if(isNaN(amt)||amt<0){uiAlert('Introduce un importe válido');return;}
  const conflict=_findBookingConflict(v,sd,st,ed,et);
  if(conflict){uiAlert('Conflicto:\n'+_conflictText(conflict));return;}
  {if(_clAge(_clD.birthdate,sd)==null){uiAlert(_clAgeGate(_clD.birthdate,sd,false)+' La fecha está en el paso 1, dentro de «Más datos (para el contrato)».');return;}if(!await _clAgeAsk(_clD.birthdate,sd,'El cliente'))return;} // #193: sin fecha bloquea; menor de 26 avisa
  const bId=uid();
  // Ficha única (antes de crear nada): DNI de otra ficha → confirma y enlaza; si se cancela algo, no se crea el alquiler
  {
    const _pkR=document.getElementById('rClientPicker')?.dataset?.clId||'';
    const _unlinkR=()=>CL.forEach(c=>{if(Array.isArray(c.bookingIds))c.bookingIds=c.bookingIds.filter(x=>x!==bId);});
    const _chgR=await _clDniChange(_pkR,clientDni,{bId,startDate:sd});
    if(!_chgR.ok)return;
    if(_chgR.other){clientName=_chgR.other.name||'';clientPhone=_chgR.other.phone||'';clientDni=(_chgR.other.dni||'').toUpperCase();}
    else{
      const _fcR=await _clUpsert(Object.assign({},_clD,{id:_pkR,dni:clientDni}),{bId});
      if(_fcR&&_clKey(_fcR.dni)&&_clKey(_fcR.dni)!==_clKey(clientDni)){_unlinkR();uiAlert('El DNI escrito no coincide con el de la ficha del cliente. Corrígelo o acepta actualizar la ficha.');return;}
    }
  }
  if(!v.finances)v.finances=[];
  if(!v.bookings)v.bookings=[];
  // Recoger extras seleccionados
  window._exKeep=null;window._adFormV=2;const _durSR=_rentDaysU(_rentDays(sd,st,ed,et));
  const _isFurgSR=(v.vehicle_type||'').startsWith('l');
  const _extDataSR=_calcExtrasTotal(_durSR,_isFurgSR);
  const _payR=_ivaPayOk(document.getElementById('rPay')?.value); // método de pago: el del alquiler y, de entrada, el de sus extras
  const _extArrSR=Object.entries(_extDataSR.items).map(([id,ex])=>Object.assign({id,label:ex.label,amount:ex.amt},_payR?{payMethod:_payR}:{}));
  // Pro-rata: create one finance entry per month covered
  const fEntries=proRataEntries(sd,ed,amt,_plat,notes,bId);
  fEntries.forEach(e=>v.finances.push(e));
  // Store array of financeIds in booking
  const fIds=fEntries.map(e=>e.id);
  const _priceDaySR=parseFloat(document.getElementById('rPriceDay')?.value)||null;
  // Fianza: la escrita (también 0). Vacía: la de por defecto si es sin app; 0 en plataformas (gestionan ellas el depósito)
  const _fzRawSR=(document.getElementById('rFianza')?.value||'').trim();
  const _fzSR=_fzRawSR!==''?Math.max(0,Math.round((parseFloat(_fzRawSR.replace(',','.'))||0)*100)/100):(_plat==='sinapp'?(parseFloat(_fianzaDefault())||0):0);
  v.bookings.push({id:bId,startDate:sd,startTime:st,endDate:ed,endTime:et,platform:_plat,amount:amt,notes,clientName,clientPhone,clientDni,kmStart,kmEnd,financeIds:fIds,financeId:fIds[0]||null,paid:false,extras:_extArrSR,finance:[],priceDay:_priceDaySR,fianza:_fzSR,deliveryPlace,returnPlace,kmV:2,adV:2}); // PR 21: alquiler nuevo con las reglas nuevas de km
  // Guardar entradas de finanza por cada extra
  const _bkSR=v.bookings.find(b=>b.id===bId);
  if(_payR)_bkSR.payMethod=_payR;
  _extArrSR.forEach(function(ex){
    _bkSR.finance.push({id:uid(),type:'income',concept:ex.label,amount:ex.amount,date:sd,notes:'Extra contratado',_autoExtra:true});
    v.finances.push({id:uid(),type:'income',date:sd.slice(0,7)+'-01',category:ex.label,amount:ex.amount,description:ex.label+' · '+(clientName||'')+' · '+(v.plate||''),_bookingId:bId,_autoExtra:true});
  });
  if(kmEnd&&kmEnd>0){v.km=String(kmEnd);}
  save();closeSheet();renderDetail(document.getElementById('PC'));
}

// ═══════════════════════════════════════════════════════════ FINANCE TAB

function _bookingRealTotal(b){
  // Si cancelado → solo cuenta la penalización (ingreso o gasto)
  if(b.cancelled){
    const penInc=(b.finance||[]).filter(f=>f._cancellation&&f.type==='income').reduce((s,f)=>s+Number(f.amount||0),0);
    const penExp=(b.finance||[]).filter(f=>f._cancellation&&f.type==='expense').reduce((s,f)=>s+Number(f.amount||0),0);
    return penInc-penExp;
  }
  // Real total = base + extras + manual income - expenses
  const base=Number(b.amount||0);
  const extraInc=(b.finance||[]).filter(f=>!f._autoExtra&&!f._cancellation&&f.type==='income').reduce((s,f)=>s+Number(f.amount||0),0);
  const extraExp=(b.finance||[]).filter(f=>f.type==='expense'&&!f._cancellation).reduce((s,f)=>s+Number(f.amount||0),0);
  // Extras: usar b.extras si existe (nuevos alquileres), si no usar b.finance._autoExtra (contrato antiguo)
  const extrasFromArr=(b.extras||[]).reduce((s,e)=>s+Number(e.amount||0),0);
  const extrasFromFin=(b.finance||[]).filter(f=>f._autoExtra&&f.type==='income').reduce((s,f)=>s+Number(f.amount||0),0);
  const extrasSum=extrasFromArr>0?extrasFromArr:extrasFromFin;
  return base+extraInc+extrasSum-extraExp;
}

// Total facturado al cliente (bruto): base + extras + ampliaciones + cobros de devolución + ingresos adicionales.
// No resta los gastos internos del alquiler (eso es _bookingRealTotal, el resultado). Cancelado: igual que _bookingRealTotal.
function _bookingClientTotal(b){
  if(b.cancelled)return _bookingRealTotal(b);
  const fin=b.finance||[];
  const inc=fin.filter(f=>!f._autoExtra&&!f._cancellation&&f.type==='income').reduce((s,f)=>s+Number(f.amount||0),0);
  const fromArr=(b.extras||[]).reduce((s,e)=>s+Number(e.amount||0),0);
  const fromFin=fin.filter(f=>f._autoExtra&&f.type==='income').reduce((s,f)=>s+Number(f.amount||0),0);
  return Number(b.amount||0)+inc+(fromArr>0?fromArr:fromFin);
}

function _getVehicleAllFinances(v){
  // Returns all financial entries for calculations:
  //   - autoFromBooking proRata entries (base booking income — represents b.amount)
  //   - _extension entries (proRata for extended periods)
  //   - Vehicle-level entries (expenses, recurring — no bookingId)
  //   - b.finance manual extras (supplements, fees, discounts) <- INCLUDED
  //     because they are ADDITIONAL to b.amount, not part of it.
  //     Extension entries (Ampliación) are excluded here — already in _extension proRata.
  //     _autoExtra entries are excluded — already in proRata via v.finances.
  const result=[];
  (v.finances||[]).forEach(function(f){
    if(f._manualBookingEntry||f._bfId||f._syncedFromBookingFinance)return;
    if(f.bookingId&&!f.autoFromBooking&&!f._extension&&!f._cancellation)return;
    // Alquiler cancelado: se omite todo lo suyo en v.finances (prorrateo, extras con _bookingId
    // y la copia de la penalización). La penalización se toma una sola vez, de b.finance (abajo).
    const _fbid=f.bookingId||f._bookingId;
    if(_fbid){
      const bk=(v.bookings||[]).find(b=>b.id===_fbid);
      if(bk&&bk.cancelled&&(!f._cancellation||(bk.finance||[]).some(x=>x._cancellation)))return;
    }
    result.push(f);
  });
  // Add manual b.finance extras (not already represented in proRata)
  (v.bookings||[]).forEach(function(b){
    if(b.cancelled){
      // Alquiler cancelado: solo incluir la penalización
      (b.finance||[]).filter(function(f){return f._cancellation;}).forEach(function(f){
        result.push({id:'_bf_'+f.id,_fromBFinance:true,type:f.type,date:f.date||b.startDate,category:f.concept||'Penalización cancelación',amount:Number(f.amount)||0,bookingId:b.id,_cancellation:true});
      });
      return;
    }
    (b.finance||[]).forEach(function(f){
      if(f._autoExtra)return; // already in proRata via v.finances
      if(f.concept&&f.concept.startsWith('Ampliaci'))return; // already in _extension proRata
      result.push({
        id:'_bf_'+f.id,
        _fromBFinance:true,
        type:f.type,
        date:f.date||b.startDate,
        category:f.concept||'Extra alquiler',
        amount:Number(f.amount)||0,
        bookingId:b.id,
      });
    });
    // Alquileres antiguos: extras de b.extras sin su copia _autoExtra en v.finances (mismo criterio que _getVehicleAllFinancesDisplay)
    const _vfEx=(v.finances||[]).some(function(f){return f._autoExtra&&f._bookingId===b.id&&!f.bookingId;});
    if(!_vfEx)(b.extras||[]).forEach(function(ex){result.push({id:'_bex_'+ex.id+'_'+b.id,_fromBFinance:true,type:'income',date:b.startDate,category:ex.label||'Extra',amount:Number(ex.amount)||0,bookingId:b.id});});
  });
  return result;
}

// Display version — same data but with full metadata for the finance tab list
function _getVehicleAllFinancesDisplay(v){
  // Start from proRata + vehicle expenses only (exclude _fromBFinance simplifications)
  const result=_getVehicleAllFinances(v).filter(function(f){return !f._fromBFinance;});
  // Add b.finance entries with full display metadata
  (v.bookings||[]).forEach(function(b){
    if(b.cancelled){
      // Alquiler cancelado: solo mostrar la penalización en el historial de finanzas
      (b.finance||[]).filter(function(f){return f._cancellation;}).forEach(function(f){
        result.push({
          id:'_bf_'+f.id,
          _bfEntry:false,
          _fromBFinance:true,
          _cancellation:true,
          type:f.type,
          date:f.date||b.startDate,
          category:f.concept||'Penalización cancelación',
          amount:Number(f.amount)||0,
          description:f.concept+(b.clientName?' · '+b.clientName:''),
          bookingId:b.id,
          _bookingRef:'[CANCELADO] '+b.startDate+'→'+b.endDate+(b.clientName?' · '+b.clientName:''),
          autoFromBooking:false
        });
      });
      return; // omitir b.amount, extras y resto de b.finance del alquiler cancelado
    }
    (b.finance||[]).forEach(function(f){
      if(f._autoExtra)return;
      const isExtension=f.concept&&f.concept.startsWith('Ampliaci');
      result.push({
        id:'_bf_'+f.id,
        _bfEntry:!!isExtension,
        _fromBFinance:true,
        type:f.type,
        date:f.date||b.startDate,
        category:f.concept||'Movimiento alquiler',
        amount:Number(f.amount)||0,
        description:(f.concept||'')+(b.clientName?' · '+b.clientName:''),
        bookingId:b.id,
        _bookingRef:b.startDate+'→'+b.endDate+(b.clientName?' · '+b.clientName:''),
        autoFromBooking:false
      });
    });
    // Extras seleccionados al crear el alquiler (b.extras). Si el alta ya los registró en
    // v.finances (_autoExtra con _bookingId), ya están arriba: no se suman otra vez.
    const _vfExtras=(v.finances||[]).some(function(f){return f._autoExtra&&f._bookingId===b.id&&!f.bookingId;});
    if(!_vfExtras)(b.extras||[]).forEach(function(ex){
      result.push({
        id:'_bex_'+ex.id+'_'+b.id,
        _bfEntry:false,
        _fromBFinance:true,
        _fromExtras:true,
        type:'income',
        date:b.startDate,
        category:ex.label||'Extra',
        amount:Number(ex.amount)||0,
        description:ex.label+(b.clientName?' · '+b.clientName:''),
        bookingId:b.id,
        _bookingRef:b.startDate+'→'+b.endDate+(b.clientName?' · '+b.clientName:''),
        autoFromBooking:false
      });
    });
  });
  return result;
}

function renderFin(v){
  const finsDisplay=_getVehicleAllFinancesDisplay(v); // proRata + b.finance extras + vehicle expenses
  const filtered=finsDisplay.filter(e=>{
    if(finFilter!=='all'&&e.type!==finFilter)return false;
    if(finMonth&&!e.date.startsWith(finMonth))return false;
    return true;
  }).sort((a,b)=>b.date.localeCompare(a.date));
  // Totals: exclude _bfEntry (extension entries already proRata'd — avoid double counting)
  const tI=filtered.filter(e=>e.type==='income'&&!e._bfEntry&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tE=filtered.filter(e=>e.type==='expense'&&!e._bfEntry&&!_isOwnerPaid(v,e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tP=tI-tE;
  // KPIs
  const now=new Date();
  const curM=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const dimM=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
  const allBk=(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation);
  // A6 (auditoría 13/12/2026): las 4 cifras son del mes, con los criterios de Analítica. Alquileres = los activos en el mes (algún día en él); duración media =
  // la de esos alquileres (_rentDays); €/día = facturado del mes ÷ días cobrados del mes («Precio medio día» de Analítica; en gestión, con la fianza compensada)
  const mBk=allBk.filter(b=>_daysInBooking(b).some(d=>d.slice(0,7)===curM));
  const mDays=new Set(allBk.flatMap(_daysInBooking).filter(d=>d.slice(0,7)===curM)).size;
  const occ=Math.round(mDays/dimM*100);
  const avgDur=mBk.length?Math.round(mBk.reduce((s,b)=>s+_rentDaysNum(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime)),0)/mBk.length*10)/10:0;
  const _anI=_anIdx(v,null),_fmM=_anI.fin[curM]||[],_dcM=_anI.dc[curM]||0;
  const _facM=v.vtype==='managed'?_ownerSettle(v,_fmM,curM).tI:_fmM.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const isD=_isDesk();
  // Cifra Doto de la pantalla: el beneficio de los movimientos filtrados (mismo tP de siempre)
  const _pS=fmtF(tP).split(','),_pE=_pS[0].replace(/\./g,''),_pD=_pS.length>1?','+_pS.slice(1).join(','):'';
  let h=`<div class="fl-fin">${isD?'<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start;height:calc(100vh - 140px)"><div style="overflow-y:auto;height:100%">':''}
  <div class="d-acts fl-acts">
    <button class="btn-pri" onclick="openAddEntry()">＋ Añadir movimiento</button>
    <div class="two">
      <button class="btn-sec" onclick="openVehicleRecurring('${escJs(v.id)}')">${ico('repeat')} Recurrentes</button>
      <button class="btn-sec" onclick="openReport('${escJs(v.id)}')">${ico('doc')} Informe</button>
    </div>
  </div>
  <div class="al-h"><h3>Este mes</h3><span class="q">${MON_ES[now.getMonth()]}</span></div>
  <div class="d-kpi fl-kpi" style="--c:2">
    <div><b>${occ}%</b><span>Ocupación</span></div>
    <div><b>${String(avgDur).replace('.',',')}d</b><span>Duración media</span></div>
    <div><b>${mBk.length}</b><span>Alquileres</span></div>
    <div><b>${_dcM?fmt(_facM/_dcM):'—'}</b><span>€ / día</span></div>
  </div>
  ${buildMonthlyChart(v)}
  ${isD?'</div><div style="height:100%;display:flex;flex-direction:column;min-height:0">':''}
  <div class="al-h fl-mh"><h3>Movimientos</h3><span class="q">${String(filtered.length).padStart(2,'0')}</span></div>
  <div class="d-pills fl-ff" role="group" aria-label="Tipo de movimiento">
    ${['all','income','expense'].map(t=>{const a=finFilter===t;const L={all:'Todos',income:'Ingresos',expense:'Gastos'};return `<button type="button" aria-pressed="${a}" onclick="setFF('${escJs(t)}')">${L[t]}</button>`;}).join('')}
  </div>
  <input type="month" class="fl-fm" aria-label="Mes" value="${esc(safeMonth(finMonth))}" onchange="setFM(this.value)"/>
  <div class="d-tot fl-tot">
    <span class="q">Beneficio · ${finMonth?'mes':'total'}</span>
    <div class="d-n n2${tP<0?' neg':tP>0?' c-ok':''}">${esc(_pE)}<small>${esc(_pD)}</small></div>
    <div class="spec fl-ie"><div><i class="dt dt-ok"></i>${finMonth?'MES':'TOTAL'} ING.<b class="ok">${fmt(tI)}</b></div><div><i class="dt dt-err"></i>${finMonth?'MES':'TOTAL'} GST.<b class="err">${fmt(tE)}</b></div></div>
  </div>
  ${isD?'<div style="flex:1;overflow-y:auto;min-height:0;padding-right:4px">':''}`;
  if(!filtered.length){h+=`<div class="d-empty fl-em">${ico('euro')}<h3>Sin movimientos</h3><p>Prueba con otro filtro o pulsa «Añadir movimiento».</p></div>`;}
  else{
    h+='<div class="d-list fl-ml">';
    filtered.forEach(e=>{
      const isIn=e.type==='income';const isA=!!e.autoFromBooking;
      // Fila fina: punto verde/rojo · categoría (icono de coche si viene de un alquiler) / fecha · descripción / mantenimiento · importe con signo · ×
      h+=`<div class="fl-mv">
        <i class="dt ${isIn?'dt-ok':'dt-err'}"></i>
        <div class="t"><span class="c">${isA?ico('car')+' ':''}${esc(e.category)}${esc(_depNoSuma(e))}</span><span class="s">${esc(fmtDMY(e.date))}${e.description?' · '+esc(e.description):''}</span>${e.maint?`<span class="s">${ico('wrench')} ${esc(e.maint.work||'')}${e.maint.km?' · '+esc(Number(e.maint.km).toLocaleString('es-ES'))+'km':''}${e.maint.shop?' · '+esc(e.maint.shop):''}</span>`:''}</div>
        <b class="${isIn?'ok':'err'}">${isIn?'+':'-'}${fmt(e.amount)}</b>
        ${!isA?`<button type="button" class="as-btn as-btn-in al-x" role="button" aria-label="Borrar movimiento" onclick="delEntry('${escJs(e.id)}')">×</button>`:'<span></span>'}
      </div>`;
    });
    h+='</div>';
  }
  h+=`${isD?'</div></div></div>':''}`;h+='</div>';return h;
}
function setFF(f){finFilter=f;renderDetail(document.getElementById('PC'));}
function setFM(m){finMonth=m;if(m)chartYear=parseInt(m.split('-')[0]);renderDetail(document.getElementById('PC'));}
function delEntry(id){const v=gV();if(!v)return;v.finances=(v.finances||[]).filter(e=>e.id!==id);save();renderDetail(document.getElementById('PC'));}
function openAddEntry(){
  _etype='expense';
  const today=todayStr();
  openSheet(`<div class="stitle">Movimiento manual</div>
    <div class="ssub">Ingreso o gasto de este vehículo</div>
    <div class="d-seg fl-et" role="group" aria-label="Tipo de movimiento"><button type="button" id="tInc" aria-pressed="false" onclick="swET('income')">${ico('coins')} Ingreso</button><button type="button" id="tExp" aria-pressed="true" onclick="swET('expense')">${ico('trend-down')} Gasto</button></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="eAmt">Importe</label><div class="d-pre"><span>€</span><input id="eAmt" type="number" step="0.01" placeholder="0.00" inputmode="decimal"/></div></div>
      <div class="d-f"><label class="q" for="eDate">Fecha</label><input id="eDate" type="date" value="${esc(safeDate(today))}"/></div>
    </div>
    <div class="d-f"><label class="q" for="eCat">Categoría</label><select id="eCat" onchange="toggleMaintFields()">${EXP_CATS.map(c=>`<option>${c}</option>`).join('')}</select></div>
    <div class="d-f" id="repCause" style="display:none"><label class="q" id="repCauseL">Causa</label><div class="d-seg" role="group" aria-labelledby="repCauseL"><button type="button" class="tap44" id="repDes" aria-pressed="true" onclick="setRepCause('Reparación')">Desgaste</button><button type="button" class="tap44" id="repCli" aria-pressed="false" onclick="setRepCause('Daño cliente')">Cliente</button></div><div class="d-hint">Desgaste: lo paga el propietario · Cliente: no se le carga al propietario</div></div>
    <div class="d-f"><label class="q" for="eDesc">Descripción</label><input id="eDesc" placeholder="Opcional" autocomplete="off"/></div>
    <div id="maintFields" style="display:none">
      <div class="al-h"><h3>Mantenimiento</h3>${ico('wrench')}</div>
      <div class="d-f"><label class="q" for="eMaintWork">Trabajo</label><input id="eMaintWork" placeholder="Ej: Cambio de aceite, filtros, pastillas..." autocomplete="off"/></div>
      <div class="d-2">
        <div class="d-f"><label class="q" for="eMaintKm">Km ahora</label><input id="eMaintKm" type="text" inputmode="numeric" placeholder="Km actuales"/></div>
        <div class="d-f"><label class="q" for="eMaintNextKm">Próximo (km)</label><input id="eMaintNextKm" type="text" inputmode="numeric" placeholder="Ej: 55000"/></div>
      </div>
      <div class="d-f"><label class="q" for="eMaintNextDate">Próxima fecha</label><input id="eMaintNextDate" type="date"/><div class="d-hint">Opcional</div></div>
      <div class="d-f"><label class="q" for="eMaintShop">Taller</label><input id="eMaintShop" placeholder="Nombre del taller o proveedor..." autocomplete="off"/></div>
    </div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitEntry()">${ico('save')} Añadir</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}
function toggleMaintFields(){
  const cat=document.getElementById('eCat');
  const fields=document.getElementById('maintFields');
  if(!cat||!fields)return;
  fields.style.display=(cat.value==='Mantenimiento periódico'||cat.value==='Mantenimiento')?'block':'none';
  const rc=document.getElementById('repCause');
  if(rc){
    const isRep=cat.value==='Reparación'||cat.value==='Daño cliente';
    rc.style.display=isRep?'':'none';
    const d=document.getElementById('repDes'),c=document.getElementById('repCli');
    if(d)d.setAttribute('aria-pressed',String(cat.value==='Reparación'));
    if(c)c.setAttribute('aria-pressed',String(cat.value==='Daño cliente'));
  }
}
function setRepCause(c){const cat=document.getElementById('eCat');if(!cat)return;cat.value=c;toggleMaintFields();}
function swET(t){
  _etype=t;
  const inc=document.getElementById('tInc'),exp=document.getElementById('tExp'),cat=document.getElementById('eCat');
  if(!inc||!exp||!cat)return;
  // Estado del segmentado con aria-pressed (antes colores en línea); mismas categorías
  inc.setAttribute('aria-pressed',String(t==='income'));exp.setAttribute('aria-pressed',String(t!=='income'));
  if(t==='income'){cat.innerHTML=INC_CATS.map(c=>`<option>${c}</option>`).join('');}
  else{cat.innerHTML=EXP_CATS.map(c=>`<option>${c}</option>`).join('');}
  toggleMaintFields();
}
function submitEntry(){
  const v=gV();if(!v)return;
  const amt=parseFloat(document.getElementById('eAmt').value);
  if(!amt||isNaN(amt)){uiAlert('Introduce un importe válido');return;}
  if(!v.finances)v.finances=[];
  const cat=document.getElementById('eCat').value;
  const entry={id:uid(),type:_etype,date:document.getElementById('eDate').value,category:cat,amount:amt,description:document.getElementById('eDesc').value.trim()};
  // If maintenance, attach extra fields
  if(cat==='Mantenimiento periódico'||cat==='Mantenimiento'){
    const maintKmVal=document.getElementById('eMaintKm')?.value;
    const maintNextKmVal=document.getElementById('eMaintNextKm')?.value;
    const _mKm=_parseKm(maintKmVal),_mNext=_parseKm(maintNextKmVal);
    if(!_kmOrAlert(_mKm)||!_kmOrAlert(_mNext))return;
    entry.maint={
      work:document.getElementById('eMaintWork')?.value.trim()||'',
      km:_mKm,
      nextKm:_mNext,
      nextDate:document.getElementById('eMaintNextDate')?.value||'',
      shop:document.getElementById('eMaintShop')?.value.trim()||''
    };
    // Auto-update vehicle maint_km and next maint date
    if(entry.maint.km){v.maint_km=String(entry.maint.km);}
    if(entry.maint.nextDate){v.maint_date=entry.maint.nextDate;}
  }
  v.finances.push(entry);
  save();closeSheet();renderDetail(document.getElementById('PC'));
}

// ═══════════════════════════════════════════════════════════ INFO TAB
function renderInfo(v){
  const isM=v.vtype==='managed';
  const comm=(v.commission==null||v.commission===''?30:Number(v.commission));
  const fields=[['Tipo',isM?'En gestión':'Propio'],['Tipo vehículo',vtypeLabel(v.vehicle_type||'turismo')],['Nombre',v.name],['Matrícula',v.plate],['Modelo',v.model||'—'],['Año',v.year||'—'],['Combustible',v.fuel||'—'],['Km actuales',v.km?Number(v.km).toLocaleString('es-ES')+' km':'—'],['Km últ. mant.',v.maint_km?Number(v.maint_km).toLocaleString('es-ES')+' km'+(v.km?' ('+Number(Number(v.km)-Number(v.maint_km)).toLocaleString('es-ES')+' km desde entonces)':''):'—'],['Nº bastidor',v.chassis||'—'],['Precio compra',v.purchase_price?fmtF(Number(v.purchase_price)):'—'],['Año compra',v.purchase_year||'—'],['Notas',v.notes||'—']];
  const _w=['Km últ. mant.','Nº bastidor','Notas']; // datos largos: a todo el ancho de la ficha técnica
  const _chip=(c,t)=>'<span class="chip '+c+'">'+t+'</span>';
  let h=`<div class="fl-inf">
  ${_gxSecH(v)}
  ${_dcSecH(v)}
  ${_vtSecH(v)}
  <div class="al-h fl-ih"><h3>Ficha del vehículo</h3><button class="btn-sec fl-ed" onclick="openEditV('${escJs(v.id)}')">${ico('edit')} Editar</button></div>
  ${(()=>{const isD=_isDesk();
  const curKm=Number(v.km)||0;const maintKm=Number(v.maint_km)||0;
  const kmDiff=curKm&&maintKm?curKm-maintKm:null;
  const kmExpired=kmDiff!==null&&kmDiff>=10000;const kmUrgent=kmDiff!==null&&kmDiff>=9000&&!kmExpired;
  const maintDateVal=v.maint_date||'';
  const maintDays=maintDateVal?_daysUntil(maintDateVal):null;
  const maintDateExpired=maintDays!==null&&maintDays<0;
  const maintDateUrgent=maintDays!==null&&maintDays<=30&&!maintDateExpired;
  // Estado del mantenimiento: rojo si algo ha vencido, acento si está cerca (chip con punto + texto, sin cajas de color)
  const anyExpired=kmExpired||maintDateExpired;
  const anyUrgent=kmUrgent||maintDateUrgent;
  const kmCls=kmExpired?' err':kmUrgent?' fl-wa':'';
  const dateCls=maintDateExpired?' err':maintDateUrgent?' fl-wa':'';
  const maintKmCard='<div class="fl-vr fl-mt"><div class="fl-vl"><div class="t">'+ico('wrench')+' Mantenimiento periódico</div>'
    +(anyExpired?_chip('chip-err','Vencido'):anyUrgent?_chip('chip-warn','Próximo'):(kmDiff!==null||maintDays!==null)?_chip('chip-ok','Al día'):_chip('chip-gray','Sin datos'))
    +'</div></div>'
    +'<div class="d-2 fl-m2">'
    // --- KM column ---
    +'<div class="d-f"><span class="q">Km último mant.</span>'
    +'<div class="al-suf"><input type="text" value="'+esc(v.maint_km||'')+'" inputmode="numeric" placeholder="Ej: 45000" aria-label="Km del último mantenimiento" onchange="saveMaintKm(\''+escJs(v.id)+'\',this.value)"/><span>km</span></div>'
    +(kmDiff!==null?'<div class="d-hint'+kmCls+'">'+(kmExpired?(ico('alert')+' Vencido (+')+kmDiff.toLocaleString('es-ES')+'km)':kmUrgent?'Faltan '+(10000-kmDiff).toLocaleString('es-ES')+'km':kmDiff.toLocaleString('es-ES')+'km recorridos')+'</div>':'<div class="d-hint">Alerta a 10.000km</div>')
    +'</div>'
    // --- Date column ---
    +'<div class="d-f"><span class="q">Próxima fecha</span>'
    +'<input type="date" value="'+esc(safeDate(maintDateVal))+'" aria-label="Próxima fecha de mantenimiento" onchange="saveDate(\''+escJs(v.id)+'\',\'maint_date\',this.value)"/>'
    +(maintDays!==null?'<div class="d-hint'+dateCls+'">'+(maintDateExpired?(ico('alert')+' Fecha vencida'):maintDateUrgent?'En '+maintDays+'d':'En '+maintDays+'d')+'</div>':'')
    +'</div>'
    +'</div>'
    +((anyExpired||anyUrgent)?'<p class="d-note fl-nt">Hacer lo que llegue primero (km o fecha)</p>':'');
  const _ins=[v.insurer,v.policy?'póliza '+v.policy:'',v.insurance_type].filter(Boolean).join(' · ');
  const alertsPanel=`<div class="fl-sec"><div class="al-h"><h3>Vencimientos</h3><span class="q">ITV · seguro · taller</span></div>
  <div class="fl-vls">
    ${ALERT_FIELDS.map(([field,label,ic])=>{
      const val=v[field]||'';
      const days=val?_daysUntil(val):null;
      const urgent=days!==null&&days<=30;
      const expired=days!==null&&days<0;
      const st=days===null?_chip('chip-gray','Sin fecha'):_chip(expired?'chip-err':urgent?'chip-warn':'chip-ok',expired?'Vencido hace '+Math.abs(days)+'d':days===0?'Vence HOY':'Vence en '+days+'d');
      const sub=field==='insurance_date'&&_ins?'<div class="s">'+esc(_ins)+'</div>':'';
      return '<div class="fl-vr"><div class="fl-vl"><div class="t">'+ico(ic)+' '+label+'</div>'+st+sub+'</div><input type="date" value="'+esc(safeDate(val))+'" aria-label="'+label+'" onchange="saveDate(\''+escJs(v.id)+'\',\''+field+'\',this.value)"/></div>';
    }).join('')}
    ${maintKmCard}
  </div></div>`;
  const fichaPanel='<div class="spec fl-spec">'+fields.map(([k,val])=>'<div'+(_w.includes(k)?' class="w2"':'')+'>'+esc(k)+'<b>'+esc(val)+'</b></div>').join('')+'</div>';
  if(isD)return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start;margin-bottom:16px">'+fichaPanel+alertsPanel+'</div>';
  return fichaPanel+alertsPanel;
  })()}
  ${isM?`<div class="fl-sec"><div class="al-h"><h3>Propietario</h3>${(()=>{const o=OW.find(o=>o.id===v.ownerId);return o?_sxEye(o.phone||o.email):'';})()}</div>
  ${(()=>{
    const owner=OW.find(o=>o.id===v.ownerId);
    if(owner){
      return '<div class="fl-or">'
        +'<div class="fl-ol">'
        +'<div class="t">'+esc(owner.name)+'</div>'
        +(owner.phone?('<div class="s">'+ico('phone')+' ')+_sx('tel',owner.phone)+'</div>':'')
        +(owner.email?('<div class="s">'+ico('mail')+' ')+_sx('email',owner.email)+'</div>':'')
        +'</div>'
        +'<button class="btn-sec" onclick="openOwnerReport(\''+escJs(owner.id)+('\')">'+ico('doc')+' Informe</button>')
        +'</div>';
    }
    return '<div class="d-f">'
      +'<select id="ownerAssign" onchange="assignOwner(\''+escJs(v.id)+'\',this.value)" aria-label="Propietario">'
      +'<option value="">— Sin asignar —</option>'
      +OW.map(o=>'<option value="'+esc(o.id)+'"'+(o.id===v.ownerId?' selected':'')+'>'+esc(o.name)+'</option>').join('')
      +'</select>'
      +(OW.length===0?('<div class="d-hint">Primero crea propietarios en la sección '+ico('users')+'</div>'):'')
      +'</div>';
  })()}</div>
  <div class="fl-sec"><div class="al-h"><h3>Comisión Deiros</h3></div>
    <div class="d-f"><label class="q" for="commInput">Porcentaje</label>
    <div class="al-in"><div class="al-suf"><input type="text" id="commInput" value="${_fmtPct(comm)}" inputmode="decimal"/><span>%</span></div>
      <button class="btn-sec" onclick="saveComm('${escJs(v.id)}')">Guardar</button>
    </div>
    <div class="d-hint">% de lo facturado en el mes, menos los gastos 5.3 (desde 11/2026), que va al negocio.</div></div>
    <div class="d-pills fl-cp">${[10,20,25,30,35,40,50].map(p=>`<button type="button" onclick="document.getElementById('commInput').value=${p}">${p}%</button>`).join('')}</div></div>`:''}
  <div class="fl-sec"><div class="al-h"><h3>Kilómetros</h3>${ico('odometer')}</div>
  ${(()=>{
    const bksKm=(v.bookings||[]).filter(b=>b.kmStart||b.kmEnd).sort((a,b)=>b.startDate.localeCompare(a.startDate));
    const totalKm=bksKm.reduce((s,b)=>s+(b.kmStart&&b.kmEnd?b.kmEnd-b.kmStart:0),0);
    if(!bksKm.length) return '<div class="d-hint">Sin registros de km. Añádelos al crear alquileres.</div>';
    return '<div class="d-kv"><span>Total km registrados</span><b class="fl-bl2">'+totalKm.toLocaleString('es-ES')+' km</b></div>'
      +'<div class="d-list">'
      +bksKm.slice(0,8).map(b=>{
        const km=b.kmStart&&b.kmEnd?b.kmEnd-b.kmStart:null;
        return '<div class="fl-hr">'
          +'<div class="t">'+esc(fmtDMY(b.startDate))+'<span>'+(b.kmStart?b.kmStart.toLocaleString('es-ES'):'—')+' → '+(b.kmEnd?b.kmEnd.toLocaleString('es-ES'):'—')+' km</span></div>'
          +'<b'+(km?' class="fl-bl2"':'')+'>'+(km?'+'+km.toLocaleString('es-ES')+' km':'—')+'</b>'
          +'</div>';
      }).join('')
      +'</div>';
  })()}</div>
  ${(()=>{const L=_alSnzLista(v);return `<div class="fl-sec mh-sec"><div class="al-h"><h3>Mantenimiento</h3><span class="q">ITV · seguro · taller</span></div>
  <div class="d-acts"><button type="button" class="btn-sec tap44" id="mhOpen" onclick="openMantHecho('${escJs(v.id)}','')">${ico('wrench')} Mantenimiento hecho</button></div>
  ${L.length?`<div class="al-snz"><div class="d-hint">Alertas pospuestas</div>`+L.map(x=>`<div class="al-sr"><span>${esc(x.label)} · vuelve el ${esc(fmtDMY(x.hasta))}</span><button type="button" class="btn-sec tap44" onclick="alertUnsnz('${escJs(v.id)}','${escJs(x.key)}')">${ico('bell')} Reactivar</button></div>`).join('')+`</div>`:''}</div>`;})()}
  <div class="fl-sec"><div class="al-h"><h3>Mantenimientos</h3>${ico('wrench')}</div>
  ${(()=>{
    const maints=(v.finances||[]).filter(e=>(e.category==='Mantenimiento periódico'||e.category==='Mantenimiento')).sort((a,b)=>b.date.localeCompare(a.date));
    if(!maints.length)return '<div class="d-hint">Sin mantenimientos registrados. Añade un gasto de categoría "Mantenimiento" o "Mantenimiento periódico".</div>';
    return '<div class="d-list">'
      +maints.map((e,i)=>{const m=e.maint||{};
        return '<div class="fl-hr">'
          +'<div class="t">'+esc(m.work||'Sin descripción')
          +('<span>'+ico('calendar')+' ')+esc(fmtDMY(e.date))+(m.km?' · '+m.km.toLocaleString('es-ES')+' km':'')+(m.shop?' · '+esc(m.shop):'')+'</span>'
          +(m.nextKm||m.nextDate?'<span class="fl-nx">Próximo: '+(m.nextKm?m.nextKm.toLocaleString('es-ES')+' km':'')+(m.nextKm&&m.nextDate?' / ':'')+esc(m.nextDate||'')+'</span>':'')
          +'</div>'
          +'<b class="err">-'+fmt(e.amount)+'</b>'
          +'</div>';
      }).join('')
      +'</div>'
      +'<button onclick="dlMaintReport(\''+escJs(v.id)+('\')" class="btn-sec fl-mr">'+ico('doc')+' Informe de mantenimientos</button>');
  })()}</div>
  <div class="fl-sec"><div class="al-h"><h3>Documentos</h3></div>
  <div class="d-acts"><div class="two al-two">
  ${isM&&v.ownerId?`<button class="btn-sec" onclick="openMgmtContractForm('${escJs(v.ownerId)}','${escJs(v.id)}')">${ico('clipboard')} Contrato de gestión</button>`:''}
  <button class="btn-sec" onclick="exportExcel('${escJs(v.id)}')">${ico('chart')} Exportar a Excel</button>
  ${v.archived?`<button class="btn-sec" onclick="restoreV('${escJs(v.id)}')">${ico('undo')} Reactivar vehículo</button>`:''}
  </div></div></div>
  <div class="al-dz fl-dz">
  ${v.archived?'':`<button class="btn-txt" onclick="archiveV('${escJs(v.id)}','${isM?'end':'sold'}')">${isM?(ico('handshake')+' Fin de gestión'):(ico('tag')+' Vendido')}</button>`}
  <button class="btn-txt err" onclick="deleteV('${escJs(v.id)}')">${ico('trash')} Eliminar definitivamente</button>
  </div>
  </div>`;
  return h;
}
function removeVPhoto(id){
  const v=V.find(v=>v.id===id);if(!v)return;
  delete v.photo;save();renderDetail(document.getElementById('PC'));
}

function openEditV(id){
  const v=V.find(v=>v.id===id);if(!v)return;
  const isM=v.vtype==='managed';
  window._editVId=id;
  window._editVtype=v.vtype||'own';
  window._editVehicleType=v.vehicle_type||'turismo';

  // Tipo de vehículo: rejilla de 4 × 2 opciones (la activa en acento, como el selector segmentado)
  const vtypeGrid=VTYPES.map(t=>{
    const active=t.id===(v.vehicle_type||'turismo');
    return `<button type="button" onclick="selEditVehicleType('${escJs(t.id)}')" id="evt_${t.id}" aria-pressed="${active}">${ico(t.icon)}<span>${t.label}</span></button>`;
  }).join('');
  const _vtd=(VTYPES.find(t=>t.id===(v.vehicle_type||'turismo'))||{}).desc||'';

  const ownerOpts=OW.map(o=>`<option value="${esc(o.id)}"${o.id===v.ownerId?' selected':''}>${esc(o.name)}</option>`).join('');

  openSheet(`<div class="fl-form"><div class="stitle">Editar vehículo</div>
    <div class="ssub">${esc(v.name)} · ${esc(v.plate)}</div>
    <div class="d-f"><span class="q">Propiedad</span>
      <div class="d-seg fl-seg" role="group" aria-label="Propiedad">
        <button type="button" id="evt_own" aria-pressed="${!isM}" onclick="selEditVtype('own')">${ico('car')} Propio</button>
        <button type="button" id="evt_managed" aria-pressed="${isM}" onclick="selEditVtype('managed')">${ico('handshake')} En gestión</button>
      </div>
    </div>
    <div id="editOwnerRow" style="display:${isM?'block':'none'}">
      <div class="d-f"><label class="q" for="evOwner">Propietario</label>
        <select id="evOwner"><option value="">— Sin asignar —</option>${ownerOpts}</select>
      </div>
    </div>
    <div class="d-f"><span class="q">Tipo de vehículo</span>
      <div class="fl-vt" role="group" aria-label="Tipo de vehículo">${vtypeGrid}</div>
      <div class="d-hint" id="evt_hint">${esc(_vtd)}</div>
    </div>
    <div class="d-f"><label class="q" for="evN">Nombre o alias *</label><input id="evN" value="${esc(v.name)}" autocomplete="off"/></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="evP">Matrícula *</label><input id="evP" class="m" value="${esc(v.plate)}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="evY">Año</label><input id="evY" type="number" value="${esc(v.year||'')}"/></div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="evMake">Marca</label><input id="evMake" value="${esc(v.make||'')}" placeholder="Ej: Renault" autocomplete="off"/></div>
      <div class="d-f"><label class="q" for="evM">Modelo</label><input id="evM" value="${esc(v.model||'')}" placeholder="Ej: Clio" autocomplete="off"/></div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="evFuel">Combustible</label>
        <select id="evFuel">
          <option value="">—</option>
          ${['Gasolina','Diésel','Híbrido','Eléctrico','GLP'].map(f=>`<option${f===(v.fuel||'')?'  selected':''}>${f}</option>`).join('')}
        </select>
      </div>
      <div class="d-f"><label class="q" for="evKm">Km actuales</label><input id="evKm" type="text" value="${esc(v.km||'')}" inputmode="numeric"/></div>
    </div>
    <div class="d-f"><label class="q" for="evTank">Depósito</label><div class="al-suf"><input id="evTank" type="number" min="0" step="0.1" inputmode="decimal" placeholder="Ej: 50" value="${esc(Number(v.tankL)>0?v.tankL:'')}"/><span>litros</span></div><div class="d-hint">Para calcular el combustible que falta</div></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="evPrice">Precio compra</label><div class="d-pre"><span>€</span><input id="evPrice" type="number" value="${esc(v.purchase_price||'')}" inputmode="decimal"/></div></div>
      <div class="d-f"><label class="q" for="evBuyYear">Año compra</label><input id="evBuyYear" type="number" value="${esc(v.purchase_year||'')}"/></div>
    </div>
    <div class="d-f"><label class="q" for="evChassis">Nº bastidor</label><input id="evChassis" class="m" value="${esc(v.chassis||'')}" placeholder="VIN / Nº bastidor" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
    <div class="d-f"><label class="q" for="evNo">Notas</label><input id="evNo" value="${esc(v.notes||'')}" autocomplete="off"/></div>
    <div class="al-h"><h3>Seguro</h3>${ico('shield')}</div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="evInsurer">Aseguradora</label><input id="evInsurer" value="${esc(v.insurer||'')}" placeholder="Ej: Mapfre" autocomplete="off"/></div>
      <div class="d-f"><label class="q" for="evPolicy">Nº póliza</label><input id="evPolicy" class="m" value="${esc(v.policy||'')}" placeholder="Nº póliza" autocomplete="off"/></div>
    </div>
    <div class="d-f"><label class="q" for="evInsType">Cobertura</label>
        <select id="evInsType">
          <option value="">—</option>
          ${['A todo riesgo','A terceros','A terceros ampliado'].map(x=>'<option'+(x===(v.insurance_type||'')?' selected':'')+'>'+x+'</option>').join('')}
        </select>
      </div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitEditV()">${ico('save')} Guardar cambios</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div></div>`);
}

function selEditVtype(t){
  window._editVtype=t;
  const o=document.getElementById('evt_own'),m=document.getElementById('evt_managed');
  // Estado del segmentado con aria-pressed (antes bordes y fondos en línea)
  if(o)o.setAttribute('aria-pressed',String(t==='own'));
  if(m)m.setAttribute('aria-pressed',String(t==='managed'));
  const ownerRow=document.getElementById('editOwnerRow');
  if(ownerRow)ownerRow.style.display=t==='managed'?'block':'none';
}

function selEditVehicleType(t){
  window._editVehicleType=t;
  VTYPES.forEach(vt=>{
    const el=document.getElementById('evt_'+vt.id);
    if(!el)return;
    el.setAttribute('aria-pressed',String(vt.id===t));
  });
  const hint=document.getElementById('evt_hint');if(hint)hint.textContent=(VTYPES.find(vt=>vt.id===t)||{}).desc||'';
}

function submitEditV(){
  const id=window._editVId;
  const v=V.find(v=>v.id===id);if(!v)return;
  const name=(document.getElementById('evN')?.value||'').trim();
  const plate=(document.getElementById('evP')?.value||'').trim();
  if(!name||!plate){uiAlert('Nombre y matrícula son obligatorios');return;}
  const newVtype=window._editVtype||v.vtype;
  if(newVtype==='managed'&&!OW.some(o=>o.id===(document.getElementById('evOwner')?.value||v.ownerId))){uiAlert('Un coche en gestión siempre tiene propietario: elígelo en «Propietario» antes de guardar (si aún no existe, créalo en Propietarios).');return;}
  const _evKm=_kmFromInput(document.getElementById('evKm')?.value,v.km);
  if(!_kmOrAlert(_evKm))return;
  v.name=name;
  v.plate=plate;
  v.make=(document.getElementById('evMake')?.value||'').trim();
  v.model=(document.getElementById('evM')?.value||'').trim();
  v.year=(document.getElementById('evY')?.value||'').trim();
  v.fuel=(document.getElementById('evFuel')?.value||'').trim();
  v.km=String(_evKm??'');
  {const _tk=parseFloat(document.getElementById('evTank')?.value);v.tankL=_tk>0?_tk:null;}
  v.purchase_price=(document.getElementById('evPrice')?.value||'').trim();
  v.purchase_year=(document.getElementById('evBuyYear')?.value||'').trim();
  v.chassis=(document.getElementById('evChassis')?.value||'').trim();
  v.notes=(document.getElementById('evNo')?.value||'').trim();
  v.insurer=(document.getElementById('evInsurer')?.value||'').trim();
  v.policy=(document.getElementById('evPolicy')?.value||'').trim();
  v.insurance_type=(document.getElementById('evInsType')?.value||'').trim();
  v.vehicle_type=window._editVehicleType||v.vehicle_type||'turismo';
  // Update vtype and color
  if(newVtype!==v.vtype){
    v.vtype=newVtype;
    v.color=newVtype==='managed'?COLOR_MAN:COLOR_OWN;
  }
  if(newVtype==='managed'){
    v.ownerId=document.getElementById('evOwner')?.value||v.ownerId||null;
  } else {
    v.ownerId=null;
  }
  save();closeSheet();renderDetail(document.getElementById('PC'));
}

function saveDate(id,field,val){const v=V.find(v=>v.id===id);if(!v)return;v[field]=val;save();render();}

// → js/pdf_excel.js: informe de mantenimiento (PR 3 de la división; solo movido)


// → js/pdf_excel.js: informe de negocio (PR 3 de la división; solo movido)


function runComparison(){
  const mA=document.getElementById('cmpA')?.value;
  const mB=document.getElementById('cmpB')?.value;
  const res=document.getElementById('cmpResults');
  if(!res)return;
  if(!mA||!mB){res.innerHTML='<div class="d-hint">Selecciona ambos períodos.</div>';return;}
  // anfix: Beneficio neto de Negocio (con los generales si no hay filtro) de los coches del filtro de Analítica, como la cifra principal
  const vs=_anVs(),X=new Map(),gN=_anGen();
  function periodStats(m){
    const s=_anStatsN(vs,[m],X,gN);
    return{inc:s.inc,exp:s.exp,profit:s.ben,bks:s.bks,days:s.occ,clients:s.clients,margin:_anMg(s),mH:_anMgH(s)};
  }
  const sA=periodStats(mA);const sB=periodStats(mB);
  function diff(a,b,isInv){
    const d=b-a;const pct=a!==0?Math.round(d/Math.abs(a)*100):null;
    const positive=(isInv?d<0:d>0);
    const cls=d===0?'':positive?'ok':'err';
    const arrow=d>0?'↑':d<0?'↓':'—';
    return `<span class="an-d ${cls}">${arrow}${pct!==null?Math.abs(pct)+'%':''}</span>`;
  }
  const [ayA,moA]=mA.split('-');const [ayB,moB]=mB.split('-');
  const lblA=MON_ES[parseInt(moA)-1]+' '+ayA;const lblB=MON_ES[parseInt(moB)-1]+' '+ayB;
  const rows=[
    ['Ingresos',fmt(sA.inc),fmt(sB.inc),diff(sA.inc,sB.inc,false)],
    ['Gastos',fmt(sA.exp),fmt(sB.exp),diff(sA.exp,sB.exp,true)],
    ['Beneficio',fmt(sA.profit),fmt(sB.profit),diff(sA.profit,sB.profit,false),[sA.profit,sB.profit]],
    ['Margen',sA.mH,sB.mH,sA.margin===null||sB.margin===null?'':diff(sA.margin,sB.margin,false)],
    ['Alquileres',sA.bks,sB.bks,diff(sA.bks,sB.bks,false)],
    ['Días ocupados',sA.days,sB.days,diff(sA.days,sB.days,false)],
    ['Clientes únicos',sA.clients,sB.clients,diff(sA.clients,sB.clients,false)],
  ];
  // Tabla limpia: cabecera mono, filas con línea fina, cifras en texto (antes azul/ámbar por periodo) y la variación en verde/rojo
  let h='<div class="an-cmp">';
  h+=`<div class="h"><span>Métrica</span><span>${lblA}</span><span>${lblB}</span><span>Δ</span></div>`;
  const _sem=n=>n>0?'c-ok':n<0?'c-err':'';
  rows.forEach(([lbl,vA,vB,d,res2],i)=>{
    h+=`<div>
      <span>${lbl}</span>
      <b class="${res2?_sem(res2[0]):''}">${vA}</b>
      <b class="${res2?_sem(res2[1]):''}">${vB}</b>
      <span>${d}</span>
    </div>`;
  });
  h+='</div>';
  res.innerHTML=h;
  // Pre-fill default month values if empty
  const elA=document.getElementById('cmpA');const elB=document.getElementById('cmpB');
  // keep values
}

function saveMaintKm(id,val){const v=V.find(v=>v.id===id);if(!v)return;const k=_kmFromInput(val,v.maint_km);if(!_kmOrAlert(k)){renderDetail(document.getElementById('PC'));return;}v.maint_km=k!=null&&k!==''?String(k):'';save();renderDetail(document.getElementById('PC'));}
function assignOwner(vId,ownerId){
  const v=V.find(v=>v.id===vId);if(!v)return;
  if(v.vtype==='managed'&&!OW.some(o=>o.id===ownerId)){uiAlert('Un coche en gestión siempre tiene propietario: elígelo en «Propietario» antes de guardar (si aún no existe, créalo en Propietarios).');renderDetail(document.getElementById('PC'));return;}
  v.ownerId=ownerId||null;save();renderDetail(document.getElementById('PC'));
}
function saveComm(id){const val=_commParse(document.getElementById('commInput').value);if(!Number.isFinite(val)||val<0||val>100){uiAlert('El porcentaje debe estar entre 0 y 100 (se admiten decimales, p. ej. 27,5).');return;}const v=V.find(v=>v.id===id);if(!v)return;v.commission=val;save();renderDetail(document.getElementById('PC'));}


// ═══════════════════════════════════════════════════════════ OWNERS
function renderOwnersBody(){
  const res=document.getElementById('owners-results'); if(!res)return;
  const toggleRow=document.getElementById('ownerToggleRow');
  const mode=_vOwnersMode;
  // Modo de vista: el activo con aria-pressed (antes colores en línea); mismos modos y onclick
  ['extended','compact','grid'].forEach(m=>{
    const d=document.getElementById('otog-'+m);
    if(d)d.setAttribute('aria-pressed',String(m===mode));
  });
  const q=_searchOwners.toLowerCase().trim();
  const filtered=OW.filter(o=>!q||o.name.toLowerCase().includes(q)||(o.dni||'').toLowerCase().includes(q)||(o.phone||'').includes(q));
  const _vdot=v=>'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>';
  let h='';
  if(!OW.length){
    h=`<div class="d-empty ow-e">${ico('users')}<h3>Sin propietarios</h3><p>Pulsa «Nuevo propietario» para añadir el primero</p></div>`;
  } else if(!filtered.length){
    h=`<div class="d-empty ow-e">${ico('search')}<h3>Sin resultados</h3><p>Prueba con otra búsqueda</p></div>`;
  } else if(mode==='grid'){
    // Cuadrícula: tarjetas compactas con ficha técnica de 2 datos y los coches como chips
    h=`<div class="cl-g">`;
    filtered.forEach(owner=>{
      const vehicles=V.filter(v=>!v.archived&&v.ownerId===owner.id);
      const totalI=vehicles.reduce((s,v)=>s+tInc(v),0);
      const totalP=totalI-vehicles.reduce((s,v)=>s+tExp(v),0);
      const avgComm=vehicles.length?Math.round(vehicles.reduce((s,v)=>s+((v.commission==null||v.commission===''?30:Number(v.commission))),0)/vehicles.length*100)/100:0;
      const toOwner=vehicles.reduce((s,v)=>s+_settleTotals(v,_getVehicleAllFinances(v)).toOwner,0);
      h+=`<div class="d-card s cl-gc" onclick="openOwnerProfile('${escJs(owner.id)}')" role="button" tabindex="0">
        <div><div class="cl-gn">${esc(owner.name)}</div>${owner.dni?`<div class="d-meta cl-gm">${esc(_sxM('dni',owner.dni))}</div>`:''}</div>
        <div class="spec cl-gs"><div>Ingresos<b class="cl-in">${fmt(totalI)}</b></div><div>Al prop.<b class="${toOwner<0?'ow-neg':''}">${fmt(toOwner)}</b></div></div>
        <div class="ow-chs">
          ${vehicles.map(v=>`<button type="button" class="as-btn as-btn-in chip no-dot ow-vc" onclick="event.stopPropagation();openV('${escJs(v.id)}')">${_vdot(v)}${esc(v.name)}</button>`).join('')}
          ${!vehicles.length?'<span class="mono2">Sin vehículos</span>':''}
        </div>
      </div>`;
    });
    h+=`</div>`;
  } else if(mode==='compact'){
    // Compacta: filas finas con lo que hay que pagar y los dos accesos (informe y editar)
    h=`<div class="d-list">`;
    filtered.forEach((owner,i)=>{
      const vehicles=V.filter(v=>!v.archived&&v.ownerId===owner.id);
      const totalI=vehicles.reduce((s,v)=>s+tInc(v),0);
      const totalP=totalI-vehicles.reduce((s,v)=>s+tExp(v),0);
      const avgComm=vehicles.length?Math.round(vehicles.reduce((s,v)=>s+((v.commission==null||v.commission===''?30:Number(v.commission))),0)/vehicles.length*100)/100:0;
      const toOwner=vehicles.reduce((s,v)=>s+_settleTotals(v,_getVehicleAllFinances(v)).toOwner,0);
      h+=`<div class="d-row ow-rc">
        <div class="al-b"><div class="t ell">${esc(owner.name)}</div><div class="s ell">${vehicles.length} vehículo${vehicles.length!==1?'s':''}${owner.dni?' · '+esc(_sxM('dni',owner.dni)):''}</div></div>
        <div class="r"><b class="${toOwner<0?'ow-neg':''}">${fmt(toOwner)}</b><span class="mono2">al prop.</span></div>
        <div class="ow-ia">
          <button class="d-ib tap44" onclick="openOwnerReport('${escJs(owner.id)}')" aria-label="Informe">${ico('doc')}</button>
          <button class="d-ib tap44" onclick="editOwner('${escJs(owner.id)}')" aria-label="Editar">${ico('edit')}</button>
        </div>
      </div>`;
    });
    h+=`</div>`;
  } else {
    // Lista (por defecto): una tarjeta por propietario (nombre · contacto · ficha técnica · coches en filas) y sus 3 accesos
    filtered.forEach(owner=>{
      const vehicles=V.filter(v=>!v.archived&&v.ownerId===owner.id);
      const totalI=vehicles.reduce((s,v)=>s+tInc(v),0);
      const totalE=vehicles.reduce((s,v)=>s+tExp(v),0);
      const totalP=totalI-totalE;
      const avgComm=vehicles.length?Math.round(vehicles.reduce((s,v)=>s+((v.commission==null||v.commission===''?30:Number(v.commission))),0)/vehicles.length*100)/100:0;
      const toOwner=vehicles.reduce((s,v)=>s+_settleTotals(v,_getVehicleAllFinances(v)).toOwner,0);
      h+=`<div class="d-card ow-c" onclick="openOwnerProfile('${escJs(owner.id)}')" role="button" tabindex="0">
        <div class="d-ch"><span class="q ac">Propietario</span>
          <div class="ow-ia">
            <button class="d-ib tap44" onclick="event.stopPropagation();openOwnerReport('${escJs(owner.id)}')" aria-label="Informe">${ico('doc')}</button>
            <button class="d-ib tap44" onclick="event.stopPropagation();editOwner('${escJs(owner.id)}')" aria-label="Editar">${ico('edit')}</button>
            <button class="d-ib tap44 ow-del" onclick="event.stopPropagation();deleteOwner('${escJs(owner.id)}')" aria-label="Eliminar">${ico('trash')}</button>
          </div>
        </div>
        <div><div class="d-ct al-ct">${esc(owner.name)}</div><div class="d-meta al-mt6">${[_sxM('dni',owner.dni),_sxM('tel',owner.phone),_sxM('email',owner.email)].filter(Boolean).map(x=>esc(x)).join(' · ')||'Sin datos de contacto'}</div></div>
        <div class="spec c3 ow-s">
          <div>Vehículos<b>${vehicles.length}</b></div>
          <div>Ingresos<b class="cl-in">${fmt(totalI)}</b></div>
          <div>Al propiet.<b class="${toOwner<0?'ow-neg':''}">${fmt(toOwner)}</b></div>
        </div>
        ${vehicles.length?`<div class="d-list ow-vl">
          ${vehicles.map(v=>`<button type="button" class="as-btn d-row ow-vr" onclick="openV('${escJs(v.id)}')">
            ${_vdot(v)}
            <div class="al-b"><div class="t ell">${esc(v.name)}</div><div class="s">${esc(v.plate)}</div></div>
            <span class="ow-ch">${ico('chevron')}</span>
          </button>`).join('')}
        </div>`:`<p class="d-hint">Sin vehículos asignados</p>`}
      </div>`;
    });
  }
  res.innerHTML=h;
}
function renderOwners(el){
  if(!document.getElementById('owners-results')){
    const isD=_isDesk();
    const owStats=isD?buildOwnersStats():'';
    const mode=_vOwnersMode;
    el.innerHTML=`<div class="anim">${isD?'<div style="display:grid;grid-template-columns:1fr 320px;gap:24px;align-items:start"><div>':''}
  <div class="cl-bar">
    <label class="cl-se">${ico('search')}<input type="text" id="searchOwnersInput" placeholder="Buscar nombre, DNI…" value="${esc(_searchOwners)}"
        oninput="_searchOwners=this.value;renderOwnersBody()"/></label>
    <div id="ownerToggleRow" class="d-seg cl-mode" role="group" aria-label="Vista">
      <button type="button" class="tap44" id="otog-extended" onclick="_vOwnersMode='extended';renderOwnersBody()" aria-pressed="true" aria-label="Lista">${ico('menu')}</button>
      <button type="button" class="tap44" id="otog-compact" onclick="_vOwnersMode='compact';renderOwnersBody()" aria-pressed="false" aria-label="Compacta">≡</button>
      <button type="button" class="tap44" id="otog-grid" onclick="_vOwnersMode='grid';renderOwnersBody()" aria-pressed="false" aria-label="Cuadrícula">⊞</button>
    </div>
  </div>
  <button type="button" class="btn-sec tap44 cm-open" id="cmOpenBtn" onclick="openCierreMes()">${ico('coins')} Cierre de mes con propietarios</button>
  <div id="owners-results"></div></div>${isD?'</div>'+owStats+'</div>':''}`;
  }
  renderOwnersBody();
}

function buildOwnersStats(){
  if(!OW.length) return '<div></div>';
  const managed=V.filter(v=>!v.archived&&v.vtype==='managed');
  return `<div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:16px">
      <div class="sec" style="margin-bottom:14px">PROPIETARIOS</div>
      ${[['Total propietarios',OW.length,'var(--amber)'],['Vehículos en gestión',managed.length,'var(--purple)'],['Sin propietario',managed.filter(v=>!v.ownerId).length,'var(--text3)']].map(([l,v,clr])=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)"><span style="font-size:13px;color:var(--text2)">${l}</span><span style="font-family:var(--mono);font-size:18px;font-weight:700;color:${safeColor(clr)}">${v}</span></div>`).join('')}
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px">
      <div class="sec" style="margin-bottom:14px">LIQUIDACIONES PENDIENTES</div>
      ${OW.map(o=>{const vs=V.filter(v=>!v.archived&&v.ownerId===o.id);const tot=vs.reduce((s,v)=>s+_settleTotals(v,_getVehicleAllFinances(v)).toOwner,0);return `<button type="button" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="openOwnerReport('${escJs(o.id)}')" class="as-btn"><div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:700">${esc(o.name)}</div><div style="font-size:12px;color:var(--text3);margin-top:2px">${vs.length} vehículo${vs.length!==1?'s':''}</div></div><div style="text-align:right;flex-shrink:0"><div style="font-family:var(--mono);font-size:14px;font-weight:700;color:var(--amber)">${fmt(tot)}</div><div style="font-size:12px;color:var(--text3);margin-top:2px">Total acum.</div></div></button>`;}).join('')||'<div style="font-size:13px;color:var(--text3);padding:10px 0">Sin propietarios registrados</div>'}
    </div>
  </div>`;
}


// Owner profile as a full navigable page
let _ownerProfileId=null;
function openOwnerProfile(ownerId){
  _ownerProfileId=ownerId;
  nav('ownerProfile');
}
function renderOwnerProfile(el){
  const ownerId=_ownerProfileId;
  const owner=OW.find(o=>o.id===ownerId);
  if(!owner){nav('owners');return;}
  const vehicles=V.filter(v=>!v.archived&&v.ownerId===ownerId);
  const totalI=vehicles.reduce((s,v)=>s+tInc(v),0);
  const totalE=vehicles.reduce((s,v)=>s+tExp(v),0);
  const totalP=totalI-totalE;
  const avgComm=vehicles.length?Math.round(vehicles.reduce((s,v)=>s+((v.commission==null||v.commission===''?30:Number(v.commission))),0)/vehicles.length*100)/100:0;
  const toOwner=vehicles.reduce((s,v)=>s+_settleTotals(v,_getVehicleAllFinances(v)).toOwner,0); // mismo cálculo que la lista de propietarios (cláusula Quinta)
  const totalBk=vehicles.reduce((s,v)=>s+(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).length,0);
  const now=todayStr().slice(0,7);
  const isD=_isDesk();

  // Build per-vehicle data
  const vData=vehicles.map(v=>{
    const fins=_getVehicleAllFinances(v);
    const mFins=fins.filter(e=>e.date.slice(0,7)===now);
    const vI=tInc(v),vE=tExp(v),vP=vI-vE;
    const comm=(v.commission==null||v.commission===''?30:Number(v.commission));
    const mI=mFins.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
    const mE=mFins.filter(e=>e.type==='expense'&&!_isOwnerPaid(v,e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
    const recentBk=[...(v.bookings||[])].sort((a,b)=>b.startDate.localeCompare(a.startDate)).slice(0,5);
    return{v,vI,vE,vP,comm,vOwner:_settleTotals(v,fins).toOwner,mI,mE,recentBk};
  });
  const _tS=fmt(toOwner).split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';

  // Ficha del propietario: tarjeta con rótulo, nombre, ficha técnica (contacto e IBAN) y total al propietario en Doto tras línea discontinua
  let h=`<div class="anim ow-det">
  <button type="button" class="as-btn back" onclick="nav('owners')"><span style="font-size:18px">${ico('arrow-left')}</span>Volver a propietarios</button>

  <div class="d-card xl ow-hc">
    <div class="d-ch"><span class="q ac">Propietario</span><span class="sx-r"><span class="q">${String(vehicles.length).padStart(2,'0')} vehículo${vehicles.length!==1?'s':''}</span>${_sxEye(owner.dni||owner.phone||owner.email||owner.iban||owner.address)}</span></div>
    <div class="d-ct al-ct">${esc(owner.name)}</div>
    <div class="spec cl-sp">
      ${owner.dni?`<div>DNI / NIE<b>${_sx('dni',owner.dni)}</b></div>`:''}
      ${owner.phone?`<div>Teléfono<b>${_sx('tel',owner.phone)}</b></div>`:''}
      ${owner.email?`<div class="w2">Email<b>${_sx('email',owner.email)}</b></div>`:''}
      ${owner.iban?`<div class="w2">IBAN<b>${_sx('iban',owner.iban)}</b></div>`:''}
      ${owner.address?`<div class="w2">Domicilio<b>${_sx('dir',owner.address)}</b></div>`:''}
      ${!owner.dni&&!owner.phone&&!owner.email&&!owner.iban&&!owner.address?'<div class="w2">Datos<b>Sin datos de contacto</b></div>':''}
    </div>
    ${_waBtns(owner.phone,'o',owner.id)}
    <div class="d-tot"><span class="q">Total al propietario</span><div class="d-n n2${toOwner<0?' neg':toOwner>0?' c-ok':''}">${esc(_tE)}<small>${esc(_tD)}</small></div><p>${vehicles.length} vehículo${vehicles.length!==1?'s':''} · ${totalBk} alquiler${totalBk!==1?'es':''} · comisión media ${_fmtPct(avgComm)}%</p></div>
  </div>
  <div class="own-actions ow-acts">
    <button class="btn-pri" onclick="openOwnerReport('${escJs(owner.id)}')">${ico('doc')} Informe PDF</button>
    <button class="btn-sec" onclick="openMgmtContractForm('${escJs(owner.id)}')">${ico('clipboard')} Contrato de gestión</button>
    <button class="btn-sec" onclick="editOwner('${escJs(owner.id)}')">${ico('edit')} Editar</button>
  </div>

  <div class="d-kpi ow-k"><div><b>${vehicles.length}</b><span>Vehículos</span></div><div><b class="cl-in">${fmt(totalI)}</b><span>Ingresos</span></div><div><b class="ow-neg">${fmt(totalE)}</b><span>Gastos</span></div></div>

  <div class="d-sh al-sh"><h2>En gestión</h2><span class="q">${String(vData.length).padStart(2,'0')}</span></div>
  ${!vData.length?`<div class="d-empty ow-e">${ico('car')}<h3>Sin vehículos</h3><p>Asígnale un coche en gestión desde la ficha del vehículo</p></div>`:''}
  ${isD?'<div class="desk-fleet-grid">':''}
  ${vData.map(d=>`
  <div class="d-card ow-vc2">
    <button type="button" class="as-btn ow-vh" onclick="openV('${escJs(d.v.id)}')">
      <div class="d-ch"><span class="dh-cl"><i class="dh-dot"${d.v.color?' style="background:'+safeColor(d.v.color)+'"':''}></i><span class="d-ct ow-vn">${esc(d.v.name)}</span></span><span class="chip no-dot">Com. ${_fmtPct(d.comm)}%</span></div>
      <div class="d-meta al-mt6">${esc(d.v.plate)}${esc(d.v.model?' · '+d.v.model:'')}${d.v.km?' · '+Number(d.v.km).toLocaleString('es-ES')+' km':''}</div>
    </button>
    <div class="spec ow-vs">
      <div>Ingresos<b class="cl-in">${fmt(d.vI)}</b></div>
      <div>Gastos<b class="ow-neg">${fmt(d.vE)}</b></div>
      <div>Al prop.<b>${fmt(d.vOwner)}</b></div>
      <div>Mes act.<b>${d.mI>0?fmt(d.mI):'—'}</b></div>
    </div>
    ${d.recentBk.length?`<div><span class="q">Últimos alquileres</span>
    <div class="al-l ow-bl">${d.recentBk.map(b=>{const p=PLATS[b.platform];return '<button type="button" class="as-btn al-li ow-bk" onclick="showBookingById(\''+escJs(b.id)+'\')"><span><span class="ow-bt">'+esc(fmtDMY(b.startDate))+(b.endDate&&b.endDate!==b.startDate?' → '+esc(fmtDMY(b.endDate)):'')+(b.clientName?' · '+esc(b.clientName):'')+'</span><small>'+esc(p?p.label:b.platform||'—')+'</small></span><b class="cl-in">'+fmtF(b.amount)+'</b></button>';}).join('')}</div></div>`:''}
  </div>`).join('')}
  ${isD?'</div>':''}
  </div>`;
  el.innerHTML=h;
}

function openAddOwner(){
  openSheet(`<div class="stitle">Nuevo propietario</div><div class="ssub">Dueño de un coche en gestión: recibe la liquidación de cada mes</div>
    <div class="d-f"><label class="q" for="owN">Nombre</label><input id="owN" placeholder="Nombre completo" autocomplete="off"/><span class="d-hint">Obligatorio</span></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="owDNI">DNI / NIE</label><input id="owDNI" class="d-in m" placeholder="12345678A" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="owP">Teléfono</label><input id="owP" type="tel" placeholder="+34 600..." inputmode="tel"/></div>
    </div>
    <div class="d-f"><label class="q" for="owE">Email</label><input id="owE" type="email" placeholder="email@..." inputmode="email"/></div>
    <div class="d-f"><label class="q" for="owAddr">Domicilio</label><input id="owAddr" placeholder="Opcional" autocomplete="off" data-adr="dom"/></div>
    <div class="d-f"><label class="q" for="owNo">Notas</label><input id="owNo" placeholder="Opcional"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitOwner()">${ico('user')} Crear propietario</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

function submitOwner(){
  const name=(document.getElementById('owN')?.value||'').trim();
  if(!name){uiAlert('El nombre es obligatorio');return;}
  const dni=(document.getElementById('owDNI')?.value||'').trim();
  OW.push({id:uid(),name,dni,phone:(document.getElementById('owP')?.value||'').trim(),email:(document.getElementById('owE')?.value||'').trim(),address:(document.getElementById('owAddr')?.value||'').trim(),notes:(document.getElementById('owNo')?.value||'').trim()});
  save();closeSheet();renderOwners(document.getElementById('PC'));
}

function editOwner(id){
  const o=OW.find(o=>o.id===id);if(!o)return;
  openSheet(`<div class="stitle">Editar propietario</div><div class="ssub">${esc(o.name)}</div>
    <div class="d-f"><label class="q" for="owN">Nombre</label><input id="owN" value="${esc(o.name)}" autocomplete="off"/><span class="d-hint">Obligatorio</span></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="owDNI">DNI / NIE</label><input id="owDNI" class="d-in m" value="${esc(o.dni||'')}" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="owP">Teléfono</label><input id="owP" type="tel" value="${esc(o.phone||'')}" inputmode="tel"/></div>
    </div>
    <div class="d-f"><label class="q" for="owE">Email</label><input id="owE" type="email" value="${esc(o.email||'')}" inputmode="email"/></div>
    <div class="d-f"><label class="q" for="owAddr">Domicilio</label><input id="owAddr" value="${esc(o.address||'')}" placeholder="Opcional" autocomplete="off" data-adr="dom"/></div>
    <div class="d-f"><label class="q" for="owNo">Notas</label><input id="owNo" value="${esc(o.notes||'')}" placeholder="Opcional"/></div>
    <div class="d-f"><label class="q" for="owIBAN">IBAN</label><input id="owIBAN" class="d-in m" value="${esc(o.iban||'')}" placeholder="ES00 0000 0000 0000 0000 0000" autocomplete="off" autocapitalize="characters" spellcheck="false"/><span class="d-hint">Cuenta donde se paga la liquidación</span></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitEditOwner('${escJs(id)}')">${ico('save')} Guardar cambios</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

function submitEditOwner(id){
  const o=OW.find(o=>o.id===id);if(!o)return;
  const name=(document.getElementById('owN')?.value||'').trim();
  if(!name){uiAlert('El nombre es obligatorio');return;}
  o.name=name;o.dni=(document.getElementById('owDNI')?.value||'').trim();o.phone=(document.getElementById('owP')?.value||'').trim();o.email=(document.getElementById('owE')?.value||'').trim();o.address=(document.getElementById('owAddr')?.value||'').trim();o.notes=(document.getElementById('owNo')?.value||'').trim();o.iban=(document.getElementById('owIBAN')?.value||'').trim().toUpperCase();
  save();closeSheet();renderOwners(document.getElementById('PC'));
}

function deleteOwner(id){
  const o=OW.find(o=>o.id===id);if(!o)return;
  const linked=V.filter(v=>v.ownerId===id).length;
  const _mg=V.filter(v=>v.ownerId===id&&v.vtype==='managed');if(_mg.length){uiAlert('No se puede eliminar a '+o.name+': tiene en gestión '+_mg.map(v=>v.name+' ('+v.plate+')').join(', ')+'. Un coche en gestión siempre tiene propietario: asigna antes esos coches a otro propietario o pásalos a propios.');return;}
  openSheet(`<div class="stitle">Eliminar propietario</div>
    <p class="ssub">¿Eliminar a <b>${esc(o.name)}</b>?${linked?` Tiene <b>${linked} vehículo${linked!==1?'s':''}</b> asignado${linked!==1?'s':''} — quedarán sin propietario.`:''}</p>
    <div class="d-acts al-end"><button class="btn-dang" onclick="confirmDeleteOwner('${escJs(id)}')">${ico('trash')} Eliminar</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}
function confirmDeleteOwner(id){
  OW=OW.filter(o=>o.id!==id);
  V.forEach(v=>{if(v.ownerId===id)v.ownerId=null;});
  save();closeSheet();renderOwners(document.getElementById('PC'));
}

// ─── OWNER CONSOLIDATED REPORT ─────────────────────────────────────────────
function saveLiquidacion(ownerId,month,amount){
  const o=OW.find(o=>o.id===ownerId);if(!o)return;
  if(!o.liquidaciones)o.liquidaciones=[];
  const existing=o.liquidaciones.find(l=>l.month===month);
  if(existing){existing.paid=true;existing.paidAt=new Date().toISOString();}
  else{o.liquidaciones.push({id:uid(),month,amount,paid:true,paidAt:new Date().toISOString(),notes:''});}
  save();render();
}
function offerSaveLiquidacion(ownerId,month,amount){
  openSheet(`<div class="stitle">${ico('coins')} Liquidación generada</div>
    <div style="background:var(--bg3);border-radius:12px;padding:16px;margin-bottom:16px;text-align:center">
      <div style="font-size:13px;color:var(--text3);margin-bottom:6px">IMPORTE A PAGAR</div>
      <div style="font-family:var(--mono);font-size:28px;font-weight:800;color:var(--green)">${fmt(amount)}</div>
      <div style="font-size:12px;color:var(--text3);margin-top:4px">${esc(safeMonth(month))}</div>
    </div>
    <button class="btn-pri" onclick="saveLiquidacion('${escJs(ownerId)}','${escJs(month)}',${Number(amount)||0});closeSheet();uiAlert('Liquidación guardada en el historial')">${ico('check-circle')} Marcar como pagada</button>
    <div style="height:10px"></div>
    <button class="btn-sec" onclick="closeSheet()" style="width:100%">Cerrar sin registrar</button>`);
}
// → js/pdf_excel.js: informe de propietario (PR 3 de la división; solo movido)


function buildDashRightPanel(activeV){
  const allBk=[];
  activeV.forEach(v=>(v.bookings||[]).forEach(b=>{if(!b.cancelled&&!b.cancellation)allBk.push({...b,vname:v.name,vcolor:v.color,vplate:v.plate});}));
  allBk.sort((a,b)=>b.startDate.localeCompare(a.startDate));
  const today=todayStr();
  const in30=addDays(today,30);
  const upcoming=allBk.filter(b=>b.startDate>=today&&b.startDate<=in30).sort((a,b)=>a.startDate.localeCompare(b.startDate));
  const recent=allBk;
  const isD=_isDesk();
  const PANEL_H=isD?'calc((100vh - 320px) / 2)':'auto';
  const bkRow=(b)=>{const p=PLATS[b.platform];return `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)">
    <div style="width:4px;height:38px;border-radius:2px;background:${safeColor(b.vcolor)};flex-shrink:0"></div>
    <div style="flex:1;min-width:0">
      <div style="font-size:14px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(b.vname)}</div>
      <div style="font-family:var(--mono);font-size:12px;color:var(--text3);margin-top:2px">${esc(fmtDMY(b.startDate))}${esc(b.clientName&&!isD?' · '+b.clientName:'')}</div>
    </div>
    <div style="text-align:right;flex-shrink:0">
      <div style="font-family:var(--mono);font-size:14px;font-weight:700;color:var(--green)">${fmtF(b.amount)}</div>
      <div style="font-size:12px;color:var(--text3);margin-top:1px">${esc(p?p.label:b.platform)}</div>
    </div>
  </div>`;};
  const upcomingPanel=`<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;display:flex;flex-direction:column;${isD?'flex:1;min-height:0;':'margin-bottom:16px'}">
    <div class="sec" style="margin:16px 20px 0;padding-bottom:12px;border-bottom:1px solid var(--border)">${ico('calendar')} PRÓXIMOS ALQUILERES</div>
    <div style="overflow-y:auto;flex:1;padding:0 20px 16px">
      ${upcoming.length?upcoming.map(bkRow).join(''):'<div style="padding:20px 0;text-align:center;color:var(--text3);font-size:13px">Sin alquileres próximos</div>'}
    </div>
  </div>`;
  const recentPanel=`<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;display:flex;flex-direction:column;${isD?'flex:1;min-height:0;':''}">
    <div class="sec" style="margin:16px 20px 0;padding-bottom:12px;border-bottom:1px solid var(--border)">${ico('clock')} ÚLTIMOS ALQUILERES</div>
    <div style="overflow-y:auto;flex:1;padding:0 20px 16px">
      ${recent.length?recent.map(bkRow).join(''):'<div style="padding:20px 0;text-align:center;color:var(--text3);font-size:13px">Sin alquileres</div>'}
    </div>
  </div>`;
  if(isD){
    return `<div style="display:flex;flex-direction:column;gap:16px;height:calc(100vh - 250px)">${upcomingPanel}${recentPanel}</div>`;
  }
  return upcomingPanel+recentPanel;
}


function buildFlotaRightPanel(){
  const activeV=V.filter(v=>!v.archived);
  if(!activeV.length) return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px;text-align:center;color:var(--text3);font-size:13px">Añade vehículos para ver estadísticas</div>';
  const totalI=activeV.reduce((s,v)=>s+tInc(v),0);
  const totalE=activeV.reduce((s,v)=>s+tExp(v),0);
  const totalDays=activeV.reduce((s,v)=>s+tDays(v),0);
  const totalBk=activeV.reduce((s,v)=>s+(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).length,0);
  // Type breakdown
  const typeCount=VTYPES.map(t=>({...t,count:activeV.filter(v=>(v.vehicle_type||'turismo')===t.id).length})).filter(t=>t.count>0);
  return `<div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:16px">
      <div class="sec" style="margin-bottom:14px">POR TIPO DE VEHÍCULO</div>
      ${typeCount.map(t=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
        <span style="font-size:14px;font-weight:600">${ico(t.icon)} ${t.label}</span>
        <span style="font-family:var(--mono);font-size:18px;font-weight:800;color:var(--amber)">${t.count}</span>
      </div>`).join('')}
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:16px">
      <div class="sec" style="margin-bottom:14px">RESUMEN FLOTA</div>
      ${[['Ingresos totales',fmtF(totalI),'var(--green)'],['Gastos totales',fmtF(totalE),'var(--text2)'],['Beneficio',fmtF(totalI-totalE),(totalI-totalE)>0?'var(--color-ok)':(totalI-totalE)<0?'var(--red)':'var(--text)'],['Alquileres',totalBk,'var(--amber)'],['Días ocupados',totalDays,'var(--blue)']].map(([l,v,clr])=>`
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
        <span style="font-size:13px;color:var(--text2)">${l}</span>
        <span style="font-family:var(--mono);font-size:16px;font-weight:700;color:${safeColor(clr)}">${v}</span>
      </div>`).join('')}
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px">
      <div class="sec" style="margin-bottom:14px">POR VEHÍCULO</div>
      ${activeV.map(v=>{const vI=tInc(v),vE=tExp(v),vP=vI-vE;return `<button type="button" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="openV('${escJs(v.id)}')" class="as-btn">
        <div style="width:5px;height:40px;border-radius:3px;background:${safeColor(v.color)};flex-shrink:0"></div>
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.name)}</div>
          <div style="font-family:var(--mono);font-size:12px;color:var(--text3);margin-top:2px">${esc(v.plate)} · ${tDays(v)}d</div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div style="font-family:var(--mono);font-size:14px;font-weight:700;color:var(--green)">${fmt(vI)}</div>
          <div style="font-family:var(--mono);font-size:12px;color:${vP>0?'var(--color-ok)':vP<0?'var(--red)':'var(--text2)'};margin-top:2px">${vP>=0?'+':''}${fmt(vP)}</div>
        </div>
      </button>`}).join('')}
    </div>
  </div>`;
}

// ═══════════════════════════════════════════════════════════ AGENDA
function setAgendaOwnership(id){
  _agFilterOwnership=id;
  ['','own','managed'].forEach(vid=>{
    const key=vid===''?'all':vid;
    const el=document.getElementById('agtp-own-'+key);
    if(!el)return;
    el.setAttribute('aria-pressed',String(vid===id));
  });
  _agFbtnSync();
  renderAgendaBody();
}
function setAgendaVtype(id){
  _agFilterVtype=id;
  const allIds=['all',...VTYPES.map(t=>t.id)];
  allIds.forEach(vid=>{
    const el=document.getElementById('agtp-'+(vid==='all'?'all':vid));
    if(!el)return;
    el.setAttribute('aria-pressed',String((vid==='all'&&!id)||(vid===id)));
  });
  _agFbtnSync();
  renderAgendaBody();
}
// Botón «Filtros»: borde de acento y punto cuando hay algún filtro activo (solo aspecto)
function _agFbtnSync(){const b=document.getElementById('agFbtn');if(b)b.classList.toggle('on',!!(_agFilterVtype||_agFilterOwnership));}
function _agIsMobile(){return !!(window.matchMedia&&window.matchMedia('(max-width:767px)').matches);}
function agToday(){agY=new Date().getFullYear();agM=new Date().getMonth();agMobStart='';renderAgendaBody();}
function agMobShift(n){agMobStart=addDays(agMobStart||todayStr(),n);renderAgendaBody();}
let agMobMode='week',_agLastMobile=null; // Rafael (25/11/2026): la Agenda abre en «Semana»
function agMobSetMode(m){agMobMode=m;renderAgendaBody();}
function _agMobOpen(vid,bid){if(bid)showBookingById(bid);else openV(vid);}
function renderAgendaMobile(res,activeV){
  const hoy=todayStr(),man=addDays(hoy,1);
  const st0=agMobStart||hoy;
  const DOW=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  const _dm=k=>esc(fmtDMY(k).slice(0,5));
  const _dot=v=>'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>';
  let h=`<div class="ag-nav">
    <button type="button" class="dh-rb" onclick="agMobShift(-7)" aria-label="Semana anterior">‹</button>
    <div class="ag-rng"><span class="q">Semana</span><b>${_dm(st0)} – ${esc(fmtDMY(addDays(st0,6)))}</b></div>
    <button type="button" class="dh-rb" onclick="agMobShift(7)" aria-label="Semana siguiente">›</button>
  </div>
  <div class="ag-tools">
    <div class="dh-seg" role="group" aria-label="Vista">${[['list','Lista'],['week','Semana']].map(([m,l])=>`<button type="button" onclick="agMobSetMode('${m}')" aria-pressed="${agMobMode===m}">${l}</button>`).join('')}</div>
    <button type="button" class="fbtn" onclick="agToday()">Hoy</button>
  </div>`;
  if(agMobMode==='week'){
    const ST={rented:['ag-r','Alquilado'],maintenance:['ag-m','Mantenimiento'],blocked:['ag-b','Bloqueado']};
    const D1=['D','L','M','X','J','V','S'];
    h+=`<div class="ag-wk"><table><thead><tr><th class="ag-vh"><span class="q">Vehículo</span></th>${Array.from({length:7},(_,i)=>{const k=addDays(st0,i);return `<th${k===hoy?' class="t"':''}>${D1[new Date(k+'T12:00:00').getDay()]}<b>${Number(k.slice(8))}</b></th>`;}).join('')}</tr></thead><tbody>`;
    activeV.forEach(v=>{
      h+=`<tr><td class="ag-vh"><div class="ag-vn">${_dot(v)}<span>${esc(v.name)}</span></div><div class="ag-vp">${esc(v.plate)}</div></td>`;
      for(let i=0;i<7;i++){
        const k=addDays(st0,i),st=dayStatus(v,k),c=ST[st];
        let bid='';if(st==='rented'){const b=bookingForDay(v,k);if(b)bid=b.id;}
        const isT=k===hoy;
        h+=`<td${isT?' class="t"':''}>${c?`<button type="button" class="ag-c ${c[0]}" onclick="_agMobOpen('${escJs(v.id)}','${escJs(bid)}')" aria-label="${esc(v.name)} · ${esc(fmtDMY(k))} · ${c[1]}"></button>`:'<span class="ag-c ag-f"></span>'}</td>`;
      }
      h+='</tr>';
    });
    h+=`</tbody></table></div><div class="ag-leg">${[['ag-r','Alquilado'],['ag-m','Mantenimiento'],['ag-b','Bloqueado'],['ag-f','Libre']].map(([c,l])=>`<span><i class="ag-c ${c}"></i>${l}</span>`).join('')}</div>`;
    res.innerHTML=h;return;
  }
  for(let i=0;i<7;i++){
    const k=addDays(st0,i);
    const dt=new Date(k+'T12:00:00');
    const isT=k===hoy;
    const lbl=isT?'Hoy':k===man?'Mañana':DOW[dt.getDay()];
    const free=[];
    let cards='';
    activeV.forEach(v=>{
      const st=dayStatus(v,k);
      if(st!=='rented'&&st!=='maintenance'&&st!=='blocked'){free.push(v);return;}
      let chip,sub='',dts='',bid='';
      if(st==='rented'){
        chip=`<span class="chip chip-gray">${ico('key')} Alquilado</span>`;
        const b=bookingForDay(v,k);
        if(b){
          bid=b.id;
          const p=PLATS[b.platform];
          if(b.startDate===k)chip=`<span class="chip chip-green">${ico('key')} Entrega</span>`;
          else if(b.endDate===k)chip=`<span class="chip chip-amber">${ico('undo')} Devuelve</span>`;
          sub=(b.clientName?esc(b.clientName)+' · ':'')+esc(p?p.label:(b.platform||''));
          dts=_dm(b.startDate)+(b.startTime?' '+esc(b.startTime):'')+' → '+_dm(b.endDate)+(b.endTime?' '+esc(b.endTime):'');
        }
      }else if(st==='maintenance'){chip=`<span class="chip chip-blue">${ico('wrench')} Mantenim.</span>`;}
      else{chip=`<span class="chip chip-red">${ico('ban')} Bloqueado</span>`;}
      cards+=`<button type="button" class="as-btn dh-row ag-row" onclick="_agMobOpen('${escJs(v.id)}','${escJs(bid)}')">
        ${_dot(v)}
        <div class="ag-b">
          <div class="t ell">${esc(v.name)} <span class="mono2">${esc(v.plate)}</span></div>
          ${sub?`<div class="s ell">${sub}</div>`:''}
          ${dts?`<div class="s">${dts}</div>`:''}
        </div>
        ${chip}
      </button>`;
    });
    h+=`<section class="ag-day">
      <div class="ag-dh${isT?' t':''}"><h3>${lbl}</h3><span class="q${isT?' ac':''}">${(isT||k===man)?DOW[dt.getDay()]+' · ':''}${esc(fmtDMY(k))}</span></div>
      ${cards?`<div class="dh-list">${cards}</div>`:''}
      ${free.length?`<div class="ag-free"><span class="q ok">Libres · ${String(free.length).padStart(2,'0')}</span><div>${free.map(v=>`<span>${_dot(v)}${esc(v.name)}</span>`).join('')}</div></div>`:''}
    </section>`;
  }
  res.innerHTML=h;
}
function renderAgendaBody(){
  const res=document.getElementById('agenda-body');if(!res)return;
  const allActiveV=V.filter(v=>!v.archived);
  const activeV=allActiveV.filter(v=>(!_agFilterVtype||(v.vehicle_type||'turismo')===_agFilterVtype)&&(!_agFilterOwnership||((_agFilterOwnership==='own'&&v.vtype!=='managed')||(_agFilterOwnership==='managed'&&v.vtype==='managed'))));
  _agLastMobile=_agIsMobile();
  if(_agLastMobile){renderAgendaMobile(res,activeV);return;}
  const today=new Date();
  const dim=new Date(agY,agM+1,0).getDate();
  const days=Array.from({length:dim},(_,i)=>i+1);
  let h=`<div id="agenda-nav" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
    <button type="button" class="as-btn tap44" onclick="agPrev()" style="width:40px;height:40px;background:var(--bg3);border:1px solid var(--border2);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:18px;cursor:pointer">‹</button>
    <div style="font-size:17px;font-weight:800;letter-spacing:1px">${MON_ES[agM].toUpperCase()} ${agY}</div>
    <div style="display:flex;gap:8px"><button class="tap44" onclick="agToday()" style="min-height:40px;padding:0 14px;background:var(--bg3);border:1px solid var(--amber);color:var(--amber);border-radius:8px;font-family:var(--font);font-size:13px;font-weight:700;cursor:pointer">Hoy</button>
    <button type="button" class="as-btn tap44" onclick="agNext()" style="width:40px;height:40px;background:var(--bg3);border:1px solid var(--border2);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:18px;cursor:pointer">›</button></div>
  </div>
  <div id="agenda-scroll" style="overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -16px;padding:0 16px">
  <table class="agenda-table" style="min-width:${Number(dim*26+140)}px;width:100%">
    <thead><tr>
      <th style="width:140px;min-width:100px;padding:4px 6px;font-size:12px;letter-spacing:1px;color:var(--text3);text-align:left;position:sticky;left:0;background:var(--bg);z-index:2">VEHÍCULO</th>
      ${days.map(d=>{const isT=d===today.getDate()&&agM===today.getMonth()&&agY===today.getFullYear();const dow=['D','L','M','X','J','V','S'][new Date(agY,agM,d).getDay()];return `<th style="width:26px;min-width:26px;padding:2px;text-align:center;${isT?'color:var(--amber);font-weight:800;':'color:var(--text3);'}font-size:12px">${d}<br>${dow}</th>`;}).join('')}
    </tr></thead>
    <tbody>
    ${activeV.map(v=>`<tr onclick="openV('${escJs(v.id)}')" style="cursor:pointer" role="button" tabindex="0">
      <td style="padding:3px 6px;position:sticky;left:0;background:var(--bg2);z-index:1;border-bottom:1px solid var(--border)">
        <div style="font-size:12px;font-weight:700;word-break:break-word;max-width:140px">${esc(v.name)}</div>
        <div style="font-family:var(--mono);font-size:12px;color:${plateColor(v.color)}">${esc(v.plate)}</div>
      </td>
      ${days.map(d=>{
        const key=agY+'-'+String(agM+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
        const st=dayStatus(v,key);
        const bg=st==='rented'?'var(--amber)':st==='maintenance'?'var(--blue)':st==='blocked'?'var(--st-3)':'transparent';
        const isT=d===today.getDate()&&agM===today.getMonth()&&agY===today.getFullYear();
        return `<td style="padding:2px;border-bottom:1px solid var(--border)"><div style="width:22px;height:18px;border-radius:3px;background:${bg};margin:auto;${isT?'outline:1px solid var(--amber)':''}">&nbsp;</div></td>`;
      }).join('')}
    </tr>`).join('')}
    </tbody>
  </table></div>
  <div style="display:flex;gap:12px;margin-top:12px;flex-wrap:wrap">
    ${[['var(--amber)','Alquilado'],['var(--blue)','Mantenimiento'],['var(--st-3)','Bloqueado'],['var(--bg3)','Libre']].map(([c,l])=>`<span style="display:flex;align-items:center;gap:5px;font-size:12px;color:var(--text3)"><span style="width:10px;height:10px;border-radius:2px;background:${c};display:inline-block;border:1px solid var(--border)"></span>${l}</span>`).join('')}
  </div>`;
  res.innerHTML=h;
  // Scroll to today's column (or start of month if not current month)
  const isCurrentMonth=agM===new Date().getMonth()&&agY===new Date().getFullYear();
  if(isCurrentMonth){
    const scrollEl=document.getElementById('agenda-scroll');
    if(scrollEl){
      const today=new Date().getDate();
      // Each day col is ~26px wide, vehicle col is 88px
      const scrollTo=(today-2)*26;
      scrollEl.scrollLeft=Math.max(0,scrollTo);
    }
  }
}
function renderAgenda(el){
  const allActiveV=V.filter(v=>!v.archived);
  if(!allActiveV.length){el.innerHTML=`<div class="anim"><div class="empty"><div class="ei">${ico('calendar')}</div><div class="et">Sin vehículos activos</div></div></div>`;return;}
  if(!document.getElementById('agenda-body')){
    el.innerHTML=`<div class="anim">
    <div class="fx-f">
      <button type="button" id="agFbtn" class="fbtn${(_agFilterVtype||_agFilterOwnership)?' on':''}" aria-expanded="${_agFiltersOpen}" onclick="_agFiltersOpen=!_agFiltersOpen;document.getElementById('agFilterPanel').style.display=_agFiltersOpen?'block':'none';this.setAttribute('aria-expanded',String(_agFiltersOpen))">
        ${ico('filter')} Filtros
      </button>
      <div id="agFilterPanel" class="fx-fp" style="display:${_agFiltersOpen?'block':'none'}">
        <div class="q">Propiedad</div>
        <div class="pills">
          <button type="button" class="as-btn pill" id="agtp-own-all" onclick="setAgendaOwnership('')" aria-pressed="${!_agFilterOwnership}">Todos</button>
          <button type="button" class="as-btn pill" id="agtp-own-own" onclick="setAgendaOwnership('own')" aria-pressed="${_agFilterOwnership==='own'}">${ico('car')} Propio</button>
          <button type="button" class="as-btn pill" id="agtp-own-managed" onclick="setAgendaOwnership('managed')" aria-pressed="${_agFilterOwnership==='managed'}">${ico('handshake')} Gestión</button>
        </div>
        <div class="q">Tipo de vehículo</div>
        <div class="pills">
          <button type="button" class="as-btn pill" id="agtp-all" onclick="setAgendaVtype('')" aria-pressed="${!_agFilterVtype}">Todos</button>
          ${VTYPES.map(t=>`<button type="button" class="as-btn pill" id="agtp-${t.id}" onclick="setAgendaVtype('${escJs(t.id)}')" aria-pressed="${_agFilterVtype===t.id}">${ico(t.icon)} ${t.label}</button>`).join('')}
        </div>
      </div>
    </div>
    <div id="agenda-body"></div></div>`;
  }
  renderAgendaBody();
}
function agPrev(){if(agM===0){agM=11;agY--;}else agM--;renderAgendaBody();}
function agNext(){if(agM===11){agM=0;agY++;}else agM++;renderAgendaBody();}
// Re-render automático al rotar / cambiar ancho si la Agenda está visible
function _agOnResize(){
  const el=document.getElementById('agenda-body');
  if(!el||!el.offsetParent)return;
  if(_agIsMobile()===_agLastMobile)return;
  renderAgendaBody();
}
window.addEventListener('resize',_agOnResize);
window.addEventListener('orientationchange',()=>setTimeout(_agOnResize,150));

// ═══════════════════════════════════════════════════════════ ALQUILERES (nueva vista unificada)
function _rentalsListHtml(){
  const today=new Date();
  const hoy=todayStr();
  const in14=addDays(hoy,14);
  const in30=addDays(hoy,30);
  const activeV=V.filter(v=>!v.archived);

  const PLAT={amovens:{label:'Amovens',col:'var(--plat-amovens)'},getaround:{label:'Getaround',col:'var(--plat-getaround)'},sinapp:{label:'Sin app',col:'var(--plat-sinapp)'}};

  // Recopilar todos los alquileres
  const all=[];
  activeV.forEach(v=>(v.bookings||[]).forEach(b=>{if(!b.cancelled&&!b.cancellation)all.push({...b,_v:v});}));

  const active=all.filter(b=>!b.returned&&b.startDate<=hoy&&b.endDate>=addDays(hoy,-14)).sort((a,b)=>a.endDate.localeCompare(b.endDate)); // #136: los atrasados sin devolver (últimos 14 días, como el bloque «Hoy») siguen aquí, primero y en rojo
  const upcoming=all.filter(b=>b.startDate>hoy&&b.startDate<=in30).sort((a,b)=>a.startDate.localeCompare(b.startDate));
  const recent=all.filter(b=>b.endDate<hoy&&(b.returned||b.endDate<addDays(hoy,-14))).sort((a,b)=>b.endDate.localeCompare(a.endDate)).slice(0,6);

  const statusChip=b=>{
    const dEnd=_daysUntil(b.endDate);
    if(dEnd<0)return `<span class="chip chip-red">${ico('alert')} Atrasado ${-dEnd}d</span>`;
    if(dEnd===0)return `<span class="chip chip-warn">${ico('alert')} Termina hoy</span>`;
    if(dEnd===1)return `<span class="chip chip-warn">Termina mañana</span>`;
    if(dEnd<=2)return `<span class="chip chip-warn">Termina en ${dEnd}d</span>`;
    return `<span class="chip chip-green">${ico('check')} En curso · ${dEnd}d</span>`;
  };
  const _dot=v=>'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>';
  const _n2=n=>String(n).padStart(2,'0');
  const _dm=(d,t)=>esc(fmtDMY(d).slice(0,5))+(t?' '+esc(t):'');

  // Fila fina (.d-row, como el FAQ de la web): punto del coche · coche y matrícula / cliente / fechas y horas · importe y estado
  const bookingRow=(b,chip)=>{
    const v=b._v;
    return `<button type="button" class="as-btn d-row al-r" onclick="openV('${escJs(v.id)}');setTimeout(()=>showBookingById('${escJs(b.id)}'),200)">
      ${_dot(v)}
      <div class="al-b"><div class="t ell">${esc(v.name)} <span class="mono2">${esc(v.plate)}</span></div><div class="al-c">${esc(b.clientName||'Sin cliente')}</div><div class="s">${_dm(b.startDate,b.startTime)} → ${_dm(b.endDate,b.endTime)}</div></div>
      <div class="r"><b>${fmtF(b.amount||0)}</b>${chip}</div>
    </button>`;
  };

  let h=`<div class="anim">`;

  // ── En curso
  h+=`<div class="d-sh al-sh"><h2>En curso</h2><span class="q ok">${_n2(active.length)}</span></div>`;
  if(active.length){
    h+=`<div class="d-list">${active.map(b=>bookingRow(b,statusChip(b))).join('')}</div>`;
  } else {
    h+=`<div class="d-empty al-e">${ico('sun')}<h3>Ningún vehículo en alquiler ahora</h3></div>`;
  }

  // ── Próximos (30 días)
  h+=`<div class="d-sh al-sh"><h2>Próximos</h2><span class="q">30 días · ${_n2(upcoming.length)}</span></div>`;
  if(upcoming.length){
    h+=`<div class="d-list">${upcoming.map(b=>{const daysUntil=_daysUntil(b.startDate);return bookingRow(b,`<span class="chip chip-blue">En ${daysUntil}d</span>`);}).join('')}</div>`;
  } else {
    h+=`<div class="d-empty al-e">${ico('clipboard')}<h3>Sin alquileres próximos</h3><p>Pulsa «Nuevo alquiler» para crear uno</p></div>`;
  }

  // ── Recientes
  if(recent.length){
    h+=`<div class="d-sh al-sh"><h2>Recientes</h2><span class="q">${_n2(recent.length)}</span></div>`;
    h+=`<div class="d-list">${recent.map(b=>bookingRow(b,b.returned?'':'<span class="chip chip-warn">Sin devolver</span>')).join('')}</div>`;
  }

  h+=`</div>`;
  return h;
}
// PR 7: buscador arriba (mismo estilo que Clientes y Archivo) y, debajo, los resultados o el listado de siempre.
// La caja se monta una sola vez para no perder el foco ni lo escrito al repintar.
function renderRentals(el){
  if(!document.getElementById('rentals-results')||!document.getElementById('searchRentalsInput')){
    el.innerHTML=`<div class="anim">
  <div class="cl-bar bs-bar" role="search">
    <label class="cl-se">${ico('search')}<input type="search" id="searchRentalsInput" placeholder="Buscar cliente, matrícula, DNI o fecha" aria-label="Buscar alquileres" autocomplete="off" enterkeyhint="search" value="${esc(_searchRentals)}"
      oninput="_bsInput(this.value)"/></label>
    <button type="button" class="d-ib bs-x" id="bsClear" aria-label="Limpiar búsqueda" title="Limpiar búsqueda" onclick="_bsClear()">${ico('close')}</button>
  </div>
  ${_icsBulkBtnHtml()}
  <div id="rentals-results"></div></div>`;
  }
  _bsSyncClear();
  renderRentalsSearchBody();
}

// ── PR 7 · Buscador de alquileres (M1 de la revisión de producto, 23/12/2026) ──
// Busca por nombre del cliente, matrícula (o marca/modelo del coche), DNI/NIE y fechas, entre todos los alquileres:
// en curso, próximos, terminados, cancelados, de coches archivados y los del historial archivado (archive_YYYY, que al cargar
// ya está mezclado en memoria). Solo lee: no cambia el formato de Firebase ni el de la copia v4.
let _searchRentals='',_bsArchBusy=false,_bsArchTried=false;
const _BS_MAX=100;
const _BS_MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
// Texto comparable: sin mayúsculas, sin tildes y espacios de sobra fuera
function _bsTxt(s){return String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();}
// Matrícula o DNI comparable: solo letras y números (sin espacios, guiones ni puntos)
function _bsKey(s){return String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function _bsOk(y,m,d){const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d;}
function _bsIso(y,m,d){return y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function _bsLastDay(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate();}
// ¿Es una fecha lo escrito? Devuelve cómo compararla con el alquiler, o null si no es una fecha.
// Formatos: AAAA-MM-DD · DD/MM/AAAA (también con - o .) · DD/MM · MM/AAAA · AAAA-MM · AAAA · «marzo» · «marzo 2026» · «15 marzo» · «15 de marzo de 2026»
function _bsDate(q){
  const s=_bsTxt(q);let m;
  const dia=(y,mo,d)=>(mo>=1&&mo<=12&&d>=1&&d<=31&&(y==null||_bsOk(y,mo,d)))?{t:y==null?'dm':'dia',y:y,m:mo,d:d}:null;
  const mes=(y,mo)=>(mo>=1&&mo<=12)?{t:y==null?'m':'mes',y:y,m:mo}:null;
  if((m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)))return dia(+m[1],+m[2],+m[3]);
  if((m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s)))return dia(+m[3],+m[2],+m[1]);
  if((m=/^(\d{1,2})[\/.\-](\d{1,2})$/.exec(s)))return dia(null,+m[2],+m[1]);
  if((m=/^(\d{4})-(\d{1,2})$/.exec(s)))return mes(+m[1],+m[2]);
  if((m=/^(\d{1,2})[\/.\-](\d{4})$/.exec(s)))return mes(+m[2],+m[1]);
  if((m=/^(\d{4})$/.exec(s))){const y=+m[1];return (y>=2000&&y<=2100)?{t:'anio',y:y}:null;}
  const M=_BS_MES.join('|');
  if((m=new RegExp('^('+M+')(?: (?:de )?(\\d{4}))?$').exec(s)))return mes(m[2]?+m[2]:null,_BS_MES.indexOf(m[1])+1);
  if((m=new RegExp('^(\\d{1,2}) (?:de )?('+M+')(?: (?:de )?(\\d{4}))?$').exec(s)))return dia(m[3]?+m[3]:null,_BS_MES.indexOf(m[2])+1,+m[1]);
  return null;
}
// ¿El alquiler [s,e] cae en la fecha buscada? Un día concreto coincide si es el inicio, el fin o cualquier día del alquiler.
function _bsDateMatch(f,s,e){
  s=String(s||'').slice(0,10);e=String(e||s).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;if(!/^\d{4}-\d{2}-\d{2}$/.test(e)||e<s)e=s;
  if(f.t==='dia'){const x=_bsIso(f.y,f.m,f.d);return s<=x&&x<=e;}
  if(f.t==='mes'){const a=_bsIso(f.y,f.m,1),b=_bsIso(f.y,f.m,_bsLastDay(f.y,f.m));return s<=b&&a<=e;}
  if(f.t==='anio')return s<=f.y+'-12-31'&&f.y+'-01-01'<=e;
  const y0=+s.slice(0,4),y1=+e.slice(0,4);
  for(let y=y0;y<=y1;y++){
    if(f.t==='dm'){if(!_bsOk(y,f.m,f.d))continue;const x=_bsIso(y,f.m,f.d);if(s<=x&&x<=e)return true;}
    else{const a=_bsIso(y,f.m,1),b=_bsIso(y,f.m,_bsLastDay(y,f.m));if(s<=b&&a<=e)return true;}
  }
  return false;
}
// Todos los alquileres que se pueden buscar, una vez cada id (si un id estuviera repetido, se queda el primero: el de main va antes)
function _bsAll(){
  const out=[],seen=new Set();
  (V||[]).forEach(v=>{if(!v)return;(Array.isArray(v.bookings)?v.bookings:[]).forEach(b=>{if(!b||!b.id||seen.has(b.id))return;seen.add(b.id);out.push({b:b,v:v,arch:_ARCH.b.has(b.id)?_ARCH.b.get(b.id):''});});});
  // Historial archivado de coches que ya no están en main: se enseña, pero no tiene ficha que abrir
  Object.keys(_archOrph||{}).sort().forEach(y=>{(_archOrph[y]||[]).forEach(ve=>{if(!ve)return;(Array.isArray(ve.bookings)?ve.bookings:[]).forEach(b=>{if(!b||!b.id||seen.has(b.id))return;seen.add(b.id);out.push({b:b,v:ve,arch:y,orph:true});});});});
  return out;
}
function _bsMatch(x,q,fq){
  const b=x.b,v=x.v||{};
  if(fq&&_bsDateMatch(fq,b.startDate,b.endDate))return true;
  const qt=_bsTxt(q),qk=_bsKey(q);
  const nom=[b.clientName,b.extraDriverName];
  let cl=null;try{cl=_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id);}catch(e){cl=null;}
  if(cl)nom.push(cl.name);
  if(qt&&nom.some(n=>n&&_bsTxt(n).includes(qt)))return true;
  if(qt&&[v.name,v.model,v.plate].some(n=>n&&_bsTxt(n).includes(qt)))return true;
  if(qk.length>=2){
    if([v.plate,b.clientDni,b.extraDriverDni,cl&&cl.dni].some(n=>n&&_bsKey(n).includes(qk)))return true;
  }
  return false;
}
function _bsFind(q){
  q=String(q||'').trim();if(!q)return [];
  const fq=_bsDate(q);
  return _bsAll().filter(x=>_bsMatch(x,q,fq)).sort((a,b)=>String(b.b.startDate||'').localeCompare(String(a.b.startDate||'')));
}
function _bsEstado(b){
  const hoy=todayStr();
  if(b.cancelled||b.cancellation)return '<span class="chip chip-gray">Cancelado</span>';
  if(b.returned)return '<span class="chip chip-gray">Terminado</span>';
  if(b.startDate>hoy)return '<span class="chip chip-blue">Próximo</span>';
  if(b.endDate<hoy)return '<span class="chip chip-warn">Sin devolver</span>';
  return '<span class="chip chip-green">En curso</span>';
}
function _bsRow(x){
  const b=x.b,v=x.v||{};
  const dni=b.clientDni||(()=>{try{const c=_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id);return c&&c.dni;}catch(e){return '';}})();
  const chips=_bsEstado(b)+(x.arch?'<span class="chip chip-gray bs-ar">'+ico('box')+' Archivado '+esc(x.arch)+'</span>':'')+(v.archived?'<span class="chip chip-gray">Coche archivado</span>':'');
  const click=x.orph?'':' onclick="_bsOpen(\''+escJs(v.id)+'\',\''+escJs(b.id)+'\')"';
  return '<div class="d-row al-r bs-r'+(x.orph?' bs-o':'')+'" data-bid="'+esc(b.id)+'"'+click+'>'
    +'<i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i>'
    +'<div class="al-b"><div class="t ell">'+esc(v.name||'Coche')+' <span class="mono2">'+esc(v.plate||'')+'</span></div><div class="al-c">'+esc(b.clientName||'Sin cliente')+(dni?' · '+_sx('dni',dni):'')+'</div>'
    +'<div class="s">'+esc(fmtDMY(b.startDate))+' → '+esc(fmtDMY(b.endDate))+(x.orph?' · coche que ya no está en la flota':'')+'</div>'
    +'<div class="bs-ch">'+chips+'</div></div>'
    +'<div class="r"><b>'+fmtF(b.amount||0)+'</b></div></div>';
}
function _bsBodyHtml(){
  const q=String(_searchRentals||'').trim();
  let nota='';
  if(_bsArchBusy)nota='<p class="d-hint bs-n">Cargando el historial archivado…</p>';
  else if(_archState!=='ok')nota='<p class="d-hint err bs-n">No se ha podido cargar el historial archivado: los alquileres archivados pueden no salir.</p>';
  const R=_bsFind(q),n2=n=>String(n).padStart(2,'0');
  let h=nota+'<div class="d-sh al-sh bs-sh"><h2>Resultados</h2><span class="q">'+n2(R.length)+'</span></div>';
  if(!R.length)return h+'<div class="d-empty al-e bs-e">'+ico('search')+'<h3>Sin resultados</h3><p>No hay ningún alquiler con «'+esc(q)+'». Prueba con otro nombre, matrícula, DNI o fecha.</p></div>';
  h+='<div class="d-list">'+R.slice(0,_BS_MAX).map(_bsRow).join('')+'</div>';
  if(R.length>_BS_MAX)h+='<p class="d-hint bs-n">Se enseñan los '+_BS_MAX+' más recientes. Escribe algo más para afinar la búsqueda.</p>';
  return h;
}
function renderRentalsSearchBody(){const res=document.getElementById('rentals-results');if(!res)return;res.innerHTML=String(_searchRentals||'').trim()?_bsBodyHtml():_rentalsListHtml();}
function _bsSyncClear(){const c=document.getElementById('bsClear');if(c)c.hidden=!String(_searchRentals||'').length;}
function _bsInput(val){
  _searchRentals=String(val==null?'':val);_bsSyncClear();
  if(_searchRentals.trim()&&_archState!=='ok'&&!_bsArchTried)_bsArchRetry();
  renderRentalsSearchBody();
}
function _bsClear(){
  _searchRentals='';const i=document.getElementById('searchRentalsInput');if(i){i.value='';try{i.focus();}catch(e){}}
  _bsSyncClear();renderRentalsSearchBody();
}
// Si el historial archivado no se pudo cargar al entrar, se reintenta UNA vez al empezar a buscar (no en cada tecla).
async function _bsArchRetry(){
  _bsArchTried=true;_bsArchBusy=true;renderRentalsSearchBody();
  const u=_uid;
  try{await _archLoad(u);}catch(e){}
  _bsArchBusy=false;
  if(u!==_uid)return;
  if(_archState==='ok'){try{_invalidateRsCache();}catch(e){}}
  if(CV==='rentals'&&!AV&&String(_searchRentals||'').trim())renderRentalsSearchBody();
}
// Abre la ficha del alquiler igual que las filas de Alquileres (coche + hoja «Detalle del alquiler»); sirve también para los archivados
function _bsOpen(vid,bid){
  const v=(V||[]).find(x=>x&&x.id===vid);if(!v||!(v.bookings||[]).some(b=>b&&b.id===bid))return;
  openV(vid);setTimeout(()=>showBookingById(bid),200);
}

// ═══════════════════════════════════════════════════════════ CONTRATOS (nueva sección)
function renderContracts(el){
  const isD=_isDesk();
  // Rafael (25/11/2026): sin barra de pestañas (Negocio y Clientes ya están en el menú); solo presupuestos
  _contractsTab='presupuestos';
  const tabBar='';

  if(_contractsTab==='presupuestos'){
    // Un botón principal (Nuevo contrato) y uno secundario (Nuevo presupuesto); lista con la tira de contadores y filas finas
    let h=`<div class="anim">${tabBar}
    <div class="d-acts ct-new"><div class="two">
      <button class="btn-pri" onclick="openContractWizard()">${ico('doc')} Nuevo contrato</button>
      <button class="btn-sec" onclick="openNewQuote()">${ico('quote')} Presupuesto</button>
    </div><p class="d-hint">Contrato en PDF para firmar · presupuesto como oferta rápida</p></div>`;

    if(!QT.length){
      h+=`<div class="d-empty qt-e">${ico('quote')}<h3>Sin presupuestos aún</h3><p>Crea tu primer presupuesto desde el botón de arriba</p></div>`;
    } else {
      h+='<div class="d-sh al-sh"><h2>Presupuestos</h2><span class="q">'+String(QT.length).padStart(2,'0')+'</span></div>'+_qtKpi()+'<div class="d-list">';
      [...QT].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).forEach(q=>{
        h+=_qtRow(q,`_quoteEditId='${escJs(q.id)}';_contractsTab='presupuestos';showQuoteDetailInContracts()`);
      });
      h+='</div>';
    }
    h+=`</div>`;
    el.innerHTML=h;

  } else if(_contractsTab==='finanzas'){
    el.innerHTML=`<div class="anim">${tabBar}
    <div class="d-empty ct-fz">${ico('briefcase')}<h3>Sección Negocio</h3>
      <p>Los números reales de Deiros: ingresos propios + comisiones de gestión (sin sumar el total de vehículos ajenos)</p>
      <button onclick="nav('biz')" class="btn-sec">Ir a Negocio →</button>
    </div>
    </div>`;

  } else if(_contractsTab==='clientes'){
    const tmp=document.createElement('div');
    renderClients(tmp);
    const inner=tmp.innerHTML;
    el.innerHTML=`<div class="anim">${tabBar}<div style="margin-top:-4px">${inner}</div></div>`;
  }
}

function showQuoteDetailInContracts(){
  const el=document.getElementById('PC');
  const q=QT.find(q=>q.id===_quoteEditId);
  if(!q){renderContracts(el);return;}
  // Borrow existing quote detail, then add a back button
  showQuoteDetail(el);
  // Prepend back
  const pc=document.getElementById('PC');
  if(pc){
    const back=document.createElement('button');back.type='button';
    back.className='as-btn back';back.innerHTML=(ico('arrow-left')+' Volver a Contratos');
    back.style.marginBottom='12px';back.style.cursor='pointer';
    back.onclick=()=>{_contractsTab='presupuestos';renderContracts(document.getElementById('PC'));};
    pc.insertBefore(back,pc.firstChild);
  }
}

// ═══════════════════════════════════════════════════════════ CONTRACT WIZARD
function openContractWizard(){
  // Step 1: choose vehicle
  _ctWizStep=1;_ctWizVid=null;_ctWizBid=null;
  _renderWizardStep();
}

function _renderWizardStep(){
  const steps=[{n:'Vehículo',ico:'car'},{n:'Reserva',ico:'calendar'},{n:'Contrato',ico:'doc'}];
  const bar=`<div class="wiz-bar">${steps.map((s,i)=>{
    const idx=i+1;
    const cls=_ctWizStep>idx?'wiz-stp done':_ctWizStep===idx?'wiz-stp active':'wiz-stp';
    return `<div class="${cls}"><div class="wiz-dot">${String(idx).padStart(2,'0')}</div><div class="wiz-lbl">${s.n}</div></div>`;
  }).join('')}</div>`;

  if(_ctWizStep===1){
    const activeV=V.filter(v=>!v.archived);
    let h=`<div class="stitle">¿Para qué vehículo?</div>
    <div class="ssub">Selecciona el vehículo del contrato</div>${bar}
    <div style="display:flex;flex-direction:column;gap:8px">`;
    activeV.forEach(v=>{
      const today=todayStr();
      const activeB=(v.bookings||[]).find(b=>!b.cancelled&&!b.cancellation&&b.startDate<=today&&b.endDate>=today);
      const nextB=(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation&&b.startDate>today).sort((a,b2)=>a.startDate.localeCompare(b2.startDate))[0];
      const statusTxt=activeB?`<span class="chip chip-amber">${ico('key')}<span>En alquiler · ${esc(activeB.clientName||'cliente')}</span></span>`:nextB?`<span class="chip chip-blue"><span>Próx. ${esc(fmtDMY(nextB.startDate))}</span></span>`:`<span class="chip chip-green">${ico('check')}<span>Disponible</span></span>`;
      h+=`<button type="button" class="as-btn pk" onclick="_ctWizVid='${escJs(v.id)}';_ctWizStep=2;_renderWizardStep()">
        <i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
        <div class="pk-b">
          <div class="pk-n">${esc(v.name)}</div>
          <div class="pk-p">${esc(v.plate)}${esc(v.model?' · '+v.model:'')}</div>
          <div class="pk-s">${statusTxt}</div>
        </div>
        <span class="pk-ar" aria-hidden="true">›</span>
      </button>`;
    });
    if(!activeV.length)h+=`<div class="d-empty">${ico('car')}<h3>Sin vehículos</h3></div>`;
    h+=`</div>`;
    openSheet(h);

  } else if(_ctWizStep===2){
    const v=V.find(x=>x.id===_ctWizVid);if(!v){_ctWizStep=1;_renderWizardStep();return;}
    const bks=(v.bookings||[]).sort((a,b)=>b.startDate.localeCompare(a.startDate)).slice(0,10);
    // Reservas en filas finas: número · cliente / fechas y días · importe y ›
    let h=`<div class="stitle">¿Para qué reserva?</div>
    <div class="ssub">${esc(v.name)} · ${esc(v.plate)}</div>${bar}
    <div class="d-list ct-bl">`;
    bks.forEach((b,i)=>{
      const dur=_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),'c');
      h+=`<button type="button" class="as-btn d-row ct-br" onclick="_ctWizBid='${escJs(b.id)}';_ctWizStep=3;_renderWizardStep()">
        <span class="q">${String(i+1).padStart(2,'0')}</span>
        <div class="al-b"><div class="t ell">${esc(b.clientName||'Sin cliente')}</div><div class="s">${esc(fmtDMY(b.startDate))} → ${esc(fmtDMY(b.endDate))} · ${dur}</div></div>
        <div class="r"><b>${fmtF(b.amount||0)}</b>${b.cancelled?'<span class="chip chip-red">Cancelado</span>':''}</div>
      </button>`;
    });
    h+=`</div>`;
    if(!bks.length)h+=`<div class="d-empty">${ico('calendar')}<h3>Sin reservas</h3><p>Este vehículo no tiene reservas. Ve a la ficha del vehículo para crear una.</p></div>`;
    h+=`<div class="al-dz ct-cv"><button class="btn-txt" onclick="_ctWizStep=1;_renderWizardStep()">${ico('arrow-left')} Cambiar vehículo</button></div>`;
    openSheet(h);

  } else if(_ctWizStep===3){
    closeSheet();
    openContractForm(_ctWizVid,_ctWizBid);
  }
}

// ═══════════════════════════════════════════════════════════ BIZ
// → js/datos_clientes.js: cálculos de Negocio e IVA (PR 5 de la división; solo movido)
function renderBiz(el){
  const isD=_isDesk();
  const allEntries=_getBizEntries();
  const filtered=allEntries.filter(e=>{if(bizFilter!=='all'&&e.type!==bizFilter)return false;if(bizMonth&&!e.date.startsWith(bizMonth))return false;return true;}).sort((a,b)=>b.date.localeCompare(a.date));
  // Totals exclude b.finance entries (_bfEntry) to avoid double counting with proRata
  const tI=filtered.filter(e=>e.type==='income'&&!e._bfEntry&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tE=filtered.filter(e=>e.type==='expense'&&!e._bfEntry).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tP=tI-tE;
  const bizRightPanel=isD?`
    <div>
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:16px">
        <div class="sec" style="margin-bottom:14px">RESUMEN NEGOCIO</div>
        ${(()=>{
          const _all=_getBizEntries();
          const allI=_all.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
          const allE=_all.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
          const items=[['Ingresos totales',allI,'var(--green)'],['Gastos totales',allE,'var(--text2)'],['Beneficio',allI-allE,(allI-allE)>0?'var(--color-ok)':(allI-allE)<0?'var(--red)':'var(--text)']];
          return items.map(([l,v,clr])=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)"><span style="font-size:13px;color:var(--text2)">'+l+'</span><span style="font-family:var(--mono);font-size:16px;font-weight:700;color:'+safeColor(clr)+'">'+fmtF(v)+'</span></div>').join('');
        })()}
      </div>
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:20px">
        <div class="sec" style="margin-bottom:14px">ÚLTIMOS MOVIMIENTOS</div>
        ${_getBizEntries().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8).map(e=>{const isIn=e.type==='income';return '<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border)"><div style="width:4px;height:32px;border-radius:2px;background:'+(isIn?'var(--green)':'var(--red)')+';flex-shrink:0"></div><div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(e.category)+'</div><div style="font-family:var(--mono);font-size:12px;color:var(--text3);margin-top:1px">'+esc(fmtDMY(e.date))+(e.description?' · '+esc(String(e.description).slice(0,30)):'')+'</div></div><div style="font-family:var(--mono);font-size:14px;font-weight:700;color:'+(isIn?'var(--green)':'var(--red)')+';white-space:nowrap">'+(isIn?'+':'-')+fmt(e.amount)+'</div></div>';}).join('')}
      </div>
    </div>`:'';
  // Cabecera con el beneficio del mes en Doto (en buildChart), exportar e informe como secundarios, filtros en píldoras y el mes en su propia línea
  let h=`<div class="anim nb">${isD?'<div style="display:grid;grid-template-columns:1fr 320px;gap:24px;align-items:start"><div>':''}
  ${buildBizChart()}
  ${_ivaCardHtml()}
  <div class="d-acts nb-acts"><div class="two">
    <button class="btn-sec" onclick="exportGlobalExcel()">${ico('chart')} Excel</button>
    <button class="btn-sec" onclick="openBizReportPicker()">${ico('doc')} Informe PDF</button>
  </div></div>
  <div class="al-h nb-mh"><h3>Movimientos</h3><span class="q">${String(filtered.length).padStart(2,'0')}</span></div>
  <div class="d-pills nb-ff" role="group" aria-label="Tipo de movimiento">
    ${['all','income','expense'].map(t=>{const a=bizFilter===t;const L={all:'Todos',income:'Ingresos',expense:'Gastos'};return `<button type="button" aria-pressed="${a}" onclick="setBizFilter('${escJs(t)}')">${L[t]}</button>`;}).join('')}
  </div>
  <input type="month" class="nb-fm" aria-label="Mes" value="${esc(safeMonth(bizMonth))}" onchange="setBizFM(this.value)"/>`;


  // ── EXPENSE SUBCATEGORY CHART ─────────────────────────────────
  const expCats={
    'Mantenimiento':['Mantenimiento','Reparaci\u00f3n','Da\u00f1o cliente','ITV','Taller','Neumáticos','Aceite'],
    'Pr\u00e9stamos':['Pr\u00e9stamo','Financiaci\u00f3n','Cuota','Lease'],
    'Seguros':['Seguro','Franquicia','P\u00f3liza'],
    'Limpieza':['Limpieza','Lavado'],
    'Otros':[]
  };
  function _catGroup(e){
    const cat=(e.category||'').toLowerCase();
    const keys=Object.keys(expCats);
    for(var i=0;i<keys.length;i++){
      const grp=keys[i];if(grp==='Otros')continue;
      const kws=expCats[grp];
      if(kws.some(function(k){return cat.includes(k.toLowerCase());}))return grp;
    }
    return 'Otros';
  }
  const expFiltered=filtered.filter(e=>e.type==='expense');
  const expGroups={};
  expFiltered.forEach(e=>{const g=_catGroup(e);expGroups[g]=(expGroups[g]||0)+Number(e.amount);});
  const expTotal=Object.values(expGroups).reduce((s,v)=>s+v,0)||1;
  const expColors={'Mantenimiento':'var(--text)','Pr\u00e9stamos':'var(--text2)','Seguros':'var(--st-3)','Limpieza':'var(--text2)','Otros':'var(--st-3)'};

  // ── INCOME BY SOURCE CHART ────────────────────────────────────
  const incFiltered=filtered.filter(e=>e.type==='income'&&!_isDepositInc(e));
  const incGroups={};
  incFiltered.forEach(e=>{
    // Try to match platform from description or category
    const desc=(e.description||''+e.category||'').toLowerCase();
    let src='Otros';
    if(desc.includes('amovens'))src='Amovens';
    else if(desc.includes('getaround'))src='Getaround';
    else if(desc.includes('wallapop'))src='Wallapop';
    else if(desc.includes('instagram')||desc.includes('anuncio')||desc.includes('red social'))src='Anuncios';
    else if(e._vname)src='Flota propia';
    incGroups[src]=(incGroups[src]||0)+Number(e.amount);
  });
  // Enrich income groups with platform data from bookings
  // For each proRata income entry, look up its booking's platform
  filtered.filter(e=>e.type==='income'&&!_isDepositInc(e)&&e._bookingId&&e._auto).forEach(e=>{
    // Already counted above - now re-attribute to correct platform
    const bkV=V.find(v=>(v.bookings||[]).some(b=>b.id===e._bookingId));
    const bk=bkV&&(bkV.bookings||[]).find(b=>b.id===e._bookingId);
    if(!bk||!bk.platform)return;
    const plat=bk.platform;
    const label=PLATS[plat]?PLATS[plat].label:(plat.charAt(0).toUpperCase()+plat.slice(1).replace(/-/g,' '));
    // Remove from 'Otros'/'Flota propia' and add to correct platform label
    const oldSrc=Object.keys(incGroups).find(k=>incGroups[k]>0&&(k==='Otros'||k==='Flota propia'));
    // Re-aggregate by platform from scratch using booking data
  });
  // Better: rebuild incGroups entirely from booking platforms
  const incGroups2={};
  filtered.filter(e=>e.type==='income'&&!_isDepositInc(e)).forEach(e=>{
    let src='Otros';
    if(e._bookingId&&e._auto){
      const bkV2=V.find(v=>(v.bookings||[]).some(b=>b.id===e._bookingId));
      const bk2=bkV2&&(bkV2.bookings||[]).find(b=>b.id===e._bookingId);
      if(bk2&&bk2.platform){
        const plat=bk2.platform;
        src=PLATS[plat]?PLATS[plat].label:(plat.charAt(0).toUpperCase()+plat.slice(1).replace(/[-_]/g,' '));
      }
    } else {
      const desc=(e.description||''+e.category||'').toLowerCase();
      if(desc.includes('amovens'))src='Amovens';
      else if(desc.includes('getaround'))src='Getaround';
      else if(desc.includes('wallapop'))src='Wallapop';
      else if(desc.includes('instagram')||desc.includes('anuncio'))src='Anuncios';
    }
    incGroups2[src]=(incGroups2[src]||0)+Number(e.amount);
  });
  Object.assign(incGroups,incGroups2);
  Object.keys(incGroups).forEach(k=>{if(!incGroups2[k])delete incGroups[k];else incGroups[k]=incGroups2[k];});
  incTotal2=Object.values(incGroups2).reduce((s,e)=>s+e,0)||1;
  const incTotal=Object.values(incGroups).reduce((s,v)=>s+v,0)||1;
  var incTotal2=incTotal;
  const incColors={'Amovens':'var(--plat-amovens)','Getaround':'var(--plat-getaround)','Sin app':'var(--plat-sinapp)'}; // plataformas con su color (PR #86); el resto de orígenes y las categorías de gasto, sin color propio



  function _donutChart(groups,colors,total,title,toggleId,no,kind){
    // Desplegable con la fila del sistema («"01"» · título · total · flecha): mismo onclick y mismo contenedor oculto; filas con importe, % y barra fina (verde ingresos, roja gastos), sin arcoíris
    const sorted=Object.entries(groups).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]);
    if(!sorted.length)return '';
    const maxVal=sorted[0][1];
    let s=`<div class="nb-acc">`;
    s+=`<button type="button" class="as-btn nb-as" role="button" onclick="var el=document.getElementById('${escJs(toggleId)}');el.style.display=el.style.display==='none'?'block':'none';this.querySelector('.chev').style.transform=el.style.display==='none'?'':'rotate(90deg)'">
      <span class="q">${esc(no)}</span><span class="t">${title}</span><b>${fmt(total)}</b><span class="chev">${ico('chevron')}</span>
    </button>`;
    s+=`<div id="${toggleId}" class="nb-ab" style="display:none">`;
    sorted.forEach(function(entry){const k=entry[0],v=entry[1];
      const pct=Math.round(v/total*100);
      const barW=Math.round(v/maxVal*100);
      const col=colors[k];
      s+=`<div class="nb-sr">
        <span class="t">${col?`<i class="dt" style="background:${safeColor(col)}"></i>`:''}${esc(k)}</span>
        <span class="p">${pct}%</span>
        <b>${fmt(v)}</b>
        <div class="d-bar ${kind}"><i style="width:${Number(barW)}%"></i></div>
      </div>`;
    });
    s+=`</div></div>`;
    return s;
  }

  if(Object.keys(expGroups).length>0||Object.keys(incGroups2).length>0){
    h+=`<div class="nb-accs">`;
    if(Object.keys(incGroups2).length>0)h+=_donutChart(incGroups2,incColors,incTotal2,'Ingresos por origen','_inc_chart','01','ok');
    if(Object.keys(expGroups).length>0)h+=_donutChart(expGroups,{},expTotal,'Gastos por categoría','_exp_chart',Object.keys(incGroups2).length>0?'02':'01','err');
    h+=`</div>`;
  }

  // ── ENTRY LIST: filas finas (punto verde/rojo · categoría con icono de coche si es automática / fecha · descripción · importe con signo · ×) ──

  if(!filtered.length){h+=`<div class="d-empty fl-em">${ico('briefcase')}<h3>Sin movimientos</h3><p>Prueba con otro filtro o pulsa «Nuevo movimiento».</p></div>`;}
  else{
    h+='<div class="d-list fl-ml nb-ml">';
    filtered.forEach(e=>{
      const isIn=e.type==='income';
      const delBtn=e._auto?'<span></span>':'<button type="button" class="as-btn as-btn-in al-x" role="button" aria-label="Borrar movimiento" onclick="delBiz(\''+escJs(e.id)+'\')">×</button>';
      h+='<div class="fl-mv">'
        +'<i class="dt '+(isIn?'dt-ok':'dt-err')+'"></i>'
        +'<div class="t"><span class="c">'+(e._auto?ico('car')+' ':'')+esc(e.category)+esc(_depNoSuma(e))+'</span>'
        +'<span class="s">'+esc(fmtDMY(e.date))+(e.description?' · '+esc(e.description):'')+'</span></div>'
        +'<b class="'+(isIn?'ok':'err')+'">'+(isIn?'+':'-')+fmt(e.amount)+'</b>'
        +delBtn
        +'</div>';
    });
    h+='</div>';
  }

  // ── GESTIÓN (COMISIONES) — below movimientos, filtered by month ─────────
  const managed=_getManagedCommissions();
  if(managed.length){
    h+=`<div class="al-h nb-gh"><h3>Gestión</h3><span class="q">Comisiones</span></div>
    <div class="d-hint nb-gs">${bizMonth?bizMonth:'Todos los períodos'} · ${bizMonth&&bizMonth<COMM_RULE_FROM?'facturado × comisión%':'(facturado − gastos 5.3) × comisión%'+(bizMonth?'':' desde 11/2026; antes, facturado × comisión%')}</div>
    <input id="bizMgmtSearch" type="text" class="nb-gq" placeholder="Buscar vehículo..." oninput="renderBizMgmt()" autocomplete="off"/>
    <div id="bizMgmtList" class="nb-gl"></div>`;
  }

  h+='</div>';el.innerHTML=h;
  if(managed.length)renderBizMgmt();
}

function renderBizMgmt(){
  const el=document.getElementById('bizMgmtList');if(!el)return;
  const q=(document.getElementById('bizMgmtSearch')?.value||'').trim().toUpperCase();
  const period=bizMonth; // current month filter from Negocio section
  const all=_getManagedCommissions();
  const visible=q?all.filter(({v})=>v.name.toUpperCase().includes(q)||v.plate.toUpperCase().includes(q)):all;
  if(!visible.length){el.innerHTML='<div class="d-hint nb-g0">Sin resultados</div>';return;}
  let h='';
  visible.forEach(({v,comm})=>{
    // Filter finances by month if set
    const fins=period?_getVehicleAllFinances(v).filter(e=>e.date.startsWith(period)):_getVehicleAllFinances(v);
    const t=_settleTotals(v,fins);
    const vI=t.tI,vE=t.tE,net=t.tP;
    const commAmt=t.mgr; // comisión − déficit asumido (cláusula 5.5)
    const toOwner=t.toOwner;
    const isPos=commAmt>=0;
    // Fila de la lista: nombre y matrícula · al negocio (verde/rojo) / comisión y periodo · ficha técnica Ingresos | Gastos | Al propietario
    h+=`<div class="nb-mg">
      <div class="nb-mt"><div class="t">${esc(v.name)} <span>${esc(v.plate)}</span></div><b class="${commAmt>0?'c-ok':commAmt<0?'c-err':''}">${isPos?'+':''}${fmtF(commAmt)}</b></div>
      <div class="nb-mm"><span>Comisión ${_fmtPct(comm*100)}%${period?' · '+period:' · acumulado'}</span><span>al negocio</span></div>
      <div class="spec c3 nb-m3"><div>Ingresos<b class="ok">${fmtF(vI)}</b></div><div>Gastos<b class="err">${fmtF(vE)}</b></div><div>Al propietario<b>${fmtF(toOwner)}</b></div></div>
    </div>`;
  });
  el.innerHTML=h;
}
// → js/pdf_excel.js: Excel global (PR 3 de la división; solo movido)


function setBizFilter(f){bizFilter=f;renderBiz(document.getElementById('PC'));}
function setBizFM(k){bizMonth=k;_ivaTriSel=null;if(k)bizChartYear=parseInt(k.split('-')[0]);renderBiz(document.getElementById('PC'));}
function prevBizYr(){bizChartYear--;renderBiz(document.getElementById('PC'));}
function nextBizYr(){bizChartYear++;renderBiz(document.getElementById('PC'));}
function delBiz(id){BF=BF.filter(e=>e.id!==id);saveBiz();renderBiz(document.getElementById('PC'));}
function openAddBiz(){
  _bizEtype='expense';
  const today=todayStr();
  openSheet(`<div class="stitle">Movimiento de negocio</div><div class="ssub">Ingreso o gasto general, fuera de vehículos</div>
    <div class="d-seg fl-et" role="group" aria-label="Tipo de movimiento"><button type="button" id="bInc" aria-pressed="false" onclick="swBiz('income')">${ico('coins')} Ingreso</button><button type="button" id="bExp" aria-pressed="true" onclick="swBiz('expense')">${ico('trend-down')} Gasto</button></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="bAmt">Importe</label><div class="d-pre"><span>€</span><input id="bAmt" type="number" step="0.01" placeholder="0.00" inputmode="decimal"/></div></div>
      <div class="d-f"><label class="q" for="bDate">Fecha</label><input id="bDate" type="date" value="${esc(safeDate(today))}"/></div>
    </div>
    <div class="d-f"><label class="q" for="bCat">Categoría</label><select id="bCat">${BIZ_EXP.map(x=>'<option>'+x+'</option>').join('')}</select></div>
    <div class="d-f"><label class="q" for="bDesc">Descripción</label><input id="bDesc" placeholder="Opcional" autocomplete="off"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitBiz()">${ico('save')} Añadir</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}
function swBiz(t){
  _bizEtype=t;
  const inc=document.getElementById('bInc'),exp=document.getElementById('bExp'),cat=document.getElementById('bCat');
  if(!inc||!exp||!cat)return;
  // Estado del segmentado con aria-pressed (antes colores en línea); mismas categorías
  inc.setAttribute('aria-pressed',String(t==='income'));exp.setAttribute('aria-pressed',String(t!=='income'));
  if(t==='income'){cat.innerHTML=BIZ_INC.map(x=>`<option>${x}</option>`).join('');}
  else{cat.innerHTML=BIZ_EXP.map(x=>`<option>${x}</option>`).join('');}
}
function submitBiz(){
  const amt=parseFloat(document.getElementById('bAmt').value);
  if(!amt||isNaN(amt)){uiAlert('Introduce un importe válido');return;}
  BF.push({id:uid(),type:_bizEtype,date:document.getElementById('bDate').value,category:document.getElementById('bCat').value,amount:amt,description:document.getElementById('bDesc').value.trim()});
  saveBiz();closeSheet();renderBiz(document.getElementById('PC'));
}

// ═══════════════════════════════════════════════════════════ ARCHIVE
function renderArchiveBody(){
  const res=document.getElementById('archive-results'); if(!res)return;
  const archived=V.filter(v=>v.archived);
  const q=_searchArchive.toLowerCase().trim();
  const filtered=archived.filter(v=>!q||v.name.toLowerCase().includes(q)||v.plate.toLowerCase().includes(q)||(v.model||'').toLowerCase().includes(q));
  let h='';
  if(!archived.length){res.innerHTML=('<div class="d-empty ar-e">'+ico('box')+'<h3>Archivo vacío</h3><p>Los vehículos vendidos aparecerán aquí</p></div>');return;}
  h+=`<p class="d-hint ar-h">Los vehículos archivados conservan todos sus datos pero no aparecen en la flota activa.</p>`;
  h+=`<div class="d-sh ar-sh"><span class="q">Archivados</span><span class="q">${String(filtered.length).padStart(2,'0')}</span></div>`;
  if(!filtered.length){h+=`<div class="d-empty ar-e">${ico('search')}<h3>Sin resultados</h3><p>Prueba con otro nombre o matrícula</p></div>`;}
  else filtered.forEach(v=>{
    const vI=tInc(v),vE=tExp(v),vP=vI-vE;
    const reason=v.archiveReason==='sold'?(ico('tag')+' Vendido'):v.archiveReason==='end'?(ico('handshake')+' Fin de gestión'):(ico('box')+' Archivado');
    // Tarjeta del coche archivado: motivo y fecha · nombre y matrícula · ficha técnica del balance · Ver datos | Reactivar y borrar redondo
    h+=`<div class="d-card ar-c">
      <div class="d-ch"><span class="chip ar-r">${reason}</span>${v.archivedDate?`<span class="q">${esc(safeDate(v.archivedDate))}</span>`:''}</div>
      <div><div class="d-ct al-ct">${esc(v.name)}</div><div class="d-meta al-mt6">${esc(v.plate)}${esc(v.model?' · '+v.model:'')}</div></div>
      <div class="spec c3 ow-s">
        <div>Ingresos<b class="cl-in">${fmt(vI)}</b></div>
        <div>Gastos<b class="ow-neg">${fmt(vE)}</b></div>
        <div>Beneficio<b class="${vP>0?'c-ok':vP<0?'ow-neg':''}">${fmt(vP)}</b></div>
      </div>
      <div class="ar-a">
        <button class="btn-sec" onclick="openV('${escJs(v.id)}')">${ico('eye')} Ver datos</button>
        <button class="btn-sec" onclick="restoreV('${escJs(v.id)}')">${ico('undo')} Reactivar</button>
        <button class="d-ib tap44 ow-del" onclick="deleteV('${escJs(v.id)}')" aria-label="Eliminar">${ico('trash')}</button>
      </div>
    </div>`;
  });
  res.innerHTML=h;
}
function renderArchive(el){
  if(!document.getElementById('archive-results')){
    el.innerHTML=`<div class="anim">
  <div class="cl-bar">
    <label class="cl-se">${ico('search')}<input type="text" id="searchArchiveInput" placeholder="Buscar nombre, matrícula o modelo" value="${esc(_searchArchive)}"
      oninput="_searchArchive=this.value;renderArchiveBody()"/></label>
  </div>
  <div id="archive-results"></div></div>`;
  }
  renderArchiveBody();
}
function restoreV(id){const v=V.find(v=>v.id===id);if(!v)return;delete v.archived;delete v.archivedDate;delete v.archiveReason;save();nav('vehicles');}
function archiveV(id,reason){
  const v=V.find(v=>v.id===id);if(!v)return;
  const label=reason==='sold'?'Vendido':'Archivado por fin de gestión';
  const icon=reason==='sold'?ico('tag'):ico('handshake');
  openSheet(`<div class="stitle">${icon} ${label}</div>
    <p class="ssub">${reason==='sold'?'El vehículo se moverá al archivo conservando todos sus datos.':'Este vehículo dejará de estar en gestión. Se moverá al archivo conservando todos sus registros.'}</p>
    <div class="d-kv ar-kv"><span>${esc(v.name)}</span><b>${esc(v.plate)}${esc(v.model?' · '+v.model:'')}</b></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="confirmArchive('${escJs(id)}','${escJs(reason)}')">${icon} Confirmar — ${label}</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}
function confirmArchive(id,reason){
  const v=V.find(v=>v.id===id);if(!v)return;
  v.archived=true;v.archiveReason=reason;v.archivedDate=new Date().toLocaleDateString('es-ES');
  save();closeSheet();AV=null;nav('archive');
}
function deleteV(id){
  const v=V.find(v=>v.id===id);if(!v)return;
  openSheet(`<div class="stitle">Eliminar definitivamente</div>
    <p class="ssub">Se eliminarán todos los datos. Esta acción no se puede deshacer.</p>
    <div class="d-kv ar-kv"><span>${esc(v.name)}</span><b>${esc(v.plate)}</b></div>
    <p class="d-hint" id="fxDelV" data-vid="${esc(id)}" role="status">${ico('camera')} Comprobando las fotos de entrega y devolución…</p>
    <div class="d-acts al-end"><button class="btn-dang" onclick="confirmDelete('${escJs(id)}')">${ico('trash')} Eliminar definitivamente</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
  _fxDelVNote(id);
}
function confirmDelete(id){_fxDropBooking(((V.find(v=>v.id===id)||{}).bookings||[]).map(b=>b.id));_gxDrop(id);_dcDropV(id);V=V.filter(v=>v.id!==id);try{_archDropVehicle(id);}catch(e){}save(); /* PR 19 (M2): también su historial archivado */closeSheet();if(AV===id){AV=null;document.getElementById('BN').style.display='flex';}nav(CV);}

// ═══════════════════════════════════════════════════════════ ADD VEHICLE
function openAddV(){
  _vtype='own';window._newVPhoto=null;window._newVehicleType='turismo';
  openSheet(`<div class="fl-form"><div class="stitle">Nuevo vehículo</div>
    <div class="ssub">Nombre y matrícula son obligatorios; lo demás puede esperar</div>
    <div class="d-f"><span class="q">Propiedad</span>
      <div class="d-seg fl-seg" role="group" aria-label="Propiedad">
        <button type="button" id="vt_own" aria-pressed="true" onclick="selVtype('own')">${ico('car')} Propio</button>
        <button type="button" id="vt_managed" aria-pressed="false" onclick="selVtype('managed')">${ico('handshake')} En gestión</button>
      </div>
    </div>
    <div class="d-f" id="ownerRow" style="display:none"><label class="q" for="vOwner">Propietario</label>
      <select id="vOwner">
        <option value="">— Sin asignar —</option>
      </select>
    </div>
    <div class="d-f"><span class="q">Tipo de vehículo</span>
      <div class="fl-vt" role="group" aria-label="Tipo de vehículo" id="vtypeGrid">
        ${VTYPES.map(t=>`<button type="button" onclick="selVehicleType('${escJs(t.id)}')" id="vvt_${t.id}" aria-pressed="${t.id==='turismo'}">${ico(t.icon)}<span>${t.label}</span></button>`).join('')}
      </div>
      <div class="d-hint" id="vvt_hint"></div>
    </div>
    <div class="d-f"><label class="q" for="vN">Nombre o alias *</label><input id="vN" placeholder="Ej: Polo Blanco" autocomplete="off"/></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="vP">Matrícula *</label><input id="vP" class="m" placeholder="1234 ABC" autocomplete="off" oninput="this.value=this.value.toUpperCase()"/></div>
      <div class="d-f"><label class="q" for="vY">Año</label><input id="vY" type="number" placeholder="2020"/></div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="vMake">Marca</label><input id="vMake" placeholder="Ej: Volkswagen" autocomplete="off"/></div>
      <div class="d-f"><label class="q" for="vM">Modelo</label><input id="vM" placeholder="Ej: Polo" autocomplete="off"/></div>
    </div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="vFuel">Combustible</label><select id="vFuel"><option value="">—</option><option>Gasolina</option><option>Diésel</option><option>Híbrido</option><option>Eléctrico</option><option>GLP</option></select></div>
      <div class="d-f"><label class="q" for="vKm">Km actuales</label><input id="vKm" type="text" placeholder="45000" inputmode="numeric"/></div>
    </div>
    <div class="d-f"><label class="q" for="vTank">Depósito</label><div class="al-suf"><input id="vTank" type="number" min="0" step="0.1" inputmode="decimal" placeholder="Ej: 50"/><span>litros</span></div><div class="d-hint">Para calcular el combustible que falta</div></div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="vPrice">Precio compra</label><div class="d-pre"><span>€</span><input id="vPrice" type="number" placeholder="8500" inputmode="decimal"/></div></div>
      <div class="d-f"><label class="q" for="vBuyYear">Año compra</label><input id="vBuyYear" type="number" placeholder="2021"/></div>
    </div>
    <div class="d-f"><label class="q" for="vNo">Notas</label><input id="vNo" placeholder="Observaciones..."/></div>
    <div class="d-f"><span class="q">Foto del vehículo</span>
      <button type="button" onclick="pickNewVPhoto()" id="photoLabel" class="fl-pha">
        <span id="photoPreview">${ico('camera')} Pulsa para seleccionar foto</span>
      </button>
      <div class="d-hint">Opcional · será la portada (foto 1) de la galería</div>
    </div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="submitV()">${ico('save')} Crear vehículo</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div></div>`);
}
// Programmatic file picker — works on mobile where label/input in innerHTML fails
function _pickFile(accept, cb){
  const inp=document.createElement('input');
  inp.type='file';inp.accept=accept;inp.style.display='none';
  document.body.appendChild(inp);
  inp.onchange=function(){
    const file=inp.files[0];
    document.body.removeChild(inp);
    if(!file)return;
    const r=new FileReader();
    r.onload=function(e){cb(e.target.result);};
    r.readAsDataURL(file);
  };
  inp.click();
}

// For new vehicle form
window._newVPhoto=null;
function pickNewVPhoto(){
  _pickFile('image/*',function(data){
    window._newVPhoto=data;
    const lbl=document.getElementById('photoLabel');
    const prev=document.getElementById('photoPreview');
    if(lbl){lbl.style.padding='4px';lbl.style.borderColor='var(--green)';}
    if(prev)prev.innerHTML='<img src="'+esc(data)+('" style="max-height:120px;max-width:100%;border-radius:6px;object-fit:cover"/><span style="font-size:12px;color:var(--green);margin-top:4px;display:block">'+ico('check-circle')+' Foto seleccionada</span>');
  });
}

function selVehicleType(t){
  window._newVehicleType=t;
  VTYPES.forEach(vt=>{
    const el=document.getElementById('vvt_'+vt.id);
    if(!el)return;
    el.setAttribute('aria-pressed',String(vt.id===t));
  });
  const hint=document.getElementById('vvt_hint');if(hint)hint.textContent=(VTYPES.find(vt=>vt.id===t)||{}).desc||'';
}
function selVtype(t){
  _vtype=t;
  const o=document.getElementById('vt_own'),m=document.getElementById('vt_managed');
  if(!o||!m)return;
  // Estado del segmentado con aria-pressed (antes bordes y fondos en línea)
  o.setAttribute('aria-pressed',String(t==='own'));
  m.setAttribute('aria-pressed',String(t==='managed'));
  // Show/hide owner selector
  const ownerRow=document.getElementById('ownerRow');
  const ownerSel=document.getElementById('vOwner');
  if(ownerRow)ownerRow.style.display=t==='managed'?'block':'none';
  if(ownerSel&&t==='managed'){
    ownerSel.innerHTML='<option value="">— Sin asignar —</option>'+OW.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+'</option>').join('');
  }
}
function submitV(){
  const name=(document.getElementById('vN')?.value||'').trim();
  const plate=(document.getElementById('vP')?.value||'').trim();
  if(!name||!plate){uiAlert('Nombre y matrícula son obligatorios');return;}
  if(_vtype==='managed'&&!OW.some(o=>o.id===document.getElementById('vOwner')?.value)){uiAlert('Un coche en gestión siempre tiene propietario: elígelo en «Propietario» antes de guardar (si aún no existe, créalo en Propietarios).');return;}
  const _vKm=_parseKm(document.getElementById('vKm')?.value);
  if(!_kmOrAlert(_vKm))return;
  // Use photo captured via pickNewVPhoto()
  const _photoData=window._newVPhoto||null;
  window._newVPhoto=null;
  function doSaveV(photoData){
    V.push({
      id:uid(),name,plate,vtype:_vtype,vehicle_type:window._newVehicleType||'turismo',
      photo:photoData||null,
    model:(document.getElementById('vM')?.value||'').trim(),
    year:(document.getElementById('vY')?.value||'').trim(),
    fuel:(document.getElementById('vFuel')?.value||'').trim(),
    km:String(_vKm??''),
    tankL:(parseFloat(document.getElementById('vTank')?.value)>0?parseFloat(document.getElementById('vTank').value):null),
    maint_km:'',// set after first maintenance
    purchase_price:(document.getElementById('vPrice')?.value||'').trim(),
    purchase_year:(document.getElementById('vBuyYear')?.value||'').trim(),
    notes:(document.getElementById('vNo')?.value||'').trim(),
      ownerId:(_vtype==='managed'?(document.getElementById('vOwner')?.value||null):null),
      color:_vtype==='managed'?COLOR_MAN:COLOR_OWN,
      calendar:{},bookings:[],finances:[]
    });
    save();closeSheet();render();
  }
  doSaveV(_photoData);
}

// ═══════════════════════════════════════════════════════════ CHARTS
function buildChart(fins,year,selKey,onSelFn,prevFn,nextFn,title,hero){
  title=title||'';
  const now=new Date();
  const curMKey=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const months=MON_S.map((label,i)=>({key:year+'-'+String(i+1).padStart(2,'0'),label}));
  const data=months.map(m=>{
    const mF=fins.filter(e=>typeof e.date==='string'&&e.date.slice(0,7)===m.key);
    const{inc,exp}=_bizSum(mF); // misma suma que el informe de Negocio y Analítica («Beneficio neto»)
    return{...m,inc,exp,profit:inc-exp};
  });
  const maxVal=Math.max(1,...data.map(d=>Math.max(d.inc,d.exp)));
  const isD=_isDesk();
  const BW=isD?20:14,BG=isD?7:5,GG=isD?10:6,PL=8,PR=8,CH=isD?240:140,LH=isD?28:20;
  const gW=BW*2+BG;
  const TW=PL+12*(gW+GG)-GG+PR;
  const svgH=CH+LH;
  const BL=CH;
  let bars='',labels='',pts=[];
  data.forEach((d,i)=>{
    const gx=PL+i*(gW+GG);const cx=gx+gW/2;
    const isSel=selKey&&d.key===selKey;const isCur=d.key===curMKey;
    const ih=d.inc>0?Math.max(3,Math.round(d.inc/maxVal*CH)):0;
    const eh=d.exp>0?Math.max(3,Math.round(d.exp/maxVal*CH)):0;
    bars+=`<rect x="${gx}" y="${BL-ih}" width="${BW}" height="${Math.max(ih,0)}" rx="2" style="fill:var(--color-ok);fill-opacity:${isSel?1:isCur?.7:.4};cursor:pointer" onclick="${escJs(onSelFn)}('${escJs(d.key)}')"/>`;
    bars+=`<rect x="${gx+BW+BG}" y="${BL-eh}" width="${BW}" height="${Math.max(eh,0)}" rx="2" style="fill:var(--color-danger);fill-opacity:${isSel?1:isCur?.7:.4};cursor:pointer" onclick="${escJs(onSelFn)}('${escJs(d.key)}')"/>`;
    bars+=`<rect x="${gx}" y="0" width="${gW}" height="${BL}" fill="transparent" style="cursor:pointer" onclick="${escJs(onSelFn)}('${escJs(d.key)}')"/>`;
    labels+=`<text x="${cx}" y="${svgH-2}" text-anchor="middle" font-size="9" style="fill:${isSel?'var(--amber)':isCur?'var(--text)':'var(--text2)'}" font-weight="${isSel||isCur?700:400}" font-family="JetBrains Mono,monospace">${d.label}</text>`;
    if(isSel)labels+=`<circle cx="${cx}" cy="${BL+5}" r="2" style="fill:var(--amber)"/>`;
    if(d.inc>0||d.exp>0){const py=Math.max(3,Math.min(BL-2,BL-(d.profit/maxVal*CH)));pts.push({x:cx,y:py,profit:d.profit,key:d.key});}
  });
  let profSVG='';
  if(pts.length>1)profSVG=`<path d="${pts.map((p,i)=>(i===0?'M':'L')+p.x+','+p.y).join(' ')}" fill="none" style="stroke:var(--text2)" stroke-width="1.5" stroke-dasharray="3,3" opacity="0.6"/>`;
  pts.forEach(p=>{profSVG+=`<circle cx="${p.x}" cy="${p.y}" r="${p.key===selKey?4:2.5}" style="fill:${p.profit>0?'var(--color-ok)':p.profit<0?'var(--red)':'var(--text2)'};stroke:${p.key===selKey?'var(--text)':'none'};cursor:pointer" stroke-width="${p.key===selKey?1.5:0}" onclick="${escJs(onSelFn)}('${escJs(p.key)}')"/>`;});
  const sk=selKey||curMKey;
  const selD=data.find(d=>d.key===sk)||{inc:0,exp:0,profit:0};
  const [sy,sm]=sk.split('-');
  const selLabel=(MON_S[parseInt(sm)-1]||'')+ ' '+sy;
  // Negocio («hero»): el resumen del mes elegido sube a la cabecera con el beneficio en Doto (mismos selD y margen); sin «hero» (Resumen, Finanzas del coche) todo sigue igual
  const _hero=hero?(()=>{const _pct=selD.inc>0?Math.round(selD.profit/selD.inc*100):0;const _hS=fmtF(selD.profit).split(','),_hE=_hS[0].replace(/\./g,''),_hD=_hS.length>1?','+_hS.slice(1).join(','):'';
    return `<div class="nb-hd">
      <span class="q ac">${esc(hero)} · ${esc((MON_ES[parseInt(sm)-1]||'')+' '+sy)}</span>
      <div class="d-n n1 ${selD.profit<0?'neg':selD.profit>0?'ac c-ok':'ac'}">${esc(_hE)}<small>${esc(_hD)}</small></div>
      <div class="spec nb-ie"><div><i class="dt dt-ok"></i>INGRESOS<b class="ok">${fmtF(selD.inc)}</b></div><div><i class="dt dt-err"></i>GASTOS<b class="err">${fmtF(selD.exp)}</b></div><div>MARGEN<b style="color:${selD.profit>0?'var(--color-ok)':selD.profit<0?'var(--red)':'var(--amber)'}">${_pct}%</b></div></div>
    </div>`;})():'';
  return `<div class="dh-card dh-chart${hero?' nb-c':''}">${_hero}${hero?'<div class="nb-ch">':''}
    <div class="dh-h" style="align-items:center">
      <div style="display:flex;align-items:center;gap:8px">
        <button type="button" class="dh-rb" aria-label="Año anterior" onclick="${escJs(prevFn)}()">‹</button>
        <div class="dh-yrt">${Number(year)||''}${esc(title||'')}</div>
        <button type="button" class="dh-rb" aria-label="Año siguiente" onclick="${escJs(nextFn)}()">›</button>
      </div>
    </div>
    <div class="dh-leg"><span><i class="dt dt-ok"></i>Ingresos</span><span><i class="dt dt-err"></i>Gastos</span><span><i class="dt dt-pl"></i>Beneficio</span></div>
    <div class="dh-scr" style="overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -20px;padding:0 20px 4px">
      <svg viewBox="0 0 ${Number(TW)} ${svgH}" width="100%" height="${svgH}" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:visible;min-width:${Number(TW)}px">
        <line x1="${PL}" y1="${BL}" x2="${TW-PR}" y2="${BL}" style="stroke:var(--border2)" stroke-width="1"/>
        ${bars}${profSVG}${labels}
      </svg>
    </div>
    ${hero?'</div>':`<div class="dh-csum">
      ${(()=>{const _pct=selD.inc>0?Math.round(selD.profit/selD.inc*100):0;const _clrP=selD.profit>0?'var(--color-ok)':selD.profit<0?'var(--red)':'var(--text)';return '<div class="dh-h"><span class="q ac">'+esc(selLabel)+'</span>'
        +'<div class="dh-mg"><span>MARGEN</span><b style="color:'+(selD.profit>0?'var(--color-ok)':selD.profit<0?'var(--red)':'var(--amber)')+'">'+_pct+'%</b></div></div>'
        +'<div class="dh-csr"><div class="spec c3">'
        +[['INGRESOS',fmtF(selD.inc),'var(--text)'],['GASTOS',fmtF(selD.exp),'var(--text)'],['BENEFICIO',fmtF(selD.profit),_clrP]].map(([l,val,clr])=>'<div>'+l+'<b style="color:'+safeColor(clr)+'">'+val+'</b></div>').join('')
        +'</div></div>';})()}
    </div>`}
  </div>`;
}
function buildMonthlyChart(v){
  const fins=_plFins(v,_getVehicleAllFinances(v));
  const selKey=finMonth||null;
  const isM=v.vtype==='managed';
  const comm=isM?((v.commission==null||v.commission===''?30:Number(v.commission))):null;
  let commRow='';
  if(isM){
    const now=new Date();
    const sk=selKey||(chartYear+'-'+String(now.getMonth()+1).padStart(2,'0'));
    const mF=fins.filter(e=>typeof e.date==='string'&&e.date.slice(0,7)===sk);
    const mInc=mF.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
    const mExp=mF.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
    const _ms=_ownerSettle(v,mF,sk),mComm=_ms.commAmt; // cláusula Quinta: desde COMM_RULE_FROM, max(0, facturado − gastos 5.3) × %; antes, facturado × %
    const mOwner=_ms.toOwner; // mínimo 0 si tiene propietario
    const [sy,sm]=sk.split('-');
    const mLabel=(MON_S[parseInt(sm)-1]||'')+' '+sy;
    // Comisión del mes como ficha técnica (sin rellenos morados): base (facturado, o facturado − gastos 5.3 desde COMM_RULE_FROM) × % = al negocio; queda para el propietario
    commRow=`<div class="d-card s fl-cm">
      <span class="q">Comisión · ${esc(mLabel)}</span>
      <div class="spec c3 fl-c3"><div>${_ms.net53?'Fact. − gastos':'Facturado'}<b class="ok">${fmtF(_ms.base)}</b></div><div>Comisión<b>${_fmtPct(comm)}%</b></div><div>Al negocio<b>${fmtF(mComm)}</b></div></div>
      <div class="fl-own"><span>Queda para el propietario</span><b style="color:${mOwner>0?'var(--color-ok)':mOwner<0?'var(--red)':'var(--text)'}">${fmtF(mOwner)}</b></div>
    </div>`;
  }
  // #137 Por cobrar de este coche: el mismo cálculo que el Inicio (_porCobrar: sin futuros ni Amovens/Getaround, restando lo recibido); al tocarlo, la lista
  const _pcV=_porCobrar(v.id),pendingBks=_pcV.rows,totalPending=_pcV.tot;
  const pendingRow=totalPending>0
    ?`<button type="button" class="as-btn d-card s hl fl-pd" role="button" tabindex="0" style="cursor:pointer" onclick="openPorCobrar('${escJs(v.id)}')">
        <div><span class="q ac">Por cobrar</span><div class="d-meta">${pendingBks.length} alquiler${pendingBks.length!==1?'es':''} con cobro pendiente</div></div>
        <b>${fmtF(totalPending)}</b>
      </button>`:''
  return buildChart(fins,chartYear,selKey,'setFM','prevChartYr','nextChartYr','')+pendingRow+commRow;
}
function prevChartYr(){chartYear--;renderDetail(document.getElementById('PC'));}
function nextChartYr(){chartYear++;renderDetail(document.getElementById('PC'));}

function _getBizEntriesWithMgmt(){
  // _getBizEntries + one virtual commission entry per managed vehicle per month
  // Uses _getVehicleAllFinancesDisplay (same source as Dashboard) for consistency
  const entries=_getBizEntries();
  V.filter(v=>!v.archived&&v.vtype==='managed').forEach(v=>{
    const comm=((v.commission==null||v.commission===''?30:Number(v.commission)))/100;
    const byMonth={};
    _getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry).forEach(e=>{
      const m=e.date.slice(0,7);
      (byMonth[m]=byMonth[m]||[]).push(e);
    });
    Object.entries(byMonth).forEach(([m,f])=>{
      const commAmt=_ownerSettle(v,f,m).mgr; // comisión − déficit asumido (cláusula 5.5)
      if(commAmt!==0){
        entries.push({
          id:'biz_mgmt_'+v.id+'_'+m,
          type:commAmt>0?'income':'expense',
          date:m+'-01',
          amount:Math.abs(commAmt),
          category:'Comisión '+v.name,_vid:v.id,
          _auto:true
        });
      }
    });
  });
  return entries;
}

function prevDashYr(){dashChartYear--;renderDash(document.getElementById("PC"));}
function nextDashYr(){dashChartYear++;renderDash(document.getElementById("PC"));}
function setDashFM(k){dashFinMonth=k;if(k)dashChartYear=parseInt(k.split("-")[0]);renderDash(document.getElementById("PC"));}

function buildBizChart(){
  // Uses same source as Negocio KPI pills: propios + BF + managed commissions
  return buildChart(_getBizEntriesWithMgmt(),bizChartYear,bizMonth||null,'setBizFM','prevBizYr','nextBizYr',' NEGOCIO','Beneficio'); // cabecera de Negocio con la cifra Doto
}
function buildGlobalChart(){
  // Dashboard BRUTO = BF + all vehicle finances including b.finance extras
  // Must match renderDash KPIs which use _getVehicleAllFinancesDisplay
  const allFins=[...BF];
  V.filter(v=>!v.archived).forEach(v=>{
    _getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry).forEach(e=>allFins.push({...e}));
  });
  const selKey=dashFinMonth||null;
  return buildChart(allFins,dashChartYear,selKey,'setDashFM','prevDashYr','nextDashYr',' BRUTO');
}
// → js/pdf_excel.js: informe del coche, utilidades comunes de los PDF, librerías jsPDF/xlsx, informe mensual y Excel del coche (PR 3 de la división; solo movido)

// → js/fotos.js: fotos de entrega y devolución (actas), galería del coche y matrículas tapadas (PR 4 de la división; solo movido)
// → js/pdf_excel.js: actas en PDF (PR 3 de la división; solo movido)

// → js/copia_auth.js: copia de seguridad v4, notificaciones, ajustes y tema (PR 5 de la división; solo movido)
// ═══════════════════════════════════════════════════════════ SHEET
function openSheet(html){
  window._depOpen=null;_shSeq++;_shG=false;_shDirty=false; // hoja nueva: sin aviso hasta que se arme (formularios) y se escriba
  const sh=document.getElementById('SH');
  const sc=document.getElementById('SC');
  sc.innerHTML=html;
  try{_docHintScan(sc);}catch(e){} // PR 19 (M11): aviso suave si el DNI/NIE o IBAN guardado no cuadra
  // Delegate _qex clicks
  sc._qexDel&&sc.removeEventListener('click',sc._qexDel);
  sc._qexDel=function(e){const row=e.target.closest('._qex');if(row)_toggleQExtra(row);};
  sc.addEventListener('click',sc._qexDel);
  document.getElementById('OV').classList.add('open');
  sh.classList.add('open');
  sh.style.transform='';
  // Swipe-down to dismiss
  const handle=sh.querySelector('.sh');
  if(handle&&!handle._swipeInit){
    handle._swipeInit=true;
    let sy=0,dragging=false;
    handle.addEventListener('touchstart',e=>{sy=e.touches[0].clientY;dragging=true;sh.classList.add('no-transition');},{passive:true});
    handle.addEventListener('touchmove',e=>{
      if(!dragging)return;
      const dy=Math.max(0,e.touches[0].clientY-sy);
      sh.style.transform=`translateY(${dy}px)`;
    },{passive:true});
    handle.addEventListener('touchend',async e=>{
      dragging=false;
      sh.classList.remove('no-transition');
      const dy=e.changedTouches[0].clientY-sy;
      if(!(dy>80&&await _shTryClose()))sh.style.transform=''; // al deslizar también pregunta si hay cambios sin guardar
    });
  }
}
function closeSheet(){window._depOpen=null;_shG=false;_shDirty=false;const sh=document.getElementById('SH');sh.style.transform='';document.getElementById('OV').classList.remove('open');sh.classList.remove('open');}
// ── Aviso antes de perder un formulario a medio rellenar: el velo, el atrás del móvil y deslizar preguntan «¿Descartar cambios?»
//    solo en las hojas de formulario de la lista y solo si Rafael ha escrito o elegido algo (input/change del usuario).
//    Los botones Guardar/Cancelar llaman a closeSheet() como siempre: cierran sin preguntar.
var _shSeq=0,_shG=false,_shDirty=false;
async function _shTryClose(){if(_shG&&_shDirty&&!await uiConfirm('¿Descartar cambios?\n\nLo que has escrito en este formulario no se ha guardado.'))return false;closeSheet();return true;}
['input','change'].forEach(t=>document.getElementById('SC').addEventListener(t,e=>{if(e.isTrusted)_shDirty=true;}));
['openNewRental','editBooking','_openQuoteForm','openReturnModal','openContractForm','openMgmtContractForm','openAddEntry','openAddBiz','openBookingFinance','openAddV','openEditV','openAddClient','openEditClient','openAddOwner','editOwner','openExtendBooking','openAddRecurring'].forEach(n=>{
  const f=window[n];if(typeof f!=='function')return;
  window[n]=function(){const s=_shSeq,r=f.apply(this,arguments);if(_shSeq!==s)_shG=true;return r;}; // arma el aviso solo si de verdad abrió su hoja
});
// ── Teclado del móvil (#108): Android (Chrome 108+, «resizes-visual») e iOS no encogen el viewport de diseño al abrir el teclado,
//    así que una hoja fixed con bottom:0 queda debajo. --kb = alto tapado abajo (viewport de diseño − visualViewport): todas las hojas
//    (.sheet: #SH y la de WhatsApp) se apoyan encima del teclado y el campo enfocado se centra dentro de su hoja. Listeners una sola vez.
(function(){
  const vv=window.visualViewport;if(!vv)return;
  const de=document.documentElement;let raf=0;
  function kb(){
    const k=vv.scale>1.01?0:Math.round(Math.max(window.innerHeight,de.clientHeight)-vv.height-vv.offsetTop);
    de.style.setProperty('--kb',(k>50?k:0)+'px');
  }
  function show(){
    raf=0;kb();
    const a=document.activeElement,sh=a&&a.closest?a.closest('.sheet.open'):null;
    if(!sh||!/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;
    const r=a.getBoundingClientRect(),s=sh.getBoundingClientRect();
    const t=Math.max(s.top,vv.offsetTop),bt=Math.min(s.bottom,vv.offsetTop+vv.height);
    if(r.height<=bt-t){if(r.top<t||r.bottom>bt)sh.scrollTop+=(r.top+r.bottom-t-bt)/2;}
    else if(r.top>t||r.bottom<bt)sh.scrollTop+=r.top-t;
  }
  const later=()=>{if(!raf)raf=requestAnimationFrame(show);};
  vv.addEventListener('resize',later);
  vv.addEventListener('scroll',kb);
  document.addEventListener('focusin',later);
})();

// → js/copia_auth.js: login, cierre de sesión y acciones de hojas (PR 5 de la división; solo movido)
// ═══════════════════════════════════════════════════════════ PRESUPUESTOS

let _quoteEditId=null;

function quoteNum(){
  const yr=new Date().getFullYear();
  const n=(QT.filter(q=>q.num&&q.num.startsWith('P-'+yr)).length+1).toString().padStart(3,'0');
  return 'P-'+yr+'-'+n;
}

// Presupuestos: estado como chip (punto + texto), tira de contadores con líneas de 1 px y filas finas (.d-row). Solo presentación.
const _QT_ST={pendiente:['chip-amber','Pendiente'],aceptado:['chip-blue','Aceptado'],rechazado:['chip-gray','Rechazado'],convertido:['chip-blue','Aceptado']}; // «Aceptado» se guarda como 'convertido' (Rafael, 26/11/2026); los 'aceptado' antiguos se ven igual
function _qtChip(s){const c=_QT_ST[s];return '<span class="chip '+(c?c[0]:'chip-gray')+'">'+esc(c?c[1]:(s||'—'))+'</span>';}
function _qtKpi(){
  const total=QT.length,pend=QT.filter(q=>q.status==='pendiente').length,rech=QT.filter(q=>q.status==='rechazado').length,acep=QT.filter(q=>q.status==='convertido'||q.status==='aceptado').length; // «Aceptado» = 'convertido' + los 'aceptado' antiguos (Rafael, 26/11/2026)
  return '<div class="d-kpi qt-k">'+[['Total',total,''],['Pendiente',pend,'chip-amber'],['Aceptado',acep,'chip-blue'],['Rechazado',rech,'chip-gray']].map(([l,n,c])=>'<div><b'+(c?' class="qt-kd '+c+'"':'')+'>'+n+'</b><span>'+l+'</span></div>').join('')+'</div>';
}
// Rechazo automático (Rafael, 26/11/2026): al abrir la app (y al restaurar una copia), todo presupuesto «Pendiente» cuyo inicio es ANTERIOR a hoy
// (fecha de Madrid) pasa a «Rechazado». Los que empiezan hoy, los que no tienen fecha de inicio válida y los aceptados o rechazados no se tocan.
// Sin campos nuevos: si Rafael lo vuelve a poner en «Pendiente» con el inicio pasado, se rechaza otra vez al abrir la app (para que siga pendiente, se cambian las fechas).
function _qtHoyMadrid(){
  try{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),g=k=>(p.find(x=>x.type===k)||{}).value,s=g('year')+'-'+g('month')+'-'+g('day');if(safeDate(s)===s)return s;}catch(e){}
  return todayStr();
}
function _qtVencido(q,hoy){const s=safeDate(q&&q.startDate);return !!s&&s<(hoy||_qtHoyMadrid());}
function _qtAutoReject(){
  const hoy=_qtHoyMadrid();let n=0;
  (QT||[]).forEach(q=>{if(q&&q.status==='pendiente'&&_qtVencido(q,hoy)){q.status='rechazado';n++;}});
  return n;
}
// Al arrancar (antes de quitar la pantalla de carga): si hay algo que rechazar se guarda por el camino de siempre (rev + transacción); si no, no se escribe nada.
// #195: en el mismo guardado, la migración de las fianzas ya retenidas (_fzRetMigrate; tras recargar la nube ya no encuentra nada que hacer).
// Si otro móvil guardó a la vez (normalmente el mismo rechazo), no sale el aviso de conflicto: se recarga la nube en silencio y se repite (máximo 2 intentos).
// Sin red, la carga ya falla antes y no se llega aquí. La espera del guardado se corta a los 6 s (el guardado sigue solo y la app se abre).
async function _qtAutoRejectBoot(){
  let r='ok';
  for(let i=0;i<2&&(_qtAutoReject()+_fzRetMigrate())&&!_holdCloudWrite;i++){
    const s=await Promise.race([_saveToCloud({auto:true}),new Promise(ok=>setTimeout(()=>ok('timeout'),6000))]);
    if(s!=='conflict')break;
    r=await _loadFromCloud();if(r!=='ok')break;
  }
  if(r==='ok'){_qtAutoReject();_fzRetMigrate();} // tras la última recarga, también en pantalla (se sube con el próximo guardado)
  return r;
}
// Fila de presupuesto: punto del coche · coche y matrícula / cliente / número y fechas · total y estado. onclick: el de siempre (lista o Contratos)
function _qtRow(q,click){
  const v=V.find(v=>v.id===q.vehicleId);
  const _d=s=>esc((fmtDMY(s)||'—').slice(0,5));
  return `<button type="button" class="as-btn d-row qt-r" onclick="${click}">
      <i class="dh-dot"${v&&v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
      <div class="al-b"><div class="t ell">${v?esc(v.name)+' <span class="mono2">'+esc(v.plate)+'</span>':'Vehículo no encontrado'}</div><div class="al-c">${esc(q.clientName||'Sin cliente asignado')}</div><div class="s ell">${_d(q.startDate)} → ${_d(q.endDate)} · ${esc(_rentDaysTxt(_rentDays(q.startDate,q.startTime,q.endDate,q.endTime),'c'))} · ${esc(q.num||'—')}</div></div>
      <div class="r"><b>${fmtF(q.totalAmount||0)}</b>${_qtChip(q.status)}</div>
    </button>`;
}

function renderQuotes(el){
  if(!QT.length){
    el.innerHTML=('<div class="anim"><div class="d-empty qt-e">'+ico('quote')+'<h3>Sin presupuestos</h3><p>Pulsa «Nuevo presupuesto» para crear el primero</p></div></div>');
    return;
  }
  let h='<div class="anim qt">';
  h+=_qtKpi();
  h+='<div class="d-sh al-sh"><h2>Recientes</h2><span class="q">'+String(QT.length).padStart(2,'0')+'</span></div><div class="d-list">';
  [...QT].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).forEach(q=>{
    h+=_qtRow(q,`_quoteEditId='${escJs(q.id)}';showQuoteDetail(document.getElementById('PC'))`);
  });
  h+='</div></div>';
  el.innerHTML=h;
}

function showQuoteDetail(el){
  const q=QT.find(q=>q.id===_quoteEditId);
  if(!q){renderQuotes(el);return;}
  const v=V.find(v=>v.id===q.vehicleId);
  const _tV=Number(q.totalAmount)||0,_tS=fmtF(_tV).split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';
  // Tarjeta del presupuesto (como la ficha del alquiler): rótulo y estado · coche · número y fecha · ficha técnica · desglose · total Doto tras línea discontinua
  let h=`<div class="anim qt-det">
  <button type="button" class="as-btn back" onclick="_quoteEditId=null;renderQuotes(document.getElementById('PC'))"><span style="font-size:18px">${ico('arrow-left')}</span>Volver</button>
  <div class="d-card xl qt-c">
    <div class="d-ch"><span class="q ac">Presupuesto</span>${_qtChip(q.status)}</div>
    <div><div class="d-ct al-ct">${esc(v?v.name+' · '+v.plate:'—')}</div><div class="d-meta al-mt6">${esc(q.num)} · ${esc(fmtDMY(ymd(new Date(q.createdAt))))}</div></div>
    <div class="spec qt-sp">
      <div>Inicio<b>${esc(fmtDMY(q.startDate)||'—')}<span class="dh-sub">${esc(q.startTime||'')}</span></b></div>
      <div>Fin<b>${esc(fmtDMY(q.endDate)||'—')}<span class="dh-sub">${esc(q.endTime||'')}</span></b></div>
      <div>Duración<b>${esc(_rentDaysTxt(_rentDays(q.startDate,q.startTime,q.endDate,q.endTime)))}</b></div>
      <div>Fianza<b>${q.fianza?fmtF(q.fianza):'—'}</b></div>
      ${q.clientName?'<div class="w2">Cliente<b>'+esc(q.clientName)+'</b></div>':''}
    </div>
    ${_qtOccBox(q,v)}
    ${_waBtns(_waPhQ(q),'q',q.id)}
    <div class="al-l">
      <div class="al-li"><span>Base alquiler (${esc(q.basePriceBreakdown||((q.dur||0)+'d × '+fmtF(q.dailyRate||0)))})</span><b>${fmtF(q.baseAmount||0)}</b></div>`;
  (q.extras||[]).forEach(ex=>{
    h+=`<div class="al-li"><span>${esc(ex.label)}</span><b>+${fmtF(ex.amount)}</b></div>`;
  });
  if(Number(q.discount)>0)h+=`<div class="al-li"><span>Descuento</span><b class="qt-neg">-${fmtF(Number(q.discount))}</b></div>`;
  h+=`</div>
    <div class="d-tot"><span class="q">Total</span><div class="d-n n2">${esc(_tE)}<small>${esc(_tD)}</small></div><p>IVA incluido${q.fianza?' · fianza reembolsable aparte':''}</p></div>
  </div>`;
  if(q.notes)h+=`<p class="d-note qt-nt">${esc(q.notes)}</p>`;
  // Un botón principal: Convertir en alquiler (o el PDF si ya está convertido); el resto, secundarios; Eliminar en texto rojo al final
  h+='<div class="d-acts qt-acts">';
  if(!_qtBooking(q)){ // «Convertir» mientras no exista el alquiler creado desde él, sea cual sea el estado («Aceptado» incluido) (Rafael, 26/11/2026)
    h+=`<button class="btn-pri" onclick="convertQuoteToBooking('${escJs(q.id)}')">${ico('car')} Convertir en alquiler</button>`;
    h+=`<div class="two"><button class="btn-sec" onclick="generateQuotePDF('${escJs(q.id)}')">${ico('doc')} PDF</button><button class="btn-sec" onclick="_pdfSend('qt','${escJs(q.id)}')">${ico('send')} Enviar</button></div>`;
    h+=`<div class="two"><button class="btn-sec" onclick="openEditQuote('${escJs(q.id)}')">${ico('edit')} Editar</button><button class="btn-sec" onclick="openQuoteStatusMenu('${escJs(q.id)}')">${ico('tag')} Estado</button></div>`;
  } else {
    h+=`<button class="btn-pri" onclick="generateQuotePDF('${escJs(q.id)}')">${ico('doc')} PDF</button>`;
    h+=`<button class="btn-sec" onclick="_pdfSend('qt','${escJs(q.id)}')">${ico('send')} Enviar</button>`;
    h+=`<div class="two"><button class="btn-sec" onclick="openEditQuote('${escJs(q.id)}')">${ico('edit')} Editar</button><button class="btn-sec" onclick="openQuoteStatusMenu('${escJs(q.id)}')">${ico('tag')} Estado</button></div>`;
    h+=`<p class="d-hint qt-cv">${ico('check-circle')} Ya convertido en alquiler</p>`;
  }
  h+=`<div class="al-dz"><button class="btn-txt err" onclick="deleteQuote('${escJs(q.id)}')">${ico('trash')} Eliminar presupuesto</button></div>`;
  h+='</div></div>';
  el.innerHTML=h;
}

function openNewQuote(){
  _quoteEditId=null;
  _openQuoteForm(null);
}

// ── Buscador de coches libres ──
let _fvType='';
function openFreeVehiclesSearch(){
  const t=todayStr();
  openSheet(`<div class="stitle">${ico('search')} Coches libres</div><div class="ssub">Sin alquiler, mantenimiento ni bloqueo en esas fechas</div>
    <div class="d-2">
      <div class="d-f"><label class="q" for="fvStart">Inicio</label><input type="date" id="fvStart" value="${esc(t)}" onchange="_fvSearch()"/></div>
      <div class="d-f"><label class="q" for="fvEnd">Fin</label><input type="date" id="fvEnd" value="${esc(t)}" onchange="_fvSearch()"/></div>
    </div>
    <div class="d-pills fv-p" id="fvPills"></div>
    <div id="fvRes"></div>`);
  _fvType='';
  _fvSearch();
}
function _fvSetType(t){_fvType=t;_fvSearch();}
function _fvSearch(){
  const s=document.getElementById('fvStart')?.value,e=document.getElementById('fvEnd')?.value;
  const pl=document.getElementById('fvPills'),res=document.getElementById('fvRes');
  if(!pl||!res)return;
  pl.innerHTML=[['','Todos'],['t','Turismo'],['f','Furgoneta']].map(([k,l])=>{const a=_fvType===k;return `<button type="button" onclick="_fvSetType('${k}')" aria-pressed="${a}">${l}</button>`;}).join('');
  if(!s||!e||e<s){res.innerHTML='<p class="d-hint fv-h">Elige un intervalo de fechas válido</p>';return;}
  const free=V.filter(v=>{
    if(v.archived)return false;
    const van=(v.vehicle_type||'turismo').startsWith('l');
    if(_fvType==='t'&&van)return false;
    if(_fvType==='f'&&!van)return false;
    if(_eachDate(s,e).some(k=>{const c=v.calendar&&v.calendar[k];return c==='maintenance'||c==='blocked';}))return false;
    return !(v.bookings||[]).some(b=>!b.returned&&!b.cancelled&&!b.cancellation&&b.startDate<=e&&b.endDate>=s);
  });
  if(!free.length){res.innerHTML='<div class="d-empty fv-e">'+ico('car')+'<h3>Ninguno libre</h3><p>No hay vehículos libres en esas fechas</p></div>';return;}
  // Coches libres en filas finas: punto del coche · nombre / matrícula y tipo · Presupuesto
  res.innerHTML='<div class="d-sh fv-sh"><span class="q">Libres</span><span class="q">'+String(free.length).padStart(2,'0')+'</span></div><div class="d-list">'+free.map(v=>`<div class="fv-r">
    <i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i>
    <div class="al-b"><div class="t ell">${esc(v.name)}</div><div class="s">${esc(v.plate||'')} · ${(v.vehicle_type||'turismo').startsWith('l')?'Furgoneta':'Turismo'}</div></div>
    <button class="btn-sec fv-q" onclick="_fvQuote('${escJs(v.id)}')">Presupuesto</button>${_fvTarH(v,s,e)}</div>`).join('')+'</div>';
}
function _fvQuote(vid){
  const s=document.getElementById('fvStart').value,e=document.getElementById('fvEnd').value;
  openNewQuote();
  document.getElementById('qVehicle').value=vid;
  document.getElementById('qStart').value=s;
  document.getElementById('qEnd').value=e;
  _loadQuoteExtrasUpdate();_calcQuoteTotal();
}

function openEditQuote(id){
  const q=QT.find(q=>q.id===id);if(!q)return;
  _quoteEditId=id;
  _openQuoteForm(q);
}

function _openQuoteForm(q){
  window._qAdV=(!q||q.adV===2)?2:1;
  window._qKeep=q?{k:[safeDate(q.startDate),safeTime(q.startTime||'09:00')||'09:00',safeDate(q.endDate),safeTime(q.endTime||'09:00')||'09:00'].join('|'),a:Object.fromEntries((Array.isArray(q.extras)?q.extras:[]).filter(x=>x&&x.id).map(x=>[x.id,Number(x.amount)||0])),b:q.basePriceBreakdown!==Q_MANO?{amt:Number(q.baseAmount)||0,bd:q.basePriceBreakdown||'',v:q.vehicleId,r:Number(q.customRate)||0}:null}:null; // bloque 3 · #tarifa: b = base guardada (no se recalcula sin cambiar coche, fechas, horas ni precio/día)
  const today=todayStr();
  const vOpts=V.filter(v=>v.active!==false).map(v=>`<option value="${esc(v.id)}" ${q&&q.vehicleId===v.id?'selected':''}>${esc(v.name)} · ${esc(v.plate)}</option>`).join('');

  // Extras individuales — km y packs tienen su propia sección más abajo. PR 19: la lista es la común EXTRAS_CAT (fuente única).
  const _exCatQ=EXTRAS_CAT.slice();
  if(((q&&q.extras)||[]).some(e=>e&&e.id==='exEntregaAeropuerto'))_exCatQ.splice(_exCatQ.findIndex(r=>r[0]==='exEntregaDomicilio')+1,0,EX_AEROPUERTO_ANT);
  const EXTRAS_CAT_Q=_exCatQ;
  const savedExtras=(q&&q.extras)||[];
  const isChecked=id=>savedExtras.some(e=>e.id===id);
  // Fila de extra (lista técnica, como el asistente de alquiler): icono · nombre y precio · marca redonda. Mismos data-* que leen _toggleQExtra y _calcQuoteTotal
  const _qR=(id,icon,label,price,type,chk,sub,kmInp)=>`<div class="_qex al-ex qt-ex" data-qexid="${id}" data-label="${label}" data-price="${price}" data-type="${type}" data-active="${chk?'1':'0'}"><span class="i">${ico(icon)}</span><span class="t">${label}<small>${sub}</small></span>${kmInp||'<span class="p"></span>'}<div id="qchk_${id}" class="al-ck"${chk?' style="background:var(--amber);border-color:var(--amber);color:var(--on-amber)"':''}>${chk?ico('check'):'&nbsp;'}</div></div>`;
  const extrasHtml=EXTRAS_CAT_Q.filter(r=>_exVisible(q&&q.extras,r[0])).map(([id,icon,label,price,type,note])=>{
    const chk=isChecked(id);
    const _pdisp={'day':price+'€/día','km':price+'€/km','scale_dur':'desde '+price+'€/día','scale_fixed':'desde '+price+'€','fixedPlus':price+'€','fixed':price+'€','fixed_cond':price+'€','free':'Gratis'};
    let priceDisp=_pdisp[type]||price+'€';
    if(id==='exEntregaDomicilio'){const _se=savedExtras.find(e=>e&&e.id===id);return _qR(id,icon,esc((_se&&_se.label)||label),price,type,chk,note,'<input id="qamt_'+id+'" class="al-kmn" type="text" inputmode="decimal" autocomplete="off" placeholder="50 €" aria-label="Importe de la entrega en euros" value="'+(_se?_entregaVal(_se.amount):'')+'" onclick="event.stopPropagation()" oninput="_qEntregaInp(this)"/>');}
    if(id==='exConductorAdicional'){if(window._qAdV===2){priceDisp='29,98€/día';note='baja a 14,99€/día desde 15 días';}else note='por alquiler';}
    return _qR(id,icon,label,price,type,chk,priceDisp+' · '+note,type==='km'?`<input id="qkm_${id}" class="al-kmn" type="text" inputmode="numeric" onclick="event.stopPropagation()" oninput="_calcQuoteTotal()"/>`:'');
  }).join('');
  const _ph='Tarifa'; // #tarifa: _calcQuoteTotal pone el €/día del tramo

  openSheet(`<div class="stitle">${q?'Editar presupuesto':'Nuevo presupuesto'}</div><div class="ssub" id="qwSub">Paso 1: vehículo, fechas y cliente</div>
    <div class="wiz-bar">${['Vehículo','Extras','Total'].map((l,i)=>'<div class="wiz-stp'+(i===0?' active':'')+'" id="qwS'+(i+1)+'"><div class="wiz-dot">'+String(i+1).padStart(2,'0')+'</div><div class="wiz-lbl">'+l+'</div></div>').join('')}</div>
    <div data-qw="1">
    <div class="d-f"><label class="q" for="qVehicle">Vehículo</label>
      <select id="qVehicle" onchange="_loadQuoteExtrasUpdate()"><option value="">— Seleccionar —</option>${vOpts}</select>
      <div id="qVehWarn" class="qt-vw" role="status" hidden></div></div>
    <div class="d-f"><span class="q">Inicio</span>
      <div class="d-2"><input type="date" id="qStart" value="${esc(safeDate(q?q.startDate:today))}" onchange="_calcQuoteTotal()"/><input type="time" id="qStartT" value="${esc(safeTime(q?q.startTime||'09:00':'09:00')||'09:00')}" oninput="_calcQuoteTotal()"/></div></div>
    <div class="d-f"><span class="q">Fin</span>
      <div class="d-2"><input type="date" id="qEnd" value="${esc(safeDate(q?q.endDate:''))}" onchange="_calcQuoteTotal()"/><input type="time" id="qEndT" value="${esc(safeTime(q?q.endTime||'09:00':'09:00')||'09:00')}" oninput="_calcQuoteTotal()"/></div></div>${_durPills('qStart','qStartT','qEnd','qEndT')}
    <div class="d-f"><div class="d-2 ex-2">
      <div class="d-f"><label class="q" for="qCustomRate">Precio/día</label>
        <div class="d-pre"><span>€</span><input type="number" id="qCustomRate" step="0.01" inputmode="decimal" placeholder="${_ph}"
          value="${esc(q&&q.customRate?q.customRate:'')}" oninput="_calcQuoteTotal()"/></div></div>
      <div class="d-f"><label class="q" for="qBaseMan">Total alquiler</label>
        <div class="d-pre"><span>€</span><input type="number" id="qBaseMan" step="0.01" inputmode="decimal" placeholder="Tarifa"
          value="${esc(q&&q.basePriceBreakdown===Q_MANO?String(Number(q.baseAmount)||0):'')}" oninput="_calcQuoteTotal()"/></div></div>
      </div><p class="d-hint" id="qTarHint" aria-live="polite">Vacíos: tarifa por tramos de la web</p></div>
    <div class="al-h"><h3>Cliente</h3><span class="mono2">Opcional</span></div>
    <div class="fg">${_clPickerHtml('qClient',q?q.clientName||'':'',q&&q.clientId||'')}</div>
    <div class="al-nav"><button class="btn-sec tap44" onclick="closeSheet()">Cancelar</button><button class="btn-pri tap44" onclick="_qwGo(2)">Siguiente ›</button></div>
    </div>
    <div data-qw="2" style="display:none">
    <div class="al-h al-h0"><h3>Suplementos</h3></div>
    <div id="qExtrasSection" class="al-exl">${extrasHtml}</div>
    <div class="al-h"><h3>Kilómetros</h3><span class="mono2">Paquetes de km extra</span></div>
    ${_kmPackHtml()}
    <div class="al-h"><h3>Packs temáticos</h3></div>
    <div id="qPacksSection" class="al-exl">${[
      ['exPackBebe','child-seat','Pack Bebé','34.99','fixedPlus','silla 0+/1, espejo retrovisor, parasol'],
      ['exPackVerano','sun','Pack Verano','44.99','fixedPlus','sillas playa, mesa, nevera, toallas, sombrilla'],
      ['exPackInvierno','snow','Pack Invierno','24.99','fixedPlus','cadenas homologadas, rasqueta, alfombrillas'],
      ['exPackOcio','racket','Pack Ocio','4.99','day','2 raquetas pádel/tenis + pelotas · por día'],
      ['exPackCamping','tent','Pack Camping','49.99','fixedPlus','tienda 2p, 2 sacos, esterillas, linterna frontal'],
      ['exPackMascota','paw','Pack Mascota','19.99','fixedPlus','funda asiento trasero + arnés homologado'],
      ['exPackConfort','sparkle','Pack Confort','174.99','fixedPlus','conductor adicional, km ilimitados, depósito bonificado · mín. 5d'],
    ].filter(r=>_exVisible(q&&q.extras,r[0])).map(([id,icon,label,price,type,note])=>{
      const chk=savedExtras.some(e=>e.id===id);
      const priceDisp=type==='day'?price+'€/día':price+'€';
      return _qR(id,icon,label,price,type,chk,priceDisp+' · '+note);
    }).join('')}</div>
    <div class="al-nav"><button class="btn-sec tap44" onclick="_qwGo(1)">‹ Atrás</button><button class="btn-pri tap44" onclick="_qwGo(3)">Siguiente ›</button></div>
    </div>
    <div data-qw="3" style="display:none">
    <div id="qwSummary" class="al-sum"></div>
    <div class="d-2 al-mt">
      <div class="d-f"><label class="q" for="qDiscount">Descuento</label>
        <div class="d-pre"><span>€</span><input type="number" id="qDiscount" step="0.01" inputmode="decimal" placeholder="0"
          value="${esc(q&&q.discount?q.discount:'')}" oninput="_calcQuoteTotal()"/></div></div>
      <div class="d-f"><label class="q" for="qFianza">Fianza</label>
        <div class="d-pre"><span>€</span><input type="number" id="qFianza" step="0.01" inputmode="decimal" placeholder="200"
          value="${esc(q?String(Number(q.fianza)||0):_fianzaDefault())}"/></div></div>
    </div>
    <span class="d-hint qt-h">La fianza es reembolsable y no suma al total</span>
    <div class="d-f"><label class="q" for="qNotes">Observaciones</label>
      <input id="qNotes" value="${esc(q?q.notes||'':'')}" placeholder="Condiciones especiales, descuentos..." autocomplete="off"/>
      <span class="d-hint">Aparecerán en el PDF</span></div>
    <div id="qTotalBox" class="al-l qt-tb">
      <div class="al-li"><span>Días</span><b id="qDurOut">—</b></div>
      <div class="al-li"><span>Km incluidos</span><b id="qKmOut">—</b></div>
      <div class="al-li"><span>Base</span><b id="qBaseOut" class="qt-bo">—</b></div>
      <div id="qExtrasOut"></div>
      <div id="qDiscountOut" class="al-li" style="display:none"><span>Descuento</span><b id="qDiscountVal" class="qt-neg">—</b></div>
    </div>
    <div class="d-tot al-tot"><span class="q">Total</span><div class="d-n n2" id="qTotalOut">—</div><p>IVA incluido</p></div>
    <div class="al-nav"><button class="btn-sec tap44" onclick="_qwGo(2)">‹ Atrás</button><button class="btn-pri tap44" onclick="_saveQuote()">${q?(ico('save')+' Guardar cambios'):(ico('check-circle')+' Crear presupuesto')}</button></div>
    </div>`);

  setTimeout(()=>{
    if(q&&q.vehicleId){
      const kmEx=q.extras&&q.extras.find(e=>e.id==='exKmPrepago');
      if(kmEx){const inp=document.getElementById('qkm_exKmPrepago');if(inp)inp.value=kmEx.km||'';}
    }
    _calcQuoteTotal();
  },100);
  _kmUIInit(q,true);_kmPackRender(); // PR 21
}

function _loadQuoteExtrasUpdate(){_calcQuoteTotal();}

function _qwValidate1(){
  const g=id=>document.getElementById(id)?.value;
  ['qVehicle','qStart','qEnd'].forEach(id=>_rwMark(id,false));
  const miss=['qVehicle','qStart','qEnd'].filter(id=>!g(id));
  if(miss.length){miss.forEach(id=>_rwMark(id,true));uiAlert('Selecciona vehículo y fechas.');return false;}
  const st=g('qStartT')||'09:00',et=g('qEndT')||'09:00';
  if(new Date(g('qEnd')+'T'+et)<=new Date(g('qStart')+'T'+st)){['qEnd','qEndT'].forEach(id=>_rwMark(id,true));uiAlert('La fecha/hora de fin debe ser posterior al inicio');return false;}
  return true;
}
function _qwGo(n){
  const cur=[1,2,3].find(i=>document.querySelector('#SC [data-qw="'+i+'"]')?.style.display!=='none')||1;
  if(n>cur&&!_qwValidate1())return;
  document.querySelectorAll('#SC [data-qw]').forEach(d=>{d.style.display=d.getAttribute('data-qw')===String(n)?'':'none';});
  [1,2,3].forEach(i=>{const e=document.getElementById('qwS'+i);if(e){e.classList.toggle('active',i===n);e.classList.toggle('done',i<n);}});
  const sub=document.getElementById('qwSub');
  if(sub)sub.textContent=['','Paso 1: vehículo, fechas y cliente','Paso 2: extras','Paso 3: descuento, fianza y total'][n];
  if(n===3){
    _calcQuoteTotal();
    const g=id=>document.getElementById(id)?.value||'';
    const veh=V.find(x=>x.id===g('qVehicle'));
    const cl=g('qClient').trim();
    const _kv=(k,val)=>'<div class="d-kv"><span>'+k+'</span><b>'+val+'</b></div>';
    document.getElementById('qwSummary').innerHTML=_kv('Vehículo',esc(veh?veh.name+' · '+veh.plate:'—'))+_kv('Inicio',esc(fmtDMY(g('qStart')))+' '+esc(g('qStartT')))+_kv('Fin',esc(fmtDMY(g('qEnd')))+' '+esc(g('qEndT')))+(cl?_kv('Cliente',esc(cl)):'');
  }
  const sc=document.getElementById('SC');if(sc)sc.scrollTop=0;
}

function _kmDia(d, cfg){
  // km incluidos el día d-ésimo del alquiler (d empieza en 1)
  // Cada 30 días = cfg.total30 (Rafael, 14/12/2026): la curva vuelve a empezar el día 31, 61, 91…; el día 30 de cada bloque ajusta el redondeo (63 → 62 km: 3.001 → 3.000)
  if(d<1)d=1;
  const j=(d-1)%30+1,k=x=>Math.max(15, Math.round(cfg.base - cfg.b * Math.log(x)));
  if(j<30||!cfg.total30)return k(j);
  let s=0;for(let x=1;x<30;x++)s+=k(x);
  return cfg.total30-s;
}
// #150 Minutos de reloj (hora de pared) entre dos fechas+horas locales: el cambio de hora no suma ni resta (10:00 → 10:00 del día siguiente = 1440 siempre)
function _wallMins(sd,st,ed,et){const w=s=>{const d=new Date(s);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds());};return Math.round((w(ed+'T'+et)-w(sd+'T'+st))/60000);}
/**
 * calcRentalPrice(sd, st, ed, et, pricePerDay)
 * Precio de alquiler con facturación por bloques de 24h.
 *   - Días completos (cada 24h) × pricePerDay
 *   - Horas extra sobrantes:
 *       < 6h  → proporcional:  pricePerDay / 6 * extraHours
 *       ≥ 6h  → día completo adicional
 * Si no hay horas (st/et vacíos) usa daysBetween como enteros.
 * Devuelve { total, fullDays, extraHours, chargeDays, breakdown }
 */
function calcRentalPrice(sd, st, ed, et, pricePerDay){
  const pd=Number(pricePerDay)||0;
  let fullDays, extraHours, chargeDays, total, breakdown;
  if(sd&&st&&ed&&et){
    const totalMins=_wallMins(sd,st,ed,et); // #150
    if(totalMins<=0){return{total:0,fullDays:0,extraHours:0,chargeDays:0,breakdown:''};}
    fullDays=Math.floor(totalMins/1440);
    extraHours=(totalMins%1440)/60;
    if(extraHours>=6){chargeDays=fullDays+1;total=Math.round(chargeDays*pd*100)/100;breakdown=chargeDays+'d × '+pd+'€';}
    else if(extraHours>0){const partAmt=Math.round(pd/6*extraHours*100)/100;total=Math.round(fullDays*pd*100)/100+partAmt;chargeDays=fullDays;breakdown=fullDays+'d × '+pd+'€ + '+extraHours.toFixed(1)+'h ('+pd+'€÷6×'+extraHours.toFixed(1)+'h)';}
    else{chargeDays=fullDays;total=Math.round(chargeDays*pd*100)/100;breakdown=chargeDays+'d × '+pd+'€';}
  } else {
    fullDays=daysBetween(sd,ed);extraHours=0;chargeDays=fullDays;
    total=Math.round(fullDays*pd*100)/100;breakdown=fullDays+'d × '+pd+'€';
  }
  return{total,fullDays,extraHours,chargeDays,breakdown};
}

// Duración de un alquiler o presupuesto (fallo 08/12/2026) con el criterio de calcRentalPrice: cada 24 h de reloj desde la recogida = 1 día;
// si sobran 6 h o más, 1 día más; si sobran menos, esas horas van aparte (se cobran a precio/día ÷ 6). Sin horas válidas o fin no posterior: daysBetween.
function _rentDays(sd,st,ed,et){st=safeTime(st);et=safeTime(et);const r=calcRentalPrice(sd,st&&et?st:'',ed,st&&et?et:'',0),h=r.extraHours<6?r.extraHours:0;return r.chargeDays>0||h>0?{dias:r.chargeDays,horas:h}:{dias:daysBetween(sd,ed),horas:0};}
// Texto: «4 días», «1 día», «3 días + 4 h», «5 h» (horas con un decimal hacia abajo: 4 h 30 min → «4,5 h»). m='c' listas: «4d», «3d+4h»; m='n' casilla DÍAS: «4», «3 + 4 h»
function _rentDaysTxt(r,m){if(!r||!Number.isFinite(r.dias))return '';const d=r.dias,h=r.horas>0?String(Math.floor(r.horas*10)/10).replace('.',','):'',hs=h?h+' h':'';
  if(m==='c')return (d||!h?d+'d':'')+(h?(d?'+':'')+h+'h':'');
  if(m==='n')return d||!h?d+(hs?' + '+hs:''):hs;
  return d||!h?d+' día'+(d!==1?'s':'')+(hs?' + '+hs:''):hs;}
// Días en número (Excel, medias): días cobrados + horas sueltas / 24, con 2 decimales («3 días + 4 h» → 3,17)
function _rentDaysNum(r){return r&&Number.isFinite(r.dias)?Math.round((r.dias+r.horas/24)*100)/100:0;}
// Días de los extras «por día» (bloque 3): días cobrados + horas sueltas / 6, como el precio (3 d 4 h → 3,67; 3 d 13,5 h → 4)
function _rentDaysU(r){return r&&Number.isFinite(r.dias)?r.dias+r.horas/6:1;}
// Precio con la TARIFA por tramos (#tarifa, 18/12/2026). Días con _rentDays (#199): D días cobrados (bloques de 24 h; 6 h o más sobrantes = un día más)
// y h horas sueltas (menos de 6 h). Cada 30 días, el precio de mes; los días que sobran (r = D mod 30), todos al €/día del tramo de r días; las horas
// sueltas a (€/día de ese tramo) ÷ 6, y si no sobra ningún día, a las del primer tramo. Las horas sueltas no cambian el tramo (6 días + 5 h = tramo diario).
// Redondeo a céntimos solo en el total. Devuelve {total, dias, horas, meses, resto, pd (€/día del tramo), nombre, corto, breakdown}
function _tarifa(sd,st,ed,et,isFurg,veh){
  const own=_vehTar(veh),T=own||(isFurg?TARIFA.furgoneta:TARIFA.turismo),r=_rentDays(sd,st,ed,et),D=Math.max(0,Math.floor(Number(r.dias)||0)),h=r.horas>0?r.horas:0;
  const m=Math.floor(D/30),rest=D%30,tr=T.tramos.filter(t=>t.d<=Math.max(1,rest)).pop(),n2=x=>String(Math.round(x*100)/100).replace('.',',');
  const total=Math.round((m*T.mes+rest*tr.pd+h*tr.pd/6)*100)/100;
  const nombre=m?'Tarifa mensual · '+T.mes+' €/mes'+(rest?' + '+rest+(rest===1?' día':' días')+' a '+n2(tr.pd)+' €/día':''):'Tarifa '+tr.n+' · '+n2(tr.pd)+' €/día'+(tr.s?' ('+tr.s+' €/semana)':'');
  const breakdown=[m?m+(m===1?' mes':' meses')+' × '+T.mes+'€':'',rest?rest+'d × '+n2(tr.pd)+'€':'',h?h.toFixed(1)+'h ('+n2(tr.pd)+'€÷6×'+h.toFixed(1)+'h)':''].filter(Boolean).join(' + ');
  const base={total,dias:D,horas:h,meses:m,resto:rest,pd:tr.pd,nombre,corto:m?'Tarifa mensual':'Tarifa '+tr.n,breakdown};
  // PR 16: sin tarifa propia y sin temporadas en esos días, exactamente lo de siempre. Si no, día a día (ver _tarifaTemp)
  return _tarifaTemp(base,sd,D,h,m,T,tr,own);
}
// PR 16: prorrateo día a día. El día cobrado i (desde 0) es el día de calendario inicio + i; las horas sueltas van al día inicio + D.
// Los primeros m × 30 días cobrados van al precio de mes ÷ 30; los demás, al €/día del tramo; cada uno × (1 + ajuste de su temporada ÷ 100), nunca bajo 0.
// Redondeo a céntimos solo en el total, como siempre.
function _tarifaTemp(base,sd,D,h,m,T,tr,own){
  const s0=safeDate(sd),G=[];let sum=0,any=false;
  const add=(date,amt,dias,horas)=>{const s=s0?_rsOn(date):null,f=s?Math.max(0,1+s.pct/100):1;sum+=amt*f;if(s)any=true;
    const k=s?'s:'+s.id:'n';let g=G.find(x=>x.k===k);if(!g){g={k,s,d:0,h:0};G.push(g);}g.d+=dias;g.h+=horas;};
  if(_rsList().length&&s0){
    for(let i=0;i<D;i++)add(addDays(s0,i),i<m*30?T.mes/30:tr.pd,1,0);
    if(h>0)add(addDays(s0,D),h*tr.pd/6,0,h);
  }
  const quien=own?'Tarifa propia':'Tarifa general';
  if(!any){if(own){base.nombre=quien+' · '+base.nombre;base.corto=quien;}return base;}
  const n2=x=>String(Math.round(x*100)/100).replace('.',','),pc=p=>(p>0?'+':'')+n2(p)+' %';
  const txt=g=>(g.d?g.d+(g.d===1?' día':' días'):'')+(g.d&&g.h?' y ':'')+(g.h?n2(Math.floor(g.h*10)/10)+' h':'')+' '+(g.s?g.s.name.trim()+' ('+pc(g.s.pct)+')':'normales').replace(/ normales$/,'');
  const parts=G.map(g=>{const t=txt(g);return g.s?t:t.replace(/ normales$/,'')+' normales';});
  const total=Math.round(sum*100)/100,u=D+h/6;
  const linea=quien+' · '+(G.length===1&&G[0].s?G[0].s.name.trim()+' ('+pc(G[0].s.pct)+')':parts.join(' + '));
  return Object.assign({},base,{total,pd:u>0?total/u:base.pd,nombre:linea,corto:linea,breakdown:base.breakdown+' · '+linea,temporadas:true});
}
// Alquiler ya guardado (editar, contrato): mientras no cambien sus fechas y horas, cada extra que depende de los días conserva su importe y su texto guardados,
// así abrir y guardar sin tocar nada no cambia el precio. Entrega y km sueltos no (llevan importe o km escritos a mano). null = alquiler nuevo
function _exKeepSet(b){window._adFormV=(!b||b.adV===2)?2:1;window._exKeep=b?{k:[safeDate(b.startDate),safeTime(b.startTime),safeDate(b.endDate),safeTime(b.endTime)].join('|'),a:Object.fromEntries((Array.isArray(b.extras)?b.extras:[]).filter(x=>x&&x.id&&x.id!=='exEntregaDomicilio'&&x.id!=='exKmPrepago').map(x=>[x.id,{label:x.label,amt:Number(x.amount)||0}]))}:null;}
// Acta de una devolución ya registrada (bloque 2): el exceso de km es el que se cobró (movimiento «Exceso de km» de la devolución), sin recalcular; sin ese movimiento no se cobró exceso
function _actaKmCobrado(b){if(!b||!b.returned)return null;const f=(b.finance||[]).find(x=>x&&x._returnCharge&&x.type==='income'&&x.concept==='Exceso de km');if(!f)return {km:0,amt:0};const m=/(\d[\d.]*)\s*km/.exec(String(f.notes||''));return {km:m?Number(m[1].replace(/\./g,''))||0:0,amt:Number(f.amount)||0};}
function calcKmInc(dur, isFurg){
  // km incluidos totales para un alquiler de 'dur' días (logarítmica decreciente)
  const cfg=isFurg?KM_RATE_CFG.furgoneta:KM_RATE_CFG.turismo;
  if(dur<1)dur=1;
  let total=0;
  for(let d=1;d<=dur;d++)total+=_kmDia(d,cfg);
  return total;
}
/**
 * calcKmIncExacto(sd, st, ed, et, isFurg)
 * Km incluidos con la misma regla de horas que el precio:
 *   - Bloques de 24h completos → km de cada día
 *   - Horas extra < 6h → proporcional al km del siguiente día
 *   - Horas extra ≥ 6h → km completo del siguiente día
 */
function calcKmIncExacto(sd, st, ed, et, isFurg){
  if(!sd||!st||!ed||!et) return calcKmInc(Math.max(1,daysBetween(sd,ed)), isFurg);
  const cfg=isFurg?KM_RATE_CFG.furgoneta:KM_RATE_CFG.turismo;
  const totalMins=_wallMins(sd,st,ed,et); // #150
  if(totalMins<=0)return 0;
  const fullDays=Math.floor(totalMins/1440);
  const extraHours=(totalMins%1440)/60;
  let total=0;
  for(let d=1;d<=fullDays;d++)total+=_kmDia(d,cfg);
  if(extraHours>=6){total+=_kmDia(fullDays+1,cfg);}
  else if(extraHours>0){total+=Math.round(_kmDia(fullDays+1,cfg)/6*extraHours);}
  return total;
}

function _toggleQExtra(row){
  const id=row.dataset.qexid;
  const chk=document.getElementById('qchk_'+id);
  const active=row.dataset.active==='1';
  if(active){
    row.dataset.active='0';
    row.style.background='';row.style.border='1px solid var(--border)';
    if(chk){chk.innerHTML='&nbsp;';chk.style.background='var(--bg3)';chk.style.borderColor='var(--border2)';chk.style.color='inherit';}
  } else {
    row.dataset.active='1';
    row.style.background='var(--acc-s)';row.style.border='1px solid var(--amber)';
    if(chk){chk.innerHTML=ico('check');chk.style.background='var(--amber)';chk.style.borderColor='var(--amber)';chk.style.color='var(--on-amber)';}
  }
  _calcQuoteTotal();
}

function _calcQuoteTotal(){
  _qtVehWarnUpd(); // aviso «coche ocupado» del paso 1 (no bloquea)
  if(window._kmUI&&window._kmUI.quote&&document.getElementById('kmPackBox')){const bx=document.getElementById('kmPackBox'),dd=String(_kmUIDays());if(bx.dataset.d!==dd){bx.dataset.d=dd;_kmPackDaysUpd();}} // PR 21
  try{
  const start=document.getElementById('qStart')?.value;
  const end=document.getElementById('qEnd')?.value;
  if(!start||!end||end<start)return;

  const startT=document.getElementById('qStartT')?.value||'';
  const endT=document.getElementById('qEndT')?.value||'';
  // Duration in full days
  const dur=Math.max(1,Math.round((new Date(end)-new Date(start))/864e5));

  const vId=document.getElementById('qVehicle')?.value;
  const v=(V||[]).find(v=>v.id===vId);
  const isFurg=v&&(v.vehicle_type||'turismo').startsWith('l');

  // Precio del alquiler (#tarifa, 18/12/2026): total escrito a mano > precio/día escrito (días × precio + horas ÷ 6, calcRentalPrice) > TARIFA por tramos.
  // Presupuesto guardado sin cambiar coche, fechas, horas ni precio/día: conserva su base (los antiguos no se recalculan con la tarifa)
  const customRate=parseFloat(document.getElementById('qCustomRate')?.value)||0;
  const baseMan=parseFloat(document.getElementById('qBaseMan')?.value);
  const tf=_tarifa(start,startT,end,endT,isFurg,v),n2=x=>String(Math.round(x*100)/100).replace('.',',');
  const dailyRate=customRate||Math.round(tf.pd*100)/100;
  const _qkB=window._qKeep&&window._qKeep.b&&window._qKeep.k===[start,startT,end,endT].join('|')&&window._qKeep.b.v===vId&&window._qKeep.b.r===customRate?window._qKeep.b:null;
  let baseAmt=0, basePriceBreakdown='';
  if(baseMan>=0){baseAmt=Math.round(baseMan*100)/100;basePriceBreakdown=Q_MANO;}
  else if(_qkB){baseAmt=_qkB.amt;basePriceBreakdown=_qkB.bd;}
  else if(customRate){
    const r=startT&&endT?calcRentalPrice(start,startT,end,endT,customRate):null;
    if(r&&r.total>0){baseAmt=r.total;basePriceBreakdown=r.breakdown||'';}
    else{baseAmt=Math.round(dur*customRate*100)/100;basePriceBreakdown=dur+'d × '+customRate+'€';}
  } else {baseAmt=tf.total;basePriceBreakdown=tf.corto+': '+tf.breakdown;}
  if(!baseAmt||isNaN(baseAmt))baseAmt=0;
  {const pe=document.getElementById('qCustomRate'),be=document.getElementById('qBaseMan'),th=document.getElementById('qTarHint'),dT=_rentDaysTxt(_rentDays(start,startT,end,endT));
    if(pe)pe.placeholder=n2(tf.pd);if(be)be.placeholder=n2(baseMan>=0?tf.total:baseAmt);
    if(th)th.textContent=baseMan>=0?'Total a mano: '+fmtF(baseAmt)+' · con la tarifa serían '+fmtF(tf.total):_qkB?'Precio guardado: '+fmtF(baseAmt)+' · con la tarifa serían '+fmtF(tf.total):customRate?'Precio/día a mano · '+n2(customRate)+' €/día · '+dT+' = '+fmtF(baseAmt):tf.nombre+' · '+dT+' = '+fmtF(tf.total);}

  // Extras — same pricing logic as contract form
  const _qscale=(base,d)=>Math.round(base*Math.min(2,1+Math.max(0,(d-1)/14))*100)/100;
  const _qfixedPlus=(base,d)=>d<=30?base:Math.round((base+base/30*(d-30))*100)/100;
  const _qu=_rentDaysU(_rentDays(start,startT,end,endT)); // días de los extras (regla de días); dur sigue para la base sin horas y q.dur
  const _qk=window._qKeep&&window._qKeep.k===[start,startT,end,endT].join('|')?window._qKeep.a:null; // presupuesto guardado sin cambiar fechas/horas
  let extrasAmt=0;
  const extrasSelected=[];
  document.querySelectorAll('#qExtrasSection ._qex, #qTotalBox ~ * ._qex, ._qex').forEach(function(row){
    if(row.dataset.active!=='1')return;
    const id=row.dataset.qexid;
    const label=row.dataset.label;
    const price=parseFloat(row.dataset.price)||0;
    const type=row.dataset.type;
    let amt=0,km=0;
    if(type==='day')amt=Math.round(price*_qu*100)/100;
    else if(type==='scale_dur')amt=(id==='exConductorAdicional'&&window._qAdV===2)?_adAmt(_qu):Math.round(_qscale(price,_qu)*_qu*100)/100;
    else if(type==='scale_fixed')amt=Math.round(_qscale(price,_qu)*100)/100;
    else if(type==='fixedPlus')amt=_qfixedPlus(price,_qu);
    else if(type==='km'){km=_parseKm(document.getElementById('qkm_'+id)?.value)||0;amt=Math.round(km*price*100)/100;}
    else if(type==='fixed'||type==='fixed_cond'){const _ai=document.getElementById('qamt_'+id);amt=_ai?_entregaAmt(_ai.value):price;}
    else if(type==='fixed_km'){const parts=row.dataset.price.split('|');const tp=parts[0],fp=parts[1];amt=isFurg?parseFloat(fp||tp)||0:parseFloat(tp)||0;}
    else if(type==='km_cond'){const parts=row.dataset.price.split('|');const rate=isFurg?parseFloat(parts[1]||parts[0])||0:parseFloat(parts[0])||0;km=_parseKm(document.getElementById('qkm_'+id)?.value)||0;amt=Math.round(km*rate*100)/100;}
    else if(type==='free')return;
    else amt=price;
    if(isNaN(amt))amt=0;
    if(_qk&&_qk[id]!=null&&(type==='day'||type==='scale_dur'||type==='scale_fixed'||type==='fixedPlus'))amt=_qk[id];
    extrasAmt+=amt;
    extrasSelected.push({id,label,amount:amt,type,km:km||undefined});
  });
  if(isNaN(extrasAmt))extrasAmt=0;
  // PR 21: paquete de km del selector común (o packs antiguos conservados de un presupuesto antiguo)
  if(document.getElementById('kmPackBox')&&window._kmUI&&window._kmUI.quote){const K=_kmUIExtra();
    if(K.item){extrasSelected.push({id:K.item.id,label:K.item.label,amount:K.item.amt,type:'fixed',km:K.item.km||undefined});extrasAmt+=K.item.amt;}
    K.keepOld.forEach(x=>{const o={id:x.id,label:x.label,amount:Number(x.amount)||0,type:x.id==='exKmPrepago'?'km':'fixed'};if(x.km)o.km=x.km;extrasSelected.push(o);extrasAmt+=o.amount;});
    extrasAmt=Math.round(extrasAmt*100)/100;}

  const discount=parseFloat(document.getElementById('qDiscount')?.value)||0;
  const total=Math.max(0,(baseAmt||0)+(extrasAmt||0)-(discount||0));

  // Update UI
  const durEl=document.getElementById('qDurOut');
  const baseEl=document.getElementById('qBaseOut');
  const extEl=document.getElementById('qExtrasOut');
  const discRow=document.getElementById('qDiscountOut');
  const discVal=document.getElementById('qDiscountVal');
  const totEl=document.getElementById('qTotalOut');
  const kmEl=document.getElementById('qKmOut');

  let kmIncTotal=0;
  try{kmIncTotal=calcKmIncExacto(start,startT,end,endT,isFurg)||0;}catch(e){console.warn('calcKmIncExacto error',e);}

  if(durEl)durEl.textContent=_rentDaysTxt(_rentDays(start,startT,end,endT))+(startT&&endT?' · '+startT+'→'+endT:'');
  if(kmEl)kmEl.textContent=(Number.isFinite(kmIncTotal)?kmIncTotal:0).toLocaleString('es-ES')+' km';
  if(baseEl)baseEl.textContent=fmtF(baseAmt)+(basePriceBreakdown?' — '+basePriceBreakdown:'');
  if(extEl)extEl.innerHTML=extrasSelected.map(e=>'<div class="al-li"><span>+ '+esc(e.label)+'</span><b>+'+fmtF(e.amount)+'</b></div>').join('');
  if(discRow)discRow.style.display=discount>0?'flex':'none';
  if(discVal)discVal.textContent='-'+fmtF(discount);
  if(totEl){const _tS=fmtF(total).split(',');totEl.innerHTML=esc(_tS[0].replace(/\./g,''))+'<small>'+esc(_tS.length>1?','+_tS.slice(1).join(','):'')+'</small>';}

  window._qCalc={dur,dailyRate,baseAmt,extrasAmt,extrasSelected,discount,total,customRate:customRate||null,kmIncTotal,basePriceBreakdown};
  }catch(err){console.error('_calcQuoteTotal error:',err);}
}

function _saveQuote(){
  try{
  const vId=document.getElementById('qVehicle')?.value;
  const start=document.getElementById('qStart')?.value;
  const end=document.getElementById('qEnd')?.value;
  if(!vId||!start||!end){uiAlert('Selecciona vehículo y fechas.');return;}
  if([...document.querySelectorAll('[id^="qkm_"]')].some(el=>String(el.value||'').trim()&&_kmBad(_parseKm(el.value)))){uiAlert('Km no válidos');return;}
  const existing=_quoteEditId?QT.find(q=>q.id===_quoteEditId):null;
  {
    const _qSt=document.getElementById('qStartT')?.value||'09:00',_qEt=document.getElementById('qEndT')?.value||'09:00';
    if(new Date(end+'T'+_qEt)<=new Date(start+'T'+_qSt)){uiAlert('La fecha/hora de fin debe ser posterior al inicio');return;}
    // Coche ocupado (p. ej. una reserva de Amovens o Getaround que se piensa cancelar): ya no bloquea; lo avisan el formulario y la ficha (_qtOcc). Convertir sí exige el coche libre
  }
  _calcQuoteTotal();
  const calc=window._qCalc||{};
  const q={
    id:_quoteEditId||uid(),
    num:existing?.num||quoteNum(),
    createdAt:existing?.createdAt||new Date().toISOString(),
    status:existing?.status||'pendiente',
    vehicleId:vId,
    startDate:start,endDate:end,
    startTime:document.getElementById('qStartT')?.value||'',
    endTime:document.getElementById('qEndT')?.value||'',
    clientName:(document.getElementById('qClient')?.value||'').trim(),
    clientId:(()=>{const e=document.getElementById('qClient');const i=(e&&e.dataset&&e.dataset.clId)||'';return i&&CL.some(c=>c.id===i)?i:'';})(),
    dur:calc.dur||daysBetween(start,end),
    dailyRate:calc.dailyRate||30,
    baseAmount:calc.baseAmt||0,
    extras:calc.extrasSelected||[],
    extrasAmount:calc.extrasAmt||0,
    discount:calc.discount||0,
    customRate:calc.customRate||null,
    dailyRate:calc.dailyRate||null,
    basePriceBreakdown:calc.basePriceBreakdown||null,
    kmIncTotal:calc.kmIncTotal||null,
    fianza:(()=>{const s=(document.getElementById('qFianza')?.value||'').trim();if(s==='')return parseFloat(_fianzaDefault())||0;const n=parseFloat(s.replace(',','.'));return Number.isFinite(n)&&n>0?Math.round(n*100)/100:0;})(),
    totalAmount:calc.total||0,
    notes:(document.getElementById('qNotes')?.value||'').trim(),
  };
  if(!existing||existing.adV===2)q.adV=2; // PR 24: conserva la escala del conductor adicional
  {const _qbk=existing?(existing.bookingId||_qtBooking(existing)?.id||''):'';if(_qbk)q.bookingId=_qbk;} // editar conserva el alquiler creado desde él (antes se perdía)
  // PR 21: presupuesto nuevo → reglas nuevas de km (campo opcional kmV:2). Uno antiguo lo sigue siendo salvo que se elija un paquete nuevo.
  {const S=window._kmUI;if(!existing)q.kmV=2;else if(existing.kmV===2)q.kmV=2;else if(S&&S.quote&&S.touched&&S.sel!=null)q.kmV=2;else delete q.kmV;}
  if(_quoteEditId){
    const idx=QT.findIndex(q=>q.id===_quoteEditId);
    if(idx>=0)QT[idx]=q; else QT.unshift(q);
  } else {
    QT.unshift(q);
  }
  save();closeSheet();
  _quoteEditId=q.id;
  // Toast de confirmación
  const toast=document.createElement('div');
  toast.className='d-toast d-fl ok';
  toast.innerHTML=ico('check-circle','20');
  const _tx=document.createElement('span');_tx.className='grow';_tx.textContent=existing?'Presupuesto actualizado':'Presupuesto guardado ('+q.num+')';toast.appendChild(_tx);
  document.body.appendChild(toast);setTimeout(()=>toast.remove(),3000);
  showQuoteDetail(document.getElementById('PC'));
  }catch(err){uiAlert('Error al guardar presupuesto:\n'+err.message);console.error(err);}
}

function openQuoteStatusMenu(id){
  const q=QT.find(q=>q.id===id);if(!q)return;
  const statuses=[['pendiente','hourglass','Pendiente','var(--amber)'],['rechazado','ban','Rechazado','var(--text2)'],['convertido','check-circle','Aceptado','var(--blue)']],cur=q.status==='aceptado'?'convertido':q.status; // «Aceptado» se guarda como 'convertido'; un 'aceptado' antiguo marca esa fila (Rafael, 26/11/2026)
  // Filas finas con el icono del estado; el actual con borde de acento y «Actual» (mismo onclick)
  openSheet(('<div class="stitle">Cambiar estado</div><div class="ssub">'+esc(q.num||'')+'</div><div class="d-list qt-sl">')
    +statuses.map(([s,icon,lbl,col])=>`<button type="button" class="d-row qt-so${cur===s?' on':''}" aria-pressed="${cur===s?'true':'false'}" onclick="setQuoteStatus('${escJs(id)}','${escJs(s)}')"><span class="qt-si" style="color:${safeColor(col)}">${ico(icon)}</span><span class="t">${esc(lbl)}</span><span class="r">${cur===s?'<span class="q ac">Actual</span>':''}</span></button>`).join('')
    +'</div><div class="al-dz qt-sc"><button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>');
}

function setQuoteStatus(id,status){
  const q=QT.find(q=>q.id===id);if(!q)return;
  q.status=status;save();closeSheet();
  if(status==='pendiente'&&_qtVencido(q))_saveToast('El inicio ya ha pasado: al volver a abrir la app pasará a «Rechazado». Para que siga pendiente, cambia las fechas con «Editar».','warn');
  showQuoteDetail(document.getElementById('PC'));
}

async function deleteQuote(id){
  if(!await uiConfirm('¿Eliminar este presupuesto?'))return;
  QT=QT.filter(q=>q.id!==id);
  save();_quoteEditId=null;renderQuotes(document.getElementById('PC'));
}

// Alquiler creado desde el presupuesto (Rafael, 26/11/2026): el de q.bookingId, si sigue existiendo (cancelado también cuenta; si se borró, se puede volver a convertir).
// Presupuestos antiguos sin bookingId (antes se perdía al editar): el alquiler del mismo coche y la misma fecha de inicio con la nota «Generado desde presupuesto <número>».
function _qtBooking(q){
  if(!q)return null;
  if(q.bookingId){let r=null;V.forEach(v=>(v.bookings||[]).forEach(b=>{if(!r&&b&&b.id===q.bookingId)r=b;}));return r;}
  const v=V.find(x=>x.id===q.vehicleId),p='Generado desde presupuesto '+(q.num||'');
  if(!v||!q.num||!q.startDate)return null;
  return (v.bookings||[]).find(b=>b&&b.startDate===q.startDate&&typeof b.notes==='string'&&(b.notes===p||b.notes.startsWith(p+' · ')))||null;
}
// Presupuesto con un coche ocupado (Rafael, 17/12/2026): a veces compensa cancelar una reserva de Amovens o Getaround para dárselo a un cliente por fuera.
// _qtOccTxt: textos del choque que devuelve _findBookingConflict (t: qué choca; f: qué hará falta para convertir; g: lo mismo, en imperativo). Sin campos nuevos.
function _qtOccTxt(c){
  if(!c)return null;
  if(c.calendarBlock){const m=c.status==='maintenance'?'mantenimiento':'bloqueado';return {t:'El '+fmtDMY(c.date)+' está en '+m+'.',f:'tendrás que quitar ese día del calendario del coche',g:'quita antes ese día del calendario del coche'};}
  const p=PLATS[_platK(c.platform)],pl=p?p.label:String(c.platform||''),cl=String(c.clientName||'').trim();
  return {t:'Ocupado del '+fmtDMY(c.startDate)+' '+(c.startTime||'')+' al '+fmtDMY(c.endDate)+' '+(c.endTime||'')+(pl?' en '+pl:'')+(cl?' ('+cl+')':'')+'.',f:_isAmvBk(c)&&!c.delivered?'se cancelará esa reserva y se apuntará la penalización de Amovens':'tendrás que cancelar esa reserva',g:'cancela antes esa reserva'};
}
function _qtOcc(v,sd,st,ed,et,exId){return v&&safeDate(sd)&&safeDate(ed)?_qtOccTxt(_findBookingConflict(v,sd,safeTime(st)||'09:00',ed,safeTime(et)||'09:00',exId)):null;}
function _qtOccMsg(v,c){const o=_qtOccTxt(c);return 'No se ha creado el alquiler.\n'+(v.name||'El vehículo')+': '+o.t+'\nPara convertirlo, '+o.g+'.';}
// Ficha del presupuesto: el aviso mientras no esté convertido ni rechazado
function _qtOccBox(q,v){
  if(!v||q.status==='rechazado'||_qtBooking(q))return '';
  const o=_qtOcc(v,q.startDate,q.startTime,q.endDate,q.endTime,q.bookingId);
  return o?'<div class="qt-vw" role="status">'+ico('alert')+'<span><b>'+esc(o.t)+'</b>Para convertirlo en alquiler '+esc(o.f)+'.</span></div>':'';
}
// Formulario (paso 1): aviso debajo del selector, al cambiar coche, fechas u horas
function _qtVehWarnUpd(){
  const el=document.getElementById('qVehWarn');if(!el)return;
  const g=id=>document.getElementById(id)?.value||'';
  const v=V.find(x=>x.id===g('qVehicle')),ex=_quoteEditId?QT.find(x=>x.id===_quoteEditId):null;
  const o=v&&g('qStart')&&g('qEnd')>=g('qStart')?_qtOcc(v,g('qStart'),g('qStartT'),g('qEnd'),g('qEndT'),ex?(ex.bookingId||_qtBooking(ex)?.id):undefined):null;
  el.hidden=!o;el.innerHTML=o?ico('alert')+'<span><b>'+esc(o.t)+'</b>Puedes hacer el presupuesto; para convertirlo en alquiler '+esc(o.f)+'.</span>':'';
}
// Al convertir: si choca con una reserva, ofrece abrirla (para cancelarla) en vez de solo avisar; un día bloqueado o en mantenimiento, solo el aviso
async function _qtOccGo(v,c){
  const m=_qtOccMsg(v,c);
  if(c.calendarBlock||!c.id){uiAlert(m);return;}
  if(!await uiConfirm(m+'\n\nAceptar: abrir esa reserva. Cancelar: seguir en el presupuesto.'))return;
  closeSheet();AV=v.id;CV='vehicles';renderDetail(document.getElementById('PC'));setTimeout(()=>showBooking(c.id),400);
}
// ── PR 2 (Rafael, 17/12/2026): convertir un presupuesto con el coche reservado en Amovens cancela esa reserva y apunta lo que Amovens cobra a Rafael ──
// Getaround se fusionó con Amovens: sus reservas antiguas ('getaround') cuentan como Amovens. La cancelación es la de siempre (submitCancelBooking:
// «Cancelado por DEIROS» con la penalización como gasto del alquiler en b.finance y su copia en v.finances), con el concepto AMV_PEN_CONCEPT. Sin campos nuevos.
// Como categoría no es 5.2 ni 5.3: en un coche en gestión no se carga al propietario («Gastos que no se descuentan al propietario»).
// Tabla de Amovens (horas que faltan para el inicio de la reserva al confirmar): 48 h o más → 20 €; de 24 a 48 h → 40 €; de 3 a 24 h → 50 €; menos de 3 h (o ya empezada) → 80 €
const AMV_PEN_CONCEPT='Penalización cancelación Amovens';
const AMV_PEN=[[48,20,'48 h o más antes'],[24,40,'entre 24 y 48 h antes'],[3,50,'entre 3 y 24 h antes'],[-Infinity,80,'menos de 3 h antes']];
function _isAmvBk(b){const k=_platK(b&&b.platform);return k==='amovens'||k==='getaround';}
function _amvPen(b,now){
  const h=(new Date(b.startDate+'T'+(b.startTime||'00:00')).getTime()-now)/3600000;
  const r=AMV_PEN.find(x=>h>=x[0])||AMV_PEN[AMV_PEN.length-1];
  return {a:r[1],t:h<0?'con la reserva ya empezada':r[2],h:h};
}
// Reservas que chocan con el presupuesto (mismo criterio que _findBookingConflict). null: coche libre. ok: todas son de Amovens (o Getaround) y sin entregar,
// sin días en mantenimiento ni bloqueados; si no, c = lo que impide cancelarlas solas (se avisa como en la PR 1, _qtOccGo)
function _qtAmvList(v,q){
  const st=q.startTime||'09:00',et=q.endTime||'09:00',c=_findBookingConflict(v,q.startDate,st,q.endDate,et,q.bookingId);
  if(!c)return null;
  if(c.calendarBlock)return {ok:false,c:c,L:[]};
  const ns=new Date(q.startDate+'T'+st),ne=new Date(q.endDate+'T'+et);
  const L=(v.bookings||[]).filter(b=>b&&!(q.bookingId&&b.id===q.bookingId)&&!b.returned&&!b.cancelled&&!b.cancellation&&ns<new Date(b.endDate+'T'+b.endTime)&&ne>new Date(b.startDate+'T'+b.startTime));
  const bad=L.find(b=>!_isAmvBk(b)||b.delivered);
  return {ok:!bad&&L.length>0,c:bad||c,L:L};
}
let _qtAmvOk=null; // confirmado en el diálogo: {id: presupuesto, ids: reservas, now: momento de confirmar (de él sale la antelación)}
function _qtAmvAsk(id,v,L){
  _qtConvClose();
  const now=Date.now(),P=L.map(b=>({b:b,p:_amvPen(b,now)})),tot=P.reduce((s,x)=>s+x.p.a,0),n=L.length;
  const rng=b=>fmtDMY(b.startDate)+' '+(b.startTime||'')+' → '+fmtDMY(b.endDate)+' '+(b.endTime||'');
  const nom=b=>String(b.clientName||'').trim()||'sin nombre';
  const qu=n===1?'la reserva de Amovens de '+nom(L[0])+' ('+rng(L[0])+')':'estas '+n+' reservas de Amovens';
  const ga=n===1?'un gasto de '+fmtF(tot)+' (cancelación '+P[0].p.t+')':'un gasto por cada una: '+fmtF(tot)+' en total';
  const d=document.createElement('div');d.id='qtAmvDlg';d.className='d-dlg qt-miss qt-amv';
  d.innerHTML='<div role="alertdialog" aria-modal="true" aria-labelledby="qtAmvTit">'
    +'<h3 id="qtAmvTit">'+(n===1?'Cancelar la reserva de Amovens':'Cancelar '+n+' reservas de Amovens')+'</h3>'
    +'<ul class="qt-amv-l">'+P.map(x=>{const pl=PLATS[_platK(x.b.platform)];return '<li><span><b>'+esc(nom(x.b))+'</b><small>'+esc(rng(x.b))+(pl?' · '+esc(pl.label):'')+'</small></span><span class="a">'+esc(fmtF(x.p.a))+'<small>'+esc(x.p.t)+'</small></span></li>';}).join('')+'</ul>'
    +'<p>Se cancelará'+(n===1?'':'n')+' '+esc(qu)+' y se apuntará '+esc(ga)+'. Gasto del '+esc(v.name||'coche')+': «'+esc(AMV_PEN_CONCEPT)+'»'+(v.vtype==='managed'?' (no se descuenta al propietario)':'')+'. Después se creará el alquiler del presupuesto. ¿Continuar?</p>'
    +'<p class="qt-amv-n">'+ico('alert')+'<span>'+(n===1?'Cancélala':'Cancélalas')+' también en Amovens: la app solo lo apunta.</span></p>'
    +'<div class="al-nav"><button type="button" id="qtAmvNo" class="btn-sec tap44">Volver</button>'
    +'<button type="button" id="qtAmvYes" class="btn-dang tap44">'+ico('ban')+' Cancelar y convertir</button></div></div>';
  document.body.appendChild(d);
  d.addEventListener('click',function(e){if(e.target===d)_qtConvClose();});
  d.querySelector('#qtAmvNo').onclick=function(){_qtConvClose();};
  d.querySelector('#qtAmvYes').onclick=async function(){_qtConvClose();_qtAmvOk={id:id,ids:L.map(b=>b.id).join(','),now:now};await _qtConvNext(id,true);};
}
// Cancela una reserva de Amovens igual que submitCancelBooking («Cancelado por DEIROS» + penalización como gasto) con el importe de la tabla
function _amvCancel(v,b,p,q){
  const today=todayStr();
  b.cancelled=true;
  b.cancellation={by:'deiros',penalty:p.a,date:today};
  const e={id:'pen_'+uid(),date:today,concept:AMV_PEN_CONCEPT,amount:p.a,type:'expense',notes:'Cancelación '+p.t+' · presupuesto '+(q.num||''),_cancellation:true};
  (b.finance=b.finance||[]).push(e);
  (v.finances=v.finances||[]).push(Object.assign({},e,{id:'v'+e.id,bookingId:b.id,vehicleId:v.id}));
}
// Al convertir un presupuesto: si falta la fecha de nacimiento o el DNI/NIE, un diálogo de la app
// (mismo estilo que .d-dlg, no alert) pide solo lo que falta. Obligatorio: nacimiento y DNI/NIE (y el nombre si no
// hay ficha ni nombre en el presupuesto). El DNI se valida como en la ficha: no vacío, en mayúsculas (no hay
// comprobación de letra). Opcionales, los que el contrato usa y aún no están: teléfono, domicilio, nº de permiso
// y caducidad (_CL_NEED salvo nacimiento y DNI). Al confirmar se guardan en la ficha (mismos campos y formato
// que la ficha) y se sigue la conversión, sin volver a pulsar. Cancelar no crea nada. Si ya está lo obligatorio,
// no sale el diálogo. Homónimos sin ficha enlazada: no se crea otra ficha (misma lógica que _clFind).
function _qtConvClose(){const a=document.getElementById('qtAmvDlg');if(a)a.remove();const d=document.getElementById('qtConvDlg');if(d)d.remove();const m=document.getElementById('qtConvMsg');if(m)m.remove();}
function _qtConvMsg(t){
  _qtConvClose();
  const d=document.createElement('div');d.id='qtConvMsg';d.className='d-dlg qt-msg';
  d.innerHTML='<div role="alertdialog" aria-modal="true"><h3>No se ha creado el alquiler</h3><p>'+esc(t)+'</p><button type="button" id="qtConvMsgOk" class="btn-pri tap44">Aceptar</button></div>';
  document.body.appendChild(d);
  d.querySelector('#qtConvMsgOk').onclick=function(){d.remove();};
}
function _qtConvClient(q){
  const linked=q.clientId?(CL.find(c=>c.id===q.clientId)||null):null;
  if(linked)return {cl:linked,many:false};
  const n=_clName(q.clientName||'');
  const many=!!(n&&CL.filter(x=>_clName(x.name)===n).length>1);
  return {cl:_clFind({id:'',name:q.clientName||'',dni:'',phone:''},null),many:many};
}
function _qtConvMissing(cl,q){
  const d=cl||{};
  const need=[];
  if(!(String((cl&&cl.name)||'').trim()||String((q&&q.clientName)||'').trim()))need.push(['name','Nombre completo']);
  if(!String(d.birthdate||'').trim())need.push(['birthdate','Fecha de nacimiento']);
  if(!String(d.dni||'').trim())need.push(['dni','DNI/NIE']);
  const opt=_CL_NEED.filter(x=>x[0]!=='birthdate'&&x[0]!=='dni'&&!String(d[x[0]]||'').trim());
  return {need:need,opt:opt};
}
function _qtConvAsk(id,q,cl,miss){
  _qtConvClose();
  const d=document.createElement('div');d.id='qtConvDlg';d.className='d-dlg qt-miss';
  const inp=(k,lbl,type,mode)=>{
    const t=type||'text';
    const auto=(k==='dni'||k==='license')?' autocomplete="off"':'';
    const up=(k==='dni'||k==='license')?' oninput="this.value=this.value.toUpperCase()"':'';
    const im=mode?' inputmode="'+mode+'"':'';
    return '<div class="d-f"><label class="q" for="qtConv_'+k+'">'+esc(lbl)+'</label><input id="qtConv_'+k+'" type="'+t+'"'+auto+up+im+(k==='address'?' data-adr="dom"':'')+'/></div>';
  };
  let body='<div role="dialog" aria-modal="true" aria-labelledby="qtConvTit">'
    +'<h3 id="qtConvTit">Faltan datos del cliente</h3>'
    +'<p>Para crear el alquiler hacen falta la fecha de nacimiento (edad mínima: 26 años cumplidos en la fecha de inicio) y el DNI/NIE. Los demás datos sirven para el contrato y son opcionales.</p>';
  miss.need.forEach(x=>{body+=inp(x[0],x[1]+' (obligatorio)',x[0]==='birthdate'?'date':'text');});
  if(miss.opt.length){
    const lbl={dni:'DNI/NIE',phone:'Teléfono',address:'Domicilio',license:'Nº permiso',licenseExp:'Caducidad del permiso'};
    const typ={phone:'tel',licenseExp:'date'};
    const mode={phone:'tel'};
    body+='<div class="qt-miss-opt"><div class="q">Para el contrato (opcional)</div>';
    miss.opt.forEach(x=>{body+=inp(x[0],lbl[x[0]]||x[1],typ[x[0]]||'text',mode[x[0]]);});
    body+='</div>';
  }
  body+='<p id="qtConvErr" hidden></p>'
    +'<div class="al-nav"><button type="button" id="qtConvCancel" class="btn-sec tap44">Cancelar</button>'
    +'<button type="button" id="qtConvOk" class="btn-pri tap44">Convertir</button></div></div>';
  d.innerHTML=body;
  document.body.appendChild(d);
  d.addEventListener('click',function(e){if(e.target===d)_qtConvClose();});
  d.querySelector('#qtConvCancel').onclick=function(){_qtConvClose();};
  d.querySelector('#qtConvOk').onclick=async function(){await _qtConvApply(id);};
  const first=d.querySelector('#qtConvDlg input');
  if(first)setTimeout(function(){first.focus();},50);
}
async function _qtConvApply(id){
  const q=QT.find(x=>x.id===id);if(!q){_qtConvClose();return;}
  const err=document.getElementById('qtConvErr');
  const show=t=>{if(err){err.hidden=false;err.textContent=t;}};
  const val=k=>{const el=document.getElementById('qtConv_'+k);return el?String(el.value||'').trim():'';};
  const found=_qtConvClient(q);
  const nac=val('birthdate')||(found.cl&&String(found.cl.birthdate||'').trim())||'';
  if(!nac){show('La fecha de nacimiento es obligatoria para comprobar la edad mínima (26 años).');return;}
  const age=_clAge(nac,q.startDate);
  if(age==null){show('La fecha de nacimiento no es válida.');return;}
  const dni=(val('dni')||(found.cl&&found.cl.dni)||'').trim();
  if(!dni){show('El DNI/NIE es obligatorio.');return;}
  const name=val('name')||(found.cl&&found.cl.name)||q.clientName||'';
  if(!name){show('Indica el nombre del cliente.');return;}
  if(!await _clAgeAsk(nac,q.startDate,'El cliente','Aceptar: convertir el presupuesto en un alquiler. Cancelar: volver al diálogo.'))return; // #193: menor de 26 = aviso
  const d={id:found.cl?found.cl.id:'',name:name,birthdate:nac,dni:dni};
  ['phone','address','license','licenseExp'].forEach(k=>{const n=val(k);if(n)d[k]=n;});
  const cl=await _clUpsert(d);
  if(!cl){show('No se ha podido guardar la ficha del cliente.');return;}
  if(!String(q.clientName||'').trim()&&cl.name)q.clientName=cl.name;
  _qtConvClose();
  await _convertQuoteToBookingDo(id);
}
async function convertQuoteToBooking(id){
  _clAgeOkReset(); // #193: confirmaciones de edad nuevas en cada conversión
  _qtAmvOk=null; // PR 2: la cancelación de Amovens se confirma en cada conversión
  const q=QT.find(q=>q.id===id);if(!q)return;
  if(_qtBooking(q)){uiAlert('Este presupuesto ya está convertido en alquiler: no se crea otro.');return;}
  const v=V.find(v=>v.id===q.vehicleId);if(!v)return;
  const _cc=_findBookingConflict(v,q.startDate,q.startTime||'09:00',q.endDate,q.endTime||'09:00',q.bookingId);
  const _A=_cc?_qtAmvList(v,q):null;
  if(_cc&&!(_A&&_A.ok)){await _qtOccGo(v,_A?_A.c:_cc);return;} // Sin app, otra plataforma, entregada, mantenimiento o bloqueo: el aviso de la PR 1
  const found=_qtConvClient(q);
  if(found.many&&!found.cl){_qtConvMsg('Hay varios clientes con el nombre «'+(q.clientName||'')+'». Ábrelo en su ficha o enlázalo en el presupuesto y vuelve a convertir.');return;}
  if(_A){_qtAmvAsk(id,v,_A.L);return;} // solo reservas de Amovens: diálogo de cancelación (sustituye al «¿Convertir…?»)
  await _qtConvNext(id,false);
}
// Resto de la conversión: datos que faltan, edad y «¿Convertir…?» (amv: la cancelación de Amovens ya está confirmada y no se vuelve a preguntar)
async function _qtConvNext(id,amv){
  const q=QT.find(q=>q.id===id);if(!q)return;
  const found=_qtConvClient(q);
  const miss=_qtConvMissing(found.cl,q);
  if(miss.need.length){_qtConvAsk(id,q,found.cl,miss);return;}
  const age=_clAge(found.cl&&found.cl.birthdate,q.startDate);
  if(age!=null&&age<26){if(!await _clAgeAsk(found.cl.birthdate,q.startDate,'La ficha elegida («'+(found.cl.name||'sin nombre')+'»)','Aceptar: convertir el presupuesto en un alquiler. Cancelar: no se crea.'))return;} // #193: este aviso sustituye al «¿Convertir…?»
  else if(!amv&&!await uiConfirm('¿Convertir este presupuesto en un alquiler?\nSe creará el alquiler con los datos del presupuesto.'))return;
  await _convertQuoteToBookingDo(id);
}
async function _convertQuoteToBookingDo(id){
  const q=QT.find(q=>q.id===id);if(!q)return;
  if(_qtBooking(q)){uiAlert('Este presupuesto ya está convertido en alquiler: no se crea otro.');return;}
  const v=V.find(v=>v.id===q.vehicleId);if(!v)return;
  const _cc=_findBookingConflict(v,q.startDate,q.startTime||'09:00',q.endDate,q.endTime||'09:00',q.bookingId);
  const _A=_cc?_qtAmvList(v,q):null,_T=_qtAmvOk; // PR 2: reservas de Amovens confirmadas en _qtAmvAsk para este presupuesto
  if(_cc&&!(_A&&_A.ok&&_T&&_T.id===id&&_A.L.map(x=>x.id).join(',')===_T.ids)){uiAlert(_qtOccMsg(v,_cc));return;}
  if(!v.bookings)v.bookings=[];
  const bId=uid();
  const _qCl=q.clientId?(CL.find(c=>c.id===q.clientId)||null):null; // presupuestos antiguos (sin clientId): por nombre
  const _fq=_qCl||_clFind({id:'',name:q.clientName||'',dni:'',phone:''},null);
  if(!_fq){_qtConvMsg('No se ha creado el alquiler: hace falta la fecha de nacimiento del cliente para comprobar la edad mínima (26 años). Crea el cliente con esa fecha y vuelve a convertir.');return;}
  if(_clAge(_fq.birthdate,q.startDate)==null){_qtConvMsg('No se ha creado el alquiler: falta la fecha de nacimiento del cliente (obligatoria para comprobar la edad mínima de 26 años). Complétala en la ficha del cliente y vuelve a convertir.');return;}
  if(!await _clAgeAsk(_fq.birthdate,q.startDate,'La ficha elegida («'+(_fq.name||'sin nombre')+'»)','Aceptar: convertir el presupuesto en un alquiler. Cancelar: no se crea.'))return; // #193 (si ya se aceptó en esta conversión, no pregunta)
  const b={
    id:bId,
    startDate:q.startDate,endDate:q.endDate,
    startTime:q.startTime||'09:00',endTime:q.endTime||'09:00',
    amount:Math.max(0,Math.round((Number(q.baseAmount||0)-Number(q.discount||0))*100)/100),
    clientName:_fq.name||q.clientName||'',
    clientPhone:_fq.phone||'',
    clientDni:_fq.dni||'',
    fianza:(q.fianza==null||q.fianza==='')?(parseFloat(_fianzaDefault())||0):(Number(q.fianza)||0),
    extras:(q.extras||[]).map(ex=>Object.assign({id:ex.id,label:(ex.id==='exKmPrepago'&&ex.km)?'Km sueltos ('+ex.km+' km × 0,15€)':ex.label,amount:Number(ex.amount)||0},ex.id==='exKmPack'&&_kmPackOf({extras:[ex]})?{km:_kmPackOf({extras:[ex]})}:{})),
    notes:'Generado desde presupuesto '+q.num+(Number(q.discount)>0?' · Descuento '+fmtF(Number(q.discount)):'')+(q.notes?' · '+q.notes:''),
    platform:'sinapp',collected:false,delivered:false,returned:false,
    kmStart:Number(v.km)||0,
    finance:[],financeIds:[],financeId:null,
  };
  if(q.adV===2)b.adV=2; // PR 24: conserva la escala del conductor adicional del presupuesto
  if(q.kmV===2)b.kmV=2; // PR 21: conserva las reglas de km del presupuesto (paquete o ilimitados ya van en extras)
  const _chgQ=await _clDniChange(_fq.id,b.clientDni,{bId,startDate:b.startDate});
  if(!_chgQ.ok)return;
  if(_chgQ.other){b.clientName=_chgQ.other.name||'';b.clientPhone=_chgQ.other.phone||'';b.clientDni=(_chgQ.other.dni||'').toUpperCase();}
  // ProRata entries for vehicle finances
  const fEntries=proRataEntries(b.startDate,b.endDate,b.amount,b.platform,b.notes,bId);
  fEntries.forEach(e=>(v.finances=v.finances||[]).push(e));
  b.financeIds=fEntries.map(e=>e.id);
  b.financeId=b.financeIds[0]||null;
  // Extras: igual que el alta (b.extras + b.finance + v.finances con _bookingId)
  if(!v.finances)v.finances=[];
  b.extras.forEach(ex=>{
    b.finance.push({id:uid(),type:'income',concept:ex.label,amount:ex.amount,date:q.startDate,notes:'Extra contratado',_autoExtra:true});
    v.finances.push({id:uid(),type:'income',date:q.startDate.slice(0,7)+'-01',category:ex.label,amount:ex.amount,description:ex.label+' · '+(b.clientName||'')+' · '+(v.plate||''),_bookingId:bId,_autoExtra:true});
  });
  if(_A){_A.L.forEach(x=>_amvCancel(v,x,_amvPen(x,_T.now),q));_qtAmvOk=null;} // PR 2: cancela y apunta la penalización en el mismo guardado
  v.bookings.push(b);
  // Ficha única: con ficha elegida se enlaza a ella; sin ella, por nombre solo si no hay homónimos (si no, ficha nueva)
  if(!_chgQ.other)await _clUpsert({id:_fq.id,name:b.clientName,phone:b.clientPhone,dni:b.clientDni},{bId});
  q.status='convertido';
  q.bookingId=bId;
  save();
  closeSheet();
  AV=v.id;
  CV='vehicles';
  renderDetail(document.getElementById('PC'));
  setTimeout(()=>showBooking(bId),400);
}

// → js/pdf_excel.js: presupuesto en PDF (PR 3 de la división; solo movido)


// → js/copia_auth.js: arranque (auth.onAuthStateChanged) (PR 5 de la división; solo movido)

// ═══════════════════════════════════════════════════════════ PR 9 · GESTIÓN DE MULTAS
// Alta y listado de multas, localización automática del alquiler/cliente que tenía el coche en la fecha y hora de la infracción
// (también en el historial archivado archive_YYYY), identificación del conductor (texto para copiar y PDF), estados y descuento
// de la fianza. Datos: FN (js/datos_clientes.js). Solo añade: no cambia alquileres salvo la fianza al descontar una multa.
let _muF={st:'',vid:''},_muEdit=null,_muDraft=null,_muArchTried=false,_muArchBusy=false;
const MU_LBL={pendiente:'Pendiente',identificado:'Identificado',cerrada:'Cerrada'};
function _muGet(id){return (FN||[]).find(f=>f&&f.id===id)||null;}
function _muVeh(vid){return (V||[]).find(v=>v&&v.id===vid)||null;}
function _muVehTxt(f){const v=_muVeh(f.vehicleId);return v?((v.name||v.model||'Coche')+(v.plate?' · '+v.plate:'')):(f.plate||'Coche que ya no está');}
function _muChip(st){const c=st==='cerrada'?'chip-green':st==='identificado'?'chip-blue':'chip-warn';return '<span class="chip '+c+' mu-st">'+esc(MU_LBL[st]||st)+'</span>';}
// Todos los alquileres (main + archivados + archivados de coches que ya no están), como el buscador
function _muAll(){try{return _bsAll();}catch(e){return [];}}
function _muFindBk(bid){if(!bid)return null;return _muAll().find(x=>x.b&&x.b.id===bid)||null;}
function _muHM(iso){ // instante ISO → {d:'AAAA-MM-DD',t:'HH:MM'} en hora de Madrid
  const d=new Date(iso||'');if(!iso||isNaN(d))return null;
  try{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d),g=k=>(p.find(x=>x.type===k)||{}).value;
    return {d:g('year')+'-'+g('month')+'-'+g('day'),t:g('hour')+':'+g('minute')};}catch(e){return null;}
}
// Periodo en que el cliente tuvo el coche: desde la entrega prevista hasta el fin previsto o, si se registró la devolución, la devolución real
function _muPeriodo(b){
  const sd=safeDate(b.startDate)||'',st=safeTime(b.startTime)||'00:00';
  let ed=safeDate(b.endDate)||sd,et=safeTime(b.endTime)||'23:59',real=false;
  if(b.returned&&b.returnedAt){const r=_muHM(b.returnedAt);if(r&&(r.d+'T'+r.t)>=(sd+'T'+st)){ed=r.d;et=r.t;real=true;}}
  return {sd:sd,st:st,ed:ed,et:et,real:real};
}
// Candidatos: alquileres de ese coche que se solapan con el día de la infracción (sin cancelados). exact = la hora cae dentro del periodo.
function _muCandidatos(vid,date,time){
  if(!vid||!safeDate(date))return [];
  const out=[];
  _muAll().forEach(x=>{
    const b=x.b,v=x.v||{};
    if(!b||b.cancelled||b.cancellation)return;
    if(v.id!==vid)return;
    const p=_muPeriodo(b);if(!p.sd)return;
    if(!(p.sd<=date&&date<=p.ed))return;
    let exact=false;
    if(time){const t=date+'T'+time;exact=(p.sd+'T'+p.st)<=t&&t<=(p.ed+'T'+p.et);}
    out.push({x:x,p:p,exact:exact});
  });
  return out.sort((a,b)=>(a.p.sd+'T'+a.p.st).localeCompare(b.p.sd+'T'+b.p.st));
}
function _muPre(c,time){ // preselección: con hora, si encaja exactamente con uno solo; sin hora, si solo hay uno ese día
  if(time){const e=c.filter(k=>k.exact);return e.length===1?e[0].x.b.id:'';}
  return c.length===1?c[0].x.b.id:'';
}
function _muArchNota(){
  if(_muArchBusy)return '<p class="d-hint mu-n">Cargando el historial archivado…</p>';
  if(_archState!=='ok')return '<p class="d-hint err mu-n">No se ha podido cargar el historial archivado: los alquileres archivados pueden no salir.</p>';
  return '';
}
async function _muArchRetry(then){
  if(_muArchTried||_archState==='ok'||!_uid)return;
  _muArchTried=true;_muArchBusy=true;then&&then();
  const u=_uid;try{await _archLoad(u);}catch(e){}
  _muArchBusy=false;if(u!==_uid)return;
  if(_archState==='ok'){try{_invalidateRsCache();}catch(e){}}
  then&&then();
}

// ── Listado ──
function renderMultas(el){
  const L=(FN||[]).slice().sort((a,b)=>(b.date+'T'+(b.time||'00:00')).localeCompare(a.date+'T'+(a.time||'00:00')));
  const F=L.filter(f=>(!_muF.st||f.status===_muF.st)&&(!_muF.vid||f.vehicleId===_muF.vid));
  const n=st=>L.filter(f=>f.status===st).length;
  const coches=[];L.forEach(f=>{if(f.vehicleId&&!coches.includes(f.vehicleId))coches.push(f.vehicleId);});
  const pill=(st,t)=>'<button type="button" class="mu-pill" aria-pressed="'+(_muF.st===st)+'" onclick="_muFilt(\'st\',\''+st+'\')">'+t+'</button>';
  let h='<div class="mu">'
    +'<div class="mu-top"><div><div class="d-sh"><h2>Multas</h2><span class="q">'+String(L.length).padStart(2,'0')+'</span></div>'
    +'<p class="d-hint">Apunta la multa, localiza al conductor y prepara su identificación.</p></div>'
    +'<button type="button" class="btn-pri mu-new" onclick="_muOpenForm()">'+ico('plus')+' Nueva multa</button></div>';
  if(L.length){
    h+='<div class="mu-fil" role="group" aria-label="Filtrar por estado">'+pill('','Todas · '+L.length)+pill('pendiente','Pendientes · '+n('pendiente'))+pill('identificado','Identificadas · '+n('identificado'))+pill('cerrada','Cerradas · '+n('cerrada'))+'</div>';
    if(coches.length>1)h+='<div class="d-f mu-fc"><label class="q" for="muFCar">Coche</label><select id="muFCar" class="d-in" onchange="_muFilt(\'vid\',this.value)"><option value="">Todos los coches</option>'
      +coches.map(id=>{const v=_muVeh(id),f=L.find(x=>x.vehicleId===id);return '<option value="'+esc(id)+'"'+(_muF.vid===id?' selected':'')+'>'+esc(v?((v.name||'')+' · '+(v.plate||'')):(f.plate||id))+'</option>';}).join('')+'</select></div>';
  }
  h+=_muArchNota();
  if(!L.length)h+='<div class="d-empty">'+ico('alert')+'<h3>Sin multas</h3><p>Pulsa «Nueva multa» para apuntar una. La app buscará qué cliente tenía el coche en esa fecha y hora.</p></div>';
  else if(!F.length)h+='<div class="d-empty">'+ico('filter')+'<h3>Nada con este filtro</h3><p>Prueba con otro estado u otro coche.</p></div>';
  else h+='<div class="d-list mu-list">'+F.map(f=>{
    const x=_muFindBk(f.bookingId);
    const cli=f.bookingId?(x?(x.b.clientName||'Sin cliente'):(f.clientName||'Alquiler no encontrado')):'Sin conductor vinculado';
    return '<button type="button" class="as-btn d-row mu-r" data-fid="'+esc(f.id)+'" role="button" tabindex="0" onclick="_muOpen(\''+escJs(f.id)+'\')">'
      +'<div class="mu-b"><div class="t ell">'+esc(_muVehTxt(f))+'</div>'
      +'<div class="s">'+esc(fmtDMY(f.date))+(f.time?' · '+esc(f.time):'')+(f.expediente?' · Exp. '+esc(f.expediente):'')+'</div>'
      +'<div class="s ell">'+ico('user','14')+' '+esc(cli)+(f.bookingArch?' · archivado '+esc(f.bookingArch):'')+'</div>'
      +'<div class="mu-ch">'+_muChip(f.status)+(f.dep?'<span class="chip chip-gray">'+ico('lock')+' Fianza −'+fmtF(f.dep.amount)+'</span>':'')+'</div></div>'
      +'<div class="r"><b>'+fmtF(f.amount)+'</b></div></button>';
  }).join('')+'</div>';
  el.innerHTML=h+'</div>';
  if(_archState!=='ok')_muArchRetry(()=>{if(CV==='multas'&&!AV)render();});
}
function _muFilt(k,v){_muF[k]=String(v||'');if(CV==='multas')render();}
function _muRefresh(){if(CV==='multas'&&!AV)render();}

// ── Alta / edición ──
function _muOpenForm(id){
  const f=id?_muGet(id):null;
  _muEdit=f?f.id:null;
  _muDraft=f?{vehicleId:f.vehicleId,date:f.date,time:f.time,amount:f.amount,expediente:f.expediente,organismo:f.organismo,notes:f.notes,bookingId:f.bookingId,manual:true}
    :{vehicleId:'',date:todayStr(),time:'',amount:'',expediente:'',organismo:'',notes:'',bookingId:'',manual:false};
  openSheet(_muFormHtml());_muCandsRender();
  if(_archState!=='ok')_muArchRetry(()=>{if(document.getElementById('muCands'))_muCandsRender();});
}
function _muFormHtml(){
  const d=_muDraft,vs=(V||[]).filter(v=>v&&(!v.archived||v.id===d.vehicleId)).concat((V||[]).filter(v=>v&&v.archived&&v.id!==d.vehicleId));
  return '<div class="stitle">'+(d&&_muEdit?'Editar multa':'Nueva multa')+'</div><div class="mu-form">'
    +'<div class="d-f"><label class="q" for="muCar">Coche</label><select id="muCar" class="d-in" onchange="_muDraftCh()"><option value="">Elige el coche</option>'
    +vs.map(v=>'<option value="'+esc(v.id)+'"'+(d.vehicleId===v.id?' selected':'')+'>'+esc((v.name||v.model||'Coche')+' · '+(v.plate||'')+(v.archived?' (archivado)':''))+'</option>').join('')+'</select></div>'
    +'<div class="mu-2"><div class="d-f"><label class="q" for="muDate">Fecha de la infracción</label><input id="muDate" class="d-in" type="date" value="'+esc(d.date)+'" onchange="_muDraftCh()"></div>'
    +'<div class="d-f"><label class="q" for="muTime">Hora (opcional)</label><input id="muTime" class="d-in" type="time" value="'+esc(d.time)+'" onchange="_muDraftCh()"></div></div>'
    +'<div class="d-f"><label class="q" for="muAmt">Importe (€)</label><input id="muAmt" class="d-in" type="number" inputmode="decimal" min="0" step="0.01" value="'+esc(d.amount===''?'':d.amount)+'" oninput="_muDraftRead()"></div>'
    +'<div id="muCands"></div>'
    +'<div class="mu-2"><div class="d-f"><label class="q" for="muExp">Expediente (opcional)</label><input id="muExp" class="d-in" maxlength="120" value="'+esc(d.expediente)+'" oninput="_muDraftRead()"></div>'
    +'<div class="d-f"><label class="q" for="muOrg">Organismo (opcional)</label><input id="muOrg" class="d-in" maxlength="120" value="'+esc(d.organismo)+'" oninput="_muDraftRead()" placeholder="Ayuntamiento, DGT…"></div></div>'
    +'<div class="d-f"><label class="q" for="muNotes">Notas (opcional)</label><textarea id="muNotes" class="d-in" rows="2" maxlength="2000" oninput="_muDraftRead()">'+esc(d.notes)+'</textarea></div>'
    +'<button type="button" class="btn-pri" onclick="_muSave()">'+ico('check')+' Guardar multa</button>'
    +'<button type="button" class="btn-sec" style="margin-top:8px" onclick="closeSheet()">Cancelar</button></div>';
}
function _muDraftRead(){
  const d=_muDraft;if(!d)return;const g=id=>{const e=document.getElementById(id);return e?e.value:undefined;};
  const m={vehicleId:'muCar',date:'muDate',time:'muTime',amount:'muAmt',expediente:'muExp',organismo:'muOrg',notes:'muNotes'};
  Object.keys(m).forEach(k=>{const v=g(m[k]);if(v!==undefined)d[k]=v;});
}
function _muDraftCh(){
  const d=_muDraft;if(!d)return;const antes=d.vehicleId+'|'+d.date+'|'+d.time;
  _muDraftRead();
  if(antes!==d.vehicleId+'|'+d.date+'|'+d.time)d.manual=false; // cambió coche, fecha u hora: se vuelve a localizar
  _muCandsRender();
}
function _muPick(bid){const d=_muDraft;if(!d)return;_muDraftRead();d.bookingId=bid;d.manual=true;_muCandsRender();}
function _muCandsRender(){
  const box=document.getElementById('muCands'),d=_muDraft;if(!box||!d)return;
  if(!d.vehicleId||!safeDate(d.date)){box.innerHTML='<p class="d-hint mu-n">Elige el coche y la fecha para buscar qué cliente lo tenía.</p>';return;}
  const c=_muCandidatos(d.vehicleId,d.date,d.time);
  if(!d.manual)d.bookingId=_muPre(c,d.time);
  if(d.bookingId&&!c.some(k=>k.x.b.id===d.bookingId)&&!_muFindBk(d.bookingId))d.bookingId='';
  let h='<div class="mu-c"><div class="q mu-ct">'+ico('search','14')+' Conductor en esa fecha</div>'+_muArchNota();
  const extra=d.bookingId&&!c.some(k=>k.x.b.id===d.bookingId)?_muFindBk(d.bookingId):null;
  if(!c.length&&!extra)h+='<p class="d-hint">No hay ningún alquiler de este coche ese día. Puedes guardar la multa sin conductor vinculado.</p>';
  else{
    if(c.length>1&&!d.bookingId)h+='<p class="d-hint">Hay '+c.length+' alquileres ese día: elige cuál corresponde'+(d.time?'':' (indica la hora si la sabes)')+'.</p>';
    const fila=(k,bid,b,x,p,exact)=>{
      const on=d.bookingId===bid;
      return '<button type="button" class="mu-cand'+(on?' on':'')+'" data-bid="'+esc(bid)+'" aria-pressed="'+on+'" onclick="_muPick(\''+escJs(bid)+'\')">'
        +'<span class="mu-ck">'+(on?ico('check'):'')+'</span><span class="mu-cb"><b>'+esc(b.clientName||'Sin cliente')+'</b>'
        +'<span class="s">'+esc(fmtDMY(p.sd))+' '+esc(p.st)+' → '+esc(fmtDMY(p.ed))+' '+esc(p.et)+(p.real?' (devolución real)':'')+'</span>'
        +'<span class="mu-ch">'+_bsEstado(b)+(x&&x.arch?'<span class="chip chip-gray">'+ico('box')+' Archivado '+esc(x.arch)+'</span>':'')+(d.time&&exact?'<span class="chip chip-green">A esa hora</span>':'')+'</span></span></button>';
    };
    h+=c.map(k=>fila(k,k.x.b.id,k.x.b,k.x,k.p,k.exact)).join('');
    if(extra)h+=fila(null,extra.b.id,extra.b,extra,_muPeriodo(extra.b),false);
  }
  h+='<button type="button" class="mu-cand none'+(d.bookingId?'':' on')+'" data-bid="" aria-pressed="'+(!d.bookingId)+'" onclick="_muPick(\'\')"><span class="mu-ck">'+(d.bookingId?'':ico('check'))+'</span><span class="mu-cb"><b>Sin conductor vinculado</b></span></button>';
  box.innerHTML=h+'</div>';
}
function _muSave(){
  const d=_muDraft;if(!d)return;_muDraftRead();
  if(!d.vehicleId){uiAlert('Elige el coche de la multa.');return;}
  if(!safeDate(d.date)||safeDate(d.date)!==d.date){uiAlert('Escribe la fecha de la infracción.');return;}
  const amt=Math.round((Number(String(d.amount).replace(',','.'))||0)*100)/100;
  if(!(amt>0)){uiAlert('El importe de la multa debe ser mayor que 0.');return;}
  const v=_muVeh(d.vehicleId),x=_muFindBk(d.bookingId),now=new Date().toISOString();
  const link={bookingId:x?x.b.id:'',bookingArch:x&&x.arch?String(x.arch):'',clientName:x?String(x.b.clientName||''):''};
  let f=_muEdit?_muGet(_muEdit):null,aviso='';
  if(f){
    if(f.dep&&f.bookingId!==link.bookingId){f.dep=null;aviso=' El alquiler vinculado ha cambiado: la marca de descuento de la fianza se ha quitado (la fianza del alquiler anterior no cambia).';}
    Object.assign(f,{vehicleId:d.vehicleId,plate:v?String(v.plate||''):f.plate,date:d.date,time:/^\d{2}:\d{2}$/.test(d.time)?d.time:'',amount:amt,
      expediente:String(d.expediente||'').trim(),organismo:String(d.organismo||'').trim(),notes:String(d.notes||'').trim(),updatedAt:now},link);
  }else{
    f=Object.assign({id:'mu_'+uid(),vehicleId:d.vehicleId,plate:v?String(v.plate||''):'',date:d.date,time:/^\d{2}:\d{2}$/.test(d.time)?d.time:'',amount:amt,
      expediente:String(d.expediente||'').trim(),organismo:String(d.organismo||'').trim(),notes:String(d.notes||'').trim(),status:'pendiente',dep:null,createdAt:now,updatedAt:now},link);
    FN.push(f);
  }
  save();closeSheet();_muRefresh();
  _saveToast((f&&_muEdit?'Multa actualizada.':'Multa guardada.')+aviso,'ok');
  _muEdit=null;_muDraft=null;
}

// ── Detalle ──
function _muOpen(id){const f=_muGet(id);if(!f)return;openSheet(_muDetHtml(f));}
function _muRef(f){return 'Multa del '+fmtDMY(f.date)+(f.time?' '+f.time:'')+(f.expediente?' · exp. '+f.expediente:'')+' ('+fmtF(f.amount)+')';}
function _muFzEstado(b){
  const fz=Math.max(0,Number(b&&b.fianza)||0);if(!(fz>0))return {fz:0,st:'',ret:0,disp:0};
  const st=_fianzaStatus(b),r2=x=>Math.round(x*100)/100;
  const ret=st==='retained'?fz:st==='partial'?r2(Math.min(fz,Math.max(0,Number(b.fianzaRetainedAmount)||0))):0;
  return {fz:fz,st:st,ret:ret,disp:st==='returned'?0:r2(Math.max(0,fz-ret))};
}
// ¿Se puede descontar de la fianza? Devuelve {ok, motivo, importe}
function _muDepCheck(f){
  if(f.dep)return {ok:false,motivo:'Esta multa ya se descontó de la fianza ('+fmtF(f.dep.amount)+').'};
  if(!f.bookingId)return {ok:false,motivo:'La multa no tiene alquiler vinculado.'};
  const x=_muFindBk(f.bookingId);
  if(!x)return {ok:false,motivo:'No se encuentra el alquiler vinculado'+(f.bookingArch?' (archivado '+f.bookingArch+')':'')+'.'};
  if(x.orph||!_muVeh(x.v&&x.v.id))return {ok:false,motivo:'El coche de ese alquiler ya no está en la flota: no se puede tocar su fianza.'};
  if(x.arch||_ARCH.b.has(x.b.id))return {ok:false,motivo:'El alquiler está en el historial archivado ('+(x.arch||_ARCH.b.get(x.b.id))+'), que es solo de lectura: no se puede descontar de su fianza.'};
  const e=_muFzEstado(x.b);
  if(!(e.fz>0))return {ok:false,motivo:'Ese alquiler no tiene fianza.'};
  if(e.st==='returned')return {ok:false,motivo:'La fianza de ese alquiler ya se devolvió al cliente.'};
  if(!(e.disp>0))return {ok:false,motivo:'La fianza de ese alquiler ya está retenida entera: no queda fianza disponible.'};
  return {ok:true,motivo:'',importe:Math.min(f.amount,e.disp),e:e,x:x};
}
function _muDetHtml(f){
  const x=_muFindBk(f.bookingId),id=escJs(f.id);
  const fila=(k,v)=>v?'<div class="mu-kv"><span class="q">'+esc(k)+'</span><b>'+esc(v)+'</b></div>':'';
  let h='<div class="stitle">Multa</div><div class="mu-det" data-fid="'+esc(f.id)+'">'
    +'<div class="mu-dh"><b class="mu-imp">'+fmtF(f.amount)+'</b>'+_muChip(f.status)+'</div>'
    +fila('Coche',_muVehTxt(f))+fila('Infracción',fmtDMY(f.date)+(f.time?' · '+f.time:''))+fila('Expediente',f.expediente)+fila('Organismo',f.organismo)+fila('Notas',f.notes);
  if(f.bookingId){
    h+='<div class="mu-kv"><span class="q">Conductor</span><b>'+esc(x?(x.b.clientName||'Sin cliente'):(f.clientName||'—'))+'</b></div>';
    if(x){const p=_muPeriodo(x.b);h+=fila('Alquiler',fmtDMY(p.sd)+' '+p.st+' → '+fmtDMY(p.ed)+' '+p.et)+(x.arch?'<p class="d-hint">'+ico('box','14')+' Alquiler del historial archivado '+esc(x.arch)+'</p>':'');}
    else h+='<p class="d-hint err">No se encuentra el alquiler vinculado'+(f.bookingArch?' (archivado '+esc(f.bookingArch)+')':'')+'.</p>';
  }else h+='<div class="mu-kv"><span class="q">Conductor</span><b>Sin conductor vinculado</b></div>';
  h+='<div class="q mu-ct">Estado</div><div class="mu-sts" role="group" aria-label="Estado de la multa">'
    +MU_ESTADOS.map(s=>'<button type="button" class="mu-pill" aria-pressed="'+(f.status===s)+'" onclick="_muSetEstado(\''+id+'\',\''+s+'\')">'+MU_LBL[s]+'</button>').join('')+'</div>';
  if(f.bookingId){
    h+='<div class="q mu-ct">Identificación del conductor</div><div class="mu-acts">'
      +'<button type="button" class="btn-sec" onclick="_muCopiar(\''+id+'\')">'+ico('clipboard')+' Copiar datos</button>'
      +'<button type="button" class="btn-sec" onclick="dlMultaIdentPDF(\''+id+'\')">'+ico('download')+' PDF de identificación</button></div>'
      +'<textarea id="muTxt" class="d-in mu-txt" readonly hidden aria-label="Datos de identificación del conductor"></textarea>';
  }
  h+='<div class="q mu-ct">Fianza</div>';
  if(f.dep){
    h+='<p class="d-hint mu-ok">'+ico('lock','14')+' Descontada de la fianza: '+fmtF(f.dep.amount)+(f.dep.at?' · '+esc(fmtDMY(f.dep.at)):'')+'.</p>'
      +'<button type="button" class="btn-sec" onclick="_muDeshacerFianza(\''+id+'\')">'+ico('undo')+' Deshacer el descuento</button>';
  }else{
    const c=_muDepCheck(f);
    if(c.ok){
      const gest=c.x.v&&c.x.v.vtype==='managed'&&c.x.v.ownerId;
      h+='<p class="d-hint">Fianza '+fmtF(c.e.fz)+' · disponible '+fmtF(c.e.disp)+'. Se retendrá '+fmtF(c.importe)+' de la fianza del cliente.'
        +(c.importe<f.amount?' La fianza disponible no cubre toda la multa.':'')
        +(gest?' Coche en gestión: la multa la paga el cliente con su fianza; no se descuenta al propietario.':'')+'</p>'
        +'<button type="button" class="btn-sec" onclick="_muDescontarFianza(\''+id+'\')">'+ico('lock')+' Descontar '+fmtF(c.importe)+' de la fianza</button>';
    }else h+='<p class="d-hint">'+esc(c.motivo)+'</p>';
  }
  h+='<div class="mu-acts mu-fin"><button type="button" class="btn-sec" onclick="_muOpenForm(\''+id+'\')">'+ico('edit')+' Editar</button>'
    +'<button type="button" class="btn-dang" onclick="_muDelete(\''+id+'\')">'+ico('trash')+' Eliminar</button></div></div>';
  return h;
}
function _muSetEstado(id,st){
  const f=_muGet(id);if(!f||!MU_ESTADOS.includes(st)||f.status===st)return;
  f.status=st;f.updatedAt=new Date().toISOString();save();
  const sc=document.getElementById('SC');if(sc&&sc.querySelector('.mu-det'))openSheet(_muDetHtml(f));
  _muRefresh();
}
async function _muDelete(id){
  const f=_muGet(id);if(!f)return;
  if(!await uiConfirm('¿Eliminar esta multa ('+_muRef(f)+')?'+(f.dep?'\n\nSe descontó de la fianza del alquiler. La fianza no cambia: si hay que devolverla, hazlo desde la ficha del alquiler.':'')))return;
  FN=FN.filter(x=>x!==f);save();closeSheet();_muRefresh();_saveToast('Multa eliminada.','ok');
}

// ── Descuento de la fianza ──
async function _muDescontarFianza(id){
  const f=_muGet(id);if(!f)return;
  const c=_muDepCheck(f);
  if(!c.ok){uiAlert(c.motivo);openSheet(_muDetHtml(f));return;}
  const b=c.x.b,e=c.e,r2=x=>Math.round(x*100)/100,imp=r2(c.importe),nuevo=r2(e.ret+imp);
  const st=nuevo>=e.fz-0.004?'retained':'partial';
  const ref=_muRef(f),motivo=(b.fianzaRetainedReason?String(b.fianzaRetainedReason)+' · ':'')+ref+' descontada de la fianza';
  if(!await uiConfirm('¿Descontar '+fmtF(imp)+' de la fianza de '+(b.clientName||'este alquiler')+'?\n\n'+ref+'\nLa fianza quedará '+(st==='retained'?'retenida entera':'retenida en parte')+' ('+fmtF(Math.min(nuevo,e.fz))+' de '+fmtF(e.fz)+').'))return;
  const pl=_fzCambio(b,st,Math.min(nuevo,e.fz),false);
  if(pl.rec!=null&&!await _bkSetRec(b.id,pl.rec))return;
  b.fianzaStatus=st;b.fianzaRetainedAmount=Math.min(nuevo,e.fz);b.fianzaRetainedReason=motivo.slice(0,300);
  if(!b.fianzaReturnedAt)b.fianzaReturnedAt=new Date().toISOString();
  _fzRetSync(b,'',pl.cc);
  {const cb=_bkCobro(b);if(cb.rec>0){b.cobrado=cb.falta===0;b.paid=b.cobrado;}}
  f.dep={amount:imp,at:todayStr(),prevRet:e.ret,prevSt:e.st||'pending'};f.updatedAt=new Date().toISOString();
  save();_muRefresh();openSheet(_muDetHtml(f));_saveToast('Multa descontada de la fianza: '+fmtF(imp)+'.','ok');
}
async function _muDeshacerFianza(id){
  const f=_muGet(id);if(!f||!f.dep)return;
  const x=_muFindBk(f.bookingId);
  if(!x||x.arch||_ARCH.b.has(f.bookingId)){uiAlert('El alquiler vinculado no está disponible para cambiar su fianza (archivado o no encontrado). Se quita solo la marca de la multa.');f.dep=null;save();openSheet(_muDetHtml(f));_muRefresh();return;}
  const b=x.b,e=_muFzEstado(b),r2=v=>Math.round(v*100)/100;
  if(!await uiConfirm('¿Deshacer el descuento de '+fmtF(f.dep.amount)+' de la fianza?\n\nLo retenido de la fianza bajará en ese importe.'))return;
  if(e.st==='retained'||e.st==='partial'){
    const nuevo=r2(Math.max(0,e.ret-f.dep.amount));
    const st=nuevo>0?'partial':'pending';
    const pl=_fzCambio(b,st,nuevo,false);
    if(pl.rec!=null&&!await _bkSetRec(b.id,pl.rec))return;
    b.fianzaStatus=st;
    if(st==='partial'){b.fianzaRetainedAmount=nuevo;}else{delete b.fianzaRetainedAmount;delete b.fianzaReturnedAt;}
    if(typeof b.fianzaRetainedReason==='string'){const r=b.fianzaRetainedReason.split(' · ').filter(s=>!s.includes(_muRef(f)+' descontada de la fianza')).join(' · ');if(st==='pending')delete b.fianzaRetainedReason;else b.fianzaRetainedReason=r;}
    _fzRetSync(b,'',pl.cc);
    {const cb=_bkCobro(b);if(cb.rec>0){b.cobrado=cb.falta===0;b.paid=b.cobrado;}}
  }
  f.dep=null;f.updatedAt=new Date().toISOString();
  save();_muRefresh();openSheet(_muDetHtml(f));_saveToast('Descuento de la fianza deshecho.','ok');
}

// ── Identificación del conductor ──
function _muDatos(f){
  const x=_muFindBk(f.bookingId),b=x?x.b:null,v=(x&&x.v)||_muVeh(f.vehicleId)||{};
  let cl=null;if(b){try{cl=_clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id);}catch(e){cl=null;}}
  const g=(a,k)=>a&&typeof a[k]==='string'?a[k].trim():'';
  const p=b?_muPeriodo(b):null;
  return {f:f,b:b,x:x,
    nombre:b?(g(b,'clientName')||g(cl,'name')):'',
    dni:g(b,'clientDni')||g(cl,'dni'),
    carnet:g(b,'clientLicense')||g(cl,'license'),
    direccion:g(b,'clientAddress')||g(cl,'address'),
    telefono:g(b,'clientPhone')||g(cl,'phone'),
    email:g(b,'clientEmail')||g(cl,'email'),
    extra:b&&b.hasExtraDriver&&g(b,'extraDriverName')?{nombre:g(b,'extraDriverName'),dni:g(b,'extraDriverDni'),carnet:g(b,'extraDriverLicense')}:null,
    matricula:String(v.plate||f.plate||''),
    coche:[v.make,v.model||v.name].filter(Boolean).join(' ')||String(v.name||''),
    periodo:p};
}
function _muTexto(f){
  const D=_muDatos(f),L=[];
  L.push('IDENTIFICACIÓN DEL CONDUCTOR');
  L.push('');
  L.push('INFRACCIÓN');
  L.push('Fecha: '+fmtDMY(f.date)+(f.time?'  Hora: '+f.time:''));
  if(f.expediente)L.push('Expediente: '+f.expediente);
  if(f.organismo)L.push('Organismo: '+f.organismo);
  L.push('Vehículo: '+(D.matricula||'—')+(D.coche?' · '+D.coche:''));
  L.push('');
  L.push('CONDUCTOR');
  if(!D.b)L.push('Sin conductor vinculado.');
  else{
    L.push('Nombre y apellidos: '+(D.nombre||'—'));
    L.push('DNI/NIE: '+(D.dni||'—'));
    if(D.carnet)L.push('Nº permiso de conducir: '+D.carnet);
    if(D.direccion)L.push('Domicilio: '+D.direccion);
    if(D.telefono)L.push('Teléfono: '+D.telefono);
    if(D.email)L.push('Email: '+D.email);
    if(D.extra)L.push('Conductor adicional: '+D.extra.nombre+(D.extra.dni?' · DNI/NIE '+D.extra.dni:'')+(D.extra.carnet?' · permiso '+D.extra.carnet:''));
    L.push('');
    L.push('PERIODO DEL ALQUILER');
    const p=D.periodo;L.push('Desde: '+fmtDMY(p.sd)+' '+p.st);
    L.push('Hasta: '+fmtDMY(p.ed)+' '+p.et+(p.real?' (devolución real)':''));
  }
  return L.join('\n');
}
async function _muCopiar(id){
  const f=_muGet(id);if(!f)return;
  const t=_muTexto(f);let ok=false;
  try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(t);ok=true;}}catch(e){ok=false;}
  const ta=document.getElementById('muTxt');
  if(!ok&&ta){
    try{ta.hidden=false;ta.value=t;ta.focus();ta.select();ta.setSelectionRange(0,t.length);ok=!!document.execCommand('copy');}catch(e){ok=false;}
  }
  if(ok){if(ta)ta.hidden=true;_saveToast('Datos del conductor copiados.','ok');}
  else if(ta){ta.hidden=false;ta.value=t;try{ta.focus();ta.select();}catch(e){}_saveToast('No se ha podido copiar solo: mantén pulsado el texto y elige «Copiar».','w');}
  else{await uiPrompt('Copia estos datos:',t);}
}
// ── PR 10 · Firma en pantalla del contrato y del acta: sección «Firmas» de la ficha del alquiler y lienzo de firma ──
const FI_NOM={contrato:'Contrato',entrega:'Acta de entrega',devolucion:'Acta de devolución'};
let _fiS=null; // lienzo abierto: {bid, tipo, trazos:[[x,y,…] en px CSS], ver:bool, ro:bool}
// Sección «Firmas» de la ficha: estado de cada documento (firmado + fecha/hora), ver, firmar o volver a firmar
function _fiFichaHtml(b){
  if(!b||!b.id)return '';
  const ro=_fiArch(b)||!!b.cancelled,id=escJs(b.id);
  const tipos=['contrato'];if(b.delivered||_fiGet(b,'entrega'))tipos.push('entrega');if(b.returned||_fiGet(b,'devolucion'))tipos.push('devolucion');
  const rows=tipos.map(t=>{
    const f=_fiGet(b,t);
    const chip=f?'<span class="chip chip-ok">Firmado</span>':'<span class="chip chip-gray">Sin firmar</span>';
    const meta=f?'Firmado el '+_fiCuando(f.at):'Todavía sin firma en pantalla';
    let btns='';
    if(f)btns+='<button type="button" class="btn-sec" onclick="_fiVer(\''+id+'\',\''+t+'\')">'+ico('eye')+' Ver firma</button>';
    if(!ro)btns+=f?'<button type="button" class="btn-sec" onclick="_fiFirmar(\''+id+'\',\''+t+'\',1)">'+ico('edit')+' Volver a firmar</button>'
      :'<button type="button" class="btn-sec" onclick="_fiFirmar(\''+id+'\',\''+t+'\')">'+ico('edit')+' Firmar</button>';
    return '<div class="fi-r" data-fi="'+t+'"><div class="fi-t"><div class="t">'+ico('doc')+' '+FI_NOM[t]+'</div>'+chip+'</div>'
      +'<div class="s">'+esc(meta)+'</div>'+(btns?'<div class="fi-b">'+btns+'</div>':'')+'</div>';
  }).join('');
  return '<section class="al-s" id="fiSec" data-bid="'+esc(b.id)+'"><div class="al-h"><h3>Firmas</h3></div>'+rows
    +(ro?'<p class="d-hint">'+(_fiArch(b)?'Alquiler del historial archivado (solo lectura): las firmas se pueden ver y salen en los PDF, pero no se pueden cambiar.':'Alquiler cancelado: las firmas no se pueden cambiar.')+'</p>':'')
    +'</section>';
}
function _fiVB(bid){return typeof _fxVB==='function'?_fxVB(bid):null;}
// Abre el lienzo para firmar (otra = volver a firmar: pide confirmación antes de sustituir la firma guardada)
async function _fiFirmar(bid,tipo,otra){
  const vb=_fiVB(bid);if(!vb||!FI_TIPOS.includes(tipo))return;
  const b=vb.b;
  if(_fiArch(b)){uiAlert('Este alquiler está en el historial archivado, que es solo de lectura: no se puede firmar.');return;}
  if(b.cancelled){uiAlert('Este alquiler está cancelado: no se puede firmar.');return;}
  const f=_fiGet(b,tipo);
  if(f&&!await uiConfirm('El '+FI_NOM[tipo].toLowerCase()+' ya está firmado ('+_fiCuando(f.at)+').\n\n¿Volver a firmar? La firma guardada se sustituirá por la nueva.'))return;
  _fiOpen(bid,tipo,false);
}
function _fiVer(bid,tipo){const vb=_fiVB(bid);if(!vb||!_fiGet(vb.b,tipo))return;_fiOpen(bid,tipo,true);}
function _fiOpen(bid,tipo,ver){
  _fiClose();
  const vb=_fiVB(bid);if(!vb)return;
  const b=vb.b,ro=_fiArch(b)||!!b.cancelled;
  _fiS={bid:bid,tipo:tipo,trazos:[],ver:!!ver,ro:ro,cur:null};
  const ov=document.createElement('div');ov.id='fiOv';ov.className='fi-ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','fiTit');
  const quien=[b.clientName||'',vb.v.plate||''].filter(Boolean).join(' · ');
  let acts;
  if(ver)acts='<button type="button" class="btn-sec" id="fiCerrar" onclick="_fiClose()">Cerrar</button>'+(ro?'':'<button type="button" class="btn-pri" id="fiOtra" onclick="_fiOtra()">'+ico('edit')+' Volver a firmar</button>');
  else acts='<button type="button" class="btn-sec" id="fiCancelar" onclick="_fiClose()">Cancelar</button><button type="button" class="btn-sec" id="fiLimpiar" onclick="_fiLimpiar()">Limpiar</button><button type="button" class="btn-pri" id="fiGuardar" onclick="_fiGuardar()">'+ico('check')+' Guardar</button>';
  const f=ver?_fiGet(b,tipo):null;
  ov.innerHTML='<div class="fi-box">'
    +'<div class="fi-h"><div><div class="q ac" id="fiTit">'+(ver?'Firma · ':'Firmar · ')+esc(FI_NOM[tipo])+'</div><div class="fi-sub">'+esc(quien)+'</div></div>'
    +'<button type="button" class="fi-x" aria-label="Cerrar" onclick="_fiClose()">✕</button></div>'
    +(ver?'<p class="fi-p">Firmado el '+esc(_fiCuando(f.at))+'</p>':'<p class="fi-p">Firma del cliente con el dedo, el lápiz o el ratón dentro del recuadro.</p>')
    +'<div class="fi-pad"><canvas id="fiCv" aria-label="Lienzo de firma"></canvas>'+(ver?'':'<span class="fi-line" aria-hidden="true"></span><span class="fi-hint" id="fiHint" aria-hidden="true">Firme aquí</span>')+'</div>'
    +'<p class="fi-w" id="fiW" role="alert" hidden></p>'
    +'<div class="fi-acts'+(ver?' fi-acts2':'')+'">'+acts+'</div></div>';
  document.body.appendChild(ov);
  document.documentElement.classList.add('fi-lock');
  const cv=ov.querySelector('#fiCv');
  if(!ver){
    cv.addEventListener('pointerdown',_fiDown);cv.addEventListener('pointermove',_fiMove);
    cv.addEventListener('pointerup',_fiUp);cv.addEventListener('pointercancel',_fiUp);
    // Refuerzo para navegadores que no respeten touch-action: el dedo sobre el lienzo no desplaza nada
    cv.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
    cv.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
  }
  ov.addEventListener('touchmove',e=>{if(e.target===ov&&e.cancelable)e.preventDefault();},{passive:false});
  _fiResize();
  window.addEventListener('resize',_fiResize);
  setTimeout(()=>{const x=ov.querySelector(ver?'#fiCerrar':'#fiGuardar');try{x&&x.focus({preventScroll:true});}catch(e){}},30);
}
function _fiClose(){
  const ov=document.getElementById('fiOv');if(ov)ov.remove();
  window.removeEventListener('resize',_fiResize);
  document.documentElement.classList.remove('fi-lock');
  _fiS=null;
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('fiOv')){e.stopPropagation();_fiClose();}},true);
async function _fiOtra(){if(!_fiS)return;const s=_fiS;_fiClose();await _fiFirmar(s.bid,s.tipo,1);}
// Tamaño del lienzo según su hueco (nítido en pantallas de alta densidad) y redibujado
function _fiResize(){
  const cv=document.getElementById('fiCv');if(!cv||!_fiS)return;
  const r=cv.getBoundingClientRect(),dpr=Math.min(3,window.devicePixelRatio||1);
  if(r.width<2||r.height<2)return;
  cv.width=Math.round(r.width*dpr);cv.height=Math.round(r.height*dpr);
  _fiS.w=r.width;_fiS.h=r.height;_fiS.dpr=dpr;
  _fiDraw();
}
function _fiDraw(){
  const cv=document.getElementById('fiCv');if(!cv||!_fiS)return;
  const c=cv.getContext('2d'),dpr=_fiS.dpr||1;c.setTransform(dpr,0,0,dpr,0,0);
  c.clearRect(0,0,_fiS.w,_fiS.h);
  c.strokeStyle='#14182e';c.fillStyle='#14182e';c.lineWidth=2.4;c.lineCap='round';c.lineJoin='round';
  if(_fiS.ver){
    const vb=_fiVB(_fiS.bid),f=vb&&_fiGet(vb.b,_fiS.tipo);if(!f)return;
    // Encaja la firma guardada (recortada a su tinta) centrada en el lienzo
    const r=f.r/1000;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    f.p.forEach(s=>{for(let i=0;i<s.length;i+=2){const x=s[i]/1000,y=s[i+1]/1000/r;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}});
    const bw=Math.max(x1-x0,0.01),bh=Math.max(y1-y0,0.01),k=Math.min(_fiS.w*0.86/bw,_fiS.h*0.8/bh,(_fiS.w)/1*1.6);
    const ox=(_fiS.w-bw*k)/2-x0*k,oy=(_fiS.h-bh*k)/2-y0*k;
    f.p.forEach(s=>{
      if(s.length===2){c.beginPath();c.arc(ox+s[0]/1000*k,oy+s[1]/1000/r*k,1.4,0,Math.PI*2);c.fill();return;}
      c.beginPath();c.moveTo(ox+s[0]/1000*k,oy+s[1]/1000/r*k);
      for(let i=2;i<s.length;i+=2)c.lineTo(ox+s[i]/1000*k,oy+s[i+1]/1000/r*k);
      c.stroke();
    });
    return;
  }
  _fiS.trazos.forEach(s=>{
    if(s.length===2){c.beginPath();c.arc(s[0],s[1],1.3,0,Math.PI*2);c.fill();return;}
    c.beginPath();c.moveTo(s[0],s[1]);
    for(let i=2;i<s.length;i+=2)c.lineTo(s[i],s[i+1]);
    c.stroke();
  });
}
function _fiPos(e){const cv=document.getElementById('fiCv'),r=cv.getBoundingClientRect();return [Math.max(0,Math.min(r.width,e.clientX-r.left)),Math.max(0,Math.min(r.height,e.clientY-r.top))];}
function _fiDown(e){
  if(!_fiS||_fiS.ver)return;
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(_fiS.cur!=null)return; // un solo dedo a la vez
  if(e.cancelable)e.preventDefault();
  try{e.target.setPointerCapture(e.pointerId);}catch(x){}
  _fiS.pid=e.pointerId;
  const p=_fiPos(e);_fiS.cur=[p[0],p[1]];_fiS.trazos.push(_fiS.cur);
  _fiAviso('');_fiHint();_fiDraw();
}
function _fiMove(e){
  if(!_fiS||!_fiS.cur||e.pointerId!==_fiS.pid)return;
  if(e.cancelable)e.preventDefault();
  const evs=typeof e.getCoalescedEvents==='function'?(e.getCoalescedEvents()||[]):[];
  (evs.length?evs:[e]).forEach(q=>{
    const p=_fiPos(q),s=_fiS.cur,n=s.length;
    if(n>=2&&Math.hypot(p[0]-s[n-2],p[1]-s[n-1])<0.8)return;
    s.push(p[0],p[1]);
  });
  _fiDraw();
}
function _fiUp(e){if(!_fiS||!_fiS.cur||e.pointerId!==_fiS.pid)return;_fiS.cur=null;_fiS.pid=null;}
function _fiHint(){const h=document.getElementById('fiHint');if(h)h.hidden=!!(_fiS&&_fiS.trazos.length);}
function _fiAviso(t){const w=document.getElementById('fiW');if(!w)return;w.textContent=t||'';w.hidden=!t;}
function _fiLimpiar(){if(!_fiS||_fiS.ver)return;_fiS.trazos=[];_fiS.cur=null;_fiAviso('');_fiHint();_fiDraw();}
// ¿Hay tinta de verdad? (un toque suelto o un trazo minúsculo no cuenta como firma)
function _fiTieneTinta(tr){
  let L=0,n=0;
  tr.forEach(s=>{n+=s.length/2;for(let i=2;i<s.length;i+=2)L+=Math.hypot(s[i]-s[i-2],s[i+1]-s[i-1]);});
  return n>=3&&L>=24;
}
// Simplificación de un trazo (Ramer–Douglas–Peucker), tol en px
function _fiRdp(s,tol){
  const n=s.length/2;if(n<3)return s.slice();
  const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;const st=[[0,n-1]];
  while(st.length){
    const [a,b]=st.pop();let dm=0,im=-1;
    const ax=s[2*a],ay=s[2*a+1],bx=s[2*b],by=s[2*b+1],dx=bx-ax,dy=by-ay,dd=Math.hypot(dx,dy);
    for(let i=a+1;i<b;i++){
      const px=s[2*i],py=s[2*i+1];
      const d=dd<1e-9?Math.hypot(px-ax,py-ay):Math.abs(dy*px-dx*py+bx*ay-by*ax)/dd;
      if(d>dm){dm=d;im=i;}
    }
    if(im>=0&&dm>tol){keep[im]=1;st.push([a,im],[im,b]);}
  }
  const out=[];for(let i=0;i<n;i++)if(keep[i])out.push(s[2*i],s[2*i+1]);
  return out;
}
// Trazos en px → formato compacto {at, r, p}
function _fiCompact(tr,w,h,at){
  const q=(v,m)=>Math.max(0,Math.min(1000,Math.round(v/m*1000)));
  let tol=0.7,p=[];
  for(let intento=0;intento<8;intento++){
    p=tr.filter(s=>s.length>=2).map(s=>{const t=_fiRdp(s,tol),o=[];for(let i=0;i<t.length;i+=2){const x=q(t[i],w),y=q(t[i+1],h);if(o.length>=2&&o[o.length-2]===x&&o[o.length-1]===y)continue;o.push(x,y);}return o;}).filter(o=>o.length>=2);
    const pts=p.reduce((a,s)=>a+s.length/2,0);
    if(p.length<=FI_MAX.trazos&&pts<=FI_MAX.puntos&&JSON.stringify(p).length<=FI_MAX.bytes-80)break;
    tol*=1.6;
  }
  if(p.length>FI_MAX.trazos)p=p.slice(0,FI_MAX.trazos);
  return {at:at,r:Math.round(w/h*1000),p:p};
}
function _fiGuardar(){
  if(!_fiS||_fiS.ver)return;
  if(!_fiTieneTinta(_fiS.trazos)){_fiAviso('No hay ninguna firma: firma dentro del recuadro antes de guardar.');return;}
  const vb=_fiVB(_fiS.bid);if(!vb){_fiClose();return;}
  const b=vb.b;
  if(_fiArch(b)||b.cancelled){uiAlert('Este alquiler no se puede firmar (archivado o cancelado).');_fiClose();return;}
  const f=_fiCompact(_fiS.trazos,_fiS.w,_fiS.h,new Date().toISOString());
  if(!_fiOk(f)){_fiAviso('La firma es demasiado larga para guardarla. Pulsa «Limpiar» y firma otra vez, más sencilla.');return;}
  if(!b.firmas||typeof b.firmas!=='object'||Array.isArray(b.firmas))b.firmas={};
  b.firmas[_fiS.tipo]=f;
  const tipo=_fiS.tipo,bid=_fiS.bid;
  save();
  _fiClose();
  _fiRepintar(bid);
  if(typeof _fxPreRefresh==='function')_fxPreRefresh(bid); // PR 13: «Antes de entregar» refleja el contrato firmado
  _saveToast(FI_NOM[tipo]+': firma guardada.','ok');
}
// Vuelve a pintar la sección «Firmas» de la ficha si sigue abierta
function _fiRepintar(bid){
  const s=document.getElementById('fiSec');if(!s||s.dataset.bid!==bid)return;
  const vb=_fiVB(bid);if(!vb)return;
  const tmp=document.createElement('div');tmp.innerHTML=_fiFichaHtml(vb.b);
  if(tmp.firstElementChild)s.replaceWith(tmp.firstElementChild);
}
// ═══════════════════════════════════════════════════════ PR 12 · CIERRE DE MES CON PROPIETARIOS
// Panel por mes y año (desde Propietarios): cada coche en gestión con su importe a liquidar (mismo cálculo que la liquidación),
// estado del mes (pendiente · generada · enviada · pagada), acciones rápidas (PDF, enviada, pagada, contacto) y resumen del mes.
let _cmYM='';
const CM_LBL={pendiente:'Pendiente',generada:'Generada',enviada:'Enviada',pagada:'Pagada'};
function _cmMesLabel(ym){const m=/^(\d{4})-(\d{2})$/.exec(String(ym||''));return m?MON_ES[+m[2]-1]+' '+m[1]:String(ym||'');}
function _cmShift(ym,n){const [y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+n,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
function openCierreMes(ym){
  const m=safeMonth(ym||'');
  _cmYM=m||_cmYM||_cmShift(todayStr().slice(0,7),-1); // por defecto, el mes anterior (el que se cierra)
  let ov=document.getElementById('cierreOv');
  if(!ov){ov=document.createElement('div');ov.id='cierreOv';ov.className='rp-ov cm-ov';
    ov.style.cssText='position:fixed;inset:0;z-index:450;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;';
    document.body.appendChild(ov);}
  _cmRender();
}
function closeCierreMes(){const ov=document.getElementById('cierreOv');if(ov)ov.remove();}
// Años del selector: desde el primer movimiento o alquiler (también archivado) hasta el año actual, más el año elegido
function _cmAnios(ym){
  const cur=+todayStr().slice(0,4);let min=cur;
  const add=d=>{const y=+String(d||'').slice(0,4);if(y>=2000&&y<min)min=y;};
  (V||[]).forEach(v=>{if(!v)return;(v.bookings||[]).forEach(b=>b&&add(b.startDate));(v.finances||[]).forEach(f=>f&&add(f.date));});
  (BF||[]).forEach(f=>f&&add(f.date));
  const sel=+String(ym||'').slice(0,4);if(sel>=2000&&sel<min)min=sel;
  const max=Math.max(cur,sel||cur),out=[];for(let y=max;y>=min;y--)out.push(y);return out;
}
function _cmSelMes(){const m=document.getElementById('cmMesN'),y=document.getElementById('cmAnio');if(m&&y)_cmSetMes(y.value+'-'+m.value);}
function _cmSetMes(ym){const m=safeMonth(ym||'');if(!m)return;_cmYM=m;_cmRender();}
function _cmMove(n){_cmYM=_cmShift(_cmYM||todayStr().slice(0,7),n);_cmRender();}
function _cmRender(){
  const ov=document.getElementById('cierreOv');if(!ov)return;
  const ym=_cmYM,rows=_cmRows(ym),S=_cmSummary(ym),top=ov.scrollTop;
  const stChip=s=>'<span class="cm-st cm-'+s+'">'+CM_LBL[s]+'</span>';
  let h='<div class="rp-bar cm-bar">'
    +'<button class="d-ib tap44" onclick="closeCierreMes()" aria-label="Volver a propietarios">'+ico('arrow-left')+'</button>'
    +'<div class="rp-tt"><div class="rp-t">Cierre de mes</div><div class="rp-s">'+esc(_cmMesLabel(ym))+'</div></div>'
    +'</div><div class="rp-c cm-c">'
    +'<div class="cm-nav" role="group" aria-label="Mes del cierre">'
    +'<button type="button" class="d-ib tap44" id="cmPrev" onclick="_cmMove(-1)" aria-label="Mes anterior">‹</button>'
    +'<div class="cm-ml"><span class="q">Mes y año</span><div class="cm-sels"><select id="cmMesN" class="d-in" aria-label="Mes" onchange="_cmSelMes()">'+MON_ES.map((n,i)=>'<option value="'+String(i+1).padStart(2,'0')+'"'+(String(i+1).padStart(2,'0')===ym.slice(5)?' selected':'')+'>'+n+'</option>').join('')+'</select>'
    +'<select id="cmAnio" class="d-in" aria-label="Año" onchange="_cmSelMes()">'+_cmAnios(ym).map(y=>'<option value="'+y+'"'+(String(y)===ym.slice(0,4)?' selected':'')+'>'+y+'</option>').join('')+'</select></div>'
    +'<input type="hidden" id="cmMes" value="'+esc(ym)+'"/></div>'
    +'<button type="button" class="d-ib tap44" id="cmNext" onclick="_cmMove(1)" aria-label="Mes siguiente">›</button>'
    +'</div>'
    +'<div class="d-card xl cm-sum" id="cmResumen">'
    +'<div class="d-ch"><span class="q ac">Resumen del mes</span><span class="q">'+esc(_cmMesLabel(ym))+'</span></div>'
    +'<div class="spec c3 cm-sp">'
    +'<div>Faltan por pagar<b id="cmFaltan" class="'+(S.faltan?'cm-warn':'')+'">'+S.faltan+'</b></div>'
    +'<div>Pagadas<b id="cmPagadas" class="cl-in">'+S.pagadas+'</b></div>'
    +'<div>Coches en gestión<b>'+S.total+'</b></div>'
    +'</div>'
    +'<div class="d-tot"><span class="q">Queda por pagar</span><div class="d-n n2'+(S.porPagar>0?'':' c-ok')+'" id="cmPorPagar">'+esc(fmt(S.porPagar))+'</div>'
    +'<p>Total a liquidar del mes: '+esc(fmt(S.importe))+(S.sinGenerar?' · '+S.sinGenerar+' sin generar':'')+'</p></div>'
    +'</div>';
  if(!rows.length){
    h+='<div class="d-empty ow-e" id="cmVacio">'+ico('handshake')+'<h3>Sin coches en gestión</h3><p>Aquí salen los coches en gestión con propietario asignado y su liquidación del mes</p></div>';
  }else{
    h+='<div class="d-sh al-sh"><h2>Liquidaciones</h2><span class="q">'+String(rows.length).padStart(2,'0')+'</span></div><div class="cm-list">';
    let lastOwner=null;
    rows.forEach(r=>{
      const v=r.v,o=r.o,s=r.st.status,ij=escJs(v.id),io=escJs(o.id);
      if(o.id!==lastOwner){
        lastOwner=o.id;
        const n=rows.filter(x=>x.o.id===o.id).length;
        h+='<div class="cm-oh"><span class="q ac">'+esc(o.name)+'</span><span class="q">'+n+' coche'+(n!==1?'s':'')+'</span></div>';
      }
      const ph=_waNum(o.phone),em=String(o.email||'').trim(),emOk=/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(em);
      const fecha=r.st.date?' el '+fmtDMY(r.st.date):'';
      h+='<div class="d-card cm-row" data-vid="'+esc(v.id)+'" data-st="'+s+'">'
        +'<div class="cm-hd"><div class="cm-vn"><span class="dh-cl"><i class="dh-dot"'+(v.color?' style="background:'+safeColor(v.color)+'"':'')+'></i><span class="d-ct ow-vn">'+esc(v.name)+'</span></span>'
        +'<div class="d-meta">'+esc(v.plate||'')+' · comisión '+_fmtPct(v.commission==null||v.commission===''?30:Number(v.commission))+'%</div></div>'
        +'<div class="cm-amt"><b>'+esc(fmt(r.amount))+'</b><span class="mono2">a liquidar</span></div></div>'
        +'<div class="cm-stl">'+stChip(s)+(s!=='pendiente'?'<span class="cm-dt">'+esc((s==='pagada'?'Pagada':'Estado desde')+fecha)+'</span>':'')+'</div>'
        +(r.st.note?'<p class="d-hint cm-note">'+ico('edit')+' '+esc(r.st.note)+'</p>':'')
        +'<div class="cm-acts">'
        +'<button type="button" class="btn-sec tap44 cm-pdf" onclick="cmPdf(\''+io+'\',\''+escJs(ym)+'\')" aria-label="PDF de la liquidación de '+esc(o.name)+'">'+ico('doc')+' PDF</button>'
        +'<button type="button" class="btn-sec tap44 cm-send" onclick="_pdfSend(\'lq\',\''+io+'\',\''+escJs(ym)+'\')" aria-label="Enviar el PDF de la liquidación de '+esc(o.name)+'">'+ico('send')+' Enviar PDF</button>'
        +(s!=='enviada'&&s!=='pagada'?'<button type="button" class="btn-sec tap44 cm-env" onclick="cmEstado(\''+ij+'\',\''+escJs(ym)+'\',\'enviada\')">'+ico('check-circle')+' Marcar enviada</button>':'')
        +(s!=='pagada'?'<button type="button" class="btn-pri tap44 cm-pay" onclick="cmPagarSheet(\''+ij+'\',\''+escJs(ym)+'\')">'+ico('coins')+' Marcar pagada</button>':'')
        +'<button type="button" class="btn-sec tap44 cm-chg" onclick="cmEstadoSheet(\''+ij+'\',\''+escJs(ym)+'\')">'+ico('edit')+' Cambiar estado</button>'
        +'</div>'
        +((ph||emOk)?'<div class="cm-ct" aria-label="Contacto con '+esc(o.name)+'">'
          +(ph?'<a class="btn-sec tap44" href="tel:+'+ph+'" aria-label="Llamar a '+esc(o.name)+'">'+ico('call')+' Llamar</a>'
              +'<button type="button" class="btn-sec tap44" onclick="_waPick(\'o\',\''+io+'\')" aria-label="WhatsApp a '+esc(o.name)+'">'+ico('chat')+' WhatsApp</button>':'')
          +(emOk?'<a class="btn-sec tap44" href="mailto:'+esc(em)+'?subject='+encodeURIComponent('Liquidación '+_cmMesLabel(ym)+' · '+(v.name||''))+'" aria-label="Email a '+esc(o.name)+'">'+ico('mail')+' Email</a>':'')
          +'</div>':'<p class="d-hint cm-noct">Sin datos de contacto del propietario</p>')
        +'</div>';
    });
    h+='</div>';
  }
  h+='<p class="rp-ft">Al generar el PDF de la liquidación de un mes, si estaba pendiente pasa a «Generada». DEIROS Fleet</p></div>';
  ov.innerHTML=h;ov.scrollTop=top;
}
// PDF de la liquidación mensual del propietario (el mismo de siempre); al generarse, pendiente → generada
async function cmPdf(ownerId,ym){try{await dlOwnerReport(ownerId,ym);}catch(e){}}
function cmEstado(vid,ym,st,date,note){
  ym=safeMonth(ym);const v=V.find(x=>x.id===vid);
  if(!ym||!v||!CM_ESTADOS.includes(st))return;
  const k=_cmKey(vid,ym),prev=_cmGet(vid,ym);
  if(st==='pendiente')delete OC[k];
  else{
    let dt=date!=null?safeDate(date):'';
    if(!dt)dt=(prev.status===st&&prev.date)?prev.date:todayStr();
    const nt=note!=null?String(note).trim().slice(0,500):(prev.note||'');
    OC[k]={status:st,date:dt,note:nt};
  }
  save();_cmRefresh();
}
function cmPagarSheet(vid,ym){
  const v=V.find(x=>x.id===vid);if(!v)return;
  const o=OW.find(x=>x.id===v.ownerId)||{name:''},st=_cmGet(vid,ym);
  const amt=_cmSettle(v,ym).toOwner;
  openSheet('<div class="stitle">'+ico('coins')+' Marcar como pagada</div>'
    +'<div class="ssub">'+esc(o.name)+' · '+esc(v.name)+' · '+esc(_cmMesLabel(ym))+'</div>'
    +'<div class="cm-paybox"><span class="q">Importe a liquidar</span><b>'+esc(fmt(amt))+'</b></div>'
    +'<div class="d-f"><label class="q" for="cmPayDate">Fecha del pago</label><input type="date" id="cmPayDate" class="d-in" value="'+esc(st.status==='pagada'&&st.date?st.date:todayStr())+'"/></div>'
    +'<div class="d-f"><label class="q" for="cmPayNote">Nota (opcional)</label><input type="text" id="cmPayNote" class="d-in" maxlength="500" value="'+esc(st.note||'')+'" placeholder="Referencia de la transferencia, comentario…"/></div>'
    +'<p class="d-hint cm-msg" id="cmPayMsg" role="alert"></p>'
    +'<div class="d-acts al-end"><button class="btn-pri tap44" id="cmPayOk" onclick="cmPagarOk(\''+escJs(vid)+'\',\''+escJs(ym)+'\')">'+ico('check-circle')+' Guardar como pagada</button>'
    +'<button class="btn-txt tap44" onclick="closeSheet()">Cancelar</button></div>');
}
function cmPagarOk(vid,ym){
  const dEl=document.getElementById('cmPayDate'),nEl=document.getElementById('cmPayNote'),msg=document.getElementById('cmPayMsg');
  const dt=dEl?safeDate(dEl.value):'';
  if(!dt){if(msg)msg.textContent='Indica la fecha del pago.';return;}
  cmEstado(vid,ym,'pagada',dt,nEl?nEl.value:'');
  closeSheet();
  _saveToast('Liquidación marcada como pagada','ok');
}
function cmEstadoSheet(vid,ym){
  const v=V.find(x=>x.id===vid);if(!v)return;
  const o=OW.find(x=>x.id===v.ownerId)||{name:''},st=_cmGet(vid,ym),ij=escJs(vid),yj=escJs(ym);
  openSheet('<div class="stitle">'+ico('edit')+' Estado de la liquidación</div>'
    +'<div class="ssub">'+esc(o.name)+' · '+esc(v.name)+' · '+esc(_cmMesLabel(ym))+' · ahora: '+CM_LBL[st.status]+'</div>'
    +'<div class="cm-sts" role="group" aria-label="Estado">'+CM_ESTADOS.map(s=>'<button type="button" class="btn-sec tap44 cm-sb'+(s===st.status?' on':'')+'" data-st="'+s+'" aria-pressed="'+(s===st.status)+'" onclick="cmEstadoElegir(\''+s+'\')">'+CM_LBL[s]+'</button>').join('')+'</div>'
    +'<input type="hidden" id="cmStSel" value="'+st.status+'"/>'
    +'<div class="d-f"><label class="q" for="cmStDate">Fecha del estado</label><input type="date" id="cmStDate" class="d-in" value="'+esc(st.date||todayStr())+'"/></div>'
    +'<div class="d-f"><label class="q" for="cmStNote">Nota (opcional)</label><input type="text" id="cmStNote" class="d-in" maxlength="500" value="'+esc(st.note||'')+'" placeholder="Referencia, comentario…"/></div>'
    +'<p class="d-hint">Si te equivocaste, puedes volver a un estado anterior (por ejemplo, de pagada a enviada o a pendiente).</p>'
    +'<div class="d-acts al-end"><button class="btn-pri tap44" id="cmStOk" onclick="cmEstadoOk(\''+ij+'\',\''+yj+'\')">Guardar estado</button>'
    +'<button class="btn-txt tap44" onclick="closeSheet()">Cancelar</button></div>');
}
function cmEstadoElegir(s){
  const sel=document.getElementById('cmStSel');if(sel)sel.value=s;
  document.querySelectorAll('#SC .cm-sb').forEach(b=>{const on=b.dataset.st===s;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
}
function cmEstadoOk(vid,ym){
  const sel=document.getElementById('cmStSel'),dEl=document.getElementById('cmStDate'),nEl=document.getElementById('cmStNote');
  const st=sel?sel.value:'';if(!CM_ESTADOS.includes(st))return;
  if(st==='pendiente'){const k=_cmKey(vid,ym);delete OC[k];save();_cmRefresh();}
  else cmEstado(vid,ym,st,dEl?dEl.value:null,nEl?nEl.value:'');
  closeSheet();
}

// ── PR 14 · Entregas y devoluciones en el calendario del móvil (.ics) ─────────────────────────────
// Descarga archivos iCalendar (RFC 5545) con la entrega y la devolución de un alquiler, o con todas las próximas
// entregas y devoluciones. Solo lee los datos: no cambia Firebase ni la copia v4.
// PRIVACIDAD: en el .ics nunca van el DNI/NIE, el nº de carnet ni la dirección del cliente (si aparecieran escritos
// en las notas o en un lugar, se tapan).
const _ICS_DUR=45;          // duración de cada evento (minutos)
const _ICS_HORA='10:00';    // hora por defecto si el alquiler no tiene hora
const _ICS_AVISO='-PT60M';  // aviso 1 hora antes
const _ICS_TAP='[dato oculto]';
// Escapado de valores TEXT (RFC 5545 §3.3.11): \ ; , y saltos de línea
function _icsEsc(s){
  return String(s==null?'':s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r\n|\r|\n/g,'\\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'');
}
// Plegado de líneas a 75 octetos como máximo (RFC 5545 §3.1), sin partir un carácter UTF-8
function _icsFold(line){
  const enc=new TextEncoder();
  if(enc.encode(line).length<=75)return line;
  const out=[];let cur='',n=0,lim=75;
  for(const ch of line){
    const w=enc.encode(ch).length;
    if(n+w>lim){out.push(cur);cur=' ';n=1;lim=75;}
    cur+=ch;n+=w;
  }
  out.push(cur);
  return out.join('\r\n');
}
function _icsStamp(d){const p=n=>String(n).padStart(2,'0');d=d||new Date();return d.getUTCFullYear()+p(d.getUTCMonth()+1)+p(d.getUTCDate())+'T'+p(d.getUTCHours())+p(d.getUTCMinutes())+p(d.getUTCSeconds())+'Z';}
// UID estable y determinista por alquiler y tipo de evento: al reimportar se actualiza en vez de duplicarse
function _icsUid(bid,tipo){return 'deiros-'+String(bid==null?'':bid).replace(/[^A-Za-z0-9._-]/g,'_')+'-'+tipo+'@deiros.net';}
function _icsDT(fecha,hora,masMin){
  const f=safeDate(fecha);if(!f)return '';
  const [y,m,d]=f.split('-').map(Number),[hh,mm]=hora.split(':').map(Number);
  const t=new Date(Date.UTC(y,m-1,d,hh,mm+(masMin||0)));
  const p=n=>String(n).padStart(2,'0');
  return ''+t.getUTCFullYear()+p(t.getUTCMonth()+1)+p(t.getUTCDate())+'T'+p(t.getUTCHours())+p(t.getUTCMinutes())+'00';
}
function _icsFind(bid){
  let r=null;
  (V||[]).forEach(v=>{if(!v)return;(v.bookings||[]).forEach(b=>{if(b&&b.id===bid&&!r)r={v:v,b:b};});});
  if(!r)Object.keys(_archOrph||{}).forEach(y=>{(_archOrph[y]||[]).forEach(v=>{if(!v)return;(v.bookings||[]).forEach(b=>{if(b&&b.id===bid&&!r)r={v:v,b:b};});});});
  return r;
}
function _icsCliente(b){try{return _clFind({name:b.clientName,dni:b.clientDni,phone:b.clientPhone},b.id)||null;}catch(e){return null;}}
function _icsTel(b){try{return String(_waPhB(b)||'').trim();}catch(e){return String(b.clientPhone||'').trim();}}
// Datos personales que no deben salir en el .ics
function _icsPrivados(b){
  const L=[b.clientDni,b.extraDriverDni,b.extraDriverLicense,b.clientLicense,b.clientAddress];
  const cl=_icsCliente(b);if(cl)L.push(cl.dni,cl.license,cl.address);
  const ex=b.extraDriverId?(CL||[]).find(c=>c&&c.id===b.extraDriverId):null;if(ex)L.push(ex.dni,ex.license,ex.address);
  (CL||[]).forEach(c=>{if(c)L.push(c.dni,c.license,c.address);}); // también los de cualquier ficha, por si están escritos en las notas
  return L.map(x=>String(x==null?'':x).trim()).filter(x=>x.replace(/[^A-Za-z0-9]/g,'').length>=5);
}
function _icsTapar(s,priv){
  s=String(s==null?'':s);
  priv.forEach(p=>{
    const re=new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/[\s.\-]+/g,'[\\s.\\-]*'),'gi');
    s=s.replace(re,_ICS_TAP);
  });
  // Cualquier cosa con forma de DNI (8 cifras + letra) o NIE (X/Y/Z + 7 cifras + letra)
  s=s.replace(/\b(?:\d{8}|[XYZ][\s.\-]?\d{7}|[XYZ]\d[\s.\-]?\d{6})[\s.\-]?[A-Za-z]\b/gi,_ICS_TAP);
  return s;
}
function _icsCoche(v){v=v||{};const n=String(v.name||v.model||'Coche').trim();return n+(v.plate?' ('+String(v.plate).trim()+')':'');}
// Un VEVENT. tipo: 'entrega' | 'devolucion'
function _icsEvento(v,b,tipo,stamp){
  const dev=tipo==='devolucion',priv=_icsPrivados(b),tap=s=>_icsTapar(s,priv);
  const fecha=dev?b.endDate:b.startDate,hora=safeTime(dev?b.endTime:b.startTime)||_ICS_HORA;
  const lugar=tap(String((dev?(b.returnPlace||b.deliveryPlace):b.deliveryPlace)||'').trim());
  const cliente=tap(String(b.clientName||'').trim())||'Sin cliente';
  const tel=tap(_icsTel(b));
  const coche=tap(_icsCoche(v));
  const rotulo=dev?'Devolución':'Entrega';
  const desc=[rotulo+' de '+coche,'Cliente: '+cliente];
  if(tel)desc.push('Teléfono: '+tel);
  desc.push((dev?'Devolución: ':'Entrega: ')+fmtDMY(fecha)+' '+hora);
  desc.push((dev?'Entrega: ':'Devolución: ')+fmtDMY(dev?b.startDate:b.endDate)+(safeTime(dev?b.startTime:b.endTime)?' '+safeTime(dev?b.startTime:b.endTime):''));
  if(lugar)desc.push('Lugar: '+lugar);
  const notas=tap(String(b.notes||'').trim());
  if(notas)desc.push('Notas: '+notas);
  const L=['BEGIN:VEVENT','UID:'+_icsUid(b.id,tipo),'DTSTAMP:'+stamp,
    'DTSTART:'+_icsDT(fecha,hora,0),'DTEND:'+_icsDT(fecha,hora,_ICS_DUR),
    'SUMMARY:'+_icsEsc(rotulo+' · '+coche+' — '+cliente)];
  if(lugar)L.push('LOCATION:'+_icsEsc(lugar));
  L.push('DESCRIPTION:'+_icsEsc(desc.join('\n')),'STATUS:CONFIRMED','TRANSP:OPAQUE',
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+_icsEsc(rotulo+' · '+coche+' — '+cliente),'TRIGGER:'+_ICS_AVISO,'END:VALARM',
    'END:VEVENT');
  return L;
}
function _icsCalendario(eventos,nombre){
  const stamp=_icsStamp();
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DEIROS//Entregas y devoluciones//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'+_icsEsc(nombre||'DEIROS · Entregas y devoluciones')];
  eventos.forEach(e=>{L.push(..._icsEvento(e.v,e.b,e.tipo,stamp));});
  L.push('END:VCALENDAR');
  return L.map(_icsFold).join('\r\n')+'\r\n';
}
function _icsDescargar(texto,nombre){
  const blob=new Blob([texto],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download=nombre;a.rel='noopener';
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},2000);
}
function _icsNombreFichero(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'alquiler';}
// Botón «Añadir al calendario» de la ficha del alquiler
function _icsExportBooking(bid){
  const x=_icsFind(bid);
  if(!x){_saveToast('No se encontró el alquiler.','warn');return false;}
  if(x.b.cancelled||x.b.cancellation){_saveToast('Este alquiler está cancelado: no se añade al calendario.','warn');return false;}
  if(!safeDate(x.b.startDate)||!safeDate(x.b.endDate)){_saveToast('El alquiler no tiene fechas válidas.','warn');return false;}
  const txt=_icsCalendario([{v:x.v,b:x.b,tipo:'entrega'},{v:x.v,b:x.b,tipo:'devolucion'}],'DEIROS · '+(x.b.clientName||'Alquiler'));
  _icsDescargar(txt,'deiros-'+_icsNombreFichero((x.v&&x.v.plate)||'')+'-'+_icsNombreFichero(x.b.clientName||x.b.id)+'.ics');
  _saveToast('Calendario descargado: ábrelo para añadir la entrega y la devolución.','ok');
  return true;
}
// Próximas entregas y devoluciones: alquileres activos (en curso o sin devolver) y próximos; nunca cancelados ni terminados.
// La entrega solo si es hoy o después; la devolución siempre que el alquiler siga activo o sea próximo (si está atrasada, también).
function _icsProximos(){
  const hoy=todayStr(),out=[],seen=new Set();
  (V||[]).forEach(v=>{
    if(!v||v.archived)return;
    (v.bookings||[]).forEach(b=>{
      if(!b||!b.id||seen.has(b.id))return;
      if(b.cancelled||b.cancellation||b.returned)return;
      const sd=safeDate(b.startDate),ed=safeDate(b.endDate);if(!sd||!ed)return;
      if(ed<sd)return;
      seen.add(b.id);
      if(sd>=hoy)out.push({v:v,b:b,tipo:'entrega',f:sd,h:safeTime(b.startTime)||_ICS_HORA});
      if(sd>=hoy||sd<=hoy)out.push({v:v,b:b,tipo:'devolucion',f:ed,h:safeTime(b.endTime)||_ICS_HORA});
    });
  });
  out.sort((a,c)=>a.f.localeCompare(c.f)||a.h.localeCompare(c.h)||(a.tipo==='entrega'?-1:1));
  return out;
}
function _icsExportUpcoming(){
  const E=_icsProximos();
  if(!E.length){_saveToast('No hay próximas entregas ni devoluciones que añadir al calendario.','warn');return 0;}
  _icsDescargar(_icsCalendario(E,'DEIROS · Próximas entregas y devoluciones'),'deiros-proximas-entregas-devoluciones-'+todayStr()+'.ics');
  _saveToast('Calendario descargado: '+E.length+(E.length===1?' evento':' eventos')+' (entregas y devoluciones).','ok');
  return E.length;
}
function _icsBulkBtnHtml(){
  return '<div class="ics-bulk"><button type="button" class="btn-sec tap44" id="icsBulkBtn" onclick="_icsExportUpcoming()">'+ico('calendar')+' Exportar entregas y devoluciones al calendario</button>'
    +'<p class="d-hint ics-hint">Descarga un archivo .ics con las próximas entregas y devoluciones para abrirlo en el calendario del móvil.</p></div>';
}

// ── PR 16 · Pantallas de tarifas por temporada y tarifa propia del coche ──
function _rsPctTxt(p){const n=String(Math.round(p*100)/100).replace('.',',');return (p>0?'+':'')+n+' %';}
function _rsNum(v){const t=String(v==null?'':v).trim().replace(',','.').replace('%','').trim();if(!t||!/^[-+]?\d*\.?\d+$/.test(t))return NaN;return Number(t);}
function openRateSeasons(){
  const L=_rsList().slice().sort((a,b)=>a.from<b.from?-1:a.from>b.from?1:0),n2=x=>String(Math.round(x*100)/100).replace('.',',');
  const gen=[['Turismo',TARIFA.turismo],['Furgoneta',TARIFA.furgoneta]].map(([k,T])=>'<div class="tse-g"><b>'+k+'</b><span>'+T.tramos.map((t,i)=>{const nx=T.tramos[i+1];return (nx?t.d+'–'+(nx.d-1):t.d+'–29')+' días: '+n2(t.pd)+' €/día';}).join(' · ')+' · 30 días: '+T.mes+' €</span></div>').join('');
  const lista=L.length?L.map(s=>'<div class="tse-i" data-id="'+esc(s.id)+'"><div class="tse-t"><span>'+esc(s.name)+'</span><b class="'+(s.pct<0?'ts-dn':'ts-up')+'">'+esc(_rsPctTxt(s.pct))+'</b></div>'
    +'<div class="tse-m">Del '+esc(fmtDMY(s.from))+' al '+esc(fmtDMY(s.to))+'</div>'
    +'<div class="dc-a"><button type="button" class="dc-b" onclick="_rsForm(\''+escJs(s.id)+'\')" aria-label="'+esc('Editar '+s.name)+'">'+ico('edit')+'Editar</button>'
    +'<button type="button" class="dc-b err" onclick="_rsDel(\''+escJs(s.id)+'\')" aria-label="'+esc('Eliminar '+s.name)+'">'+ico('trash')+'Eliminar</button></div></div>').join('')
    :'<p class="d-hint dc-mb">Todavía no hay temporadas. Sin temporadas se aplica la tarifa de siempre.</p>';
  openSheet('<div class="tse" id="tsSec"><div class="stitle">Tarifas y temporadas</div><div class="ssub">Precios con IVA incluido</div>'
    +'<div class="al-h"><h3>Tarifa general por tramos</h3></div><div class="tse-gl">'+gen+'</div>'
    +'<p class="d-hint dc-mb">Cada coche puede tener su propia tarifa en su ficha (Flota → Info → Tarifa de este coche).</p>'
    +'<div class="al-h"><h3>Temporadas</h3><span class="q">'+L.length+'</span></div>'
    +'<p class="d-hint dc-mb">En cada día de una temporada, el precio de ese día sube o baja el porcentaje indicado. Si un alquiler cruza varias temporadas, se calcula día a día. Si dos temporadas coinciden un mismo día, se aplica la de mayor ajuste.</p>'
    +'<div class="tse-l">'+lista+'</div>'
    +'<div class="d-acts al-end"><button type="button" class="btn-pri" onclick="_rsForm()">'+ico('plus')+' Añadir temporada</button><button type="button" class="btn-txt" onclick="closeSheet()">Cerrar</button></div></div>');
}
function _rsForm(id){
  const s=id?_rsList().find(x=>x.id===id):null;
  openSheet('<div class="tse" id="tsForm"><div class="stitle">'+(s?'Editar temporada':'Nueva temporada')+'</div>'
    +'<div class="d-f"><label class="q" for="tsName">Nombre</label><input id="tsName" maxlength="60" autocomplete="off" placeholder="Ej: Verano, Semana Santa, Navidad" value="'+esc(s?s.name:'')+'"/></div>'
    +'<div class="d-2"><div class="d-f"><label class="q" for="tsFrom">Desde</label><input id="tsFrom" type="date" value="'+esc(s?s.from:'')+'"/></div>'
    +'<div class="d-f"><label class="q" for="tsTo">Hasta (incluido)</label><input id="tsTo" type="date" value="'+esc(s?s.to:'')+'"/></div></div>'
    +'<div class="d-f"><label class="q" for="tsPct">Ajuste de precio (%)</label><div class="al-suf"><input id="tsPct" type="text" inputmode="decimal" autocomplete="off" placeholder="Ej: 25 o -10" value="'+esc(s?String(s.pct).replace('.',','):'')+'"/><span>%</span></div>'
    +'<div class="d-hint">Positivo: recargo (25 = +25 %). Negativo: descuento (-10 = −10 %). Entre −90 % y +300 %.</div></div>'
    +'<p class="dc-err" id="tsErr" role="alert" style="display:none;color:var(--red);font-size:13px"></p>'
    +'<div class="d-acts al-end"><button type="button" class="btn-pri" onclick="_rsSave(\''+escJs(s?s.id:'')+'\')">'+ico('save')+' Guardar temporada</button><button type="button" class="btn-txt" onclick="openRateSeasons()">Cancelar</button></div></div>');
}
function _rsErr(t){const e=document.getElementById('tsErr');if(e){e.textContent=t;e.style.display=t?'block':'none';}}
function _rsSave(id){
  const g=k=>document.getElementById(k),name=(g('tsName')?.value||'').trim(),from=g('tsFrom')?.value||'',to=g('tsTo')?.value||'',pct=_rsNum(g('tsPct')?.value);
  if(!name)return _rsErr('Escribe un nombre para la temporada.');
  if(!_rsDateOk(from)||!_rsDateOk(to))return _rsErr('Elige las fechas «Desde» y «Hasta».');
  if(to<from)return _rsErr('La fecha «Hasta» no puede ser anterior a «Desde».');
  if(!isFinite(pct))return _rsErr('Escribe el ajuste en %, por ejemplo 25 o -10.');
  if(pct<RS_MIN||pct>RS_MAX)return _rsErr('El ajuste tiene que estar entre −90 % y +300 %.');
  if(!Array.isArray(RS))RS=[];
  const o={id:id||uid(),name:name.slice(0,60),from,to,pct:Math.round(pct*100)/100};
  const i=id?RS.findIndex(x=>x&&x.id===id):-1;
  if(i>=0)RS[i]=o;else RS.push(o);
  RS=_rsNorm(RS);save();openRateSeasons();
  if(typeof _saveToast==='function')_saveToast(i>=0?'Temporada guardada.':'Temporada añadida.','ok');
}
async function _rsDel(id){
  const s=_rsList().find(x=>x.id===id);if(!s)return;
  if(!await uiConfirm('¿Eliminar la temporada «'+s.name+'»? Los alquileres ya guardados no cambian.'))return;
  RS=(RS||[]).filter(x=>!(x&&x.id===id));save();openRateSeasons();
}
// Tarifa propia del coche (ficha → Info)
function _vtSecH(v){
  const own=_vehTar(v),A=escJs(v.id),n2=x=>String(Math.round(x*100)/100).replace('.',','),isF=String(v.vehicle_type||'turismo').startsWith('l'),G=isF?TARIFA.furgoneta:TARIFA.turismo;
  const T=own||G,lab=['1–6 días','7–13 días','14–20 días','21–29 días'];
  let h='<div class="vt" id="vtSec" data-vid="'+esc(v.id)+'"><div class="al-h dc-h"><h3>Tarifa de este coche</h3><span class="q">'+(own?'Propia':'General')+'</span></div>';
  h+='<p class="d-hint dc-mb">'+(own?'Este coche usa su propia tarifa por tramos.':'Este coche usa la tarifa general de '+(isF?'furgoneta':'turismo')+'.')+' Precios con IVA incluido.</p>';
  h+='<div class="vt-g">'+lab.map((l,i)=>'<div><span>'+l+'</span><b>'+n2(T.tramos[i].pd)+' €/día</b></div>').join('')+'<div><span>30 días</span><b>'+n2(T.mes)+' €</b></div></div>';
  h+='<div class="dc-a"><button type="button" class="dc-b" onclick="_vtForm(\''+A+'\')">'+ico('edit')+(own?'Editar tarifa propia':'Definir tarifa propia')+'</button>'
    +(own?'<button type="button" class="dc-b" onclick="_vtClear(\''+A+'\')">'+ico('repeat')+'Usar tarifa general</button>':'')+'</div></div>';
  return h;
}
function _vtForm(vid){
  const v=(V||[]).find(x=>x.id===vid);if(!v)return;
  const own=_vehTar(v),isF=String(v.vehicle_type||'turismo').startsWith('l'),G=isF?TARIFA.furgoneta:TARIFA.turismo,T=own||G;
  const lab=['1–6 días (€/día)','7–13 días (€/día)','14–20 días (€/día)','21–29 días (€/día)'],val=x=>String(Math.round(x*100)/100).replace('.',',');
  openSheet('<div class="tse" id="vtForm"><div class="stitle">Tarifa propia</div><div class="ssub">'+esc(v.name)+' · '+esc(v.plate||'')+'</div>'
    +'<p class="d-hint dc-mb">Mismos tramos que la tarifa general. Se parte de '+(own?'la tarifa propia actual':'la tarifa general')+'; cambia los importes que quieras. IVA incluido.</p>'
    +'<div class="d-2">'+lab.map((l,i)=>'<div class="d-f"><label class="q" for="vtP'+i+'">'+l+'</label><input id="vtP'+i+'" type="text" inputmode="decimal" autocomplete="off" value="'+esc(val(T.tramos[i].pd))+'"/></div>').join('')+'</div>'
    +'<div class="d-f"><label class="q" for="vtMes">30 días (€)</label><input id="vtMes" type="text" inputmode="decimal" autocomplete="off" value="'+esc(val(T.mes))+'"/></div>'
    +'<p class="dc-err" id="vtErr" role="alert" style="display:none;color:var(--red);font-size:13px"></p>'
    +'<div class="d-acts al-end"><button type="button" class="btn-pri" onclick="_vtSave(\''+escJs(vid)+'\')">'+ico('save')+' Guardar tarifa propia</button>'
    +(own?'<button type="button" class="btn-sec" onclick="_vtClear(\''+escJs(vid)+'\')">Usar tarifa general</button>':'')
    +'<button type="button" class="btn-txt" onclick="closeSheet()">Cancelar</button></div></div>');
}
function _vtSave(vid){
  const v=(V||[]).find(x=>x.id===vid);if(!v)return;
  const e=document.getElementById('vtErr'),bad=t=>{if(e){e.textContent=t;e.style.display='block';}};
  const pd=[0,1,2,3].map(i=>_rsNum(document.getElementById('vtP'+i)?.value)),mes=_rsNum(document.getElementById('vtMes')?.value);
  if(pd.some(x=>!isFinite(x)||x<0)||!isFinite(mes)||mes<0)return bad('Escribe todos los importes con números iguales o mayores que 0.');
  if(pd.every(x=>x===0)&&mes===0)return bad('Si todos los importes son 0, usa mejor «Usar tarifa general».');
  v.tariff={pd:pd.map(x=>Math.round(x*100)/100),mes:Math.round(mes*100)/100};
  save();closeSheet();if(AV===vid)renderDetail(document.getElementById('PC'));
}
async function _vtClear(vid){
  const v=(V||[]).find(x=>x.id===vid);if(!v)return;
  if(!await uiConfirm('¿Quitar la tarifa propia de «'+v.name+'»? Volverá a usar la tarifa general.'))return;
  delete v.tariff;save();closeSheet();if(AV===vid)renderDetail(document.getElementById('PC'));
}
// PR 16: precio estimado con la tarifa (del coche o general) y temporadas en «Coches libres» (solo fechas: días de calendario)
function _fvTarH(v,s,e){
  try{const tf=_tarifa(s,'',e,'',String(v.vehicle_type||'turismo').startsWith('l'),v);if(!(tf.total>0))return '';
    return '<div class="fv-t"><b>Tarifa estimada: '+esc(fmtF(tf.total))+'</b><span>'+esc(tf.nombre)+' · '+esc(_rentDaysTxt(_rentDays(s,'',e,'')))+'</span></div>';}catch(x){return '';}
}

// ── PR 21 · Paquetes de km extra: selector común (presupuestos, alta/edición del alquiler, contrato y ampliación) ──
// Estado en window._kmUI: {sel:null|km|'unl', touched, old:[extras antiguos de km], oldUnl, days, kmv, quote, q}
function _kmUIInit(src,isQuote){
  const ex=Array.isArray(src&&src.extras)?src.extras:[];
  const old=ex.filter(e=>e&&KM_OLD_IDS.includes(e.id));
  const pk=ex.find(e=>e&&e.id==='exKmPack'),unl=ex.some(e=>e&&e.id==='exKmIlimitados')||!!(src&&src.kmIlimitados);
  let sel=null;if(pk)sel=_kmPackOf({extras:[pk]})||null;else if(unl)sel='unl';
  window._kmUI={sel,touched:false,old,oldUnl:unl&&!pk,days:1,kmv:!!(src&&src.kmV===2),quote:!!isQuote,src:src||null,ext:false};
  return window._kmUI;
}
function _kmUIDays(){
  const S=window._kmUI;if(!S)return 1;
  const g=id=>document.getElementById(id)?.value||'';
  try{
    if(S.quote){const sd=g('qStart'),ed=g('qEnd');if(sd&&ed)return _rentDaysU(_rentDays(sd,safeTime(g('qStartT')),ed,safeTime(g('qEndT'))));}
    if(S.ext){const b=S.src,ne=g('extNewEnd')||b.endDate;return _rentDaysU(_rentDays(b.startDate,safeTime(b.startTime),ne,safeTime(g('extNewTime'))||safeTime(b.endTime)));}
    const sd=g('rSD'),ed=g('rED');
    if(sd&&ed)return _rentDaysU(_rentDays(sd,safeTime(g('rST')),ed,safeTime(g('rET'))));
    if(S.src&&S.src.startDate)return _rentDaysU(_rentDays(S.src.startDate,safeTime(S.src.startTime),S.src.endDate,safeTime(S.src.endTime)));
  }catch(e){}
  return 1;
}
function _kmOldTxt(e){return (e.label||e.id)+(Number(e.amount)>0?' · '+_kmEur(e.amount)+' €':'');}
// HTML del selector. Los botones son <button type="button"> (accesibles con teclado)
function _kmPackHtml(){
  return '<div class="kmp" id="kmPackBox"></div>';
}
function _kmPackRender(){
  const box=document.getElementById('kmPackBox'),S=window._kmUI;if(!box||!S)return;
  const c=_kmCfg(),days=_kmUIDays();S.days=days;
  const unlOk=days>=c.minDays-1e-9||(S.sel==='unl'&&S.oldUnl&&!S.touched);
  const keepOld=S.old.length&&!S.touched;
  let h='<div class="kmp-g" role="group" aria-label="Paquetes de km extra">';
  c.quick.forEach(k=>{const p=_kmPackPrice(k,c);if(!p)return;const on=S.sel===k&&!keepOld;
    h+='<button type="button" class="kmp-b'+(on?' on':'')+'" aria-pressed="'+(on?'true':'false')+'" onclick="_kmPackPick('+k+')"><b>'+_kmNumTxt(k)+' km</b><span>'+_kmEur(p.amt)+' €</span></button>';});
  {const on=S.sel==='unl'&&!keepOld;
    h+='<button type="button" class="kmp-b kmp-u'+(on?' on':'')+'" aria-pressed="'+(on?'true':'false')+'"'+(unlOk?'':' disabled aria-disabled="true"')+' onclick="_kmPackPick(\'unl\')"><b>'+ico('infinity')+' Ilimitados</b><span>'+_kmEur(c.unl)+' €</span></button>';}
  h+='</div>';
  if(!unlOk)h+='<p class="kmp-w" id="kmUnlWhy">Km ilimitados: solo en alquileres de '+c.minDays+' días o más (este dura '+String(Math.round(days*100)/100).replace('.',',')+').</p>';
  else if(S.sel==='unl'&&days<c.minDays-1e-9)h+='<p class="kmp-w" id="kmUnlWhy">Este alquiler ya tenía km ilimitados y ahora dura menos de '+c.minDays+' días: se mantienen salvo que los quites.</p>';
  const free=(typeof S.sel==='number'&&!c.quick.includes(S.sel))?S.sel:'';
  h+='<div class="kmp-f"><label class="q" for="kmFreeN">Otros km</label><input id="kmFreeN" type="text" inputmode="numeric" autocomplete="off" placeholder="p. ej. 575" value="'+(S.free!=null?esc(S.free):free)+'" oninput="_kmPackFree(this.value)"/></div>';
  h+='<p class="kmp-x" id="kmPackLine" aria-live="polite">'+esc(_kmPackExplain())+'</p>';
  if(keepOld)h+='<p class="kmp-o" id="kmOldNote">Paquete anterior conservado: '+esc(S.old.map(_kmOldTxt).join(' + '))+' <button type="button" class="btn-sec kmp-q" onclick="_kmPackPick(null)">Quitar</button></p>';
  else if(S.sel!=null)h+='<button type="button" class="btn-sec kmp-q" onclick="_kmPackPick(null)">Sin paquete de km</button>';
  box.innerHTML=h;
}
function _kmPackExplain(){
  const S=window._kmUI;if(!S)return '';const c=_kmCfg();
  if(S.old.length&&!S.touched)return '';
  if(S.free!=null&&String(S.free).trim()!==''){
    const n=_parseKm(String(S.free));
    if(n==null||isNaN(n)||n<0)return 'Escribe un número de km válido.';
    if(n===0)return '';
    if(n>_kmMax(c))return 'Más de '+_kmNumTxt(_kmMax(c))+' km: no hay tramo de precio. Ofrece km ilimitados'+(_kmUIDays()>=c.minDays?'':' (desde '+c.minDays+' días)')+'.';
    return _kmPackLine(n,c);
  }
  if(typeof S.sel==='number'){const sv=_kmSavedPack();return sv&&!S.touched?sv.label+' · '+_kmEur(sv.amount)+' €':_kmPackLine(S.sel,c);}
  if(S.sel==='unl')return 'Km ilimitados: '+_kmEur(_kmUnlAmt())+' € por alquiler · sin cargo por exceso al devolver';
  return 'Elige un paquete o escribe los km. Cada paquete se cobra entero al precio de su tramo.';
}
function _kmSavedPack(){const S=window._kmUI;if(!S||!S.src)return null;const e=(S.src.extras||[]).find(x=>x&&x.id==='exKmPack');return e||null;}
function _kmUnlAmt(){const S=window._kmUI;if(S&&S.src&&S.oldUnl&&!S.touched){const e=(S.src.extras||[]).find(x=>x&&x.id==='exKmIlimitados');if(e)return Number(e.amount)||0;if(S.src.kmIlimitados)return 0;}return _kmCfg().unl;}
function _kmPackRecalc(){
  const S=window._kmUI;if(!S)return;
  if(S.quote){if(typeof _calcQuoteTotal==='function')_calcQuoteTotal();return;}
  if(S.ext){if(typeof _extUpdateCalc==='function')_extUpdateCalc();return;}
  const dur=parseFloat(document.querySelector('#SC ._exrow[data-dur]')?.getAttribute('data-dur'))||_kmUIDays()||1;
  _calcExtrasTotal(dur,false);if(typeof _ctKmUpdate==='function'&&document.getElementById('ctKmTotalBadge'))_ctKmUpdate();
}
function _kmPackPick(v){
  const S=window._kmUI;if(!S)return;const c=_kmCfg();
  if(v==='unl'&&_kmUIDays()<c.minDays-1e-9&&!(S.sel==='unl'&&S.oldUnl)){_saveToast('Los km ilimitados solo están disponibles desde '+c.minDays+' días','warn');return;}
  S.touched=true;S.free=null;
  S.sel=(S.sel===v&&v!=null)?null:v;
  _kmPackRender();_kmPackRecalc();
}
function _kmPackFree(val){
  const S=window._kmUI;if(!S)return;const c=_kmCfg();
  S.free=val;
  const n=String(val).trim()===''?null:_parseKm(String(val));
  if(n==null){if(S.touched||!S.old.length){S.touched=true;S.sel=null;}}
  else if(n>=1&&n<=_kmMax(c)){S.touched=true;S.sel=Math.round(n);}
  else {S.touched=true;S.sel=null;}
  const ln=document.getElementById('kmPackLine');
  _kmPackRender();
  const inp=document.getElementById('kmFreeN');if(inp){inp.focus();try{inp.setSelectionRange(inp.value.length,inp.value.length);}catch(e){}}
  _kmPackRecalc();
}
// Al cambiar fechas: si los ilimitados nuevos quedan en menos de minDays, se quitan con aviso; los antiguos se mantienen con aviso
function _kmPackDaysUpd(){
  const S=window._kmUI;if(!S||!document.getElementById('kmPackBox'))return;const c=_kmCfg(),d=_kmUIDays();
  if(S.sel==='unl'&&d<c.minDays-1e-9&&!(S.oldUnl&&!S.touched)){S.sel=null;S.touched=true;_saveToast('El alquiler dura menos de '+c.minDays+' días: se han quitado los km ilimitados','warn');}
  _kmPackRender();
}
// Extra de km que sale del selector: {id,label,amt} o null. keepOld = extras antiguos que se conservan
function _kmUIExtra(){
  const S=window._kmUI;if(!S)return {item:null,keepOld:[]};
  if(S.old.length&&!S.touched)return {item:null,keepOld:S.old};
  if(typeof S.sel==='number'){
    const sv=_kmSavedPack();
    if(sv&&!S.touched&&_kmPackOf({extras:[sv]})===S.sel&&window._exKeep)return {item:{id:'exKmPack',label:sv.label,amt:Number(sv.amount)||0,km:S.sel},keepOld:[]};
    if(sv&&!S.touched&&S.quote&&_kmPackOf({extras:[sv]})===S.sel&&_kmQKeepOk())return {item:{id:'exKmPack',label:sv.label,amt:Number(sv.amount)||0,km:S.sel},keepOld:[]};
    const p=_kmPackPrice(S.sel);if(!p)return {item:null,keepOld:[]};
    return {item:{id:'exKmPack',label:_kmPackLabel(S.sel),amt:p.amt,km:p.km},keepOld:[]};
  }
  if(S.sel==='unl'){
    const e=S.src&&(S.src.extras||[]).find(x=>x&&x.id==='exKmIlimitados');
    if(e&&!S.touched&&(S.quote?_kmQKeepOk():window._exKeep))return {item:{id:'exKmIlimitados',label:e.label||'Km ilimitados',amt:Number(e.amount)||0},keepOld:[]};
    return {item:{id:'exKmIlimitados',label:'Km ilimitados',amt:_kmCfg().unl},keepOld:[]};
  }
  // ilimitados antiguos guardados solo como b.kmIlimitados (sin extra)
  return {item:null,keepOld:[]};
}
// km que suma el selector a los incluidos (Infinity = ilimitados)
function _kmUIBonus(){
  const r=_kmUIExtra();let b=0;
  if(r.item){if(r.item.id==='exKmIlimitados')return Infinity;b+=r.item.km||0;}
  r.keepOld.forEach(e=>{if(e.id==='exBolsa1000')b+=1000;if(e.id==='exBolsa500')b+=500;if(e.id==='exBolsa200')b+=200;if(e.id==='exKmPrepago')b+=_kmPrepagoOf({extras:[e]});});
  if(!r.item&&window._kmUI&&window._kmUI.src&&window._kmUI.src.kmIlimitados&&!window._kmUI.touched)return Infinity;
  return b;
}
// Presupuesto guardado sin cambiar fechas/horas: el paquete conserva su importe guardado
function _kmQKeepOk(){const K=window._qKeep;if(!K)return false;const g=id=>document.getElementById(id)?.value||'';const st=safeTime(g('qStartT')||'09:00')||'09:00',et=safeTime(g('qEndT')||'09:00')||'09:00';return K.k===[safeDate(g('qStart')),st,safeDate(g('qEnd')),et].join('|');}
// PR 21: precio del km excedido que propone el contrato. Alquiler con reglas nuevas: el de Ajustes (0,20 €/km por defecto), salvo un valor propio de empresa
// distinto de los antiguos (0,15 / 0,19 / 0,20). Alquiler antiguo: como siempre (0,19).
function _kmCtExcess(b,co){const raw=String((co&&co.kmExtra)||'').trim();const old=['','0.15','0,15','0.19','0,19','0.2','0,2','0.20','0,20'].includes(raw);
  if(_kmNewRules(b))return old?String(_kmCfg().excess):raw;
  return ['','0.15','0,15','0.2','0,2','0.20','0,20'].includes(raw)?'0.19':raw;}

// ── PR 21 · Ampliación: añadir o cambiar el paquete de km (se cobra la diferencia con lo ya pagado por km extra) ──
function _kmExtCharge(){
  const S=window._kmUI;if(!S||!S.ext||!S.touched)return null;
  const b=S.src,K=_kmUIExtra();
  const paid=(Array.isArray(b.extras)?b.extras:[]).filter(e=>e&&(KM_OLD_IDS.includes(e.id)||e.id==='exKmPack'||e.id==='exKmIlimitados')).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const amt=K.item?K.item.amt:0;
  return {item:K.item,diff:Math.max(0,Math.round((amt-paid)*100)/100),paid};
}
function _kmExtApply(v,b){
  const C=_kmExtCharge();if(!C)return;
  const old=(Array.isArray(b.extras)?b.extras:[]).filter(e=>e&&(KM_OLD_IDS.includes(e.id)||e.id==='exKmPack'||e.id==='exKmIlimitados'));
  b.extras=(Array.isArray(b.extras)?b.extras:[]).filter(e=>!(e&&(KM_OLD_IDS.includes(e.id)||e.id==='exKmPack'||e.id==='exKmIlimitados')));
  if(C.item){const pm=_ivaPayOk(document.getElementById('extPay')?.value)||_ivaPayOk(b.payMethod);b.extras.push(Object.assign({id:C.item.id,label:C.item.label,amount:Math.max(C.item.amt,C.paid)},pm?{payMethod:pm}:{}));}
  b.kmV=2;
  if(C.diff>0&&C.item){
    if(!b.finance)b.finance=[];
    const pm=_ivaPayOk(document.getElementById('extPay')?.value);
    b.finance.push(Object.assign({id:uid(),type:'income',concept:C.item.label,amount:C.diff,date:todayStr(),notes:'Paquete de km contratado en la ampliación'+(C.paid>0?' (diferencia con '+_kmEur(C.paid)+' € ya pagados)':''),_autoExtra:true},pm?{payMethod:pm}:{}));
    if(!v.finances)v.finances=[];
    v.finances.push({id:uid(),type:'income',date:todayStr().slice(0,7)+'-01',category:C.item.label,amount:C.diff,description:C.item.label+' · '+(b.clientName||'')+' · '+(v.plate||''),_bookingId:b.id,_autoExtra:true});
  }
  void old;
}
