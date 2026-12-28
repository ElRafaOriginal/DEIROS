// DEIROS Fleet · PDF y Excel (PR 3 de la división de index.html).
// Solo movido desde index.html, en el mismo orden, sin cambiar nada. Se carga justo después del <script> principal.
function openAnalyticsReportPicker(){
  const now=new Date();
  const curM=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const jan=now.getFullYear()+'-01';
  const prevM=new Date(now.getFullYear(),now.getMonth()-1,1);
  const prevMStr=prevM.getFullYear()+'-'+String(prevM.getMonth()+1).padStart(2,'0');
  const q3=new Date(now.getFullYear(),now.getMonth()-2,1);
  const q3Str=q3.getFullYear()+'-'+String(q3.getMonth()+1).padStart(2,'0');
  const s6=new Date(now.getFullYear(),now.getMonth()-5,1);
  const s6Str=s6.getFullYear()+'-'+String(s6.getMonth()+1).padStart(2,'0');
  const presets=[
    ['Este mes',curM,curM],
    ['Mes anterior',prevMStr,prevMStr],
    ['Trimestre',q3Str,curM],
    ['Semestre',s6Str,curM],
    ['Este año',jan,curM],
    ['Todo',now.getFullYear()-3+'-01',curM],
  ];
  // Periodos rápidos en píldoras (rellenan Desde/Hasta, como antes) y meses uno debajo de otro
  openSheet(`<div class="stitle">${ico('doc')} Informe de Analíticas</div>
    <div class="ssub">Elige el período del informe.</div>
    <div class="d-pills an-pp">
      ${presets.map(([lbl,f,t])=>`<button type="button" onclick="document.getElementById('arFrom').value='${escJs(f)}';document.getElementById('arTo').value='${escJs(t)}'">${lbl}</button>`).join('')}
    </div>
    <div class="d-f"><label class="q" for="arFrom">Desde</label><input type="month" id="arFrom" value="${esc(safeMonth(jan))}"/></div>
    <div class="d-f"><label class="q" for="arTo">Hasta</label><input type="month" id="arTo" value="${esc(safeMonth(curM))}"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="generateAnalyticsPDF(document.getElementById('arFrom').value,document.getElementById('arTo').value);closeSheet()">${ico('doc')} Generar informe PDF</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

async function generateAnalyticsPDF(fromMonth,toMonth){
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  // #anC · Informe de Analítica en 4 páginas con las MISMAS cifras y bloques que la pantalla (_anVs, _anIdx, _anStats, _anRange):
  // 1 Resumen (Beneficio flota y su variación, las 4 cifras, comparativa y barras por mes) · 2 Coches (barras de lo que deja cada uno, tabla y
  // turismo vs furgoneta) · 3 Desglose de gastos y duración · 4 Clientes y plataformas. Si algo no cabe, sigue en la página siguiente
  const cur=todayStr().slice(0,7);
  let fm=safeMonth(fromMonth)||cur,tm=safeMonth(toMonth)||fm;
  if(tm<fm){const t=fm;fm=tm;tm=t;}
  const vs=_anVs();
  if(!vs.length){uiAlert('No hay vehículos con los filtros seleccionados.');return;}
  const X=new Map(),R=_anRange(vs,X,fm,tm),gN=_anGen(),S=_anStatsN(vs,R.ms,X,gN); // dinero de Negocio (con generales sin filtro), como la pantalla
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,m=PDFS.MG,cW=W-2*m,BOT=PDFS.BOT-8;
  // Helvetica y las fuentes de marca cubren latín-1 y €: lo demás (rayas, flechas) se cambia por su equivalente
  const _s=s=>{if(s===null||s===undefined)return '';const mp={'–':'-','—':'-','×':'x','Ø':'O','▲':'+','▼':'-'};return String(s).replace(/[^\x20-\x7E -ÿ€…]/g,c=>mp[c]??'');};
  const _dt=doc.text.bind(doc);
  doc.text=(t,...a)=>_dt(Array.isArray(t)?t.map(x=>_s(x)):typeof t==='string'?_s(t):t,...a);
  const pct=(a,b)=>b>0?Math.round(a/b*100):0;
  const up=s=>String(s).toUpperCase();
  // Variación con la misma regla que la pantalla: [texto, color] o null
  const dl=(a,b,u)=>{
    let d,t;
    if(u==='pt'||u==='d'){d=Math.round(a-b);t=Math.abs(d)+(u==='pt'?' pt':' d');}
    else{if(!b)return null;d=Math.round((a-b)/Math.abs(b)*100);t=Math.abs(d)+' %';}
    if(!d)return ['=',PDFS.T2];
    return [(d>0?'+':'-')+t,(u==='d'?d<0:d>0)?PDFS.OK:PDFS.KO];
  };
  let y=PDFS.TOP;
  const sec=(t,q)=>{
    doc.setFont('jbm','bold');doc.setFontSize(7.5);doc.setTextColor(...PDFS.P);doc.text(up(t),m,y+4);
    if(q){doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);doc.text(up(q),W-m,y+4,{align:'right'});}
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(m,y+6.5,W-m,y+6.5);
    doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.8);doc.line(m,y+6.5,m+10,y+6.5);doc.setLineWidth(0.2);
    y+=10;
  };
  // Nueva página si no cabe h; th: cabecera de tabla que se repite
  const need=(h,th)=>{if(y+h>BOT){doc.addPage();y=PDFS.TOP;if(th)th();}};
  const row=(cells,h,line,base)=>{
    h=h||7;
    cells.forEach(([t,x,a,col,f,b,sz])=>{if(t===null||t===undefined||t==='')return;doc.setFont(f||'helvetica',b?'bold':'normal');doc.setFontSize(sz||8);doc.setTextColor(...(col||PDFS.T));doc.text(String(t),x,y+(base||h*0.62),{align:a||'left'});});
    if(line!==false){doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(m,y+h,W-m,y+h);}
    y+=h;
  };
  // Gráficos (#anC): rectángulos y líneas de jsPDF; escala lineal que siempre incluye el 0 (aguanta negativos y todo a cero)
  const e0=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:0}).format(n||0);
  const scl=(vals,a,len)=>{const ok=vals.filter(Number.isFinite);let mx=Math.max(0,...ok),mn=Math.min(0,...ok);if(mx===mn)mx=mn+1;const k=len/(mx-mn);return{mx,mn,p:v=>a+(mx-(Number.isFinite(v)?v:0))*k,q:v=>a+((Number.isFinite(v)?v:0)-mn)*k};};
  const bar=(x,y1,w,y2,col)=>{const t=Math.min(y1,y2),h=Math.abs(y2-y1);if(!(h>0.05)||!(w>0))return;doc.setFillColor(...col);doc.rect(x,t,w,h,'F');};
  const total=(cells)=>{doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.4);doc.line(m,y,W-m,y);doc.setLineWidth(0.2);row(cells.map(c=>{const r=c.slice();r[5]=true;return r;}),7.5,false);};

  // ══ PÁGINA 1 · RESUMEN ══
  // Beneficio neto del período (el de Negocio, como la pantalla) y debajo el sin IVA estimado; a la derecha, propios, gestión y generales si hay más de uno. Sin variación
  const own=vs.filter(v=>v.vtype!=='managed'),mgd=vs.filter(v=>v.vtype==='managed');
  sec('Beneficio neto');
  doc.setFont('syne','bold');doc.setFontSize(26);doc.setTextColor(...(S.ben<0?PDFS.KO:PDFS.K));
  doc.text(fmt(S.ben),m,y+11);
  {const t='sin IVA (aprox.) '+fmt(S.sin);doc.setFont('jbm','normal');doc.setFontSize(8);doc.setTextColor(...PDFS.T2);doc.text(t,m,y+18);
   } // PR 23: el margen (porcentaje de beneficio total) pasa, grande, junto al importe
   // Porcentaje de beneficio total del período (_anMgT: beneficio neto / ingresos, como la pantalla), grande junto a «Beneficio neto»
   {doc.setFont('syne','bold');doc.setFontSize(26);const bw=doc.getTextWidth(fmt(S.ben));
    doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);doc.text('MARGEN',m+bw+8,y+4);
    doc.setFont('syne','bold');doc.setFontSize(18);doc.setTextColor(...(_anMg(S)<0?PDFS.KO:PDFS.K));doc.text(_anMgT(S),m+bw+8,y+11);}
  // Desglose que suma la cifra, como la pantalla (anmargen): con «Todos» y coches de los dos, Propios (con generales) + Gestión; si no, coches propios, gestión y generales
  {const G=_bizNeto(R.ms,[],X,true),o=_bizNeto(R.ms,own,X,false).ben,g=_bizNeto(R.ms,mgd,X,false).ben;
   const hs=gN&&own.length&&mgd.length?[[`PROPIOS (${own.length})`,o+G.ben,G.inc||G.exp?'con generales '+fmt(G.ben):''],[`GESTIÓN (${mgd.length})`,g]]
     :[own.length&&[(gN?'COCHES PROPIOS (':'PROPIOS (')+own.length+')',o],mgd.length&&[`GESTIÓN (${mgd.length})`,g],gN&&['GENERALES',G.ben]].filter(Boolean);
   if(hs.length>1)hs.forEach(([l,v,sb],i)=>{const x=W-m-(hs.length-1-i)*48;
      doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);doc.text(l,x,y+4,{align:'right'});
      doc.setFont('jbm','bold');doc.setFontSize(10.5);doc.setTextColor(...(v<0?PDFS.KO:PDFS.T));doc.text(fmt(v),x,y+11,{align:'right'});
      if(sb){doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);doc.text(sb,x,y+15.5,{align:'right'});}});
   if(!gN&&(G.inc||G.exp)){doc.setFont('jbm','normal');doc.setFontSize(6.5);doc.setTextColor(...PDFS.T2);doc.text('sin gastos generales',m,y+22.5);}
  }
  y+=26;
  // Las 4 cifras del período, con su variación frente al período anterior
  {const P=R.cmp.length?_anStats(vs,R.cmp[0][0],X):null,pv=P&&P.act;
   const K=[[pct(S.occ,S.cap)+'%','Ocupación',pv?dl(pct(S.occ,S.cap),pct(P.occ,P.cap),'pt'):null],
     [S.dc?fmt(S.fac/S.dc):'—','Precio medio día',pv&&S.dc&&P.dc?dl(S.fac/S.dc,P.fac/P.dc,'%'):null],
     [S.cap?fmt(S.fac/S.cap):'—','Rinde al día',pv&&S.cap&&P.cap?dl(S.fac/S.cap,P.fac/P.cap,'%'):null],
     [S.free+' d','Días libres',pv&&R.ms.length===1?dl(S.free,P.free,'d'):null]];
   const kw=(cW-9)/4;
   K.forEach(([v,l,d],i)=>{const x=m+i*(kw+3);
     doc.setDrawColor(...PDFS.GD);doc.setLineWidth(0.8);doc.line(x,y,x+kw,y);doc.setLineWidth(0.2);
     doc.setDrawColor(...PDFS.LN);doc.line(x,y+22,x+kw,y+22);
     doc.setFont('jbm','bold');doc.setFontSize(13);doc.setTextColor(...PDFS.T);doc.text(v,x,y+9);
     doc.setFont('jbm','normal');doc.setFontSize(5.8);doc.setTextColor(...PDFS.T2);doc.text(up(l),x,y+14);
     if(d){doc.setFont('jbm','bold');doc.setFontSize(7.5);doc.setTextColor(...d[1]);doc.text(d[0],x,y+19.5);}});
   y+=30;}
  // Comparativa: el período, el anterior de igual duración y el mismo del año pasado («—» si no hubo actividad)
  sec('Comparativa');
  {const cols=[[R.ms,R.q]].concat(R.cmp.map(([ms,l])=>[ms,l.replace(/^vs /,'')])).map(([ms,l])=>({l,s:_anStatsN(vs,ms,X,gN)}));
   const xs=[m+92,m+135,W-m].slice(0,cols.length);
   _pdfTh(doc,y,[['',m,'left']].concat(cols.map((c,i)=>[up(c.l),xs[i],'right'])));y+=7;
   [['Facturado',s=>fmt(s.fac)],['Gastos',s=>fmt(s.exp)],['Beneficio neto',s=>fmt(s.ben)],['Margen',s=>_anMgT(s),s=>_anMg(s)<0],['Alquileres',s=>String(s.bks)],['Clientes',s=>String(s.clients)]].forEach(([l,f,r])=>{
     row([[l,m,'left',PDFS.T2]].concat(cols.map((c,i)=>{const a=c.s.act||i===0;return [a?f(c.s):'—',xs[i],'right',a&&r&&r(c.s)?PDFS.KO:i===0?PDFS.T:PDFS.T2,'jbm',i===0,8.5];})),8);});
  }

  // Ingresos, Gastos y Beneficio neto por mes del período (un solo mes: los 6 últimos hasta él; más de 24: los 24 últimos), de _anStatsN:
  // los de Negocio (propios, comisión o déficit de gestión y, sin filtro, generales); así Ingresos − Gastos = Beneficio neto
  {const cm=R.ms.length>1?R.ms.slice(-24):_anMonths(_anAdd(R.ms[0],-5),R.ms[0]);
   const D=cm.map(mm=>{const s=_anStatsN(vs,[mm],X,gN);return{m:mm,f:s.inc,g:s.exp,b:s.ben};});
   y+=6;need(80);sec('Ingresos, gastos y beneficio neto por mes');
   {let x=W-m;doc.setFont('jbm','normal');doc.setFontSize(6);
    [[PDFS.P,'Beneficio neto'],[PDFS.T2,'Gastos'],[PDFS.GD,'Ingresos']].forEach(([c,l])=>{x-=doc.getTextWidth(up(l));doc.setTextColor(...PDFS.T2);doc.text(up(l),x,y-5.3);x-=4.5;doc.setFillColor(...c);doc.rect(x,y-7.6,3,3,'F');x-=6;});}
   const top=y+2,hh=46,L0=m+18,ww=W-m-L0,sc=scl(D.flatMap(d=>[d.f,d.g,d.b]),top,hh),z=sc.p(0),sl=ww/D.length,bw=Math.min(6,sl*0.26);
   doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);
   (D.some(d=>d.f>0||d.g>0||d.b>0)?[[sc.mx,PDFS.LN]]:[]).concat(sc.mn<0?[[sc.mn,PDFS.LN]]:[]).forEach(([v,c])=>{doc.setDrawColor(...c);doc.setLineWidth(0.15);doc.line(L0,sc.p(v),W-m,sc.p(v));doc.text(e0(v),L0-2,sc.p(v)+1,{align:'right'});});
   doc.text('0 €',L0-2,z+1,{align:'right'});
   D.forEach((d,i)=>{const cx=L0+i*sl+sl/2;bar(cx-1.5*bw-0.6,z,bw,sc.p(d.f),PDFS.GD);bar(cx-0.5*bw,z,bw,sc.p(d.g),PDFS.T2);bar(cx+0.5*bw+0.6,z,bw,sc.p(d.b),d.b<0?PDFS.KO:PDFS.P);
     if(sl>=9||i%2===(D.length-1)%2){doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);doc.text(_anMon(d.m),cx,top+hh+5,{align:'center'});}});
   doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.3);doc.line(L0,z,W-m,z);doc.setLineWidth(0.2);
   y=top+hh+8;}

  // ══ PÁGINA 2 · COCHES (y turismo vs furgoneta) ══
  doc.addPage();y=PDFS.TOP;
  const cars=vs.map(v=>({v,s:_anStats([v],R.ms,X)})).sort((a,b)=>b.s.ben-a.s.ben);
  // Lo que deja cada coche: barras horizontales desde el 0 (a la izquierda si es negativo); las cifras, en la tabla de debajo
  {sec('Lo que deja cada coche');
   const bx=m+52,bw=W-m-bx,sc=scl(cars.map(c=>c.s.ben),bx,bw),zx=sc.q(0);
   cars.forEach(({v,s})=>{need(7);
     doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...PDFS.T);doc.text(_pdfFit(doc,v.name,48),m,y+4.6);
     const x2=sc.q(s.ben);const xl=Math.min(zx,x2),w=Math.abs(x2-zx);if(w>0.05){doc.setFillColor(...(s.ben<0?PDFS.KO:PDFS.P));doc.rect(xl,y+1.6,w,3.6,'F');}
     doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.3);doc.line(zx,y,zx,y+7);doc.setLineWidth(0.2);
     y+=7;});
   y+=8;}
  sec('Coches');
  const thC=()=>{_pdfTh(doc,y,[['VEHÍCULO',m,'left'],['ALQ.',m+74,'right'],['DÍAS',m+86,'right'],['OCUP.',m+99,'right'],['RINDE AL DÍA',m+119,'right'],['FACTURADO',m+143,'right'],['DEJA',m+166,'right'],['MARGEN',W-m,'right']]);y+=7;};
  thC();
  cars.forEach(({v,s})=>{
    const pp=Number(v.purchase_price)||0;let am='';
    if(v.vtype!=='managed'&&pp>0){const pr=tInc(v)-tExp(v);
      if(pr>=pp)am='Amortizado';else{const mm=_amortMeses(v,pp,pr);am='Amortizado '+Math.max(0,pct(pr,pp))+' %'+(mm?' · ~'+mm+' '+(mm===1?'mes':'meses'):'');}}
    const sub=[v.vtype==='managed'?'Gestión '+_fmtPct(v.commission==null||v.commission===''?30:Number(v.commission))+' %':'',am].filter(Boolean).join(' · ');
    const h=sub?11:8;need(h,thC);
    doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(...PDFS.T);
    doc.text(_pdfFit(doc,v.name+(v.plate?' · '+v.plate:''),64),m,y+5.2);
    if(sub){doc.setFont('jbm','normal');doc.setFontSize(6.5);doc.setTextColor(...PDFS.T2);doc.text(_pdfFit(doc,sub,72),m,y+9.2);}
    row([[String(s.bks),m+74,'right',PDFS.T,'jbm'],[String(s.occ),m+86,'right',PDFS.T,'jbm'],[pct(s.occ,s.cap)+'%',m+99,'right',PDFS.T,'jbm'],
      [s.cap?fmt(s.fac/s.cap):'—',m+119,'right',PDFS.T,'jbm'],[fmt(s.fac),m+143,'right',PDFS.T,'jbm'],[fmt(s.ben),m+166,'right',s.ben<0?PDFS.KO:s.ben>0?PDFS.OK:PDFS.T,'jbm',true],
      [v.vtype==='managed'?'':_anMgT(s),W-m,'right',_anMg(s)<0?PDFS.KO:PDFS.T,'jbm']],h,true,5.2); // en gestión, sin margen: su ingreso es la comisión
  });
  need(9,thC);
  {const cs={inc:cars.reduce((t,c)=>t+c.s.inc,0),ben:cars.reduce((t,c)=>t+c.s.ben,0)}; // suma de los coches (sin generales): lo que dejan y su margen
  total([['TOTAL',m,'left',PDFS.T],[String(S.bks),m+74,'right',PDFS.T,'jbm'],[String(S.occ),m+86,'right',PDFS.T,'jbm'],[pct(S.occ,S.cap)+'%',m+99,'right',PDFS.T,'jbm'],
    [S.cap?fmt(S.fac/S.cap):'—',m+119,'right',PDFS.T,'jbm'],[fmt(S.fac),m+143,'right',PDFS.T,'jbm'],[fmt(cs.ben),m+166,'right',cs.ben<0?PDFS.KO:PDFS.T,'jbm'],[_anMgT(cs),W-m,'right',_anMg(cs)<0?PDFS.KO:PDFS.T,'jbm']]);}
  y+=8;
  // Turismo vs furgoneta (solo si hay de los dos)
  const tur=vs.filter(v=>!(v.vehicle_type||'turismo').startsWith('l')),fur=vs.filter(v=>(v.vehicle_type||'turismo').startsWith('l'));
  if(tur.length&&fur.length){
    need(60);sec('Turismo vs furgoneta');
    const tv=[_anStats(tur,R.ms,X),_anStats(fur,R.ms,X)];
    _pdfTh(doc,y,[['',m,'left'],['TURISMOS ('+tur.length+')',m+120,'right'],['FURGONETAS ('+fur.length+')',W-m,'right']]);y+=7;
    [['Facturado',st=>fmt(st.fac)],['Beneficio neto',st=>fmt(st.ben)],['Alquileres',st=>String(st.bks)],['Ocupación',st=>pct(st.occ,st.cap)+'%'],['Precio medio día',st=>st.dc?fmt(st.fac/st.dc):'—']].forEach(([l,f])=>{
      row([[l,m,'left',PDFS.T2],[f(tv[0]),m+120,'right',PDFS.T,'jbm',false,8.5],[f(tv[1]),W-m,'right',PDFS.T,'jbm',false,8.5]],8);});
  }

  // ══ ROI DE LOS VEHÍCULOS EN PROPIEDAD (PR 23) ══
  // Solo coches propios del filtro actual (v.vtype !== 'managed'); si no hay ninguno, no se muestra. Compra = purchase_price (Number), como genReport/dlReport;
  // beneficio del período = s.ben de la tabla de coches; acumulado = tInc(v) − tExp(v), como el ROI del informe del coche. Sin precio de compra (pp > 0): «—».
  // TOTAL: solo los propios con precio de compra, para que el ROI total sea coherente con la inversión.
  {const oc=cars.filter(c=>c.v.vtype!=='managed');
   if(oc.length){
    const pc=x=>x.toFixed(1).replace('.',',')+' %';
    const rows=oc.map(({v,s})=>{const pp=Number(v.purchase_price)||0,ok=pp>0,allP=tInc(v)-tExp(v);
      return {v,pp,ok,ben:s.ben,allP,rp:ok?pc(s.ben/pp*100):'—',ra:ok?pc(allP/pp*100):'—'};});
    const thR=()=>{_pdfTh(doc,y,[['VEHÍCULO',m,'left'],['COMPRA',m+76,'right'],['BENEF. PERÍODO',m+104,'right'],['ROI PERÍODO',m+128,'right'],['BENEF. ACUMULADO',m+156,'right'],['ROI ACUMULADO',W-m,'right']]);y+=7;};
    y+=8;const hb=10+7+8*rows.length+9;need(hb<=BOT-PDFS.TOP?hb:10+7+8+8); // si el bloque entero cabe en una página, no se parte
    sec('ROI de vehículos en propiedad');thR();
    rows.forEach(r=>{need(8,thR);
      doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(...PDFS.T);doc.text(_pdfFit(doc,r.v.name+(r.v.plate?' · '+r.v.plate:''),54),m,y+5.2);
      row([[r.ok?fmt(r.pp):'—',m+76,'right',r.ok?PDFS.T:PDFS.T2,'jbm'],[fmt(r.ben),m+104,'right',r.ben<0?PDFS.KO:PDFS.T,'jbm'],
        [r.rp,m+128,'right',r.ok&&r.ben<0?PDFS.KO:r.ok?PDFS.T:PDFS.T2,'jbm'],[fmt(r.allP),m+156,'right',r.allP<0?PDFS.KO:PDFS.T,'jbm'],
        [r.ra,W-m,'right',r.ok&&r.allP<0?PDFS.KO:r.ok?PDFS.T:PDFS.T2,'jbm']],8,true,5.2);});
    need(9,thR);
    {const k=rows.filter(r=>r.ok),inv=k.reduce((t,r)=>t+r.pp,0),bp=k.reduce((t,r)=>t+r.ben,0),ba=k.reduce((t,r)=>t+r.allP,0),ok=inv>0;
     total([['TOTAL',m,'left',PDFS.T],[ok?fmt(inv):'—',m+76,'right',PDFS.T,'jbm'],[fmt(bp),m+104,'right',bp<0?PDFS.KO:PDFS.T,'jbm'],
       [ok?pc(bp/inv*100):'—',m+128,'right',ok&&bp<0?PDFS.KO:PDFS.T,'jbm'],[fmt(ba),m+156,'right',ba<0?PDFS.KO:PDFS.T,'jbm'],
       [ok?pc(ba/inv*100):'—',W-m,'right',ok&&ba<0?PDFS.KO:PDFS.T,'jbm']]);}
    y+=8;}}

  // ══ PÁGINA 3 · GASTOS Y DURACIÓN; PÁGINA 4 · CLIENTES Y PLATAFORMAS (alquileres que empiezan en el período, sin anonimizados) ══
  doc.addPage();y=PDFS.TOP;
  const bks=vs.flatMap(v=>_anIdx(v,X).bks.filter(b=>R.ms.includes(b.startDate.slice(0,7))));
  // Desglose de gastos: los MISMOS que «Gastos» de la comparativa (Negocio): gastos de los coches propios por categoría, en los de gestión solo el déficit
  // asumido (sus gastos 5.2 los paga el propietario y los 5.3 ya rebajan la comisión) y, sin filtro, los generales de Negocio, dentro del total.
  {const gc={},gk={},gcar=[];
   vs.forEach(v=>{let tv=0;
     if(v.vtype==='managed'){const d=_anStats([v],R.ms,X).exp;if(d){gk.__def='Déficit asumido (gestión)';gc.__def=(gc.__def||0)+d;tv=d;}}
     else{const I=_anIdx(v,X);R.ms.forEach(mm=>(I.fin[mm]||[]).forEach(e=>{if(e.type!=='expense')return;
       const l=String(e.category||'').trim()||'Otros',k=_catKey(l),a=Number(e.amount)||0;if(!gk[k])gk[k]=l;gc[k]=(gc[k]||0)+a;tv+=a;}));}
     if(tv)gcar.push([v,tv]);});
   const gen=gN?BF.filter(e=>e.type==='expense'&&typeof e.date==='string'&&R.ms.includes(e.date.slice(0,7))).reduce((t,e)=>t+(Number(e.amount)||0),0):0;
   if(gen>=0.005){gk.__gen='Gastos generales (Negocio)';gc.__gen=gen;}
   const G=Object.keys(gc).filter(k=>Math.abs(gc[k])>=0.005).map(k=>[gk[k],gc[k]]).sort((a,b)=>b[1]-a[1]);
   const tot=G.reduce((t,g)=>t+g[1],0),bx=m+100,bw=W-m-14-bx;
   const shr=(L,T,txt)=>L.forEach(([l,a])=>{need(8);const pc=T>0?a/T*100:0;
     doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(bx,y+4,bx+bw,y+4);
     if(pc>0){doc.setFillColor(...PDFS.T2);doc.rect(bx,y+2.4,Math.max(0.6,bw*Math.min(pc,100)/100),3.2,'F');}
     row([[txt(l),m,'left',PDFS.T],[fmt(a),m+94,'right',PDFS.T,'jbm'],[T>0&&a>0?Math.round(pc)+'%':'—',W-m,'right',PDFS.T,'jbm']],8);});
   sec('Desglose de gastos');
   if(!G.length){doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...PDFS.T2);doc.text('Sin gastos en el período.',m,y+5);y+=9;}
   else{_pdfTh(doc,y,[['CATEGORÍA',m,'left'],['GASTOS',m+94,'right'],['%',W-m,'right']]);y+=7;
     shr(G,tot,l=>_pdfFit(doc,l,80));need(9);total([['TOTAL',m,'left',PDFS.T],[fmt(tot),m+94,'right',PDFS.T,'jbm']]);}
   if(gcar.length>1){y+=6;need(24);
     _pdfTh(doc,y,[['POR COCHE',m,'left'],['GASTOS',m+94,'right'],['%',W-m,'right']]);y+=7;
     shr(gcar.sort((a,b)=>b[1]-a[1]).map(([v,a])=>[v,a]),tot-(gc.__gen||0),v=>_pdfFit(doc,v.name+(v.plate?' · '+v.plate:''),80));}
  }
  y+=8;
  // Duración de los alquileres
  need(50);sec('Duración de los alquileres');
  {const g={c:[],m:[],l:[]};bks.forEach(b=>{const d=_rentDays(b.startDate,b.startTime,b.endDate,b.endTime).dias;(d<=3?g.c:d<=7?g.m:g.l).push(b);});
   _pdfTh(doc,y,[['',m,'left'],['ALQ.',m+100,'right'],['%',m+130,'right'],['IMPORTE MEDIO',W-m,'right']]);y+=7;
   [['Corto (1-3 días)',g.c],['Medio (4-7 días)',g.m],['Largo (8 días o más)',g.l]].forEach(([l,a])=>{
     row([[l,m,'left',PDFS.T2],[String(a.length),m+100,'right',PDFS.T,'jbm'],[pct(a.length,bks.length)+'%',m+130,'right',PDFS.T,'jbm'],
       [a.length?fmt(Math.round(a.reduce((s,b)=>s+(Number(b.amount)||0),0)/a.length)):'—',W-m,'right',PDFS.T,'jbm']],8);});
   const km=bks.filter(b=>b.kmStart&&b.kmEnd&&b.kmEnd>b.kmStart);
   if(km.length)row([['Km medios por alquiler',m,'left',PDFS.T2],[Math.round(km.reduce((s,b)=>s+(b.kmEnd-b.kmStart),0)/km.length).toLocaleString('es-ES')+' km',W-m,'right',PDFS.T,'jbm']],8);}

  doc.addPage();y=PDFS.TOP;
  const cm={};
  bks.forEach(b=>{const k=(b.clientDni||b.clientName||'').trim().toLowerCase();if(!k||(b.clientName||'').trim()===_CL_ANON)return;if(!cm[k])cm[k]={name:b.clientName||'—',count:0,total:0};cm[k].count++;cm[k].total+=Number(b.amount)||0;});
  const cl=Object.values(cm).sort((a,b)=>b.total-a.total),rec=cl.filter(c=>c.count>1);
  sec('Clientes');
  {const kw=(cW-3)/2;
   [[String(cl.length),'Clientes únicos'],[rec.length+' ('+pct(rec.length,cl.length)+'%)','Clientes recurrentes']].forEach(([v,l],i)=>{const x=m+i*(kw+3);
     doc.setDrawColor(...PDFS.GD);doc.setLineWidth(0.8);doc.line(x,y,x+kw,y);doc.setLineWidth(0.2);
     doc.setFont('jbm','bold');doc.setFontSize(13);doc.setTextColor(...PDFS.T);doc.text(v,x,y+9);
     doc.setFont('jbm','normal');doc.setFontSize(5.8);doc.setTextColor(...PDFS.T2);doc.text(up(l),x,y+14);});
   y+=20;}
  if(cl.length){
    const thL=()=>{_pdfTh(doc,y,[['#',m,'left'],['CLIENTE',m+10,'left'],['ALQ.',m+130,'right'],['IMPORTE',W-m,'right']]);y+=7;};
    thL();
    cl.slice(0,10).forEach((c,i)=>{need(7,thL);
      row([[String(i+1).padStart(2,'0'),m,'left',PDFS.P,'jbm',true],[_pdfFit(doc,c.name,95),m+10,'left',PDFS.T],[c.count>1?'RECURRENTE':'',m+112,'right',PDFS.P,'jbm',false,6],
        [String(c.count),m+130,'right',PDFS.T,'jbm'],[fmt(c.total),W-m,'right',PDFS.T,'jbm']],7);});
  }else{doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...PDFS.T2);doc.text('Sin clientes en el período.',m,y+5);y+=9;}
  y+=8;

  // Plataformas: los MISMOS movimientos que «Facturado» (prorrateo, ampliaciones, extras, cobros y penalizaciones; sin fianzas), cada uno en
  // la plataforma de su alquiler (como Inicio, #158); lo que no es de un alquiler va a «Otros ingresos». Alq. = alquileres no cancelados con ingreso en el período.
  {const pa={},seen=new Set();
   vs.forEach(v=>{const I=_anIdx(v,X),bm={};(v.bookings||[]).forEach(b=>{if(b&&b.id)bm[b.id]=b;});
     R.ms.forEach(mm=>_fzCompFins(v,I.fin[mm]||[]).forEach(e=>{if(e.type!=='income'||_isDepositInc(e))return; // A5: en gestión, compensada (#195)
       const b=bm[e.bookingId||e._bookingId],k=b?_platK(b.platform):'',p=PLATS[k]?k:'otros';
       if(!pa[p])pa[p]={l:p==='otros'?'Otros ingresos':PLATS[p].label,n:p==='otros'?null:0,inc:0};
       pa[p].inc+=Number(e.amount)||0;
       if(p!=='otros'&&!b.cancelled&&!b.cancellation&&!seen.has(b.id)){seen.add(b.id);pa[p].n++;}}));});
   const P=Object.entries(pa).sort((a,b)=>(a[0]==='otros')-(b[0]==='otros')||b[1].inc-a[1].inc);
   const tot=P.reduce((t,[,d])=>t+d.inc,0),bx=m+100,bw=W-m-14-bx;
   need(30+P.length*8);sec('Plataformas');
   _pdfTh(doc,y,[['',m,'left'],['ALQ.',m+60,'right'],['FACTURADO',m+94,'right'],['%',W-m,'right']]);y+=7;
   P.forEach(([k,d])=>{const pc=tot>0?Math.max(0,d.inc/tot*100):0;
     doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(bx,y+4,bx+bw,y+4);
     if(pc>0){doc.setFillColor(...PDFS.P);doc.rect(bx,y+2.4,Math.max(0.6,bw*Math.min(pc,100)/100),3.2,'F');}
     row([[d.l,m,'left',PDFS.T],[d.n==null?'—':String(d.n),m+60,'right',PDFS.T,'jbm'],[fmt(d.inc),m+94,'right',PDFS.T,'jbm'],[Math.round(pc)+'%',W-m,'right',PDFS.T,'jbm']],8);});
   total([['TOTAL',m,'left',PDFS.T],[String(seen.size),m+60,'right',PDFS.T,'jbm'],[fmt(tot),m+94,'right',PDFS.T,'jbm']]);}

  const filterLabel=[_analyticsOwnership==='own'?'Vehículos propios':_analyticsOwnership==='managed'?'En gestión':'Toda la flota',_analyticsVtype?((VTYPES.find(t=>t.id===_analyticsVtype)||{}).label||''):''].filter(Boolean).join(' · ');
  _pdfBrand(doc,'INFORME DE ANALÍTICAS',[up(R.q),filterLabel]);
  _savePDF(doc,_pdfName('Informe-analitica',fm===tm?[fm]:[fm,tm]));
  }catch(e){uiAlert('Error al generar el informe analítico:\n'+e.message+'\n'+(e.stack||'').slice(0,300));}
}

// Nombre de todos los PDF (Rafael, 29/11/2026): «Tipo_Dato_Dato_…_Fecha.pdf», el mismo al descargar y al «Enviar».
// Cada dato sin tildes ni eñes (NFD), sin espacios ni signos (las palabras se unen con «-»: Juan-Perez), de 40 caracteres como mucho;
// un dato vacío se omite (nunca «__»). La matrícula pasa antes por _pdfMat (sin espacios ni guiones). Fecha: _qtHoyMadrid() (hoy en Madrid).
function _pdfName(tipo,partes){
  const M={'ß':'ss','Æ':'AE','æ':'ae','Œ':'OE','œ':'oe','Ø':'O','ø':'o','Ł':'L','ł':'l','Đ':'D','đ':'d'};
  const F=s=>{let x=String(s==null?'':s).replace(/[ßÆæŒœØøŁłĐđ]/g,c=>M[c]).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
    if(x.length>40){const c=x.slice(0,41),i=c.lastIndexOf('-');x=(i>=20?c.slice(0,i):x.slice(0,40)).replace(/-+$/,'');}
    return x;};
  return [tipo].concat(partes||[]).map(F).filter(Boolean).join('_')+'.pdf';
}
function _pdfMat(p){return String(p==null?'':p).replace(/[\s.·-]+/g,'');}
// ── Helper universal de guardado PDF (móvil + escritorio) ────────────────────
function _savePDF(doc, filename, late){
  if(_pdfLate(doc,filename,_savePDF,late))return;if(_pdfShareTry(doc,d=>_savePDF(d,filename,1),filename))return; // «Enviar»: menú de compartir con el PDF adjunto (#96)
  try{
    const blob=doc.output('blob');
    const isMobile=/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if(isMobile&&!('download' in HTMLAnchorElement.prototype)){
      // Móvil sin «download» (navegador muy antiguo): abrir en nueva pestaña, como antes
      const url=URL.createObjectURL(blob);
      const w=window.open(url,'_blank');
      if(!w){
        // Popup bloqueado — navegar directamente al PDF
        const dataUri=doc.output('datauristring');
        const a=document.createElement('a');a.href=dataUri;a.target='_blank';
        document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),1000);
      }
      setTimeout(()=>URL.revokeObjectURL(url),120000);
    } else {
      // Descarga con su nombre. En el móvil ya no se abre una pestaña con el blob (el fichero salía con un nombre aleatorio):
      // Android lo guarda con este nombre y ofrece abrirlo; iOS pregunta «Ver» o «Descargar» (en la app instalada, vista previa).
      let f=blob;if(isMobile){try{f=new File([blob],filename,{type:'application/pdf'});}catch(e){}}
      const url=URL.createObjectURL(f);
      const a=document.createElement('a');a.href=url;a.download=filename;
      document.body.appendChild(a);a.click();
      setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},isMobile?120000:2000);
    }
  }catch(e){
    // Fallback: datauri en nueva pestaña
    try{
      const dataUri=doc.output('datauristring');
      const w=window.open('','_blank');
      if(w){w.document.write('<iframe src="'+dataUri+'" style="width:100%;height:100%;border:none"></iframe>');}
      else{const a=document.createElement('a');a.href=dataUri;a.download=filename;a.target='_blank';document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),2000);}
    }catch(e2){uiAlert('Error al generar el PDF: '+e2.message);}
  }
}

// «Enviar» PDF: el mismo generador de siempre; _savePDF/_pdfDownload pasan el PDF al menú de compartir del móvil
// (navigator.share con el fichero) si el navegador lo admite; si no, o si falla, hacen lo de siempre (abrir o descargar).
var _pdfSendName=null;
async function _pdfSend(k,a,c){
  // El nombre del fichero es el mismo que al descargar: lo pone cada generador con _pdfName; aquí solo se activa el «modo Enviar»
  const run=k==='ct'?()=>generateContractPDF(a,c):k==='qt'?()=>generateQuotePDF(a):k==='ax'?()=>generateExtensionPDF(a):k==='rc'?()=>generateReceiptPDF(a):k==='ec'?()=>generateClientStatementPDF(a,c):k==='lq'?()=>dlOwnerReport(a,c):null;
  if(!run)return;
  _pdfSendName=true;
  try{await run();}finally{_pdfSendName=null;}
}
// jsPDF solo comprime en la PRIMERA llamada a output(): el PDF se saca una sola vez y, si compartir falla, se reutiliza (mismos bytes).
function _pdfShareTry(doc,fallback,filename){
  const n=String(filename||'documento.pdf');if(!_pdfSendName)return false;_pdfSendName=null;
  try{
    if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function')return false;
    if(!navigator.canShare({files:[new File([],n,{type:'application/pdf'})]}))return false;
    const ab=doc.output('arraybuffer'),blob=new Blob([ab],{type:'application/pdf'});
    const d2={output:t=>{
      if(t==='blob')return blob;if(t==='arraybuffer')return ab;
      if(t==='datauristring'){const u=new Uint8Array(ab);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return 'data:application/pdf;filename=generated.pdf;base64,'+btoa(s);}
      return doc.output(t);}};
    navigator.share({files:[new File([blob],n,{type:'application/pdf'})]}).catch(e=>{if(!e||e.name!=='AbortError')fallback(d2);}); // cancelar el menú no hace nada; otro error: lo de siempre
    return true;
  }catch(e){return false;}
}

async function generateReceiptPDF(bookingId){
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  // ── Buscar alquiler ───────────────────────────────────────────────────────
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===bookingId){_bv=v;_bb=b;}});});
  if(!_bv||!_bb){uiAlert('Alquiler no encontrado');return;}
  const b=_bb,v=_bv;

  // ── Datos empresa / arrendador ────────────────────────────────────────────
  const co=getCompanyData();
  const arNombre=co.nombre||'DEIROS Fleet';
  const arNif=co.nif||'';
  const arDir=co.direccion||'';
  const arTel=co.telefono||'';
  const arEmail=co.email||'';

  // ── jsPDF setup ───────────────────────────────────────────────────────────
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210;
  const PURPLE=PDFS.P,DARK=PDFS.K,GRAY=PDFS.T2,LGRAY=PDFS.T2,LINEC=PDFS.LN;
  const mg=16,cW=W-2*mg;

  const fmtM=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const fmtDate=d=>{if(!d)return '—';const[yr,mo,dd]=d.split('-');return dd+'/'+mo+'/'+yr;};
  const _vDesc=v.make?((v.make+' '+(v.model||'')).trim()||v.name||'—'):(v.name||v.model||'—');

  // ── Cálculos ──────────────────────────────────────────────────────────────
  const _isCanc=!!b.cancelled;
  const totAlq=_bookingClientTotal(b); // total del cliente (sin gastos internos). Cancelado: solo la penalización
  const fianza=_isCanc?0:Number(b.fianza||0); // cancelado: no se pide fianza
  const _fzSt=_isCanc?'':_fianzaStatus(b); // '', pending, returned, retained, partial
  const _fzCerrada=_fzSt==='returned'||_fzSt==='retained'||_fzSt==='partial'; // ya depositada y resuelta
  const _fzRet=_fzSt==='retained'?fianza:_fzSt==='partial'?Math.min(fianza,Number(b.fianzaRetainedAmount)||0):0;
  const totTotal=totAlq+fianza;
  const _cb=_bkCobro(b); // #137: el mismo cobro que la ficha (Cobrado / Parcial / Pendiente y lo que falta del alquiler); la fianza va aparte
  const abono=_cb.rec;
  const dur=_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime));
  const receiptNum='REC-'+new Date().getFullYear()+'-'+((b.id||'').replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase()||'000000');
  const alqPagado=_cb.old?totAlq:Math.round((totAlq-_cb.falta)*100)/100; // antiguo marcado cobrado (o paid) sin cantidad: cobrado. Pagado = total − lo que falta (ficha): una ampliación sin cobrar no la paga la fianza; #195: «Fianza retenida» no está en lo que falta (la paga la fianza)
  const alqPendiente=_cb.falta;
  const fianzaPagada=fianza>0?(_fzSt==='returned'&&_cb.fzIn!=null?_cb.fzIn:_fzCerrada?fianza:Math.max(0,Math.min(abono-alqPagado,fianza))):0; // A10: devuelta = solo la que consta en lo recibido
  const fianzaPendiente=_fzCerrada?0:Math.max(0,fianza-fianzaPagada);
  const _fzNoCob=_fzSt==='returned'&&fianzaPagada===0; // A10: devuelta sin constar cobrada («no consta cobrada»)
  const pendiente=alqPendiente; // #137: la fianza no es pendiente del alquiler; tiene su propio bloque (05 Fianza)
  const paidFull=totTotal>0&&pendiente===0;
  const conceptoPendiente=alqPendiente>0&&fianzaPendiente>0?'alquiler y fianza':alqPendiente>0?'alquiler':fianzaPendiente>0?'fianza reembolsable':'';

  // ── Estilo «Ficha suiza»: rótulos en la columna izquierda (mg) y contenido desde L ──
  let y=0;
  const L=mg+34,R=mg+cW,L2=L+(R-L)/2+4,INK=PDFS.T,MID=PDFS.T2,SOFT=PDFS.T2,HAIR=PDFS.LN;
const _plCob=(!_isCanc&&_cb.plat&&_cb.st==='pen')?'LO COBRA '+_cb.plat.toUpperCase():''; /* #147: Amovens/Getaround sin cantidad apuntada (= ficha «Lo cobra …») */const stMsg=_isCanc?'ALQUILER CANCELADO  —  '+(totAlq!==0?'solo se liquida la penalización: '+fmtM(totAlq):'sin penalización')
    :_cb.st==='nada'?'SIN IMPORTE A LIQUIDAR'
    :_cb.st==='cob'?(fianzaPendiente>0?'ALQUILER LIQUIDADO COMPLETAMENTE  —  la fianza va aparte':'IMPORTE LIQUIDADO COMPLETAMENTE')
    :_cb.st==='par'?'PAGO PARCIAL  —  recibido '+fmtM(alqPagado)+' · alquiler '+fmtM(alqPendiente)+' por abonar'
    :_plCob?_plCob+'  —  alquiler '+fmtM(alqPendiente)+' a pagar a través de la plataforma':'PENDIENTE DE LIQUIDACIÓN  —  alquiler '+fmtM(alqPendiente)+' por abonar';
  // Título y sello de estado (solo trazo); debajo, el estado en una línea (sello y línea salen de la misma condición: el estado de cobro de la ficha, #137)
  y=_pdfTitle(doc,PDFS.TOP,'Recibo',_isCanc?'CANCELADO':_plCob||{cob:'PAGADO',par:'PAGO PARCIAL',pen:'PENDIENTE DE COBRO',nada:'SIN IMPORTE'}[_cb.st]);
  doc.setFont('jbm','normal');doc.setFontSize(6.8);doc.setTextColor(...MID);doc.text(_pdfFit(doc,stMsg,cW),mg,y);
  y+=12;

  // ══════════════════════════════════════════════════════════════════════════
  // 01 PARTES: ARRENDADOR | ARRENDATARIO
  // ══════════════════════════════════════════════════════════════════════════
  _pdfLbl(doc,y,1,'Partes');
  const colW=(R-L)/2-6;
  let yA=y;
  _pdfField(doc,L,yA,'Arrendador',arNombre,colW);yA+=10;
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);
  if(arNif){doc.text('NIF/CIF: '+arNif,L,yA);yA+=4;}
  if(arDir){doc.text(_pdfFit(doc,arDir,colW),L,yA);yA+=4;}
  if(arTel){doc.text('Tel.: '+arTel,L,yA);yA+=4;}
  if(arEmail){doc.text(_pdfFit(doc,arEmail,colW),L,yA);yA+=4;}
  let yR=y;
  _pdfField(doc,L2,yR,'Arrendatario',b.clientName||'—',colW);yR+=10;
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);
  if(b.clientDni){doc.text('DNI/NIE: '+b.clientDni,L2,yR);yR+=4;}
  if(b.clientPhone){doc.text('Tel.: '+b.clientPhone,L2,yR);yR+=4;}
  y=Math.max(yA,yR)+8;

  // ══════════════════════════════════════════════════════════════════════════
  // 02 VEHÍCULO (matrícula en recuadro fino)
  // ══════════════════════════════════════════════════════════════════════════
  _pdfLbl(doc,y,2,'Vehículo');
  doc.setFont('jbm','bold');doc.setFontSize(11);
  const _pw=v.plate?doc.getTextWidth(v.plate)+8:0;
  doc.setFont('syne','bold');doc.setFontSize(13);doc.setTextColor(...INK);doc.text(_pdfFit(doc,_vDesc,R-L-_pw-6),L,y+0.5);
  if(v.plate){
    doc.setFont('jbm','bold');doc.setFontSize(11);doc.setDrawColor(...INK);doc.setLineWidth(0.35);
    doc.roundedRect(R-_pw,y-5.5,_pw,8.5,1,1,'S');doc.setLineWidth(0.2);
    doc.setTextColor(...INK);doc.text(v.plate,R-_pw/2,y+0.6,{align:'center'});
  }
  y+=14;

  // ══════════════════════════════════════════════════════════════════════════
  // 03 PERIODO: recogida → devolución
  // ══════════════════════════════════════════════════════════════════════════
  _pdfLbl(doc,y,3,'Periodo');
  doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...SOFT);
  doc.text('RECOGIDA',L,y);doc.text('DEVOLUCIÓN',R,y,{align:'right'});
  doc.setFont('jbm','bold');doc.setFontSize(14);doc.setTextColor(...INK);
  doc.text(fmtDate(b.startDate),L,y+7);doc.text(fmtDate(b.endDate),R,y+7,{align:'right'});
  doc.setFont('jbm','normal');doc.setFontSize(8);doc.setTextColor(...MID);
  if(b.startTime)doc.text(b.startTime,L,y+12);
  if(b.endTime)doc.text(b.endTime,R,y+12,{align:'right'});
  {const ax1=L+42,ax2=R-42;
   doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.3);doc.line(ax1,y+5,ax2,y+5);doc.line(ax2-2,y+3.8,ax2,y+5);doc.line(ax2-2,y+6.2,ax2,y+5);doc.setLineWidth(0.2);
   doc.setFont('jbm','bold');doc.setFontSize(7.5);doc.setTextColor(...PDFS.P);doc.text(dur.toUpperCase(),(ax1+ax2)/2,y+3,{align:'center'});}
  y+=22;

  // ══════════════════════════════════════════════════════════════════════════
  // 04 DESGLOSE ECONÓMICO
  // ══════════════════════════════════════════════════════════════════════════
  _pdfLbl(doc,y,4,'Desglose');
  const c1=L,c2r=R-56,c3r=R-28,c4=R,_cw=c2r-c1-24;
  doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...SOFT);
  doc.text('CONCEPTO',c1,y);doc.text('IMPORTE',c2r,y,{align:'right'});doc.text('RECIBIDO',c3r,y,{align:'right'});doc.text('PENDIENTE',c4,y,{align:'right'});
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(L,y+2,R,y+2);doc.setLineWidth(0.2);
  y+=8;
  // Fila: concepto + importe / recibido / pendiente (cifras en mono; lo pendiente en morado)
  const row=(lbl,imp,rec,pend,bold)=>{
    if(y+4>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(8.5);doc.setTextColor(...INK);doc.text(_pdfFit(doc,lbl,_cw),c1,y);
    doc.setFont('jbm',bold?'bold':'normal');doc.setFontSize(8.5);doc.text(imp,c2r,y,{align:'right'});
    doc.setTextColor(...MID);doc.text(rec,c3r,y,{align:'right'});
    doc.setTextColor(...(pend==='—'?SOFT:PDFS.P));doc.text(pend,c4,y,{align:'right'});
    doc.setDrawColor(...HAIR);doc.setLineWidth(0.15);doc.line(L,y+2.6,R,y+2.6);doc.setLineWidth(0.2);
    y+=7.5;
  };

  // Obtener extras para el desglose (b.extras tiene prioridad, fallback a b.finance._autoExtra)
  const _pdfExtrasBase=(b.extras||[]).length>0
    ? b.extras
    : (b.finance||[]).filter(f=>f._autoExtra&&f.type==='income').map(f=>({label:f.concept,amount:f.amount}));
  // Cobros de devolución (exceso de km / combustible faltante)
  const _pdfReturnCharges=(b.finance||[]).filter(f=>f._returnCharge&&f.type==='income').map(f=>({label:f.concept,amount:f.amount}));
  // Ingresos adicionales manuales: suman en el total, así que van como línea
  const _pdfOtherInc=(b.finance||[]).filter(f=>f.type==='income'&&!f._autoExtra&&!f._returnCharge&&!f._cancellation&&!String(f.concept||'').startsWith('Ampliaci')).map(f=>({label:f.concept,amount:f.amount}));
  const _pdfExtras=_isCanc?[]:_pdfExtrasBase.concat(_pdfReturnCharges,_pdfOtherInc); // cancelado: sin extras
  const _pdfExts=_isCanc?[]:(b.finance||[]).filter(f=>f.type==='income'&&f.concept&&f.concept.startsWith('Ampliaci'));
  const _ext0=_pdfExts.map(ex=>/(\d{4}-\d{2}-\d{2})\s*[→\-]\s*(\d{4}-\d{2}-\d{2})/.exec(ex.concept||'')).find(Boolean); // primera ampliación: su fecha de origen es el fin del periodo base
  const durBase=_rentDaysTxt(_rentDays(b.startDate,b.startTime,_ext0?_ext0[1]:b.endDate,b.endTime));

  const _hasExtras=_pdfExtras.length>0;
  const _hasExt=_pdfExts.length>0;
  const _hasLines=_hasExtras||_hasExt;

  // ── Fila base alquiler ───────────────────────────────────────────────────
  const _baseLbl=_isCanc?'Penalización por cancelación'+(b.cancellation&&b.cancellation.by!=='client'&&totAlq!==0?' (a favor del cliente)':''):'Base alquiler ('+durBase+')';
  // El estado de pago del alquiler (recibido / pendiente) va siempre en la fila TOTAL ALQUILER
  row(_baseLbl,fmtM(_isCanc?totAlq:b.amount),'—','—');

  // ── Filas ampliación ────────────────────────────────────────────────────
  if(_hasExt){
    _pdfExts.forEach(ex=>{
      const m=/(\d{4}-\d{2}-\d{2})\s*[→\-]\s*(\d{4}-\d{2}-\d{2})/.exec(ex.concept||'');
      const d=m?daysBetween(m[1],m[2]):0;
      const _ax=_ampEx(ex); // A7: los extras por día de la ampliación, en sus filas
      row('Ampliación'+(d?' ('+d+' día'+(d!==1?'s':'')+')':''),fmtM(Math.round((Number(ex.amount||0)-_ax.tot)*100)/100),'—','—');
      _ax.items.forEach(i=>row('+ '+i.label+' (ampliación)',fmtM(i.amt),'—','—'));
    });
  }

  // ── Filas extras ─────────────────────────────────────────────────────────
  if(_hasExtras){
    _pdfExtras.forEach(ex=>row('+ '+(ex.label||'Extra'),fmtM(Number(ex.amount||ex.amt||0)),'—','—'));
  }
  // ── TOTAL ALQUILER: doble filete contable (la fianza va aparte, en su propio bloque) ──
  if(y+30>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}
  y+=1;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(L,y-3.5,R,y-3.5);doc.setLineWidth(0.2);doc.line(L,y-2.6,R,y-2.6);
  doc.setFont('syne','bold');doc.setFontSize(9);doc.setTextColor(...PDFS.K);doc.text(_isCanc?'TOTAL':'TOTAL ALQUILER',c1,y+3);
  doc.setFont('jbm','bold');doc.setFontSize(9);
  doc.text(fmtM(totAlq),c2r,y+3,{align:'right'});doc.text(fmtM(alqPagado),c3r,y+3,{align:'right'});
  doc.setTextColor(...(alqPendiente>0?PDFS.P:PDFS.K));doc.text(alqPendiente>0?fmtM(alqPendiente):'—',c4,y+3,{align:'right'});
  y+=13;

  // ── Cifra principal: SOLO el alquiler (la fianza no se suma) ──
  if(y+14>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}
  doc.setFont('jbm','normal');doc.setFontSize(6.5);doc.setTextColor(...SOFT);
  doc.text(totAlq===0?'SIN IMPORTE A LIQUIDAR':_isCanc?(alqPendiente>0?'PENALIZACIÓN PENDIENTE DE COBRO':'PENALIZACIÓN ABONADA'):alqPendiente>0?(_plCob||'ALQUILER PENDIENTE DE COBRO'):'ALQUILER COMPLETAMENTE ABONADO',R,y,{align:'right'});
  doc.setFont('syne','bold');doc.setFontSize(24);doc.setTextColor(...PDFS.P);
  doc.text(fmtM(alqPendiente>0?alqPendiente:alqPagado),R,y+10,{align:'right'});
  y+=20;

  // ══════════════════════════════════════════════════════════════════════════
  // 05 FIANZA: bloque propio (cobrada, devuelta, retenida o pendiente); no se suma al alquiler
  // ══════════════════════════════════════════════════════════════════════════
  let _nF=5;
  if(fianza>0){
    if(y+26>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}
    _pdfLbl(doc,y,_nF++,'Fianza');
    row(_fzNoCob?'Fianza (no consta cobrada)':_fzSt==='returned'?'Fianza (depositada y devuelta)':_fzSt==='retained'?'Fianza (retenida íntegra)':_fzSt==='partial'?'Fianza (retención parcial)':'Fianza reembolsable',fmtM(fianza),_fzNoCob?'—':fmtM(fianzaPagada),fianzaPendiente>0?fmtM(fianzaPendiente):'—');
    const _fzEst=_fzNoCob?'NO CONSTA COBRADA':_fzSt==='returned'?'DEVUELTA':_fzSt==='retained'?'RETENIDA':_fzSt==='partial'?'RETENCIÓN PARCIAL':fianzaPendiente===0?'COBRADA':fianzaPagada>0?'COBRADA EN PARTE':'PENDIENTE DE COBRO';
    doc.setFont('jbm','bold');doc.setFontSize(6.8);doc.setTextColor(...PDFS.P);
    doc.text('ESTADO DE LA FIANZA: '+_fzEst,L,y);
    doc.setFont('jbm','normal');doc.setTextColor(...SOFT);doc.text('NO SE SUMA AL ALQUILER',R,y,{align:'right'});
    y+=4.5;
    // Detalle: devuelta / retenida (importe y motivo) o, si sigue abierta, la nota de reembolso. Lo retenido sale arriba como ingreso «Fianza retenida» (#195), menos lo que paga de km y combustible.
    const _fzTxt=_fzNoCob?'Fianza: no consta como cobrada en lo recibido. No hay nada que devolver.':_fzSt==='returned'?'Devuelta al cliente: '+fmtM(fianzaPagada)+(b.fianzaReturnedAt?' el '+fmtDate(String(b.fianzaReturnedAt).slice(0,10)):'')+'. No hay importe pendiente.'
      :(_fzSt==='retained'||_fzSt==='partial')?'Retenido: '+fmtM(_fzRet)+(fianza-_fzRet>0?' · Devuelto: '+fmtM(fianza-_fzRet):'')+(b.fianzaRetainedReason?' · Motivo: '+b.fianzaRetainedReason:'')
      :'* La fianza de '+fmtM(fianza)+' es reembolsable al finalizar el alquiler, previa comprobación del estado del vehículo.';
    doc.setFontSize(6.8);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
    const _fzL=doc.splitTextToSize(_fzTxt,R-L);
    doc.text(_fzL,L,y);
    y+=3.6*_fzL.length+10;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // FIRMAS (siempre; si no caben, en la página siguiente)
  // ══════════════════════════════════════════════════════════════════════════
  if(y+34>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}
  _pdfLbl(doc,y,_nF,'Firmas');
  y=_pdfSign(doc,y-4,['El arrendador',arNombre,arNif],['El arrendatario',b.clientName||'',b.clientDni||''],L);

  _pdfBrand(doc,_isCanc?'RECIBO DE CANCELACIÓN':'RECIBO DE RESERVA',[receiptNum,new Date().toLocaleDateString('es-ES')]);
  _savePDF(doc,_pdfName('Recibo',[_pdfMat(v.plate),b.clientName,_qtHoyMadrid()]));
  }catch(e){uiAlert('Error al generar el recibo:\n'+e.message);}
}

// ── Estado de cuenta en PDF (18/12/2026): «Ficha suiza» como el recibo. 01 Partes · 02 Pendiente (cada alquiler con coche y matrícula, fechas, importe,
// cobrado y pendiente; debajo sus partidas, los pagos y la fianza) · total adeudado · 03 Forma de pago · (04 Ya pagados, si se pide). Cifras de _clDeuda.
async function generateClientStatementPDF(clId,hist){
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  const cl=CL.find(c=>c.id===clId);if(!cl){uiAlert('Cliente no encontrado');return;}
  const D=_clDeuda(cl,!!hist),co=getCompanyData(),hoy=_qtHoyMadrid(),nR=D.rows.length,deb=D.tot>0;
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,mg=PDFS.MG,cW=W-2*mg,L=mg+34,R=mg+cW,L2=L+(R-L)/2+4,INK=PDFS.T,MID=PDFS.T2,HAIR=PDFS.LN;
  const fM=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0),r2=x=>Math.round(x*100)/100;
  const num='EC-'+hoy.slice(0,4)+'-'+((cl.id||'').replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase()||'000000');
  const vD=v=>v.make?((v.make+' '+(v.model||'')).trim()||v.name||'—'):(v.name||v.model||'—');
  let y=_pdfTitle(doc,PDFS.TOP,'Estado de cuenta',deb?'PENDIENTE DE PAGO':'AL CORRIENTE');
  doc.setFont('jbm','normal');doc.setFontSize(6.8);doc.setTextColor(...MID);
  doc.text(_pdfFit(doc,'A '+fmtDMY(hoy)+'  —  '+(deb?'importe pendiente '+fM(D.tot)+' de '+nR+' alquiler'+(nR!==1?'es':'')+(D.nV>1?' en '+D.nV+' vehículos':''):'sin importes pendientes de pago'),cW),mg,y);
  y+=12;
  const pg=need=>{if(y+need>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}};
  // 01 PARTES: empresa | cliente (nombre y DNI completos: el documento es para el cliente)
  _pdfLbl(doc,y,1,'Partes');
  const colW=(R-L)/2-6;let yA=y,yB=y;
  _pdfField(doc,L,yA,'Empresa',co.nombre||'DEIROS Fleet',colW);yA+=10;
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);
  [co.nif?'NIF/CIF: '+co.nif:'',co.direccion||'',co.telefono?'Tel.: '+co.telefono:'',co.email||''].filter(Boolean).forEach(t=>{doc.text(_pdfFit(doc,t,colW),L,yA);yA+=4;});
  _pdfField(doc,L2,yB,'Cliente',cl.name||'—',colW);yB+=10;
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);
  [cl.dni?'DNI/NIE: '+cl.dni:'',cl.phone?'Tel.: '+cl.phone:'',cl.address||''].filter(Boolean).forEach(t=>{doc.text(_pdfFit(doc,t,colW),L2,yB);yB+=4;});
  y=Math.max(yA,yB)+8;
  // Tabla: ALQUILER · IMPORTE · COBRADO · PENDIENTE (las columnas del recibo)
  const c2=R-56,c3=R-28,cw=c2-L-22;
  const th=()=>{doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...MID);
    doc.text('ALQUILER',L,y);doc.text('IMPORTE',c2,y,{align:'right'});doc.text('COBRADO',c3,y,{align:'right'});doc.text('PENDIENTE',R,y,{align:'right'});
    doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(L,y+2,R,y+2);doc.setLineWidth(0.2);y+=8;};
  const bloque=(r,det)=>{ // un alquiler; det: con sus partidas, pagos y fianza
    const {v,b,c}=r,cob=c.old?c.alq:c.cub,lin=det?_ecLines(b):[];
    doc.setFont('helvetica','normal');doc.setFontSize(7.2);
    const tx=(det?[_ecPagos(b,c),_ecFz(b,c)]:[]).filter(Boolean).map(t=>doc.splitTextToSize(t,R-L-3));
    pg(12+4.2*lin.length+tx.reduce((s,x)=>s+3.8*x.length,0));
    doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(...INK);
    doc.text(_pdfFit(doc,vD(v)+(v.plate?'  ·  '+v.plate:''),cw),L,y);
    doc.setFont('jbm','bold');doc.text(fM(c.alq),c2,y,{align:'right'});
    doc.setFont('jbm','normal');doc.setTextColor(...MID);doc.text(fM(cob),c3,y,{align:'right'});
    doc.setFont('jbm','bold');doc.setTextColor(...(c.falta>0?PDFS.P:MID));doc.text(c.falta>0?fM(c.falta):'—',R,y,{align:'right'});
    y+=4.2;
    doc.setFont('jbm','normal');doc.setFontSize(7);doc.setTextColor(...MID);
    doc.text(_pdfFit(doc,fmtDMY(b.startDate)+' a '+fmtDMY(b.endDate)+'  ·  '+(c.canc?'Cancelado':c.falta>0?(c.st==='par'?'Pago parcial':'Sin pagar'):'Pagado'),cw),L,y);y+=4.2;
    doc.setFont('helvetica','normal');doc.setFontSize(7.2);doc.setTextColor(...MID);
    lin.forEach(([t,a])=>{doc.text(_pdfFit(doc,t,cw-3),L+3,y);doc.text(fM(a),c2,y,{align:'right'});y+=4.2;});
    tx.forEach(s=>{doc.text(s,L+3,y);y+=3.8*s.length;});
    doc.setDrawColor(...HAIR);doc.setLineWidth(0.15);doc.line(L,y-1.4,R,y-1.4);y+=4;
  };
  // 02 PENDIENTE
  _pdfLbl(doc,y,2,'Pendiente');
  if(!nR){doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(...INK);doc.text('No hay importes pendientes de pago a '+fmtDMY(hoy)+'.',L,y);y+=14;}
  else{
    th();D.rows.forEach(r=>bloque(r,true));
    pg(34);y+=1;
    doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(L,y-3.5,R,y-3.5);doc.setLineWidth(0.2);doc.line(L,y-2.6,R,y-2.6);
    doc.setFont('syne','bold');doc.setFontSize(9);doc.setTextColor(...PDFS.K);doc.text('TOTAL',L,y+3);
    doc.setFont('jbm','bold');doc.setFontSize(9);
    doc.text(fM(r2(D.rows.reduce((s,r)=>s+r.c.alq,0))),c2,y+3,{align:'right'});doc.text(fM(r2(D.rows.reduce((s,r)=>s+(r.c.old?r.c.alq:r.c.cub),0))),c3,y+3,{align:'right'});
    doc.setTextColor(...PDFS.P);doc.text(fM(D.tot),R,y+3,{align:'right'});
    y+=13;
    doc.setFont('jbm','normal');doc.setFontSize(6.5);doc.setTextColor(...MID);doc.text('TOTAL ADEUDADO',R,y,{align:'right'});
    doc.setFont('syne','bold');doc.setFontSize(24);doc.setTextColor(...PDFS.P);doc.text(fM(D.tot),R,y+10,{align:'right'});
    y+=18;
  }
  // Nota (debajo del total, para que no quede sola en otra página)
  doc.setFont('helvetica','normal');doc.setFontSize(6.8);
  const nt=doc.splitTextToSize('Importes con IVA incluido. «Cobrado» es lo recibido que corresponde al alquiler; la fianza va aparte y no se suma al importe pendiente. Los alquileres que se pagan a través de Amovens o Getaround no figuran en este documento.',R-L);
  pg(3.6*nt.length);doc.setTextColor(...MID);doc.text(nt,L,y);y+=3.6*nt.length+10;
  let n=3;
  // 03 FORMA DE PAGO (solo si debe): la de los datos de empresa, el IBAN y el Bizum si existen, la referencia y el contacto
  if(deb){
    doc.setFont('helvetica','normal');doc.setFontSize(8);
    const s=doc.splitTextToSize([co.formaPago?'Forma de pago: '+co.formaPago+'.':'',String(co.iban||'').trim()?'IBAN: '+String(co.iban).trim():'',String(co.bizum||'').trim()?'Bizum: '+String(co.bizum).trim():'','Concepto del pago: '+num+'.',(co.telefono||co.email)?'Para pagar o para cualquier duda: '+[co.telefono,co.email].filter(Boolean).join(' · ')+'.':''].filter(Boolean).join('\n'),R-L);
    pg(10+4*s.length);_pdfLbl(doc,y,n++,'Forma de pago');
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...INK);doc.text(s,L,y);y+=4*s.length+8;
  }
  // 04 YA PAGADOS (opcional): una fila por alquiler, sin partidas
  if(hist){
    pg(24);_pdfLbl(doc,y,n++,'Ya pagados');
    if(!D.pag.length){doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(...INK);doc.text('No hay alquileres pagados.',L,y);y+=12;}
    else{th();D.pag.forEach(r=>bloque(r,false));y+=4;}
  }
  _pdfBrand(doc,'Estado de cuenta',[num,fmtDMY(hoy)]);
  _savePDF(doc,_pdfName('Estado-cuenta',[cl.name,hoy]));
  }catch(e){uiAlert('Error al generar el estado de cuenta:\n'+e.message);}
}

// ── Anexo de Ampliación PDF ───────────────────────────────────────────────
async function generateExtensionPDF(bookingId){
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  // Anexo de la última «Ampliación» registrada en b.finance del alquiler indicado (o del de la última ampliación confirmada)
  const _last=window._extLastData;
  const _bid=bookingId||(_last&&_last.bookingId);
  let _bv=null,_bb=null;
  V.forEach(v=>{(v.bookings||[]).forEach(b=>{if(b.id===_bid){_bv=v;_bb=b;}});});
  if(!_bv||!_bb){uiAlert('Alquiler no encontrado.');return;}
  const _amp=(_bb.finance||[]).filter(f=>f&&f.type==='income'&&String(f.concept||'').startsWith('Ampliaci')).pop();
  const _am=_amp&&String(_amp.concept).match(/(\d{4}-\d{2}-\d{2})\D+(\d{4}-\d{2}-\d{2})/);
  if(!_am){uiAlert('Confirma primero la ampliación para generar el anexo.');return;}
  const _an=re=>{const x=String(_amp.notes||'').match(re);return x?Number(x[1]):NaN;};
  const _ext=Number(_amp.amount)||0,_cur0=_an(/Total anterior:\s*([\d.]+)/),_new0=_an(/Nuevo total:\s*([\d.]+)/);
  const _cur=Number.isFinite(_cur0)?_cur0:Math.max(0,_bookingClientTotal(_bb)-_ext);
  const d={bookingId:_bb.id,origEnd:_am[1],newEnd:_am[2],newTime:(_last&&_last.bookingId===_bb.id&&_last.newEnd===_am[2])?_last.newTime:(_bb.endDate===_am[2]?(_bb.endTime||''):''),curTotal:_cur,extraPrice:_ext,newTotal:Number.isFinite(_new0)&&_new0>0?_new0:_cur+_ext};
  const co=getCompanyData();
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,mg=16,cW=W-2*mg;
  const PURPLE=PDFS.P,DARK=PDFS.K,GRAY=PDFS.T2,LGRAY=PDFS.T2,LINEC=PDFS.LN;
  const fE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const fmtDate=s=>{if(!s)return'—';const[yr,mo,dd]=s.split('-');return dd+'/'+mo+'/'+yr;};
  const arNombre=co.nombre||'DEIROS Fleet';
  const arNif=co.nif||'';
  const _vDesc=_bv.make?((_bv.make+' '+(_bv.model||'')).trim()||_bv.name||'—'):(_bv.name||_bv.model||'—');
  const annexNum='ANEX-'+new Date().getFullYear()+'-'+((d.bookingId||'').replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase()||'000000');
  const _nT=d.newTime||_bb.endTime,_dE=_rentDays(d.origEnd,_bb.endTime,d.newEnd,_nT); // hora de fin anterior: la de la fila «Hora devolución»
  const durOrig=_rentDaysTxt(_rentDays(_bb.startDate,_bb.startTime,d.origEnd,_bb.endTime));
  const durNew=_rentDaysTxt(_rentDays(_bb.startDate,_bb.startTime,d.newEnd,_nT));
  const durExt=_rentDaysTxt(_dE);

  // ── Estilo «Ficha suiza»: rótulos en la columna izquierda (mg) y contenido desde L ──
  const L=mg+34,R=mg+cW,L2=L+(R-L)/2+4,INK=PDFS.T,MID=PDFS.T2,SOFT=PDFS.T2,HAIR=PDFS.LN;
let y=_pdfTitle(doc,PDFS.TOP,'Anexo','AMPLIACIÓN');
  doc.setFont('jbm','normal');doc.setFontSize(6.8);doc.setTextColor(...MID);
  doc.text(_pdfFit(doc,'Modificación de contrato por ampliación del periodo de alquiler — Ampliación '+durExt+' adicional'+(_dE.dias===1&&!_dE.horas?'':'es'),cW),mg,y);
  y+=12;

  // ── 01 Partes ─────────────────────────────────────────────────────────────
  _pdfLbl(doc,y,1,'Partes');
  const colW=(R-L)/2-6;
  _pdfField(doc,L,y,'Arrendador',arNombre,colW);
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);
  if(arNif){doc.text('NIF/CIF: '+arNif,L,y+10);}
  _pdfField(doc,L2,y,'Arrendatario',_bb.clientName||'—',colW);
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);
  if(_bb.clientDni){doc.text('DNI/NIE: '+_bb.clientDni,L2,y+10);}
  if(_bb.clientPhone){doc.text('Tel.: '+_bb.clientPhone,L2,y+14);}
  y+=24;

  // ── 02 Vehículo (matrícula en recuadro fino) ──────────────────────────────
  _pdfLbl(doc,y,2,'Vehículo');
  doc.setFont('jbm','bold');doc.setFontSize(11);
  const _pw=_bv.plate?doc.getTextWidth(_bv.plate)+8:0;
  doc.setFont('syne','bold');doc.setFontSize(13);doc.setTextColor(...INK);doc.text(_pdfFit(doc,_vDesc,R-L-_pw-6),L,y+0.5);
  if(_bv.plate){
    doc.setFont('jbm','bold');doc.setFontSize(11);doc.setDrawColor(...INK);doc.setLineWidth(0.35);
    doc.roundedRect(R-_pw,y-5.5,_pw,8.5,1,1,'S');doc.setLineWidth(0.2);
    doc.setTextColor(...INK);doc.text(_bv.plate,R-_pw/2,y+0.6,{align:'center'});
  }
  y+=14;

  // ── 03 Condiciones modificadas: original vs ampliado ──────────────────────
  _pdfLbl(doc,y,3,'Condiciones');
  const c1=L,c3=R-50,c4=R;
  doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...SOFT);
  doc.text('CONCEPTO',c1,y);doc.text('CONTRATO ORIGINAL',c3,y,{align:'right'});doc.text('TRAS AMPLIACIÓN',c4,y,{align:'right'});
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(L,y+2,R,y+2);doc.setLineWidth(0.2);
  y+=8;

  const tableRow=(lbl,orig,newVal,highlight)=>{
    doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...INK);doc.text(lbl,c1,y);
    doc.setFont('jbm','normal');doc.setTextColor(...MID);doc.text(orig,c3,y,{align:'right'});
    doc.setFont('jbm','bold');doc.setTextColor(...(highlight?PDFS.P:INK));doc.text(newVal,c4,y,{align:'right'});
    doc.setDrawColor(...HAIR);doc.setLineWidth(0.15);doc.line(L,y+2.6,R,y+2.6);doc.setLineWidth(0.2);
    y+=7.5;
  };

  tableRow('Fecha inicio',fmtDate(_bb.startDate),fmtDate(_bb.startDate),false);
  tableRow('Fecha fin',fmtDate(d.origEnd),fmtDate(d.newEnd),true);
  if(_bb.endTime||d.newTime){tableRow('Hora devolución',_bb.endTime||'—',d.newTime||_bb.endTime||'—',false);}
  tableRow('Duración total',durOrig,durNew+' (+'+durExt+')',true);
  if(_bkKmShow(_bb)){const _k0=_bkKmInc(_bv,_bb,d.origEnd,_bb.endTime),_k1=_bkKmInc(_bv,_bb,d.newEnd,_nT); // km incluidos antes y después (mismas horas que «Duración total»)
   if(_k1===null)tableRow('Km incluidos','Ilimitados','Ilimitados',false);
   else tableRow('Km incluidos',_kmTxt(_k0),_kmTxt(_k1)+(_k1>_k0?' (+'+_kmTxt(_k1-_k0)+')':''),_k1>_k0);}
  if(d.curTotal>0||d.newTotal>0){
    tableRow('Importe alquiler',fE(d.curTotal),fE(d.newTotal),true);
    const _ax=_ampEx(_amp); // A7: extras por día de esta ampliación
    tableRow('Ampliación (adicional)','—',fE(Math.round((d.extraPrice-_ax.tot)*100)/100),false);
    _ax.items.forEach(i=>tableRow('+ '+i.label.replace(/\s*\(.*\)$/,''),'—',fE(i.amt),false));
  }
  y+=3;

  // ── Resumen económico: doble filete y cifra protagonista (sin caja) ───────
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(L,y,R,y);doc.setLineWidth(0.2);doc.line(L,y+0.9,R,y+0.9);
  y+=8;
  doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
  doc.text('Importe por ampliación ('+durExt+' adicional'+(_dE.dias===1&&!_dE.horas?'':'es')+')',L,y);
  doc.setFontSize(7.5);doc.text('Nuevo total del alquiler',L,y+7);
  doc.setFont('syne','bold');doc.setFontSize(20);doc.setTextColor(...PDFS.P);doc.text(fE(d.extraPrice),R,y+1,{align:'right'});
  doc.setFont('jbm','bold');doc.setFontSize(10);doc.setTextColor(...INK);doc.text(fE(d.newTotal),R,y+8,{align:'right'});
  y+=20;

  // ── 04 Cláusula ───────────────────────────────────────────────────────────
  _pdfLbl(doc,y,4,'Cláusula');
  const clauses=[
    'Las partes acuerdan ampliar el periodo de alquiler establecido en el contrato original referenciado por el vehículo '+_vDesc+' (matrícula '+(_bv.plate||'—')+'), extendiéndose la fecha de devolución hasta el '+fmtDate(d.newEnd)+(d.newTime?' a las '+d.newTime:'')+', siendo la nueva duración total de '+durNew+'.',
    d.extraPrice>0?'El arrendatario abonará en concepto de ampliación la cantidad de '+fE(d.extraPrice)+', quedando el importe total del alquiler en '+fE(d.newTotal)+'. El pago se realizará en las mismas condiciones pactadas en el contrato original.':'La ampliación del periodo no conlleva coste económico adicional.',
    'Todas las demás condiciones del contrato original (franquicia, seguros, garantías y penalizaciones) permanecen vigentes e inalteradas durante el periodo ampliado. Los kilómetros incluidos se recalculan para la nueva duración con la misma regla del contrato, según la tabla anterior.',
  ];
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...INK);
  clauses.forEach((cl,i)=>{
    const ls=doc.splitTextToSize((i+1)+'. '+cl,R-L);
    doc.text(ls,L,y);y+=ls.length*4.2+2;
  });
  y+=6.5; // 1,5 mm menos que antes: la fila «Km incluidos» y la frase de la cláusula 3 hacen que las firmas sigan en la página 1

  // ── 05 Firmas ─────────────────────────────────────────────────────────────
  if(y+34>PDFS.BOT){doc.addPage();y=PDFS.TOP+4;}
  _pdfLbl(doc,y,5,'Firmas');
  y=_pdfSign(doc,y-4,['El arrendador',arNombre,arNif],['El arrendatario',_bb.clientName||'',_bb.clientDni||''],L);

  _pdfBrand(doc,'ANEXO DE AMPLIACIÓN',[annexNum,new Date().toLocaleDateString('es-ES')]);
  _savePDF(doc,_pdfName('Anexo-ampliacion',[_pdfMat(_bv.plate),_bb.clientName,_qtHoyMadrid()]));
  }catch(e){uiAlert('Error al generar el anexo:\n'+e.message);}
}

async function generateContractPDF(vId,bookingId){
  const v=V.find(x=>x.id===vId);if(!v)return;
  const b=(v.bookings||[]).find(x=>x.id===bookingId);if(!b)return;
  try{await _libNeed('jspdf');}catch(e){return;}
  const g=id=>document.getElementById(id)?.value||'';
  if(b.cancelled){uiAlert('Este alquiler está cancelado: no se puede generar el contrato.');return;}
  if(!g('ctClNombre').trim()||!g('ctClNif').trim()){uiAlert('Faltan el nombre y el NIF/DNI del cliente. Complétalos en el paso 2 antes de generar el contrato.');if(typeof _ctGo==='function')await _ctGo(2);return;}
  {const _am=_ctAgeCheck(b.startDate);if(_am){uiAlert(_am);if(typeof _ctGo==='function')await _ctGo(2);return;}if(!await _ctAgeAsk(b.startDate)){if(typeof _ctGo==='function')await _ctGo(2);return;}} // #193
  const _faltan=[['ctClDir','domicilio'],['ctClTel','teléfono'],['ctClNac','fecha de nacimiento'],['ctClLic','permiso de conducir'],['ctClLicExp','caducidad del permiso']].filter(x=>!g(x[0]).trim()).map(x=>x[1]);
  if(_faltan.length&&!await uiConfirm('Faltan datos del cliente: '+_faltan.join(', ')+'.\n\nSi continúas, el contrato indicará «[dato no informado]». ¿Generarlo igualmente?')){if(typeof _ctGo==='function')await _ctGo(2);return;}
  const _dR=_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),dur=_rentDaysU(_dR); // _dR: duración que se muestra; dur: días de los extras
  const _isFurgPDF=(v.vehicle_type||'turismo').startsWith('l');
  if((g('ctKmInc').trim()&&!_kmOrAlert(_parseKm(g('ctKmInc'))))||(g('ctVKm').trim()&&!_kmOrAlert(_parseKm(g('ctVKm'))))||(document.getElementById('ex_exKmPrepago')?.checked&&String(document.getElementById('exKmPrepagoN')?.value||'').trim()&&!_kmOrAlert(_parseKm(document.getElementById('exKmPrepagoN')?.value))))return;
  const _kmCalc=_parseKm(g('ctKmInc'))||calcKmIncExacto(b.startDate,b.startTime||'',b.endDate,b.endTime||'',_isFurgPDF);
  const _extrasItems=b.extras||{};
  const _kmBonus=(function(){
    if(document.getElementById('kmPackBox')&&window._kmUI)return _kmUIBonus(); // PR 21: selector común de paquetes de km
    const chk=id=>document.getElementById('ex_'+id)?.checked;
    if(chk('exKmIlimitados'))return Infinity;
    let bonus=0;
    if(chk('exBolsa1000'))bonus+=1000;
    if(chk('exBolsa500'))bonus+=500;
    if(chk('exBolsa200'))bonus+=200;
    if(chk('exKmPrepago'))bonus+=_parseKm(document.getElementById('exKmPrepagoN')?.value)||0;
    return bonus;
  })();
  const _kmFinal=_kmBonus===Infinity?'Ilimitados':(_kmCalc+_kmBonus)+' km';
  const co={nombre:g('ctArNombre'),nif:g('ctArNif'),direccion:g('ctArDir'),telefono:g('ctArTel'),email:g('ctArEmail'),ciudad:g('ctCiudad'),ciudadEntrega:g('ctEntLugar'),zonaAut:g('ctZona'),edadMin:'25',kmInc:String(_parseKm(g('ctKmInc'))??g('ctKmInc')),kmExtra:g('ctKmExtra'),fianza:g('ctFianza'),recargoCombL:g('ctRecargoL'),penalLimp:g('ctPenalLimp'),uso:g('ctUso'),formaPago:g('ctPago'),fuelLevel:g('ctFuelLevel')};
  // La fianza se guarda como valor por defecto solo si no viene de la propia reserva
  // El lugar de entrega tampoco, si viene del propio alquiler (#96)
  if(document.getElementById('ctSaveDefaults')?.checked)saveCompanyData(Object.assign({},_coPay(),co,b.fianza!=null&&b.fianza!==''?{fianza:getCompanyData().fianza}:{},String(b.deliveryPlace||'').trim()?{ciudadEntrega:getCompanyData().ciudadEntrega}:{}));
  if(co.fuelLevel){b.deliveredFuelLevel=co.fuelLevel;save();} // nivel de entrega real: lo usa la devolución
  // Fianza del contrato: queda registrada en el alquiler (control de fianzas, recibo)
  {const _fz=parseFloat(String(co.fianza||'').replace(',','.'));b.fianza=Number.isFinite(_fz)&&_fz>0?Math.round(_fz*100)/100:0;if(Number(b.fianzaRetainedAmount)>b.fianza)b.fianzaRetainedAmount=Math.min(Number(b.fianzaRetainedAmount),b.fianza);_fzRetSync(b);save();} // #195
  // Mismo precio del km excedido en la Tercera y en la Sexta; recargo de combustible por litro (4.4)
  const _kmXR=(function(){const t=String(co.kmExtra||'').trim()||'0.19';const n=parseFloat(t.replace(',','.'));return Number.isFinite(n)&&/^\d+[.,]\d$/.test(t)?n.toFixed(2).replace('.',','):t.replace('.',',');})(); // PR 21: «0.2» → «0,20»
  const _recN=parseFloat(String(co.recargoCombL||'').replace(',','.'));
  const _recXR=(Number.isFinite(_recN)&&_recN>=0?_recN:2).toFixed(2).replace('.',',');
  const veh={make:g('ctVMake'),model:g('ctVModel'),plate:g('ctVPlate'),fuel:g('ctVFuel'),km:String(_parseKm(g('ctVKm'))??g('ctVKm'))};
  const vehDesc=(veh.make&&veh.model?veh.make+' '+veh.model:veh.model||v.name);
  const cl={nombre:g('ctClNombre'),nif:g('ctClNif'),dir:g('ctClDir'),tel:g('ctClTel'),nac:g('ctClNac'),lic:g('ctClLic'),licExp:g('ctClLicExp'),nacionalidad:g('ctClNacionalidad')};
  const hasExtra=document.getElementById('ctHasExtra')?.checked;
  const extra={nombre:g('ctEx2Nombre'),nif:g('ctEx2Nif'),lic:g('ctEx2Lic'),licExp:g('ctEx2LicExp'),nac:g('ctEx2Birth')};
  const obs=g('ctObs');
  const extrasData=_calcExtrasTotal(dur);
  const extrasItems=Object.values(extrasData.items);
  const precioFinal=Number(b.amount)+extrasData.total;
  // Ficha única: crea o completa la ficha con todo lo escrito (pregunta una vez si cambia algún dato) y le enlaza este alquiler
  const _pickId=document.getElementById('ctClPick')?.dataset?.clId||'';
  const _curCl=(_pickId&&CL.find(x=>x.id===_pickId))||CL.find(x=>Array.isArray(x.bookingIds)&&x.bookingIds.includes(b.id))||null;
  const _chg=await _clDniChange(_curCl?_curCl.id:_pickId,cl.nif,{bId:b.id,startDate:b.startDate}); // DNI de otra ficha: confirma, comprueba edad y enlaza (linkOnly) antes de tocar nada
  let _fc;
  if(!_chg.ok){if(typeof _ctGo==='function')await _ctGo(2);return;}
  if(_chg.other){
    // El DNI escrito ya es de otra ficha: nunca dos fichas con el mismo DNI
    _fc=_chg.other;
    // El documento usa los datos de la ficha elegida
    cl.nombre=_fc.name||'';cl.nif=_fc.dni||'';cl.tel=_fc.phone||'';cl.dir=_fc.address||'';cl.nac=_fc.birthdate||'';cl.nacionalidad=_fc.nationality||'';cl.lic=_fc.license||'';cl.licExp=_fc.licenseExp||'';
  }else{
    _fc=await _clUpsert({id:_pickId,name:cl.nombre,dni:cl.nif,phone:cl.tel,address:cl.dir,birthdate:cl.nac,nationality:cl.nacionalidad,license:cl.lic,licenseExp:cl.licExp},{bId:b.id});
    // Si se canceló «Actualizar la ficha…» y el DNI escrito no coincide con el de la ficha, no se escribe en el alquiler
    if(_fc&&_clKey(_fc.dni)&&_clKey(_fc.dni)!==_clKey(cl.nif)){uiAlert('El DNI escrito no coincide con el de la ficha del cliente. Corrígelo o acepta actualizar la ficha.');if(typeof _ctGo==='function')await _ctGo(2);return;}
  }
  // El alquiler muestra el cliente del contrato (nunca se borra con vacío)
  if(cl.nombre.trim())b.clientName=cl.nombre.trim();if(cl.nif.trim())b.clientDni=cl.nif.trim().toUpperCase();if(cl.tel.trim())b.clientPhone=cl.tel.trim();
  // Conductor adicional: ficha propia, SIN enlazarle este alquiler
  if(hasExtra&&(extra.nombre.trim()||extra.nif.trim()))await _clUpsert({id:document.getElementById('ctEx2Pick')?.dataset?.clId||'',name:extra.nombre,dni:extra.nif,license:extra.lic,licenseExp:extra.licExp,birthdate:extra.nac});
  // Casilla de conductor adicional: se guarda en el alquiler (campos opcionales) para restaurarla al reabrir
  if(hasExtra&&(extra.nombre.trim()||extra.nif.trim())){b.hasExtraDriver=true;b.extraDriverName=extra.nombre.trim();b.extraDriverDni=extra.nif.trim().toUpperCase();b.extraDriverLicense=extra.lic.trim();b.extraDriverLicenseExp=extra.licExp;b.extraDriverBirth=extra.nac;b.extraDriverId=document.getElementById('ctEx2Pick')?.dataset?.clId||'';}
  else{b.hasExtraDriver=false;b.extraDriverName='';b.extraDriverDni='';b.extraDriverLicense='';b.extraDriverLicenseExp='';b.extraDriverBirth='';b.extraDriverId='';}
  save();
  // Save extras as income entries in booking finance
  if(Object.keys(extrasData.items).length>0){
    if(!b.finance)b.finance=[];
    b.finance=b.finance.filter(f=>!f._autoExtra);
    if(!v.finances)v.finances=[];
    v.finances=v.finances.filter(f=>!f._autoExtra||f._bookingId!==b.id);
    Object.values(extrasData.items).forEach(function(ex){
      b.finance.push({id:uid(),type:'income',concept:ex.label,amount:ex.amt,date:b.startDate,notes:'Extra contratado',_autoExtra:true});
      v.finances.push({id:uid(),type:'income',date:(b.startDate||todayStr()).slice(0,7)+'-01',category:ex.label,amount:ex.amt,description:ex.label+' · '+(b.clientName||'')+' · '+v.plate,_bookingId:b.id,_autoExtra:true});
    });
    save();
  }
  closeSheet();
  const{jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,mg=16,cW=W-mg*2;
  const fmtDate=d=>d?d.split('-').reverse().join('/'):'—';
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const DOCNAME='CONTRATO DE ARRENDAMIENTO DE VEHÍCULO';

  const DARK=PDFS.K,MID=PDFS.T2,LGRAY=PDFS.T2,BORDER=PDFS.LN;
  const PURPLE=PDFS.P,PURPLEA=PDFS.LN;
  let y=0,_pn=0;
  function _hdr(docTitle,companyName){
    _pn++; // cabecera y pie comunes: los pinta _pdfBrand al final
    return PDFS.TOP;
  }
  function _just(words,lw,x,cy){
    if(words.length<=1){doc.text(words.join(' '),x,cy);return;}
    // Ancho letra a letra: jsPDF descuenta el kerning al medir pero no al pintar (p. ej. «ARRENDATARIO»). Tildes como 'M'.
    const getW=t=>[...String(t)].reduce((s,c)=>s+doc.getStringUnitWidth(/[ÑñÁÉÍÓÚáéíóúÜü]/.test(c)?'M':c),0)*doc.getFontSize()/doc.internal.scaleFactor;
    const wordWidths=words.map(w=>getW(w));
    const spaceW=Math.max(getW(' '),0.8)+0.15; // hueco mínimo entre palabras
    const totalW=wordWidths.reduce((s,w)=>s+w,0);
    const gaps=words.length-1;
    const extraPerGap=(lw-totalW-spaceW*gaps)/gaps;
    // Nunca encoger el espacio: si no cabe justificado, se pinta con espacios normales
    if(gaps<1||extraPerGap<0){doc.text(words.join(' '),x,cy);return;}
    let cx=x;
    words.forEach((w,i)=>{
      doc.text(w,cx,cy);
      if(i<gaps)cx+=wordWidths[i]+spaceW+extraPerGap;
    });
  }
  function para(txt,{indent=0,bold=false,size=8.5,color=DARK,noJustify=false}={}){
    // Restore font/color after any addPage() call (which resets state via _hdr)
    const _af=()=>{doc.setFontSize(size);doc.setFont('helvetica',bold?'bold':'normal');doc.setTextColor(...color);};
    _af();
    // Line height 1.5 of font point size converted to mm (1pt = 0.353mm)
    const ld=size*0.353*1.5;
    const aw=cW-indent;
    txt.split('\n').forEach((pg,pi)=>{
      if(pi>0){if(y+6>272){addPage();_af();}y+=3;}
      const words=pg.split(' ').filter(w=>w);
      if(!words.length){y+=ld;return;}
      // Build lines by word wrapping
      const lines=[];let cur=[];
      words.forEach(w=>{
        const t=[...cur,w].join(' ');
        const tw=[...t].reduce((s,c)=>s+doc.getStringUnitWidth(c),0)*doc.getFontSize()/doc.internal.scaleFactor;
        if(tw>aw&&cur.length){lines.push([...cur]);cur=[w];}
        else cur.push(w);
      });
      if(cur.length)lines.push(cur);
      lines.forEach((lw,li)=>{
        if(y+ld>272){addPage();_af();}
        const last=li===lines.length-1;
        const bullet=lw[0]==='•';
        // Only justify if line has >2 words and natural width >50% of available (avoids over-stretched short lines)
        const naturalW=(doc.getStringUnitWidth(lw.join(' '))*doc.getFontSize()/doc.internal.scaleFactor);
        const canJustify=!noJustify&&!last&&!bullet&&lw.length>2&&naturalW>aw*0.50;
        if(canJustify)_just(lw,aw,mg+indent,y);
        else doc.text(lw.join(' '),mg+indent,y);
        y+=ld;
      });
      y+=3; // inter-paragraph spacing
    });
    y+=2;
  }
  function clauseHeader(num,title){
    if(y+18>272)addPage();
    y+=5;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y-2,mg+cW,y-2);
    doc.setDrawColor(...PURPLE);doc.setLineWidth(0.8);doc.line(mg,y-2,mg+10,y-2);doc.setLineWidth(0.2);
    doc.setFontSize(9);doc.setFont('helvetica','bold');doc.setTextColor(...DARK);
    doc.text('Cláusula '+num+'.ª  —  '+title,mg,y+4.5);
    y+=12;
  }
  function dataBox(label,val,x,bw,by){
    if(x>mg+1){doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(x-1,by+1,x-1,by+11);}
    doc.setFontSize(5.5);doc.setFont('jbm','normal');doc.setTextColor(...LGRAY);doc.text(label,x+1.5,by+4.5);
    doc.setFontSize(8);doc.setFont('helvetica','bold');doc.setTextColor(...DARK);
    const v2=(val||'—').toString(),aw2=bw-7;
    const fw=doc.getStringUnitWidth(v2)*8/doc.internal.scaleFactor;
    doc.text(fw>aw2?v2.slice(0,Math.max(3,Math.floor(v2.length*(aw2/fw))))+'…':v2,x+1.5,by+9.5);
  }
  function dataRow(pairs){
    if(y+16>272)addPage();
    const n=pairs.length,bw=(cW-2*(n-1))/n;
    pairs.forEach(([l,v],i)=>dataBox(l,v,mg+i*(bw+2),bw,y));y+=16;
  }
  function sectionHead(txt){
    if(y+10>272)addPage();y+=4;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y-3.5,mg+cW,y-3.5);
    doc.setDrawColor(...PURPLE);doc.setLineWidth(0.8);doc.line(mg,y-3.5,mg+10,y-3.5);doc.setLineWidth(0.2);
    doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);
    doc.text(txt.toUpperCase(),mg,y+1.5);
    y+=6;
  }
  function sigBlock(lTitle,lName,lSub,rTitle,rName,rSub,firma){
    if(y+38>PDFS.BOT)addPage();y+=6;
    y=_pdfSign(doc,y,[lTitle,lName,lSub],[rTitle,rName,rSub],undefined,firma);
  }
  function addPage(){doc.addPage();y=_hdr(DOCNAME,co.nombre);}
  y=_hdr(DOCNAME,co.nombre);y+=6;

  // TITLE (raya dorada, Syne alineado a la izquierda y filete negro)
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(mg,y-6,mg+10,y-6);doc.setLineWidth(0.2);
  doc.setFont('syne','bold');{let _ts=16;doc.setFontSize(_ts);while(doc.getTextWidth(DOCNAME)>cW&&_ts>10){_ts-=0.5;doc.setFontSize(_ts);}}
  doc.setTextColor(...PDFS.K);doc.text(DOCNAME,mg,y+2);y+=9;
  doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
  doc.text('En '+g('ctCiudad')+', a '+g('ctFecha'),mg,y);y+=5;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(mg,y,mg+cW,y);doc.setLineWidth(0.2);y+=9;

  // REUNIDOS
  doc.setFontSize(8);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);doc.text('REUNIDOS',mg,y);y+=6;
  para('De una parte, '+co.nombre+', con NIF/CIF '+co.nif+', domicilio en '+co.direccion+', teléfono '+co.telefono+', correo '+co.email+', en adelante el ARRENDADOR.');
  y+=1;
  const _nd=x=>String(x||'').trim()||'[dato no informado]';
  para('De otra parte, D./Dña. '+_nd(cl.nombre)+', con NIF/DNI '+_nd(cl.nif)+', nacido/a el '+(cl.nac?fmtDate(cl.nac):'[dato no informado]')+', con domicilio en '+_nd(cl.dir)+', teléfono '+_nd(cl.tel)+', titular del permiso de conducción nº '+_nd(cl.lic)+' (caducidad: '+(cl.licExp?fmtDate(cl.licExp):'[dato no informado]')+'), en adelante el ARRENDATARIO.');
  if(hasExtra&&extra.nombre){y+=1;para('Conductor adicional autorizado: D./Dña. '+extra.nombre+', NIF/DNI '+extra.nif+', permiso nº '+extra.lic+' (caducidad: '+fmtDate(extra.licExp)+')');}
  y+=1;para('Ambas partes se reconocen mutuamente la capacidad legal necesaria para la firma del presente contrato.');
  y+=3;doc.setFontSize(8);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);doc.text('EXPONEN',mg,y);y+=6;
  para('I. Que el ARRENDADOR está facultado para ceder el uso del vehículo identificado en la Cláusula Primera.\nII. Que el ARRENDATARIO declara su interés en el alquiler aceptando íntegramente las condiciones estipuladas.\nIII. En consecuencia, las partes formalizan el presente contrato regido por las siguientes:');
  y+=4;doc.setFontSize(8);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);doc.text('CLÁUSULAS',mg,y);y+=2;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(mg,y,mg+cW,y);doc.setLineWidth(0.2);y+=6;

  clauseHeader('Primera','Objeto del arrendamiento');
  para('1.1. El ARRENDADOR cede en arrendamiento al ARRENDATARIO el siguiente vehículo:');
  const _vMake=veh.make||'—';
  const _vModel=veh.make?(veh.model||v.name||'—'):(veh.model||v.name||'—');
  dataRow([['MARCA',_vMake],['MODELO',_vModel],['MATRÍCULA',veh.plate]]);
  dataRow([['COMBUSTIBLE',veh.fuel||'—'],['KM EN ENTREGA',veh.km?Number(veh.km).toLocaleString('es-ES')+' km':'A registrar'],['NIVEL COMBUSTIBLE ENTREGA',co.fuelLevel]]);
  para('1.2. El ARRENDATARIO reconoce recibirlo en perfecto estado. Queda prohibido variar cualquier característica técnica o aspecto del vehículo.');

  if(y+34>272)addPage(); // cabecera (17) + primera fila de datos (16); el resto se reparte solo
  clauseHeader('Segunda','Duración');
  dataRow([['FECHA/HORA ENTREGA',fmtDate(b.startDate)+(b.startTime?' '+b.startTime:'')],['FECHA/HORA DEVOLUCIÓN',fmtDate(b.endDate)+(b.endTime?' '+b.endTime:'')],['DÍAS',_rentDaysTxt(_dR,'n')]]);
  dataRow([['LUGAR DE ENTREGA',g('ctEntLugar')],['LUGAR DE DEVOLUCIÓN',g('ctDevLugar')]]);
  para('El alquiler se considerará finalizado cuando el vehículo y sus llaves sean entregados al ARRENDADOR. Cualquier prórroga requerirá autorización expresa y escrita.');

  if(y+55>272)addPage();
  clauseHeader('Tercera','Precio, extras, fianza y forma de pago');
  // Duración en días para etiqueta de precio base
  const _rentDur=(function(){
    if(b.startDate&&b.endDate)return _rentDaysTxt(_dR)||null;return null;
  })();
  const _precioBaseLabel='PRECIO BASE'+(_rentDur?' ('+_rentDur+')'  :'');
  dataRow([[_precioBaseLabel,fmtE(Number(g('ctPrecioBase'))||b.amount)],['FORMA DE PAGO',co.formaPago],['FIANZA / DEPÓSITO',fmtE(Number(co.fianza)||0)]]);
  dataRow([['KM INCLUIDOS',_kmFinal],['PRECIO KM EXCEDIDO',_kmXR+' €/km'],['ZONA AUTORIZADA',co.zonaAut]]);
  if(extrasItems.length){
    para('3.2. Servicios adicionales contratados:',{bold:true});
    extrasItems.forEach(e=>para('• '+e.label+': '+fmtE(e.amt),{indent:5,size:8}));
    dataRow([['TOTAL EXTRAS',fmtE(extrasData.total)],['PRECIO FINAL TOTAL',fmtE(precioFinal)]]);
  }
  para('El impago del precio o la fianza facultará al ARRENDADOR para resolver el contrato de forma inmediata.');

  clauseHeader('Cuarta','Utilización del vehículo');
  para('4.1. Solo podrán conducir el vehículo: el ARRENDATARIO'+(hasExtra&&extra.nombre?' y el conductor adicional D./Dña. '+extra.nombre:'')+'. Todos con 26 años cumplidos y carnet en vigor con 2 años de antigüedad.');
  para('4.2. Uso autorizado: '+co.uso+'. Zona autorizada: '+co.zonaAut+'.');
  para('4.3. Queda PROHIBIDO: transporte remunerado de pasajeros, remolcar vehículos, participar en competiciones, conducir bajo efectos de alcohol o drogas, transportar mercancías peligrosas, superar la carga máxima, subarrendar el vehículo, manipular el cuentakilómetros, o circular fuera de la zona autorizada.');
  para('4.4. Combustible: el vehículo se entrega con nivel "'+co.fuelLevel+'" y debe devolverse con el mismo nivel. Si se devuelve con menos combustible, el ARRENDATARIO abonará los litros que falten, calculados según la capacidad del depósito, al precio medio de ese carburante en el municipio donde se devuelva el vehículo, según los datos oficiales de precios de carburantes publicados por el Gobierno de España, más un recargo de '+_recXR+' € por litro.');
  para('4.5. El ARRENDATARIO deberá detener el vehículo ante cualquier avería e informar al ARRENDADOR ('+co.telefono+').');

  clauseHeader('Quinta','Mantenimiento y reparaciones');
  para('El ARRENDADOR asume el desgaste mecánico normal. Para cualquier reparación, el ARRENDATARIO necesita autorización previa y escrita, aportando factura original para su reintegro.');

  clauseHeader('Sexta','Limpieza, estado del vehículo y penalizaciones');
  para('El ARRENDATARIO se compromete a devolver el vehículo en las mismas condiciones de limpieza y estado en que lo recibió. Con independencia de los extras contratados, serán de aplicación las siguientes penalizaciones:');
  const _hasIlim=extrasItems.some(e=>e.label&&e.label.toLowerCase().includes('ilimitados'));
  const _kmBase=_hasIlim?'km ilimitados contratados':_kmCalc+' km incluidos para '+_rentDaysTxt(_dR)+' (progresión logarítmica: 200 km día 1)';
  const _kmExtraRate=_kmXR;
  const _lrC=Math.round(_retLatePd(b,v)/4*100)/100,_lrS=fmtF(_lrC).replace(/[  ]/g,' '); // retraso (13/12/2026)
  para('• Devolución con suciedad extraordinaria (interior o exterior): 49,00 €\n• Exceso de kilómetros sobre la base contratada ('+_kmBase+'): '+_kmExtraRate+' €/km\n• Retraso en la devolución sin el extra "Devolución fuera de horario" contratado: 30 minutos de cortesía sobre la fecha y hora de devolución acordadas; superados, cada hora o fracción de retraso, contada desde la hora acordada, se cobra a una cuarta parte del precio por día del alquiler'+(_lrC>0?' ('+_lrS+' por hora)':'')+', sin tope.',{indent:5,size:8.5});

  clauseHeader('Séptima','Accidentes y robos');
  para('En caso de siniestro: (i) informar inmediatamente al ARRENDADOR ('+co.telefono+'); (ii) cumplimentar el parte de accidente; (iii) comunicar a las autoridades la existencia de heridos. En caso de robo, presentar denuncia y entregar copia al ARRENDADOR.');

  clauseHeader('Octava','Resolución por incumplimiento');
  para('El incumplimiento de cualquier cláusula facultará al ARRENDADOR para declarar rescindido el arrendamiento de forma inmediata y sin requerimiento previo.');

  // Novena + conformidad + firmas deben caber juntas (~85px); si no, nueva página antes de Novena
  if(y+85>272)addPage();
  clauseHeader('Novena','Jurisdicción y ley aplicable');
  para('Las partes se someten a los juzgados y tribunales de '+g('ctCiudad')+' para cualquier controversia, renunciando a cualquier otro fuero.');

  y+=4;
  para('En prueba de conformidad, las partes firman el presente contrato por duplicado en el lugar y fecha indicados.');
  sigBlock('EL ARRENDADOR',co.nombre,co.nif,'EL ARRENDATARIO',cl.nombre||'',cl.nif||'',_fiGet(b,'contrato')); // PR 10

  // ANNEXE
  addPage();
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(mg,y,mg+10,y);doc.setLineWidth(0.2);
  doc.setFontSize(12);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);
  doc.text('ANEXO — DATOS TÉCNICOS Y ECONÓMICOS',mg,y+8);y+=16;
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
  doc.text('Forma parte inseparable del contrato',mg,y-3);y+=5;

  sectionHead('Datos del vehículo');
  dataRow([['MARCA',veh.make||'—'],['MODELO',veh.model||'—'],['MATRÍCULA',veh.plate]]);

  sectionHead('Datos del alquiler');
  dataRow([['ENTREGA',fmtDate(b.startDate)+(b.startTime?' '+b.startTime:'')],['DEVOLUCIÓN',fmtDate(b.endDate)+(b.endTime?' '+b.endTime:'')],['DÍAS',_rentDaysTxt(_dR,'n')]]);
  dataRow([['LUGAR ENTREGA',g('ctEntLugar')],['LUGAR DEVOLUCIÓN',g('ctDevLugar')]]);
  dataRow([['NIVEL COMBUSTIBLE ENTREGA',co.fuelLevel],['KM EN ENTREGA',veh.km?Number(veh.km).toLocaleString('es-ES')+' km':'—'],['KM INCLUIDOS',_kmFinal]]);
  dataRow([['PRECIO BASE',fmtE(b.amount)],['EXTRAS',fmtE(extrasData.total)],['PRECIO FINAL',fmtE(precioFinal)]]);
  dataRow([['FIANZA',fmtE(Number(co.fianza)||0)],['FORMA DE PAGO',co.formaPago]]);

  if(extrasItems.length){sectionHead('Desglose de extras');extrasItems.forEach(e=>{if(y+8>272)addPage();doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...DARK);doc.text('• '+e.label,mg,y);doc.setFont('helvetica','bold');doc.setTextColor(...PURPLE);doc.text(fmtE(e.amt),W-mg,y,{align:'right'});y+=6;});y+=2;}

  sectionHead('Checklist de verificación previa');
  const items=['Documentación del vehículo (permiso, ITV, seguro)','Rueda de repuesto','Herramientas cambio de rueda','Triángulos de señalización','Chalecos reflectantes','Extintor','Cadenas de nieve (si aplica)'];
  items.forEach((item,i)=>{if(i>0&&i%2===0){y+=7;}if(y+8>272)addPage();const cx=i%2===0?mg:mg+cW/2;doc.setDrawColor(...BORDER);doc.rect(cx,y-3.5,4,4,'S');doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...DARK);doc.text(item,cx+6,y);});
  y+=10;

  if(obs){sectionHead('Observaciones');para(obs);}

  if(y+66>272)addPage();
  sectionHead('Liquidación final y firma de devolución');
  dataRow([['KM EN ENTREGA',veh.km?Number(veh.km).toLocaleString('es-ES')+' km':'—'],['KM EN DEVOLUCIÓN','________________________'],['NIVEL COMB. DEVOLUCIÓN','________________________']]);
  dataRow([['PRECIO TOTAL FINAL',fmtE(precioFinal)],['CARGO COMBUSTIBLE','________________________'],['CARGO LIMPIEZA','________________________']]);
  y+=2;
  doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
  doc.text('Firma del ARRENDATARIO en devolución:',mg,y+4);
  doc.setDrawColor(...PURPLE);doc.setLineWidth(0.3);doc.roundedRect(mg+80,y,cW-80,14,1,1,'S');
  {const _fd=_fiGet(b,'devolucion');if(_fd){ // PR 10: firma de devolución en pantalla, dentro del recuadro (a la izquierda) y su fecha a la derecha
    const dw=Math.min(46,cW-80-34);_fiPdfDraw(doc,_fd,mg+82,y+1,dw,12);
    doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.setTextColor(...MID);doc.text('Firmado '+_fiCuando(_fd.at),mg+cW-2.5,y+8,{align:'right'});
  }}
  y+=20;
  _pdfBrand(doc,'CONTRATO DE ARRENDAMIENTO',[(veh.make?(veh.make+' '+(veh.model||'')).trim():(v.name||veh.model||'—'))+' · '+veh.plate,new Date().toLocaleDateString('es-ES')]);

  const fname=_pdfName('Contrato',[_pdfMat(veh.plate||v.plate),cl.nombre,_qtHoyMadrid()]);
  _savePDF(doc,fname);
}

async function generateMgmtContractPDF(ownerId,vIdParam){
  const owner=OW.find(o=>o.id===ownerId);if(!owner)return;
  const g=id=>document.getElementById(id)?.value||'';
  const resolvedVId=vIdParam||g('mgVehId')||g('mgVehSel');
  const veh=V.find(v=>v.id===resolvedVId);
  const comision=_mgPct(g('mgComision'));
  if(veh){
    const carPct=_mgPct(veh.commission);
    if(carPct!==comision){
      if(!await uiConfirm('Este coche liquida al '+_fmtPct(carPct)+' %. ¿Actualizar la comisión del coche a '+_fmtPct(comision)+' % y generar el contrato?')){
        const el=document.getElementById('mgComision');if(el)el.value=_fmtPct(carPct);
        return;
      }
      veh.commission=comision;save();
      const ci=document.getElementById('commInput');if(ci)ci.value=_fmtPct(comision);
    }
  }
  try{await _libNeed('jspdf');}catch(e){return;}
  const gestor={nombre:g('mgGestorNombre'),nif:g('mgGestorNif'),dir:g('mgGestorDir'),tel:g('mgGestorTel'),email:g('mgGestorEmail')};
  const ciudad=g('mgCiudad'),fechaContrato=g('mgFecha');
  const propComision=100-comision;
  const plazo=g('mgPlazo');
  const inicioDate=g('mgInicioDate');
  const finDate=g('mgFinDate');
  const jurisdiccion=g('mgJurisdiccion');
  const preaviso=g('mgPreaviso')||'30';
  const obs=g('mgObs');
  const ownerDir=g('mgOwnerDir');
  if(document.getElementById('mgSaveDefaults')?.checked){const co=getCompanyData();saveCompanyData({...co,nombre:gestor.nombre,nif:gestor.nif,direccion:gestor.dir,telefono:gestor.tel,email:gestor.email,ciudad});}
  if(ownerDir&&owner)owner.address=ownerDir;
  closeSheet();
  const{jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,mg=16,cW=W-mg*2;
  const fmtDate=d=>d?d.split('-').reverse().join('/'):'—';
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const DOCNAME='CONTRATO DE GESTIÓN DE ALQUILER DE VEHÍCULO';

  const DARK=PDFS.K,MID=PDFS.T2,LGRAY=PDFS.T2,BORDER=PDFS.LN;
  const PURPLE=PDFS.P,PURPLEA=PDFS.LN;
  let y=0,_pn=0;
  function _hdr(docTitle,companyName){
    _pn++; // cabecera y pie comunes: los pinta _pdfBrand al final
    return PDFS.TOP;
  }
  function _just(words,lw,x,cy){
    if(words.length<=1){doc.text(words.join(' '),x,cy);return;}
    // Ancho letra a letra: jsPDF descuenta el kerning al medir pero no al pintar (p. ej. «ARRENDATARIO»). Tildes como 'M'.
    const getW=t=>[...String(t)].reduce((s,c)=>s+doc.getStringUnitWidth(/[ÑñÁÉÍÓÚáéíóúÜü]/.test(c)?'M':c),0)*doc.getFontSize()/doc.internal.scaleFactor;
    const wordWidths=words.map(w=>getW(w));
    const spaceW=Math.max(getW(' '),0.8)+0.15; // hueco mínimo entre palabras
    const totalW=wordWidths.reduce((s,w)=>s+w,0);
    const gaps=words.length-1;
    const extraPerGap=(lw-totalW-spaceW*gaps)/gaps;
    // Nunca encoger el espacio: si no cabe justificado, se pinta con espacios normales
    if(gaps<1||extraPerGap<0){doc.text(words.join(' '),x,cy);return;}
    let cx=x;
    words.forEach((w,i)=>{
      doc.text(w,cx,cy);
      if(i<gaps)cx+=wordWidths[i]+spaceW+extraPerGap;
    });
  }
  function para(txt,{indent=0,bold=false,size=8.5,color=DARK,noJustify=false}={}){
    // Restore font/color after any addPage() call (which resets state via _hdr)
    const _af=()=>{doc.setFontSize(size);doc.setFont('helvetica',bold?'bold':'normal');doc.setTextColor(...color);};
    _af();
    // Line height 1.5 of font point size converted to mm (1pt = 0.353mm)
    const ld=size*0.353*1.5;
    const aw=cW-indent;
    txt.split('\n').forEach((pg,pi)=>{
      if(pi>0){if(y+6>272){addPage();_af();}y+=3;}
      const words=pg.split(' ').filter(w=>w);
      if(!words.length){y+=ld;return;}
      // Build lines by word wrapping
      const lines=[];let cur=[];
      words.forEach(w=>{
        const t=[...cur,w].join(' ');
        const tw=[...t].reduce((s,c)=>s+doc.getStringUnitWidth(c),0)*doc.getFontSize()/doc.internal.scaleFactor;
        if(tw>aw&&cur.length){lines.push([...cur]);cur=[w];}
        else cur.push(w);
      });
      if(cur.length)lines.push(cur);
      lines.forEach((lw,li)=>{
        if(y+ld>272){addPage();_af();}
        const last=li===lines.length-1;
        const bullet=lw[0]==='•';
        // Only justify if line has >2 words and natural width >50% of available (avoids over-stretched short lines)
        const naturalW=(doc.getStringUnitWidth(lw.join(' '))*doc.getFontSize()/doc.internal.scaleFactor);
        const canJustify=!noJustify&&!last&&!bullet&&lw.length>2&&naturalW>aw*0.50;
        if(canJustify)_just(lw,aw,mg+indent,y);
        else doc.text(lw.join(' '),mg+indent,y);
        y+=ld;
      });
      y+=3; // inter-paragraph spacing
    });
    y+=2;
  }
  function clauseHeader(num,title){
    if(y+18>272)addPage();
    y+=5;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y-2,mg+cW,y-2);
    doc.setDrawColor(...PURPLE);doc.setLineWidth(0.8);doc.line(mg,y-2,mg+10,y-2);doc.setLineWidth(0.2);
    doc.setFontSize(9);doc.setFont('helvetica','bold');doc.setTextColor(...DARK);
    doc.text('Cláusula '+num+'.ª  —  '+title,mg,y+4.5);
    y+=12;
  }
  function dataBox(label,val,x,bw,by){
    if(x>mg+1){doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(x-1,by+1,x-1,by+11);}
    doc.setFontSize(5.5);doc.setFont('jbm','normal');doc.setTextColor(...LGRAY);doc.text(label,x+1.5,by+4.5);
    doc.setFontSize(8);doc.setFont('helvetica','bold');doc.setTextColor(...DARK);
    const v2=(val||'—').toString(),aw2=bw-7;
    const fw=doc.getStringUnitWidth(v2)*8/doc.internal.scaleFactor;
    doc.text(fw>aw2?v2.slice(0,Math.max(3,Math.floor(v2.length*(aw2/fw))))+'…':v2,x+1.5,by+9.5);
  }
  function dataRow(pairs){
    if(y+16>272)addPage();
    const n=pairs.length,bw=(cW-2*(n-1))/n;
    pairs.forEach(([l,v],i)=>dataBox(l,v,mg+i*(bw+2),bw,y));y+=16;
  }
  function sectionHead(txt){
    if(y+10>272)addPage();y+=4;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y-3.5,mg+cW,y-3.5);
    doc.setDrawColor(...PURPLE);doc.setLineWidth(0.8);doc.line(mg,y-3.5,mg+10,y-3.5);doc.setLineWidth(0.2);
    doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);
    doc.text(txt.toUpperCase(),mg,y+1.5);
    y+=6;
  }
  function sigBlock(lTitle,lName,lSub,rTitle,rName,rSub){
    if(y+38>PDFS.BOT)addPage();y+=6;
    y=_pdfSign(doc,y,[lTitle,lName,lSub],[rTitle,rName,rSub]);
  }
  function addPage(){doc.addPage();y=_hdr(DOCNAME,gestor.nombre);}
  y=_hdr(DOCNAME,gestor.nombre);y+=6;

  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(mg,y-6,mg+10,y-6);doc.setLineWidth(0.2);
  doc.setFont('syne','bold');{let _ts=16;doc.setFontSize(_ts);while(doc.getTextWidth(DOCNAME)>cW&&_ts>10){_ts-=0.5;doc.setFontSize(_ts);}}
  doc.setTextColor(...PDFS.K);doc.text(DOCNAME,mg,y+2);y+=9;
  doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
  doc.text('En '+ciudad+', a '+fechaContrato,mg,y);y+=5;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(mg,y,mg+cW,y);doc.setLineWidth(0.2);y+=9;

  doc.setFontSize(8);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);doc.text('REUNIDOS',mg,y);y+=6;
  para('De una parte, '+owner.name+', con DNI/NIF '+(owner.dni||'—')+', con domicilio en '+(ownerDir||owner.address||'—')+(owner.phone?', teléfono '+owner.phone:'')+(owner.email?', correo electrónico '+owner.email:'')+', en adelante EL PROPIETARIO.');
  y+=1;
  para('De otra parte, '+gestor.nombre+', con NIF/CIF '+gestor.nif+', con domicilio en '+gestor.dir+', teléfono '+gestor.tel+', correo electrónico '+gestor.email+', en adelante EL GESTOR.');
  y+=1;
  para('Ambas partes, reconociéndose capacidad legal suficiente, acuerdan formalizar el presente contrato de gestión de alquiler de vehículo, que se regirá por las siguientes:');
  y+=4;doc.setFontSize(8);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);doc.text('CLÁUSULAS',mg,y);y+=2;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(mg,y,mg+cW,y);doc.setLineWidth(0.2);y+=6;

  clauseHeader('Primera','Objeto del contrato');
  para('El presente contrato tiene por objeto la cesión de la gestión del alquiler del vehículo propiedad de EL PROPIETARIO a favor de EL GESTOR, quien se encargará de su explotación económica mediante alquiler a terceros.');

  clauseHeader('Segunda','Identificación del vehículo');
  if(veh){
    dataRow([['MARCA',veh.make||'—'],['MODELO',veh.model||veh.name],['MATRÍCULA',veh.plate]]);
    dataRow([['Nº BASTIDOR (VIN)',veh.chassis||'—'],['AÑO',veh.year||'—'],['COMBUSTIBLE',veh.fuel||'—']]);
  }else para('El vehículo objeto de este contrato será identificado por las partes e incorporado como Anexo.');

  clauseHeader('Tercera','Duración');
  dataRow([['INICIO DEL CONTRATO',fmtDate(inicioDate)],['FIN / RENOVACIÓN',fmtDate(finDate)],['DURACIÓN','1 año renovable']]);
  para('El contrato se prorrogará automáticamente por períodos anuales iguales, salvo comunicación en contrario con '+preaviso+' días de antelación a la fecha de vencimiento.');

  clauseHeader('Cuarta','Funciones del gestor');
  para('EL GESTOR se encargará de:\n• Publicación y promoción del vehículo en las plataformas de alquiler.\n• Gestión de reservas, clientes y calendario de disponibilidad.\n• Entrega y recogida del vehículo cuando así se requiera.\n• Atención al cliente durante todo el período de alquiler.\n• Control y gestión de incidencias.\n• Optimización de precios y ocupación del vehículo.');

  clauseHeader('Quinta','Facturación, gastos, comisión del gestor y liquidación');
  para('5.1. Se entenderá por facturación mensual la suma de los importes facturados en el mes por el alquiler del vehículo, incluidos los extras contratados por los clientes y las penalizaciones por cancelación. No forman parte de la facturación las fianzas, tampoco cuando se retengan total o parcialmente para cubrir daños o gastos.');
  para('5.2. Correrán a cargo de EL PROPIETARIO, que los abonará directamente con independencia de la facturación del mes, los gastos de seguro del vehículo, mantenimiento (incluido el periódico), ITV, reparaciones y averías no causadas por un cliente, impuesto de circulación, neumáticos y frenos. Estos gastos no se descontarán en la liquidación.');
  para('5.3. Se descontarán de la facturación del mes, antes de calcular la comisión, los gastos inherentes a la actividad de alquiler, tales como combustible, limpieza, comisiones y suscripciones de plataformas y aplicaciones, parking y peajes. No se descontará a EL PROPIETARIO ningún otro gasto. Las multas y sanciones generadas durante un alquiler correrán a cargo del cliente arrendatario.');
  para('5.4. EL GESTOR percibirá como retribución una comisión del '+_fmtPct(comision)+'% sobre la facturación mensual, una vez descontados los gastos del apartado 5.3. Si en un mes el vehículo no genera facturación, o si el resultado de descontar dichos gastos es cero o negativo, no se devengará comisión alguna.');
  para('5.5. Corresponderá a EL PROPIETARIO la facturación mensual, menos los gastos del apartado 5.3 y la comisión de EL GESTOR. Si el resultado fuese negativo, la diferencia será asumida por EL GESTOR y la liquidación a EL PROPIETARIO será de cero euros (0 €); en ningún caso se liquidará a EL PROPIETARIO un importe negativo.');
  para('5.6. La liquidación se realizará mensualmente. EL GESTOR presentará un resumen detallado con la facturación, los gastos descontados y la comisión. El pago a EL PROPIETARIO se efectuará mediante transferencia bancaria a la cuenta '+(owner.iban||'indicada por el propietario')+', en un plazo de '+plazo+'.');

  clauseHeader('Sexta','Obligaciones del propietario');
  para('EL PROPIETARIO se compromete a:\n• Entregar el vehículo en condiciones óptimas de uso y con la documentación en vigor.\n• Mantener la titularidad durante toda la vigencia del contrato.\n• Autorizar expresamente su uso para alquiler a terceros.\n• Asumir los gastos estructurales (ITV, impuesto de circulación, etc.).\n• Informar al GESTOR de cualquier circunstancia que afecte al uso del vehículo.');

  clauseHeader('Séptima','Obligaciones del gestor');
  para('EL GESTOR se compromete a:\n• Gestionar el vehículo de forma diligente y conforme a los estándares del sector.\n• Maximizar la rentabilidad preservando el buen estado del vehículo.\n• Informar periódicamente al propietario sobre actividad y resultados.\n• No usar el vehículo para fines distintos al alquiler sin autorización expresa.');

  clauseHeader('Octava','Responsabilidad y daños');
  para('Los daños causados por clientes serán gestionados a través de los seguros contratados o los mecanismos de garantía de las plataformas. EL GESTOR no será responsable de daños por uso de terceros, salvo negligencia grave en la selección o supervisión de los arrendatarios.');

  clauseHeader('Novena','Exclusividad');
  para('El vehículo quedará bajo gestión exclusiva de EL GESTOR durante toda la vigencia del contrato. EL PROPIETARIO no podrá ceder su gestión a terceros ni explotarlo por cuenta propia sin el consentimiento expreso y escrito de EL GESTOR.');

  clauseHeader('Décima','Resolución del contrato');
  para('El contrato podrá resolverse por:\n• Incumplimiento de las obligaciones de cualquiera de las partes.\n• Mutuo acuerdo formalizado por escrito.\n• Finalización del plazo sin prórroga.\n• Preaviso de cualquiera de las partes con '+preaviso+' días de antelación.\n\nEn caso de resolución anticipada por EL PROPIETARIO con un preaviso inferior a '+preaviso+' días, éste quedará obligado al pago de una indemnización de 500€ en concepto de compensación por los perjuicios organizativos y reservas comprometidas por EL GESTOR.');

  clauseHeader('Undécima','Legislación aplicable y jurisdicción');
  para('El presente contrato se regirá por la legislación española. Para cualquier controversia, las partes se someten a los juzgados y tribunales de '+jurisdiccion+', con renuncia a cualquier otro fuero.');

  if(obs){clauseHeader('Duodécima','Observaciones y pactos adicionales');para(obs);}

  if(y+50>272)addPage();else y+=4;
  para('Y en prueba de conformidad con todo lo expuesto, las partes firman el presente contrato por duplicado en el lugar y fecha indicados.');
  sigBlock('EL PROPIETARIO',owner.name,owner.dni||'','EL GESTOR',gestor.nombre,gestor.nif);
  _pdfBrand(doc,'CONTRATO DE GESTIÓN',[owner.name+(veh?' · '+veh.plate:''),new Date().toLocaleDateString('es-ES')]);

  const fname=_pdfName('Contrato-gestion',[_pdfMat(veh&&veh.plate),owner.name,_qtHoyMadrid()]);
  _savePDF(doc,fname);
}

async function dlMaintReport(vId){
  const v=V.find(v=>v.id===vId);if(!v)return;
  try{await _libNeed('jspdf');}catch(e){return;}
  const maints=(v.finances||[]).filter(e=>(e.category==='Mantenimiento periódico'||e.category==='Mantenimiento')).sort((a,b)=>a.date.localeCompare(b.date));
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
  const mg=16,cW=W-mg*2;
  const now=new Date();const dateStr=now.toLocaleDateString('es-ES');
  const totalCost=maints.reduce((s,e)=>s+(Number(e.amount)||0),0);
  const lastMaint=maints.length?maints[maints.length-1]:null;
  const nextKm=lastMaint&&lastMaint.maint&&lastMaint.maint.nextKm?lastMaint.maint.nextKm:null;
  const nextDate=lastMaint&&lastMaint.maint&&lastMaint.maint.nextDate?lastMaint.maint.nextDate:null;
  const curKm=Number(v.km)||0;

  // ── Título (la cabecera y el pie comunes los pinta _pdfBrand) ──
  let y=PDFS.TOP+4;
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(mg,y-7,mg+10,y-7);doc.setLineWidth(0.2);
  doc.setFontSize(16);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);
  doc.text(v.name,mg,y+2);
  doc.setFontSize(9);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  doc.text(v.plate+(v.model?' · '+v.model:'')+(v.year?' · '+v.year:'')+'  ·  Km actuales: '+(curKm?curKm.toLocaleString('es-ES')+' km':'—'),mg,y+8);
  y+=16;

  // ── SUMMARY KPI CARDS ──────────────────────────────────────────
  const cards=[
    ['MANTENIMIENTOS',String(maints.length),'registros'],
    ['COSTE TOTAL',fmtF(totalCost),'acumulado'],
    ['KM ACTUAL',curKm?curKm.toLocaleString('es-ES')+' km':'—','odómetro'],
    ['PRÓXIMO',nextKm?nextKm.toLocaleString('es-ES')+' km':(nextDate?fmtDMY(nextDate):'—'),'siguiente'],
  ];
  const cW4=(cW-12)/4;
  cards.forEach(([lbl,val,sub],i)=>{
    const cx=mg+i*(cW4+4);
    const clr=i===0?PDFS.P:i===1?PDFS.KO:i===2?PDFS.OK:PDFS.GT;
    doc.setDrawColor(...clr);doc.setLineWidth(0.8);doc.line(cx,y,cx+cW4,y);doc.setLineWidth(0.2);
    doc.setDrawColor(...PDFS.LN);doc.line(cx,y+20,cx+cW4,y+20);
    doc.setFontSize(5.5);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);
    doc.text(lbl,cx,y+5.5);
    doc.setFontSize(10);doc.setFont('jbm','bold');doc.setTextColor(...(i===0?PDFS.P:i===1?PDFS.KO:i===2?PDFS.OK:clr));
    doc.text(val,cx,y+13);
    doc.setFontSize(6);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
    doc.text(sub,cx,y+18.5);
  });
  y+=28;

  // ── ALERT BANNER if overdue ────────────────────────────────────
  if(nextKm&&curKm&&curKm>nextKm){
    doc.setDrawColor(...PDFS.KO);doc.setLineWidth(0.8);doc.line(mg,y,mg,y+10);doc.setLineWidth(0.2);
    doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.KO);
    doc.text('MANTENIMIENTO VENCIDO — '+(curKm-nextKm).toLocaleString('es-ES')+' km desde el último previsto',mg+4,y+7);
    y+=14;
  } else if(nextDate){
    const daysToNext=_daysUntil(nextDate);
    if(daysToNext<30&&daysToNext>0){
      doc.setDrawColor(...PDFS.GT);doc.setLineWidth(0.8);doc.line(mg,y,mg,y+10);doc.setLineWidth(0.2);
      doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.GT);
      doc.text('Próximo mantenimiento en '+daysToNext+' días ('+fmtDMY(nextDate)+')',mg+4,y+7);
      y+=14;
    }
  }

  if(!maints.length){
    doc.setFontSize(12);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
    doc.text('Sin mantenimientos registrados.',mg,y+12);
    doc.text('Añade gastos de categoría "Mantenimiento periódico" en la app.',mg,y+22);
  } else {
    // ── MAINTENANCE ENTRIES ───────────────────────────────────────
    doc.setFontSize(8.5);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.P);
    doc.text('HISTORIAL DE MANTENIMIENTOS',mg,y);
    doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.4);doc.line(mg,y+1.5,mg+cW,y+1.5);doc.setLineWidth(0.2);
    y+=8;

    maints.forEach((e,idx)=>{
      const m=e.maint||{};
      const workLines=doc.splitTextToSize(m.work||(e.maint?'Sin descripción':(e.description||'—')),cW-50);
      const entryH=Math.max(24,12+workLines.length*4.5+8)+(m.shop&&(m.nextKm||m.nextDate)?6:0);
      if(y+entryH>270){
        doc.addPage();
        y=PDFS.TOP;
      }

      // Entry: filete fino debajo (sin fondo)
      doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(mg,y+entryH,mg+cW,y+entryH);

      // Index (número en mono, sin bloque de color)
      doc.setFontSize(9);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
      doc.text(String(idx+1).padStart(2,'0'),mg+6,y+entryH/2+1.5,{align:'center'});
      doc.setFont('helvetica','normal');

      // Date
      doc.setFontSize(7);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.T2);
      doc.text(fmtDMY(e.date),mg+15,y+6);

      // Km at service
      if(m.km||!e.maint){
        doc.setFontSize(7);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
        doc.text(m.km?m.km.toLocaleString('es-ES')+' km':'—',mg+35,y+6);
      }

      // Cost (right)
      doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.KO);
      doc.text(fmtF(e.amount),mg+cW-2,y+6,{align:'right'});

      // Work description
      doc.setFontSize(8.5);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.T);
      doc.text(workLines,mg+15,y+12);

      // Shop
      if(m.shop||!e.maint){
        doc.setFontSize(7);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
        doc.text('Taller: '+(m.shop||'—'),mg+15,y+12+workLines.length*4.5+2);
      }

      // Next service row
      if(m.nextKm||m.nextDate){
        const nextY=y+entryH-5;
        doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(mg+14,nextY+2.5,mg+cW,nextY+2.5);
        doc.setFontSize(6.5);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.P);
        doc.text('PRÓXIMO: '+(m.nextKm?m.nextKm.toLocaleString('es-ES')+' km':'')+(m.nextKm&&m.nextDate?' · ':'')+(m.nextDate?fmtDMY(m.nextDate):''),mg+16,nextY+0.5);
      }

      y+=entryH+3;
    });

    // km timeline mini-chart
    if(maints.filter(e=>e.maint&&e.maint.km).length>1){
      if(y>240){doc.addPage();y=PDFS.TOP;}
      y+=4;
      doc.setFontSize(7.5);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.P);
      doc.text('EVOLUCIÓN DE KM ENTRE MANTENIMIENTOS',mg,y);
      doc.setDrawColor(...PDFS.P);doc.line(mg,y+1.5,mg+cW,y+1.5);
      y+=6;
      const kmPoints=maints.filter(e=>e.maint&&e.maint.km);
      const intervals=[];
      for(let i=1;i<kmPoints.length;i++){
        intervals.push({label:kmPoints[i].date.slice(0,7),km:kmPoints[i].maint.km-kmPoints[i-1].maint.km,cost:Number(kmPoints[i].amount)||0});
      }
      if(intervals.length){
        const maxKm=Math.max(1,...intervals.map(iv=>iv.km));
        const bW2=Math.min(10,(cW-4)/intervals.length*0.6);
        const chartH3=22;const baseY3=y+chartH3;
        doc.setDrawColor(...PDFS.LN);doc.line(mg,baseY3,mg+cW,baseY3);
        intervals.forEach((iv,i)=>{
          const bx=mg+4+i*(cW-8)/intervals.length;
          const h2=Math.max(1,(iv.km/maxKm)*chartH3);
          doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.3);doc.rect(bx,baseY3-h2,bW2,h2,'S');doc.setLineWidth(0.2);
          doc.setFontSize(5);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
          doc.text(iv.label.slice(5),bx+bW2/2,baseY3+3.5,{align:'center'});
          doc.setFontSize(4.5);doc.text(iv.km.toLocaleString('es-ES'),bx+bW2/2,baseY3-h2-1.5,{align:'center'});
        });
        y+=chartH3+10;
      }
    }
  }

  _pdfBrand(doc,'LIBRO DE MANTENIMIENTO',[v.name+' · '+v.plate,dateStr]);
  _savePDF(doc,_pdfName('Mantenimientos',[_pdfMat(v.plate),_qtHoyMadrid()]));
}

function openBizReportPicker(){
  const now=new Date();
  const y=now.getFullYear(),m=now.getMonth();
  const ym=(yr,mo)=>yr+'-'+String(mo+1).padStart(2,'0');
  const q=Math.floor(m/3);
  const MN=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  const presets=[
    {label:'MES: '+MN[m]+' '+y,            from:ym(y,m),    to:ym(y,m)},
    {label:'T'+(q+1)+' '+y+' — '+MN[q*3]+'-'+MN[q*3+2],   from:ym(y,q*3), to:ym(y,q*3+2)},
    {label:'AÑO: '+y,                       from:ym(y,0),    to:ym(y,11)},
    {label:'AÑO: '+(y-1),                   from:ym(y-1,0),  to:ym(y-1,11)},
    {label:'COMPLETO',                       from:'',         to:''},
  ];
  const curM=ym(y,m);
  // Periodos rápidos en filas finas (descargan al tocar, como antes) y rango personalizado con los campos del sistema
  openSheet(`<div class="stitle">${ico('doc')} Informe de negocio</div>
    <div class="ssub">Elige un período o selecciona los meses</div>
    <div class="d-list nb-rp">
      ${presets.map((p,i)=>`<button type="button" class="as-btn d-row" onclick="dlBizReport('${escJs(p.from)}','${escJs(p.to)}','${escJs(p.label)}')"><span class="q">${String(i+1).padStart(2,'0')}</span><span class="t">${esc(p.label)}</span>${ico('download')}</button>`).join('')}
    </div>
    <div class="al-h"><h3>Rango personalizado</h3></div>
    <div class="d-f"><label class="q" for="bizRptFrom">Desde</label><input type="month" id="bizRptFrom" value="${esc(safeMonth(ym(y,0)))}" max="${esc(safeMonth(curM))}"/></div>
    <div class="d-f"><label class="q" for="bizRptTo">Hasta</label><input type="month" id="bizRptTo" value="${esc(safeMonth(curM))}" max="${esc(safeMonth(curM))}"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="(()=>{const f=document.getElementById('bizRptFrom').value;const t=document.getElementById('bizRptTo').value;if(!f||!t){uiAlert('Selecciona ambos meses');return;}if(f>t){uiAlert('El mes de inicio debe ser anterior al final');return;}dlBizReport(f,t,(()=>{const[fy,fm]=f.split('-');const[ty,tm]=t.split('-');const MN2=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];return f===t?'MES: '+MN2[parseInt(fm)-1]+' '+fy:'PERÍODO: '+MN2[parseInt(fm)-1]+' '+fy+' — '+MN2[parseInt(tm)-1]+' '+ty;})();})()">Generar informe</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

async function dlBizReport(fromMonth,toMonth,periodLabel){
  fromMonth=fromMonth||null;toMonth=toMonth||null;periodLabel=periodLabel||'Todo el período';
  closeSheet();
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
  const mg=16,cW=W-mg*2;
  const now=new Date();
  const dateStr=now.toLocaleDateString('es-ES');
  const activeV=V.filter(v=>!v.archived);

  const G=(r,g,b)=>[r,g,b];
  const GREEN=PDFS.OK,RED=PDFS.KO,AMBER=PDFS.GT,BLUE=PDFS.P,PURPLE=PDFS.P;
  const DARK=PDFS.K,MEDDARK=PDFS.T,LIGHT=PDFS.LN,MID=PDFS.T2,BORDER=PDFS.LN;
  const fE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(n||0);

  // Period subtitle
  function periodSubtitle(){
    if(!fromMonth&&!toMonth)return 'Todo el período';
    if(fromMonth===toMonth){const[yr,mo]=fromMonth.split('-');return MON_ES[parseInt(mo)-1]+' '+yr;}
    const[fy,fm]=fromMonth.split('-');const[ty,tm]=toMonth.split('-');
    return MON_ES[parseInt(fm)-1]+' '+fy+' — '+MON_ES[parseInt(tm)-1]+' '+ty;
  }
  const periodSub=periodSubtitle();

  // Build list of months in range
  const mthKeys=[];
  if(fromMonth&&toMonth){
    let[cy,cm]=[parseInt(fromMonth.slice(0,4),10),parseInt(fromMonth.slice(5,7),10)-1];
    const[ey,em]=[parseInt(toMonth.slice(0,4),10),parseInt(toMonth.slice(5,7),10)-1];
    let g=0;
    while((cy<ey||(cy===ey&&cm<=em))&&g<1200){
      if(!Number.isFinite(cy)||!Number.isFinite(cm)||!Number.isFinite(ey)||!Number.isFinite(em))break;
      mthKeys.push(cy+'-'+String(cm+1).padStart(2,'0'));
      const py=cy,pm=cm;
      cm++;if(cm>11){cm=0;cy++;}
      if(cy===py&&cm===pm)break;
      g++;
    }
  }

  // Filter data to period — uses full Negocio source (propios + BF + comisiones gestión)
  const allE=_getBizEntriesWithMgmt().filter(e=>{
    if(!fromMonth&&!toMonth)return true;
    const m=e.date.slice(0,7);
    return(!fromMonth||m>=fromMonth)&&(!toMonth||m<=toMonth);
  });
  // A4 (auditoría 13/12/2026): alquileres, plataformas, coches, top y clientes salen de los MISMOS movimientos del período que la cabecera, como Analítica.
  // Facturado de un alquiler en el período = sus ingresos con fecha en el período (prorrateo, ampliaciones, extras, cobros y penalización; sin fianzas;
  // en gestión, con la «Fianza retenida» que paga daños compensada, #195). Alquileres del período = los no cancelados con algún ingreso en él (como
  // «Plataformas» de Analítica); el cancelado suma su penalización, pero no cuenta. Clientes, sin los anonimizados (como Analítica)
  const inPer=m=>(!fromMonth||m>=fromMonth)&&(!toMonth||m<=toMonth);
  const bkFac=new Map();
  activeV.forEach(v=>_fzCompFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&inPer(e.date.slice(0,7)))).forEach(e=>{
    const id=e.bookingId||e._bookingId;if(e.type!=='income'||_isDepositInc(e)||!id)return;bkFac.set(id,(bkFac.get(id)||0)+(Number(e.amount)||0));}));
  const periodBks=[];
  const periodClients=new Set();
  activeV.forEach(v=>(v.bookings||[]).forEach(b=>{
    if(!b||!bkFac.has(b.id))return;
    periodBks.push({...b,amount:bkFac.get(b.id),vname:v.name,vcolor:v.color||'#8B5CF6',vid:v.id});
    if(!b.cancelled&&!b.cancellation&&(b.clientName||'').trim()!==_CL_ANON){if(b.clientDni)periodClients.add(b.clientDni);
    else if(b.clientName)periodClients.add(b.clientName);}
  }));
  const{inc:totalI,exp:totalEx}=_bizSum(allE); // misma suma que la cabecera de Negocio y Analítica
  const totalP=totalI-totalEx;
  const totalBk=periodBks.filter(b=>!b.cancelled).length;
  const vDays={};activeV.forEach(v=>{vDays[v.id]=new Set((v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).flatMap(_daysInBooking).filter(d=>{const m=d.slice(0,7);return(!fromMonth||m>=fromMonth)&&(!toMonth||m<=toMonth);})).size;}); // días ocupados de cada coche dentro del periodo (incluido el de devolución), como la ocupación de Analítica
  const totalDays=Object.values(vDays).reduce((s,n)=>s+n,0);
  const totalClients=periodClients.size;
  const margin_pct=totalI>0?Math.round(totalP/totalI*100):0;
  const avgPerBk=totalBk>0?totalI/totalBk:0;

  // byMonth (only keys in range)
  const byMonth={};
  allE.forEach(e=>{const m=e.date.slice(0,7);if(!byMonth[m])byMonth[m]={inc:0,exp:0};if(e.type==='income'){if(!_isDepositInc(e))byMonth[m].inc+=Number(e.amount)||0;}else byMonth[m].exp+=Number(e.amount)||0;});
  const byMonthBks={};
  periodBks.forEach(b=>{const m=b.startDate.slice(0,7);if(!byMonthBks[m])byMonthBks[m]=0;byMonthBks[m]++;});
  const chartKeys=mthKeys.length?mthKeys:Object.keys(byMonth).sort();

  // Page helpers
  function newPage(){
    doc.addPage();
    return PDFS.TOP;
  }
  function secTitle(txt,y){
    if(y>255){y=newPage();}
    doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(...PURPLE);
    doc.text(txt,mg,y);
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y+1.5,mg+cW,y+1.5);
    doc.setDrawColor(...PURPLE);doc.setLineWidth(0.8);doc.line(mg,y+1.5,mg+10,y+1.5);doc.setLineWidth(0.2);
    doc.setFont('helvetica','normal');
    return y+8;
  }
  function kpiCard(x,y,w,h,title,value,sub,clr){
    doc.setDrawColor(...clr);doc.setLineWidth(0.8);doc.line(x,y,x+w,y);doc.setLineWidth(0.2);
    doc.setDrawColor(...BORDER);doc.line(x,y+h,x+w,y+h);
    doc.setFontSize(6);doc.setFont('jbm','normal');doc.setTextColor(...MID);doc.text(title,x,y+6);
    doc.setFontSize(13);doc.setFont('jbm','bold');doc.setTextColor(...clr);doc.text(value,x,y+15);
    if(sub){doc.setFontSize(6.5);doc.setFont('helvetica','normal');doc.setTextColor(...MID);doc.text(sub,x,y+20);}
    doc.setFont('helvetica','normal');
  }
  function hBar(x,y,w,h,pct,clr){
    const t=Math.min(h,1.2),ty=y+(h-t)/2;
    doc.setDrawColor(...PDFS.GR);doc.setLineWidth(0.2);doc.line(x,ty+t/2,x+w,ty+t/2);
    if(pct>0){doc.setFillColor(...clr);doc.rect(x,ty,Math.max(0.8,w*Math.min(pct,100)/100),t,'F');}
  }
  // Gráfico de barras a trazo (sin rellenos)
  function barChart(x,y,w,h,data){
    if(!data.length)return;
    const maxV=Math.max(1,...data.map(d=>Math.max(d.inc,d.exp)));
    const n=data.length;
    const bW=Math.min(7,(w-8)/(n*2.8));
    const gap=bW*0.4;const gGap=bW*0.8;
    const cH=h-18;const baseY=y+cH;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);
    doc.line(x,y,x,baseY);doc.line(x,baseY,x+w,baseY);
    data.forEach((d,i)=>{
      const gx=x+4+i*(bW*2+gap+gGap);
      const ih=Math.max(0.5,(d.inc/maxV)*cH);
      const eh=Math.max(0.5,(d.exp/maxV)*cH);
      doc.setLineWidth(0.35);
      doc.setDrawColor(...GREEN);doc.rect(gx,baseY-ih,bW,ih,'S');
      doc.setDrawColor(...RED);doc.rect(gx+bW+gap,baseY-eh,bW,eh,'S');
      doc.setLineWidth(0.2);
      doc.setFontSize(5);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
      doc.text(d.label,gx+bW,baseY+3.5,{align:'center'});
      // Profitability % below label
      if(d.inc>0){
        const pct=Math.round((d.inc-d.exp)/d.inc*100);
        const pctClr=pct>=0?GREEN:RED;
        doc.setFontSize(5);doc.setFont(undefined,'bold');doc.setTextColor(...pctClr);
        doc.text(pct+'%',gx+bW,baseY+7.5,{align:'center'});
      }
    });
    // legend top-right (cuadros a trazo)
    doc.setLineWidth(0.35);
    doc.setDrawColor(...GREEN);doc.rect(x+w-50,y+1,4,3,'S');
    doc.setFontSize(5.5);doc.setTextColor(...MID);doc.text('Ingresos',x+w-44,y+4);
    doc.setDrawColor(...RED);doc.rect(x+w-28,y+1,4,3,'S');
    doc.setLineWidth(0.2);
    doc.text('Gastos',x+w-22,y+4);
    doc.setFontSize(5);doc.setTextColor(...PDFS.T2);doc.text('%Rent.',x+w-10,y+4);
  }

  // ══════════════════════════════════════════════════
  // PAGE 1 — COVER + KPIs + CHART
  // ══════════════════════════════════════════════════
  let y=PDFS.TOP+4;
  const periodLines=doc.splitTextToSize(periodLabel,cW);
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(mg,y-7,mg+10,y-7);doc.setLineWidth(0.2);
  doc.setFontSize(16);doc.setFont('syne','bold');doc.setTextColor(...DARK);
  doc.text(periodLines,mg,y+2);y+=(periodLines.length-1)*7;
  doc.setFontSize(9);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  doc.text(periodSub+'  ·  '+activeV.length+' vehículo'+(activeV.length!==1?'s activos':' activo')+'  ·  Confidencial',mg,y+8);
  y+=16;

  // ── KPI cards (2 rows × 3) ────────────────────────────────────────────
  const cardH=24,cardGap=4,cardW=(cW-cardGap*2)/3;
  const kpis=[
    ['INGRESOS',fE(totalI),margin_pct+'% margen neto',GREEN],
    ['GASTOS',fE(totalEx),null,RED],
    ['BENEFICIO NETO',fE(totalP),totalP>=0?'Positivo':'Negativo',totalP>=0?GREEN:RED],
    ['ALQUILERES',String(totalBk),'Ticket medio '+fE(avgPerBk),BLUE],
    ['DÍAS OCUPADOS',String(totalDays),totalBk>0?(totalDays/totalBk).toFixed(1)+'d por alquiler':null,PURPLE],
    ['CLIENTES ÚNICOS',String(totalClients),'En el período',AMBER],
  ];
  kpis.forEach(([t,v,s,clr],i)=>{
    kpiCard(mg+(i%3)*(cardW+cardGap),y+Math.floor(i/3)*(cardH+cardGap),cardW,cardH,t,v,s,clr);
  });
  y+=cardH*2+cardGap*3+8;

  // ── Bar chart (only if multiple months) ──────────────────────────────
  if(chartKeys.length>1){
    const chartH2=48;
    if(y+chartH2+14>270)y=newPage();
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y,mg+cW,y);doc.line(mg,y+chartH2+12,mg+cW,y+chartH2+12);
    doc.setFontSize(7);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);
    doc.text('INGRESOS VS GASTOS',mg+5,y+7);
    const chartData=chartKeys.map(m=>{
      const d=byMonth[m]||{inc:0,exp:0};
      const[yr,mo]=m.split('-');
      return{label:MON_ES[parseInt(mo)-1].slice(0,3),inc:d.inc,exp:d.exp};
    });
    barChart(mg+2,y+8,cW-4,chartH2,chartData);
    y+=chartH2+18;
  } else if(chartKeys.length===1){
    // single month — show as big summary bar
    const m=chartKeys[0];const d=byMonth[m]||{inc:0,exp:0};
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y,mg+cW,y);doc.line(mg,y+10,mg+cW,y+10);
    doc.setFontSize(7);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
    doc.text('Ingresos del período:',mg+6,y+6);
    doc.setFont(undefined,'bold');doc.setTextColor(...GREEN);doc.text(fE(d.inc),mg+50,y+6);
    doc.setFont(undefined,'normal');doc.setTextColor(...MID);doc.text('Gastos:',mg+75,y+6);
    doc.setFont(undefined,'bold');doc.setTextColor(...RED);doc.text(fE(d.exp),mg+95,y+6);
    doc.setFont(undefined,'normal');doc.setTextColor(...MID);doc.text('Beneficio:',mg+115,y+6);
    const prof=d.inc-d.exp;doc.setFont(undefined,'bold');doc.setTextColor(...(prof>=0?GREEN:RED));doc.text(fE(prof),mg+140,y+6);
    y+=20;
  }

  // ── Platforms ────────────────────────────────────────────────────────
  // A4: los ingresos de la cabecera por plataforma (suman INGRESOS). Coche propio: cada movimiento, en la plataforma de su alquiler; coche en gestión: su
  // comisión (lo que cuenta en Negocio) en «Comisiones gestión»; lo que no es de un alquiler (generales, ingresos sueltos de un coche) en «Otros ingresos»
  const platData={amovens:{label:'Amovens',bks:0,amt:0},getaround:{label:'Getaround',bks:0,amt:0},sinapp:{label:'Sin app',bks:0,amt:0},gestion:{label:'Comisiones gestión',bks:0,amt:0,sub:'en gestión'},otros:{label:'Otros ingresos',bks:null,amt:0,sub:'Sin alquiler'}};
  {const mgV=new Set(activeV.filter(v=>v.vtype==='managed').map(v=>v.id)),seenP=new Set();
   allE.forEach(e=>{if(e.type!=='income'||_isDepositInc(e))return;if(!e._vid)platData.otros.amt+=Number(e.amount)||0;else if(mgV.has(e._vid))platData.gestion.amt+=Number(e.amount)||0;});
   periodBks.forEach(b=>{if(mgV.has(b.vid)&&!b.cancelled&&!b.cancellation)platData.gestion.bks++;});
   activeV.filter(v=>!mgV.has(v.id)).forEach(v=>{const bm={};(v.bookings||[]).forEach(b=>{if(b&&b.id)bm[b.id]=b;});
     _getVehicleAllFinancesDisplay(v).forEach(e=>{if(e._bfEntry||e.type!=='income'||_isDepositInc(e)||typeof e.date!=='string'||!inPer(e.date.slice(0,7)))return;
       const b=bm[e.bookingId||e._bookingId],k=b?_platK(b.platform):'',p=PLATS[k]?platData[k]:platData.otros;
       p.amt+=Number(e.amount)||0;if(p.bks!==null&&!b.cancelled&&!b.cancellation&&!seenP.has(b.id)){seenP.add(b.id);p.bks++;}});});}
  const platShow=Object.entries(platData).filter(([k,p])=>PLATS[k]||Math.abs(p.amt)>=0.005||p.bks>0).map(([,p])=>p); // Amovens, Getaround y Sin app siempre; el resto, si hay
  const platRows=Math.ceil(platShow.length/3);
  if(y>248-(platRows-1)*30)y=newPage();
  y=secTitle('Desglose por plataforma',y);
  const platMaxAmt=Math.max(1,...platShow.map(p=>p.amt));
  const pBoxW=(cW-8)/3;
  platShow.forEach((p,i)=>{
    const px=mg+(i%3)*(pBoxW+4),py=y+Math.floor(i/3)*30;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(px,py,px+pBoxW,py);doc.line(px,py+26,px+pBoxW,py+26);
    doc.setFontSize(8.5);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);doc.text(p.label,px+4,py+7);
    doc.setFontSize(12);doc.setFont(undefined,'bold');doc.setTextColor(...GREEN);doc.text(fE(p.amt),px+4,py+16);
    doc.setFontSize(6.5);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
    doc.text(p.bks===null?p.sub:p.sub?p.bks+' alq. '+p.sub:p.bks+' alq.  ·  Ticket '+fE(p.bks>0?p.amt/p.bks:0),px+4,py+22);
    hBar(px+4,py+24,pBoxW-8,2,Math.round(p.amt/platMaxAmt*100),AMBER);
  });
  y+=34+(platRows-1)*30;

  // ── DESGLOSE DE INGRESOS Y GASTOS ────────────────────────────────────
  if(y>200)y=newPage();
  y=secTitle('Desglose de ingresos por origen',y);

  // Group income entries by source type
  const incSources={};
  allE.filter(e=>e.type==='income'&&!_isDepositInc(e)).forEach(e=>{
    // Classify by category
    let src;
    if(e.category&&e.category.startsWith('Comisión'))src='Comisiones de gestión';
    else if(e.category==='Alquiler'||e._vname)src='Facturación flota propia';
    else if(e.category&&e.category.toLowerCase().includes('venta'))src='Venta de vehículos';
    else if(e.category&&e.category.toLowerCase().includes('consultor'))src='Consultoría';
    else if(e.category&&e.category.toLowerCase().includes('subvenci'))src='Subvenciones';
    else if(e.category&&e.category.toLowerCase().includes('servicio'))src='Servicios';
    else src=e.category||'Otros ingresos';
    if(!incSources[src])incSources[src]=0;
    incSources[src]+=Number(e.amount)||0;
  });
  const incList=Object.entries(incSources).sort((a,b)=>b[1]-a[1]);
  const incTotal=incList.reduce((s,[,v])=>s+v,0)||1;
  incList.forEach(([label,amt],i)=>{
    if(y>268)y=newPage();
    const pct=Math.round(amt/incTotal*100);
    const rH=10;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.15);doc.line(mg,y+rH-3,mg+cW,y+rH-3);
    doc.setFillColor(...GREEN);doc.rect(mg,y-2,0.8,rH-2,'F');
    doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);
    doc.text(label,mg+6,y+3.5);
    doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...GREEN);
    doc.text(fE(amt),W-mg-30,y+3.5,{align:'right'});
    doc.setFontSize(7);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
    doc.text(pct+'%',W-mg,y+3.5,{align:'right'});
    hBar(mg+6,y+5.5,Math.min(100,cW*0.55),2,pct,GREEN);
    y+=rH+2;
  });
  y+=8;

  if(y>200)y=newPage();
  y=secTitle('Desglose de gastos por categoría',y);

  const expSources={};
  allE.filter(e=>e.type==='expense').forEach(e=>{
    // Strip vehicle name suffix (e.g. "Seguro — Renault")
    const basecat=(e.category||'Otros gastos').replace(/\s*—\s*.+$/,'').trim();
    if(!expSources[basecat])expSources[basecat]=0;
    expSources[basecat]+=Number(e.amount)||0;
  });
  const expList=Object.entries(expSources).sort((a,b)=>b[1]-a[1]);
  const expTotal=expList.reduce((s,[,v])=>s+v,0)||1;
  expList.forEach(([label,amt],i)=>{
    if(y>268)y=newPage();
    const pct=Math.round(amt/expTotal*100);
    const rH=10;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.15);doc.line(mg,y+rH-3,mg+cW,y+rH-3);
    doc.setFillColor(...RED);doc.rect(mg,y-2,0.8,rH-2,'F');
    doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);
    doc.text(label,mg+6,y+3.5);
    doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...RED);
    doc.text(fE(amt),W-mg-30,y+3.5,{align:'right'});
    doc.setFontSize(7);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
    doc.text(pct+'%',W-mg,y+3.5,{align:'right'});
    hBar(mg+6,y+5.5,Math.min(100,cW*0.55),2,pct,RED);
    y+=rH+2;
  });
  y+=8;
  // ══════════════════════════════════════════════════
  y=newPage();
  y=secTitle('Rendimiento por vehículo en el período',y);

  // A4: ING, GST y BNF de cada coche = sus movimientos de la cabecera (propio: sus ingresos sin fianzas y sus gastos; en gestión: su comisión, o el déficit
  // asumido como gasto, sin los gastos 5.2 que paga el propietario). Los generales, en su fila: ING, GST y BNF de las filas suman la cabecera
  const vStats={},genS={amt:0,exp:0};
  allE.forEach(e=>{const s=e._vid?(vStats[e._vid]=vStats[e._vid]||{amt:0,exp:0,bks:0}):genS,a=Number(e.amount)||0;if(e.type==='income'){if(!_isDepositInc(e))s.amt+=a;}else if(e.type==='expense')s.exp+=a;});
  periodBks.forEach(b=>{if(!b.cancelled&&!b.cancellation)(vStats[b.vid]=vStats[b.vid]||{amt:0,exp:0,bks:0}).bks++;});
  const vIncP={};activeV.forEach(v=>{vIncP[v.id]=_fzCompFins(v,_getVehicleAllFinances(v).filter(e=>e.type==='income'&&!_isDepositInc(e)&&typeof e.date==='string'&&inPer(e.date.slice(0,7)))).reduce((s,e)=>s+(Number(e.amount)||0),0);}); // €/DÍA: facturado del coche en el periodo (prorrateo por mes; en gestión, con la fianza que paga daños compensada) entre sus días ocupados en el periodo
  const vList=activeV.map(v=>({...v,...(vStats[v.id]||{amt:0,exp:0,bks:0})}))
    .map(v=>({...v,days:vDays[v.id]||0})).map(v=>({...v,profit:v.amt-v.exp,rpd:v.days>0?(vIncP[v.id]||0)/v.days:0}))
    .filter(v=>v.bks>0||v.amt||v.exp||v.days>0).sort((a,b)=>b.amt-a.amt);
  if(genS.amt||genS.exp)vList.push({name:'Generales',plate:'Sin coche',color:'#AAAAAA',amt:genS.amt,exp:genS.exp,profit:genS.amt-genS.exp,bks:null,days:null,rpd:null});
  const maxAmt=Math.max(1,...vList.map(v=>v.amt));

  vList.forEach((v,i)=>{
    if(y>263)y=newPage();
    const rH=17;
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.15);doc.line(mg,y+rH,mg+cW,y+rH);
    const hex=v.color&&v.color.startsWith('#')?v.color:'#8B5CF6';
    const hr=parseInt(hex.slice(1,3),16),hg=parseInt(hex.slice(3,5),16),hb=parseInt(hex.slice(5,7),16);
    doc.setFillColor(hr,hg,hb);doc.rect(mg,y+1,0.8,rH-2,'F');
    doc.setFontSize(9);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);
    doc.text(v.name.slice(0,18),mg+7,y+7);
    doc.setFontSize(6.5);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
    doc.text(v.plate,mg+7,y+12.5);
    const cv=[
      [fE(v.amt),'ING',GREEN],[fE(v.exp),'GST',RED],[fE(v.profit),'BNF',v.profit>=0?GREEN:RED],
      [v.bks===null?'—':v.bks+'alq','ALQ',BLUE],[v.days===null?'—':v.days+'d','DÍAS',PURPLE],[v.rpd===null?'—':fE(v.rpd)+'/d','€/DÍA',AMBER],
    ];
    cv.forEach(([val,lbl,clr],ci)=>{
      const cx=mg+55+ci*(cW-55)/6;
      doc.setFontSize(7.5);doc.setFont(undefined,'bold');doc.setTextColor(...clr);doc.text(val,cx,y+7);
      doc.setFontSize(5.5);doc.setFont(undefined,'normal');doc.setTextColor(...MID);doc.text(lbl,cx,y+12.5);
    });
    hBar(mg+7,y+14.5,46,1.8,Math.round(v.amt/maxAmt*100),G(hr,hg,hb));
    y+=rH+3;
  });
  y+=6;

  // ── Top bookings ──────────────────────────────────────────────────────
  const topBks=[...periodBks].filter(b=>!b.cancelled&&!b.cancellation).sort((a,b)=>(Number(b.amount)||0)-(Number(a.amount)||0)).slice(0,12);
  if(topBks.length){
    if(y>230)y=newPage();
    y=secTitle('Top alquileres del período',y);
    const tw=[32,16,16,20,34,20,16];
    const headers2=['VEHÍCULO','INICIO','FIN','PLATAFORMA','CLIENTE','IMPORTE','DÍAS'];
    let hx=mg;const _th=[];
    headers2.forEach((h,i)=>{_th.push(i===5?[h,hx+tw[i]-2,'right']:[h,hx+1]);hx+=tw[i];});
    _pdfTh(doc,y-4,_th,6);
    y+=5;
    topBks.forEach((b,i)=>{
      if(y>272)y=newPage();
      doc.setDrawColor(...BORDER);doc.setLineWidth(0.15);doc.line(mg,y+3.5,mg+cW,y+3.5);
      const vals=[b.vname.slice(0,12),fmtDMY(b.startDate).slice(0,5),fmtDMY(b.endDate).slice(0,5),PLATS[b.platform]?.label||b.platform,(b.clientName||'—').slice(0,16),fE(b.amount),_rentDaysTxt(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime),'c')];
      let bx=mg;
      vals.forEach((v2,j)=>{
        doc.setFontSize(7.5);doc.setFont(undefined,j===5?'bold':'normal');
        doc.setTextColor(...(j===5?GREEN:PDFS.T));
        doc.text(String(v2),j===5?bx+tw[j]-2:bx+1,y,{align:j===5?'right':undefined,maxWidth:tw[j]-2});
        bx+=tw[j];
      });
      y+=7;
    });
    y+=6;
  }

  // ── Clients ───────────────────────────────────────────────────────────
  if(y>240)y=newPage();
  y=secTitle('Clientes del período',y);
  doc.setDrawColor(...BORDER);doc.setLineWidth(0.2);doc.line(mg,y,mg+cW,y);doc.line(mg,y+11,mg+cW,y+11);
  doc.setFontSize(8.5);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);
  doc.text(totalClients+' cliente'+(totalClients!==1?'s únicos':' único'),mg+5,y+8);
  doc.setFont(undefined,'normal');doc.setTextColor(...MID);
  doc.text('Ticket medio: '+fE(avgPerBk)+'  ·  '+totalBk+' alquileres',W-mg,y+8,{align:'right'});
  y+=16;

  const clientMap={};
  periodBks.forEach(b=>{
    if((b.clientName||'').trim()===_CL_ANON)return; // como Analítica: sin anonimizados
    const key=b.clientDni||b.clientName||'Sin datos';
    if(!clientMap[key])clientMap[key]={name:b.clientName||key,bks:0,amt:0};
    if(!b.cancelled&&!b.cancellation)clientMap[key].bks++;clientMap[key].amt+=Number(b.amount)||0;
  });
  const topClients=Object.values(clientMap).sort((a,b)=>b.amt-a.amt).slice(0,10);
  const maxCA=Math.max(1,...topClients.map(cl=>cl.amt));
  topClients.forEach((cl,i)=>{
    if(y>272)y=newPage();
    doc.setDrawColor(...BORDER);doc.setLineWidth(0.15);doc.line(mg,y+6,mg+cW,y+6);
    doc.setFontSize(8);doc.setFont(undefined,'bold');doc.setTextColor(...DARK);
    doc.text((i+1)+'. '+cl.name.slice(0,26),mg+4,y+1.5);
    doc.setFontSize(7);doc.setFont(undefined,'normal');doc.setTextColor(...MID);
    doc.text(cl.bks+' alquiler'+(cl.bks!==1?'es':''),mg+80,y+1.5);
    doc.setFont(undefined,'bold');doc.setTextColor(...GREEN);
    doc.text(fE(cl.amt),W-mg,y+1.5,{align:'right'});
    hBar(mg+4,y+4,cW-8,2,Math.round(cl.amt/maxCA*100),GREEN);
    y+=9;
  });

  _pdfBrand(doc,'INFORME DE NEGOCIO',[periodSub,dateStr]);

  _savePDF(doc,_pdfName('Informe-negocio',!fromMonth&&!toMonth?['Todo',_qtHoyMadrid()]:fromMonth===toMonth?[fromMonth]:[fromMonth,toMonth]));
  }catch(e){uiAlert('Error al generar el informe de negocio:\n'+e.message+'\n'+(e.stack||'').slice(0,300));}
}

function openOwnerReport(ownerId){
  const o=OW.find(o=>o.id===ownerId);if(!o)return;
  const vehicles=V.filter(v=>!v.archived&&v.ownerId===ownerId);
  if(!vehicles.length){uiAlert('Este propietario no tiene vehículos asignados.');return;}
  const now=new Date();
  const defMonth=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  openSheet(`<div class="stitle">${ico('doc')} Informe de propietario</div>
    <div class="ssub">${esc(o.name)} · ${vehicles.length} vehículo${vehicles.length!==1?'s':''}: ${esc(vehicles.map(v=>v.name).join(', '))}</div>
    <div class="d-f"><label class="q" for="repOwnerMonth">Mes</label><input type="month" id="repOwnerMonth" value="${esc(safeMonth(defMonth))}"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="genOwnerReport('${escJs(ownerId)}')">Ver informe</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}

function genOwnerReport(ownerId){
  const o=OW.find(o=>o.id===ownerId);if(!o)return;
  const month=document.getElementById('repOwnerMonth').value;
  if(!month){uiAlert('Selecciona un mes');return;}
  const vehicles=V.filter(v=>!v.archived&&v.ownerId===ownerId);
  const [yr,mo]=month.split('-');
  const mLabel=MON_ES[parseInt(mo)-1]+' '+yr;
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);

  // Calculate per-vehicle figures — incluye extras b.finance
  const vData=vehicles.map(v=>{
    const fins=_fzCompFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===month)); // #195
    return{v,fins,..._ownerSettle(v,fins,month)}; // cláusula Quinta: gastos 5.3 y comisión según la regla del mes (COMM_RULE_FROM), mínimo 0
  });

  const totI=vData.reduce((s,d)=>s+d.tI,0);
  const totE=vData.reduce((s,d)=>s+d.tE,0);
  const totP=vData.reduce((s,d)=>s+d.tP,0);
  const totComm=vData.reduce((s,d)=>s+d.commAmt,0);
  const totOwner=vData.reduce((s,d)=>s+d.toOwner,0);

  closeSheet();
  const ov=document.createElement('div');
  ov.id='ownerRepOv';
  ov.style.cssText='position:fixed;inset:0;z-index:1000;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;';
  const _tS=fmtE(totOwner).replace(/\s/g,' ').split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';
  // Liquidación: barra de cristal con atrás redondo y PDF; resumen como ficha técnica con el saldo en Doto tras línea discontinua; un bloque por coche
  ov.className='rp-ov';
  ov.innerHTML=`
    <div class="rp-bar">
      <button class="d-ib tap44" onclick="document.getElementById('ownerRepOv').remove()" aria-label="Volver">${ico('arrow-left')}</button>
      <div class="rp-tt"><div class="rp-t">Liquidación</div><div class="rp-s">${esc(o.name)} · ${esc(mLabel)}</div></div>
      <button class="d-ib" onclick="_pdfSend('lq','${escJs(ownerId)}','${escJs(month)}')" aria-label="Enviar PDF">${ico('send')}</button>
      <button class="btn-pri rp-pdf" onclick="dlOwnerReport('${escJs(ownerId)}','${escJs(month)}')">${ico('download')} PDF</button>
    </div>
    <div class="rp-c">
      <div class="d-card xl rp-hc">
        <div class="d-ch"><span class="q ac">Liquidación</span><span class="q">${esc(mLabel)}</span></div>
        <div><div class="d-ct al-ct">${esc(o.name)}</div><div class="d-meta al-mt6">${[o.dni,o.phone,o.email].filter(Boolean).map(x=>esc(x)).join(' · ')||'Sin datos de contacto'}</div></div>
        <div class="spec rp-sp">
          <div>Ingresos totales<b class="cl-in">${fmtE(totI)}</b></div>
          <div>Gastos descontados<b class="ow-neg">${fmtE(totE)}</b></div>
          <div>Comisión DEIROS<b>${fmtE(totComm)}</b></div>
          <div>Vehículos<b>${vehicles.length}</b></div>
        </div>
        <div class="d-tot"><span class="q">A pagar al propietario</span><div class="d-n n2">${esc(_tE)}<small>${esc(_tD)}</small></div><p>${esc(mLabel)} · ${vehicles.length} vehículo${vehicles.length!==1?'s':''}</p></div>
      </div>
      <div class="d-sh al-sh"><h2>Por vehículo</h2><span class="q">${String(vData.length).padStart(2,'0')}</span></div>
      ${vData.map(d=>`
      <div class="d-card rp-vc">
        <div class="d-ch"><span class="dh-cl"><i class="dh-dot"${d.v.color?' style="background:'+safeColor(d.v.color)+'"':''}></i><span class="d-ct ow-vn">${esc(d.v.name)}</span></span><span class="chip no-dot">Comisión ${_fmtPct(d.comm)}%</span></div>
        <div class="d-meta rp-pm">${esc(d.v.plate)}${esc(d.v.model?' · '+d.v.model:'')}</div>
        <div class="spec c3 ow-s">
          <div>Ingresos<b class="cl-in">${fmtE(d.tI)}</b></div>
          <div>Gastos desc.<b class="ow-neg">${fmtE(d.tE)}</b></div>
          <div>Beneficio<b class="${d.tP>0?'c-ok':d.tP<0?'ow-neg':''}">${fmtE(d.tP)}</b></div>
        </div>
        <div class="al-l">
          <div class="al-li"><span>Comisión DEIROS (${_fmtPct(d.comm)}%)<small>${d.net53?`(${fmtE(d.tI)} facturado − ${fmtE(d.tE)} gastos 5.3) × ${_fmtPct(d.comm)}%`:`${fmtE(d.tI)} facturado × ${_fmtPct(d.comm)}%`}</small></span><b>${fmtE(d.commAmt)}</b></div>
          <div class="al-li"><span>Propietario</span><b>${fmtE(d.toOwner)}</b></div>
        </div>
        ${d.paid>0?`<p class="d-hint">Pagado directamente por el propietario (no se descuenta): ${fmtE(d.paid)}</p>`:''}
        ${d.deficit>0?`<p class="d-hint">Déficit asumido por el gestor: ${fmtE(d.deficit)}</p>`:''}
        ${d.other>0?`<p class="d-hint">Gastos que no se descuentan al propietario: ${fmtE(d.other)}</p>`:''}
        ${d.fins.filter(e=>_isOwnerDeduct(d.v,e)).length?`
        <div>
          <span class="q">Gastos descontados (5.3)</span>
          <div class="al-l rp-l">${d.fins.filter(e=>_isOwnerDeduct(d.v,e)).map(e=>`<div class="al-li"><span>${esc(fmtDMY(e.date))} · ${esc(e.category)}</span><b class="ow-neg">${fmtE(e.amount)}</b></div>`).join('')}</div>
        </div>`:''}
        ${d.fins.filter(e=>e.type==='income').length?`
        <div>
          <span class="q">Ingresos del mes</span>
          <div class="al-l rp-l">${d.fins.filter(e=>e.type==='income').map(e=>`<div class="al-li"><span>${esc(fmtDMY(e.date))} · ${esc(e.category)}${esc(_depNoSuma(e))}</span><b class="cl-in">${fmtE(e.amount)}</b></div>`).join('')}</div>
        </div>`:''}
      </div>`).join('')}
      <div class="d-kv rp-fin"><span>Total a pagar a ${esc(o.name)}</span><b>${fmtE(totOwner)}</b></div>
      <p class="rp-ft">DEIROS Fleet · ${new Date().toLocaleDateString('es-ES')}</p>
    </div>`;
  document.body.appendChild(ov);
}

async function dlOwnerReport(ownerId,month){
  const o=OW.find(o=>o.id===ownerId);if(!o)return;
  try{await _libNeed('jspdf');}catch(e){return;}
  const vehicles=V.filter(v=>!v.archived&&v.ownerId===ownerId);
  const [yr,mo]=month.split('-');
  const mLabel=MON_ES[parseInt(mo)-1]+' '+yr;
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const vData=vehicles.map(v=>{
    const fins=_fzCompFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===month)); // #195
    return{v,fins,..._ownerSettle(v,fins,month)}; // cláusula Quinta: gastos 5.3 y comisión según la regla del mes (COMM_RULE_FROM), mínimo 0
  });
  const totOwner=vData.reduce((s,d)=>s+d.toOwner,0);
  const totComm=vData.reduce((s,d)=>s+d.commAmt,0);
  const totI=vData.reduce((s,d)=>s+d.tI,0);
  const filename=_pdfName('Liquidacion',[o.name,month]);
  const doc=_pdfSetup();
  const W=210,margin=16,cW=W-margin*2;
  const subtitle=(o.dni?o.dni+' · ':'')+mLabel.toUpperCase()+' · '+vehicles.length+' VEHÍCULO'+(vehicles.length!==1?'S':'');
  let y=_pdfHeader(doc,W,margin,cW,o.name,o.phone||o.email||null,'LIQUIDACIÓN MENSUAL · '+subtitle,new Date().toLocaleDateString('es-ES'));
  y=_pdfKpiRow(doc,W,margin,cW,y,[
    ['INGRESOS BRUTOS',fmtE(totI),...PDFS.OK],
    ['COMISIÓN DEIROS',fmtE(totComm),...PDFS.P],
    ['AL PROPIETARIO',fmtE(totOwner),...PDFS.P],
  ]);
  y+=6;
  const addPage=()=>{doc.addPage();return _pdfHeader(doc,W,margin,cW,o.name,null,'LIQUIDACIÓN · '+mLabel.toUpperCase()+' (cont.)',new Date().toLocaleDateString('es-ES'));};
  vData.forEach(d=>{
    if(y>240){y=addPage();}
    doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.4);doc.line(margin,y,margin+cW,y);
    doc.setFontSize(9);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.T);
    doc.text(d.v.name,margin,y+5);
    doc.setFontSize(7.5);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
    const vKmStr=d.v.km?Number(d.v.km).toLocaleString('es-ES')+' km':'—';
    doc.text(d.v.plate+(d.v.model?' · '+d.v.model:'')+' · Km: '+vKmStr,margin,y+10);
    doc.setFontSize(7.5);doc.setTextColor(...PDFS.P);
    doc.text('Comisión '+_fmtPct(d.comm)+'%',margin+cW-3,y+7,{align:'right'});
    y+=14;
    const bW=(cW-6)/4;
    [['Ingresos',fmtE(d.tI),...PDFS.OK],['Gastos descontados',fmtE(d.tE),...PDFS.KO],['Beneficio',fmtE(d.tP),...(d.tP>=0?PDFS.OK:PDFS.KO)],['Al propietario',fmtE(d.toOwner),...PDFS.P]].forEach(([l,val,r,g,b],i)=>{
      const bx=margin+i*(bW+2);
      doc.setDrawColor(r,g||0,b||0);doc.setLineWidth(0.6);doc.line(bx,y,bx+bW,y);doc.setLineWidth(0.2);
      doc.setFontSize(5.5);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);doc.text(l,bx,y+3.8);
      doc.setFontSize(8.5);doc.setFont('jbm','bold');doc.setTextColor(r,g||0,b||0);doc.text(val,bx,y+9);
      doc.setFont('helvetica','normal');
    });
    y+=14;
    const _info=[];
    if(d.paid>0)_info.push('Pagado directamente por el propietario (no se descuenta): '+fmtE(d.paid));
    if(d.deficit>0)_info.push('Déficit asumido por el gestor: '+fmtE(d.deficit));
    if(d.other>0)_info.push('Gastos que no se descuentan al propietario: '+fmtE(d.other));
    if(_info.length){doc.setFontSize(7.5);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);_info.forEach(t=>{doc.text(t,margin,y+2);y+=5;});y+=1;}
    const vInc=d.fins.filter(e=>e.type==='income');
    if(vInc.length){y=_pdfTableRows(doc,margin,cW,y,vInc,PDFS.OK,262,addPage);}
    const vDed=d.fins.filter(e=>_isOwnerDeduct(d.v,e));
    if(vDed.length){if(y>250){y=addPage();}doc.setFontSize(7);doc.setFont(undefined,'bold');doc.setTextColor(...PDFS.T2);doc.text('GASTOS DESCONTADOS (CLÁUSULA 5.3)',margin,y+3);y+=5;y=_pdfTableRows(doc,margin,cW,y,vDed,PDFS.KO,262,addPage);}
    y+=4;
  });
  if(y>260){y=addPage();}
  y+=4;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(margin,y,margin+cW,y);doc.setLineWidth(0.2);doc.line(margin,y+0.9,margin+cW,y+0.9);
  doc.setFontSize(10);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);
  doc.text(_pdfFit(doc,'TOTAL A PAGAR A '+o.name.toUpperCase(),cW-55),margin,y+8);
  doc.setFontSize(14);doc.setTextColor(...PDFS.P);doc.text(fmtE(totOwner),margin+cW,y+8,{align:'right'});
  doc.setFont('helvetica','normal');doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(margin,y+11,margin+cW,y+11);
  // Liquidación ya registrada como pagada: se muestra junto al cálculo actual (no se recalcula ni se modifica)
  const _liq=(o.liquidaciones||[]).find(l=>l.month===month&&l.paid);
  if(_liq){
    const _dif=Math.round((totOwner-(Number(_liq.amount)||0))*100)/100;
    doc.setFontSize(7.5);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
    doc.text('Liquidación registrada como pagada'+(_liq.paidAt?' el '+new Date(_liq.paidAt).toLocaleDateString('es-ES'):'')+': '+fmtE(_liq.amount)+(Math.abs(_dif)>=0.01?'. El cálculo actual difiere en '+fmtE(_dif)+' (por movimientos posteriores al pago o por el cambio de la regla de comisión).':'.'),margin,y+16,{maxWidth:cW});
    y+=10;
  }
  _pdfBrand(doc,'LIQUIDACIÓN MENSUAL',[o.name,mLabel]);
  _pdfDownload(doc,filename);
  try{_cmGenerated(vehicles.filter(v=>v&&v.vtype==='managed').map(v=>v.id),month);}catch(e){} // PR 12: pendiente → generada
}

async function exportGlobalExcel(){
  if(!await _archExportOk())return;
  try{await _libNeed('xlsx');}catch(e){return;}
  const wb=XLSX.utils.book_new();
  const activeV=V.filter(v=>!v.archived);

  // ── Hoja 1: Resumen global
  const now=new Date();
  const totalI=activeV.reduce((s,v)=>s+bizContrib(v).inc,0)+BF.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const totalE=activeV.reduce((s,v)=>s+bizContrib(v).exp,0)+BF.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  const resumen=[
    ['RESUMEN GLOBAL — DEIROS FLEET',''],
    ['Exportado',now.toLocaleDateString('es-ES')],
    [''],
    ['VEHÍCULOS ACTIVOS',activeV.length],
    [''],
    ['CONCEPTO','IMPORTE (€)'],
    ['Ingresos totales (propios + comisión de gestión + negocio)',totalI],
    ['Gastos totales',totalE],
    ['Beneficio neto',totalI-totalE],
    [''],
    ['DESGLOSE POR VEHÍCULO','','','',''],
    ['Vehículo','Matrícula','Tipo','Ingresos','Gastos','Beneficio','Días alquilados','Comisión (%)','Al negocio'],
  ];
  activeV.forEach(v=>{
    const vI=tInc(v),vE=tExp(v),vP=vI-vE;
    const isM=v.vtype==='managed';
    const comm=isM?((v.commission==null||v.commission===''?30:Number(v.commission))):null;
    const share=isM?_settleTotals(v,_getVehicleAllFinances(v)).mgr:null; // comisión − déficit asumido
    resumen.push([v.name,v.plate,isM?'En gestión':'Propio',vI,vE,vP,tDays(v),isM?comm:'—',isM?share:'—']);
  });
  resumen.push(['']);
  const bizI=BF.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const bizE=BF.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  resumen.push(['NEGOCIO GENERAL','','',bizI,bizE,bizI-bizE]);
  const ws0=XLSX.utils.aoa_to_sheet(resumen);
  ws0['!cols']=[{wch:45},{wch:14},{wch:14},{wch:14},{wch:14},{wch:14},{wch:16},{wch:14},{wch:14}];
  XLSX.utils.book_append_sheet(wb,ws0,'Resumen Global');

  // ── Hoja 2: Todos los alquileres
  const allBk=[['Vehículo','Matrícula','Plataforma','Fecha inicio','Hora ini','Fecha fin','Hora fin','Días','Importe €','Cliente','Teléfono','DNI','Notas','Estado']];
  activeV.forEach(v=>{
    [...(v.bookings||[])].sort((a,b)=>a.startDate.localeCompare(b.startDate)).forEach(b=>{
      const dur=_rentDaysNum(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime));
      allBk.push([v.name,v.plate,PLATS[b.platform]?.label||b.platform,fmtDMY(b.startDate),b.startTime,fmtDMY(b.endDate),b.endTime,dur,_bookingClientTotal(b),b.clientName||'',b.clientPhone||'',b.clientDni||'',b.notes||'',b.cancelled?'Cancelado':'']);
    });
  });
  const ws1=XLSX.utils.aoa_to_sheet(allBk);
  ws1['!cols']=[{wch:16},{wch:10},{wch:12},{wch:12},{wch:8},{wch:12},{wch:8},{wch:6},{wch:12},{wch:20},{wch:14},{wch:12},{wch:30},{wch:11}];
  XLSX.utils.book_append_sheet(wb,ws1,'Todos los alquileres');

  // ── Hoja 3: Todas las finanzas de vehículos
  const allFin=[['Vehículo','Matrícula','Tipo vehículo','Fecha','Tipo mov.','Categoría','Importe €','Descripción']];
  activeV.forEach(v=>{
    const isM=v.vtype==='managed';
    // Misma fuente que la pestaña Finanzas: sin el prorrateo de cancelados ni la penalización duplicada
    _getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry).sort((a,b)=>a.date.localeCompare(b.date)).forEach(e=>{
      allFin.push([v.name,v.plate,isM?'En gestión':'Propio',fmtDMY(e.date),e.type==='income'?'Ingreso':'Gasto',e.category,Number(e.amount)||0,e.description||'']);
    });
  });
  const ws2=XLSX.utils.aoa_to_sheet(allFin);
  ws2['!cols']=[{wch:16},{wch:10},{wch:12},{wch:12},{wch:10},{wch:18},{wch:12},{wch:40}];
  XLSX.utils.book_append_sheet(wb,ws2,'Finanzas vehículos');

  // ── Hoja 4: Negocio general
  const bizRows=[['Fecha','Tipo','Categoría','Importe €','Descripción']];
  BF.sort((a,b)=>a.date.localeCompare(b.date)).forEach(e=>{
    bizRows.push([fmtDMY(e.date),e.type==='income'?'Ingreso':'Gasto',e.category,Number(e.amount)||0,e.description||'']);
  });
  const ws3=XLSX.utils.aoa_to_sheet(bizRows);
  ws3['!cols']=[{wch:12},{wch:10},{wch:22},{wch:12},{wch:40}];
  XLSX.utils.book_append_sheet(wb,ws3,'Negocio general');

  // ── Hoja 5: P&L mensual consolidado
  const months={};
  activeV.forEach(v=>{
    const isM=v.vtype==='managed';const comm=isM?((v.commission==null||v.commission===''?30:Number(v.commission)))/100:1;
    // Misma fuente que Finanzas (sin cancelados duplicados). Gestionados: comisión − déficit del mes según _ownerSettle (cláusula Quinta, regla del mes)
    const _vF=_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry);
    if(isM){
      _vF.forEach(e=>{const m=e.date.slice(0,7);if(!months[m])months[m]={inc:0,exp:0,bizInc:0,bizExp:0};});
      Object.keys(months).forEach(m=>{const f=_vF.filter(e=>e.date.slice(0,7)===m);if(f.length)months[m]._mComm=(months[m]._mComm||0)+_ownerSettle(v,f,m).mgr;});
      return;
    }
    _vF.forEach(e=>{
      const m=e.date.slice(0,7);if(!months[m])months[m]={inc:0,exp:0,bizInc:0,bizExp:0};
      if(e.type==='income'){if(!_isDepositInc(e))months[m].inc+=Number(e.amount)||0;}
      else months[m].exp+=Number(e.amount)||0;
    });
  });
  // Añadir resultado de gestionados: comisión − déficit asumido (si es negativo, va a gastos)
  Object.keys(months).forEach(m=>{
    const _mc=months[m]._mComm||0;
    if(_mc>=0)months[m].inc+=_mc;else months[m].exp+=-_mc;
    delete months[m]._mComm;
  });
  BF.forEach(e=>{
    const m=e.date.slice(0,7);if(!months[m])months[m]={inc:0,exp:0};
    if(e.type==='income'){if(!_isDepositInc(e))months[m].inc+=Number(e.amount)||0;}
    else months[m].exp+=Number(e.amount)||0;
  });
  const plRows=[['Mes','Ingresos €','Gastos €','Beneficio €']];
  Object.keys(months).sort().forEach(m=>{
    const d=months[m];
    plRows.push([fmtMY(m),d.inc||0,d.exp||0,(d.inc||0)-(d.exp||0)]);
  });
  const ws4=XLSX.utils.aoa_to_sheet(plRows);
  ws4['!cols']=[{wch:10},{wch:14},{wch:14},{wch:14}];
  XLSX.utils.book_append_sheet(wb,ws4,'P&L Mensual');

  XLSX.writeFile(wb,'DEIROS_Global_'+ymd(now)+'.xlsx');
}

function openReport(vId){
  const v=V.find(x=>x.id===vId);if(!v)return;
  const now=new Date();
  const def=finMonth||(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'));
  openSheet(`<div class="stitle">${ico('doc')} Informe mensual</div><div class="ssub">${esc(v.name)} · ${esc(v.plate)}</div>
    <div class="d-f"><label class="q" for="repMonth">Mes</label><input type="month" id="repMonth" value="${esc(safeMonth(def))}"/></div>
    <div class="d-acts al-end"><button class="btn-pri" onclick="genReport('${escJs(vId)}')">Ver informe</button>
    <button class="btn-txt" onclick="closeSheet()">Cancelar</button></div>`);
}
function genReport(vId){
  const v=V.find(x=>x.id===vId);if(!v)return;
  const month=document.getElementById('repMonth').value;
  if(!month){uiAlert('Selecciona un mes');return;}
  // Usa _getVehicleAllFinancesDisplay para incluir extras de b.finance; excluye _bfEntry (ampliaciones ya proRata'd)
  const fins=_plFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===month).sort((a,b)=>a.date.localeCompare(b.date)));
  const tI=fins.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tE=fins.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tP=tI-tE;
  const [yr,mo]=month.split('-');
  const mLabel=MON_ES[parseInt(mo)-1]+' '+yr;
  const isM=v.vtype==='managed';
  const comm=isM?((v.commission==null||v.commission===''?30:Number(v.commission))):null;
  const _st=isM?_ownerSettle(v,fins,month):null; // cláusula Quinta: desde COMM_RULE_FROM, max(0, facturado − gastos 5.3) × %; antes, facturado × %
  const commAmt=isM?_st.commAmt:null,commBase=isM?_st.base:null;
  const toOwnerM=isM?_st.toOwner:null; // mínimo 0 si tiene propietario
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const inc=fins.filter(e=>e.type==='income');
  const exp=fins.filter(e=>e.type==='expense');
  function rows(list,color){
    if(!list.length)return`<p class="d-hint rp-none">Sin registros</p>`;
    return list.map(e=>`<div class="rp-r"><div class="al-b"><div class="t ell">${esc(e.category)}${esc(_depNoSuma(e))}</div><div class="s ell">${esc(fmtDMY(e.date))}${e.description?' · '+esc(e.description):''}</div></div><b style="color:${safeColor(color)}">${fmtE(e.amount)}</b></div>`).join('');
  }
  closeSheet();
  const ov=document.createElement('div');
  ov.id='repOv';ov.style.cssText='position:fixed;inset:0;z-index:1000;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;';
  const _tS=fmtE(tP).replace(/\s/g,' ').split(','),_tE=_tS[0].replace(/\./g,''),_tD=_tS.length>1?','+_tS.slice(1).join(','):'';
  // Informe del coche: barra de cristal con atrás redondo y PDF; resumen con el beneficio del mes en Doto; ingresos y gastos en filas; liquidación y ROI con líneas finas
  ov.className='rp-ov';
  ov.innerHTML=`
    <div class="rp-bar">
      <button class="d-ib tap44" onclick="document.getElementById('repOv').remove()" aria-label="Volver">${ico('arrow-left')}</button>
      <div class="rp-tt"><div class="rp-t">Informe</div><div class="rp-s">${esc(v.name)} · ${esc(mLabel)}</div></div>
      <button class="btn-pri rp-pdf" onclick="dlReport('${escJs(vId)}','${escJs(month)}')">${ico('download')} PDF</button>
    </div>
    <div class="rp-c">
      <div class="d-card xl rp-hc">
        <div class="d-ch"><span class="dh-cl"><i class="dh-dot"${v.color?' style="background:'+safeColor(v.color)+'"':''}></i><span class="q ac">${esc(mLabel)}</span></span>${isM?'<span class="chip">'+ico('handshake')+' Gestión</span>':'<span class="chip no-dot">Propio</span>'}</div>
        <div><div class="d-ct al-ct">${esc(v.name)}</div><div class="d-meta al-mt6">${esc(v.plate)}${v.model?' · '+esc(v.model)+(v.year?' · '+esc(v.year):''):''}</div></div>
        <div class="spec rp-sp">
          <div>Ingresos<b class="cl-in">${fmtE(tI)}</b></div>
          <div>Gastos<b class="ow-neg">${fmtE(tE)}</b></div>
        </div>
        <div class="d-tot"><span class="q">Beneficio</span><div class="d-n n2${tP<0?' neg':tP>0?' c-ok':''}">${esc(_tE)}<small>${esc(_tD)}</small></div><p>${inc.length} ingreso${inc.length!==1?'s':''} · ${exp.length} gasto${exp.length!==1?'s':''}</p></div>
      </div>
      <div class="d-sh al-sh"><h2>Ingresos</h2><span class="q">${String(inc.length).padStart(2,'0')} · <span class="cl-in">${fmtE(tI)}</span></span></div>
      <div class="d-list">${rows(inc,'var(--green)')}</div>
      <div class="d-sh al-sh"><h2>Gastos</h2><span class="q">${String(exp.length).padStart(2,'0')} · <span class="ow-neg">${fmtE(tE)}</span></span></div>
      <div class="d-list">${rows(exp,'var(--text2)')}</div>
      ${isM?`<div class="d-card rp-lq">
        <div class="d-ch"><span class="q ac">Liquidación comisión</span><span class="chip no-dot">${_fmtPct(comm)}%</span></div>
        <div class="al-l">
          <div class="al-li"><span>Beneficio neto</span><b class="${tP>0?'c-ok':tP<0?'ow-neg':''}">${fmtE(tP)}</b></div>
          <div class="al-li"><span>Comisión DEIROS (${_fmtPct(comm)}% de ${fmtE(commBase)}${_st.net53?' = facturado − gastos 5.3':' facturado'})</span><b>${fmtE(commAmt)}</b></div>
        </div>
        <div class="d-kv rp-own"><span>Queda para el propietario</span><b class="${toOwnerM>0?'c-ok':toOwnerM<0?'ow-neg':''}">${fmtE(toOwnerM)}</b></div>
      </div>`:''}
      ${!isM&&v.purchase_price?(()=>{
        const pp=Number(v.purchase_price);
        // All-time P&L for ROI — incluye extras b.finance
        const allFins=_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry);
        const allI=allFins.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
        const allE=allFins.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
        const allP=allI-allE;
        const roi=allP/pp*100;
        const roiClr=roi>0?'var(--color-ok)':roi<0?'var(--red)':'var(--text2)';
        const remaining=pp-allP;
        const mthsActive=new Set(allFins.map(e=>e.date.slice(0,7))).size||1;
        const monthlyAvg=allP/mthsActive;
        const mthsToBreak=monthlyAvg>0?Math.ceil(remaining/monthlyAvg):null;
        return `<div class="d-card rp-roi">
          <div class="d-ch"><span class="q ac">Retorno de la inversión</span><span class="q">ROI</span></div>
          <div class="spec rp-sp">
            <div>Precio compra<b>${fmtE(pp)}</b></div>
            <div>Beneficio acumulado<b class="${allP>0?'c-ok':allP<0?'ow-neg':''}">${fmtE(allP)}</b></div>
          </div>
          <div class="d-kpi rp-k"><div><b style="color:${roiClr}">${roi.toFixed(1)}%</b><span>ROI real</span></div><div><b class="${remaining<0?'c-ok':''}">${fmtE(Math.abs(remaining))}</b><span>${remaining>0?'Por recuperar':'Beneficio extra'}</span></div><div><b>${mthsToBreak?mthsToBreak+'m':'—'}</b><span>Break-even</span></div></div>
          <div><div class="d-bar rp-bar2"><i style="width:${Math.min(100,Math.max(0,roi))}%;background:${roiClr}"></i></div>
          <div class="rp-bl"><span>0%</span><span>Break-even (100%)</span></div></div>
        </div>`;
      })():''}
    </div>`;
  document.body.appendChild(ov);
}

// ═══════════════════════════════════════════════════════════ PDF DOWNLOAD

// ── Shared PDF helpers ──────────────────────────────────────────────────────
function _pdfSetup(){
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
  return doc;
}
// Draw logo + header bar on page
function _pdfHeader(doc,W,margin,cW,titleLine1,titleLine2,subtitleLine,dateStr){
  // Bloque de título «Ficha suiza» bajo la cabecera común: raya dorada, título en Syne y línea de datos entre filetes (sin fondo)
  let y=PDFS.TOP+2;
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(margin,y-5,margin+10,y-5);doc.setLineWidth(0.2);
  doc.setFontSize(15);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);
  doc.text(_pdfFit(doc,titleLine1,cW),margin,y+1);
  if(titleLine2){
    doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
    y+=6;doc.text(titleLine2,margin,y+1);
  }
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(margin,y+4,margin+cW,y+4);doc.setLineWidth(0.2);
  doc.setFontSize(7);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);
  doc.text(subtitleLine,margin,y+9);
  doc.text(dateStr,margin+cW,y+9,{align:'right'});
  doc.setDrawColor(...PDFS.LN);doc.line(margin,y+11.5,margin+cW,y+11.5);
  doc.setFont('helvetica','normal');
  return y+17; // return new y
}
// Fila de KPI: filete de color arriba, rótulo en mono gris y cifra en mono (sin recuadros)
function _pdfKpiRow(doc,W,margin,cW,y,items){
  const bW=(cW-8)/items.length;
  items.forEach(([label,val,r,g,b],i)=>{
    const bx=margin+i*(bW+4);
    doc.setDrawColor(r,g,b);doc.setLineWidth(0.8);doc.line(bx,y,bx+bW,y);doc.setLineWidth(0.2);
    doc.setFontSize(6);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);
    doc.text(label,bx,y+4.5);
    doc.setFontSize(11);doc.setFont('jbm','bold');doc.setTextColor(r,g,b);
    doc.text(val,bx,y+11);
  });
  doc.setFont('helvetica','normal');
  return y+18;
}
// Rótulo de sección: título en mono del color de la sección y filete fino con arranque de color
function _pdfSection(doc,margin,cW,y,title,r,g,b){
  doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(r,g,b);
  doc.text(title,margin,y+4);
  doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(margin,y+6,margin+cW,y+6);
  doc.setDrawColor(r,g,b);doc.setLineWidth(0.8);doc.line(margin,y+6,margin+10,y+6);doc.setLineWidth(0.2);
  doc.setFont('helvetica','normal');
  return y+10;
}
// Draw table rows (minimal, light separators)
function _pdfTableRows(doc,margin,cW,y,rows,amtColor,maxY,addPageFn){
  if(!rows.length){
    doc.setFontSize(8);doc.setFont(undefined,'italic');doc.setTextColor(...PDFS.T2);
    doc.text('Sin registros',margin+3,y+5);return y+10;
  }
  y=_pdfTh(doc,y,[['FECHA',margin+3],['CONCEPTO',margin+24],['IMPORTE',margin+cW-3,'right']])+1;
  rows.forEach(e=>{
    if(y>maxY){y=addPageFn();}
    doc.setFontSize(8);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
    doc.text(fmtDMY(e.date),margin+3,y+4);
    const desc=(e.category+_depNoSuma(e)+(e.description?' · '+e.description:''));
    const descW=cW-24-28;
    const descLines=doc.splitTextToSize(desc,descW).slice(0,2);
    doc.text(descLines,margin+24,y+4);
    doc.setFont(undefined,'bold');doc.setTextColor(...amtColor);
    doc.text(e.amount!==undefined?new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(e.amount||0):(e.val||''),margin+cW-3,y+4,{align:'right'});
    const rowH=Math.max(7,3+descLines.length*4);
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(margin,y+rowH-1.5,margin+cW,y+rowH-1.5);
    doc.setFont(undefined,'normal');
    y+=rowH;
  });
  return y+2;
}
// Fila de total: doble filete contable y cifra en mono del color indicado
function _pdfTotal(doc,margin,cW,y,label,val,r,g,b){
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(margin,y,margin+cW,y);doc.setLineWidth(0.2);doc.line(margin,y+0.9,margin+cW,y+0.9);
  doc.setFontSize(8.5);doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.T);
  doc.text(label,margin+3,y+6);
  doc.setFont('jbm','bold');doc.setTextColor(r,g,b);doc.text(val,margin+cW-3,y+6,{align:'right'});
  doc.setFont('helvetica','normal');
  return y+10;
}
// ── Estilo común de los PDF (cabecera, pie, tabla y firmas) ──
// Paleta común de TODOS los PDF (#104), sacada de deiros.net y de la app, para papel blanco («Ficha suiza»):
// K/T casi negros (#0D0D0D #141414) · T2 gris de texto pequeño (#5A5A5A: el #AAAAAA y el #888888 no se leen en 6-8 pt sobre blanco)
// GR #AAAAAA carriles y LN #DDDDDD filetes · P/P2 morados (#6A0DAD #8B1FD4)
// G #FFD700 solo sobre fondo oscuro · GD #D4A800 rayas, filetes y logo · GT #8A6D00 dorado para texto y estado «medio» (legible en blanco)
// OK/KO verde y rojo de las cifras (los del modo claro de la app: #047857 #B91C1C)
// MG: margen con el que se DIBUJA cada PDF (16 mm a cada lado, como siempre). ML y MR: márgenes con los que sale IMPRESO (pdfmargen, Rafael 12/12/2026):
// 25 mm a la izquierda para los agujeros de las carpetas de anillas y 13 mm a la derecha. Los aplica _pdfRegisterFonts al empezar cada página («addPage»)
const PDFS={K:[13,13,13],K2:[28,28,28],P:[106,13,173],P2:[139,31,212],G:[255,215,0],GD:[212,168,0],GT:[138,109,0],GR:[170,170,170],T:[20,20,20],T2:[90,90,90],LN:[221,221,221],OK:[4,120,87],KO:[185,28,28],MG:16,ML:25,MR:13,TOP:40,BOT:281};
// Fuentes de marca para los PDF (recortadas a latín-1 + €; licencia SIL OFL 1.1): Syne Bold, JetBrains Mono Regular y Bold
const PDF_FONT_SYNE_B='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';
const PDF_FONT_JBM_R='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';
const PDF_FONT_JBM_B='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';
// Logo DEIROS dorado #D4A800 (el dorado de deiros.net que se lee en papel) sobre blanco: mismo recorte y tamaño que el morado (480x110, 16 tonos, opaco)
const PDF_LOGO_GOLD='data:image/png;base64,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';
// Texto de los PDF: Helvetica (WinAnsi) y las fuentes de marca (latín-1, €, comillas, rayas, •, …, ←↑→↓, −, ∞) no tienen todos los
// caracteres. Si una cadena lleva uno que falta, jsPDF la escribe ENTERA en 2 bytes con Helvetica («26/10!'01/11»; el visor del móvil
// la separa letra a letra y la monta sobre la columna de al lado) o se come la letra con las de marca («Ștefania» → «tefania»). Cada carácter que falta se cambia
// por su equivalente: «→» por « a », letras de otros idiomas sin su signo (ș→s, ł→l), rayas, comillas y espacios raros por los normales;
// símbolos y emojis se quitan. id=true: fuente de marca (Identity-H). Solo cambia lo que no se podía escribir: el resto queda igual.
const _PDF_OK_WA=/[\t\n\r\x20-\x7E\xA0-\xFF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201A\u201C-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/;
const _PDF_OK_ID=/[\t\n\r\x20-\x7E\xA0-\xFF\u2013\u2014\u2018-\u201A\u201C-\u201E\u2022\u2026\u20AC\u2190-\u2193\u2212\u221E]/;
const _PDF_EQ={'\u2190':'<-','\u2191':'^','\u2193':'v','\u2212':'-','\u221E':'inf.','\u2010':'-','\u2011':'-','\u2012':'-','\u2015':'-','\u2032':"'",'\u2033':'"','\u2264':'<=','\u2265':'>=','\u2260':'!=','\u2248':'~','\u0141':'L','\u0142':'l','\u0110':'D','\u0111':'d','\u0131':'i','\u0152':'OE','\u0153':'oe','\u0192':'f','\u2122':'TM','\u2030':'0/00','\u2020':'+','\u2021':'+','\u2039':'<','\u203A':'>','\u02C6':'^','\u02DC':'~'};
function _pdfTxt(s,id){
  s=String(s);if(!/[^\t\n\r\x20-\x7E\xA0-\xFF]/.test(s))return s; // solo latín-1: lo tienen todas las fuentes
  const ok=id?_PDF_OK_ID:_PDF_OK_WA;if(!id)s=s.replace(/\s*\u2192\s*/g,' a ');
  let r='',q=false; // q: se ha quitado algo (se juntan los dos espacios que deja)
  for(const c of s){
    if(ok.test(c)){r+=c;continue;}
    let e=_PDF_EQ[c];
    if(e===undefined){
      if(/[\u2000-\u200A\u202F\u205F\u3000]/.test(c))e=' ';
      else{const d=c.normalize('NFD').replace(/[\u0300-\u036F]/g,'');e=d&&[...d].every(x=>ok.test(x))?d:(/[\p{L}\p{N}]/u.test(c)?'?':'');}
    }
    if(!e)q=true;r+=e;
  }
  return q?r.replace(/ {2,}/g,' '):r;
}
// Registra Syne y JetBrains Mono en jsPDF una sola vez: todos los documentos creados después las tienen ('syne','jbm')
function _pdfRegisterFonts(){try{
  const A=window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API;if(!A||A._deirosFonts)return;A._deirosFonts=true;
  A.events.push(['addFonts',function(){try{
    this.addFileToVFS('Syne-Bold.ttf',PDF_FONT_SYNE_B);this.addFont('Syne-Bold.ttf','syne','bold');
    this.addFileToVFS('JetBrainsMono-Regular.ttf',PDF_FONT_JBM_R);this.addFont('JetBrainsMono-Regular.ttf','jbm','normal');
    this.addFileToVFS('JetBrainsMono-Bold.ttf',PDF_FONT_JBM_B);this.addFont('JetBrainsMono-Bold.ttf','jbm','bold');
  }catch(e){}
  // Si alguna fuente no se pudo registrar, ese nombre se pinta en Helvetica (jsPDF caería a Times)
  try{const fl=this.getFontList(),has=(f,s)=>!!(fl[f]&&fl[f].indexOf(s)>=0);
    if(!has('syne','bold')||!has('jbm','normal')||!has('jbm','bold')){const sf=this.setFont;
      this.setFont=function(n,s,w){return sf.call(this,(n==='syne'||n==='jbm')&&!has(n,s||'normal')?'helvetica':n,s,w);};}
  }catch(e){}
  // Caracteres que la fuente actual no tiene: se cambian antes de escribir, cortar líneas y medir (ver _pdfTxt), en todos los PDF
  try{const doc=this,tx=doc.text,sp=doc.splitTextToSize,tw=doc.getTextWidth,uw=doc.getStringUnitWidth;
    const S=t=>typeof t==='string'?_pdfTxt(t,(doc.getFont()||{}).encoding==='Identity-H'):Array.isArray(t)?t.map(S):t;
    doc.text=function(t,...a){return tx.call(this,S(t),...a);};
    doc.splitTextToSize=function(t,...a){return sp.call(this,S(t),...a);};
    doc.getTextWidth=function(t,...a){return tw.call(this,S(t),...a);};
    doc.getStringUnitWidth=function(t,...a){return uw.call(this,S(t),...a);};
  }catch(e){}}]);
  // Margen para encuadernar (pdfmargen, Rafael 12/12/2026): cada PDF se dibuja como siempre entre PDFS.MG y W−PDFS.MG; al empezar cada página
  // (también la 1.ª) todo lo que se pinte en ella (cabecera, cuerpo, pie, firmas, fotos y gráficos) se reduce por igual, sin deformar, y se corre
  // para que quede entre PDFS.ML (25 mm) y W−PDFS.MR (13 mm), centrado en vertical. No cambia ningún corte de línea ni el número de páginas.
  A.events.push(['addPage',function(){try{
    const k=this.internal.scaleFactor,W=this.internal.pageSize.getWidth(),H=this.internal.pageSize.getHeight();
    const s=(W-PDFS.ML-PDFS.MR)/(W-2*PDFS.MG),f=n=>n.toFixed(5);
    this.internal.write(f(s)+' 0 0 '+f(s)+' '+f((PDFS.ML-s*PDFS.MG)*k)+' '+f((1-s)*H/2*k)+' cm');
  }catch(e){}}]);
}catch(e){}}
// Carga jsPDF o xlsx solo cuando hace falta (con SRI). Promesa cacheada; si falla se borra para poder reintentar.
var _libP={};
function ensureLib(name){
  if(_libP[name])return _libP[name];
  const L={
    jspdf:{src:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',sri:'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk',ok:()=>!!(window.jspdf&&window.jspdf.jsPDF)},
    xlsx:{src:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',sri:'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw',ok:()=>!!window.XLSX}
  }[name];
  if(!L)return Promise.reject(new Error('lib desconocida'));
  const p=new Promise((res,rej)=>{
    if(L.ok()){if(name==='jspdf')_pdfRegisterFonts();res();return;}
    const s=document.createElement('script');
    s.src=L.src;s.integrity=L.sri;s.crossOrigin='anonymous';
    s.onload=()=>{
      if(!L.ok()){s.remove();rej(new Error('global ausente'));return;}
      if(name==='jspdf')_pdfRegisterFonts();
      res();
    };
    s.onerror=()=>{s.remove();rej(new Error('carga fallida'));};
    document.head.appendChild(s);
  });
  _libP[name]=p;
  p.catch(()=>{if(_libP[name]===p)delete _libP[name];});
  return p;
}
// Precarga en segundo plano (#134): unos 4 s después de arrancar y cuando el navegador está libre. Si falla, en silencio: se reintenta al pulsar.
setTimeout(function(){const go=function(){ensureLib('jspdf').catch(function(){});ensureLib('xlsx').catch(function(){});};if(window.requestIdleCallback)requestIdleCallback(go,{timeout:2000});else go();},4000);
// Al pulsar PDF o Excel (#134): «Cargando…» si la librería aún no está y como mucho 15 s de espera para ESTE toque
// (la carga sigue en curso y el reintento la aprovecha). Si falla o tarda, avisa y rechaza: quien llama solo hace return.
function _libNeed(name){
  const w=name==='xlsx'?'Excel':'PDF',ok=name==='xlsx'?!!window.XLSX:!!(window.jspdf&&window.jspdf.jsPDF),TO={};
  let el=null,tm=0;
  if(!ok){const o=document.getElementById('libLd');if(o)o.remove();
    el=document.createElement('div');el.id='libLd';el.className='d-toast d-fl';el.setAttribute('role','status');el.innerHTML=ico('hourglass','20');
    const t=document.createElement('span');t.className='grow';t.textContent='Cargando…';el.appendChild(t);document.body.appendChild(el);}
  return Promise.race([ensureLib(name),new Promise(r=>{tm=setTimeout(()=>r(TO),15000);})]).then(x=>{
    clearTimeout(tm);if(el)el.remove();
    if(x===TO){uiAlert('La librería de '+w+' está tardando demasiado. Comprueba la conexión e inténtalo de nuevo.');throw new Error('tiempo límite');}
  },e=>{clearTimeout(tm);if(el)el.remove();uiAlert('No se ha podido cargar la librería de '+w+'. Comprueba la conexión e inténtalo de nuevo.');throw e;});
}
// PDF listo sin el gesto del usuario (la librería acaba de llegar): no se abre ni se comparte todavía; se pide otro toque, como _actaReady (#134).
// El nombre de «Enviar» se guarda aquí porque _pdfSend lo borra al terminar. late=1: ya hay gesto o ya se pidió el toque.
function _pdfLate(doc,filename,go,late){
  const ua=navigator.userActivation;if(late||!ua||ua.isActive!==false)return false;
  const n=_pdfSendName;_pdfSendName=null;
  const L=n?['Enviar','send']:go===_savePDF&&/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)?['Abrir','doc']:['Descargar','download'];
  _actaToast('PDF listo: '+filename,[[L[0],L[1],'btn-pri',(b,el)=>{el.remove();_pdfSendName=n;try{go(doc,filename,1);}finally{_pdfSendName=null;}}]],30000);
  return true;
}
// Cabecera y pie «Ficha suiza» en todas las páginas: fondo blanco, logo dorado, filete negro y datos en mono (sin bloques de color)
function _pdfBrand(doc,title,sub){
  const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),m=PDFS.MG,co=getCompanyData();
  const n=doc.internal.getNumberOfPages(),hoy=new Date().toLocaleDateString('es-ES');
  const info=[co.nombre,co.nif?'NIF '+co.nif:'',co.direccion].filter(Boolean).join('  /  ');
  const pie=[co.telefono,co.email].filter(Boolean).join('  /  ');
  const subs=(Array.isArray(sub)?sub:[sub]).filter(Boolean).map(String);
  for(let p=1;p<=n;p++){
    doc.setPage(p);
    doc.setFillColor(255,255,255);doc.rect(0,0,W,34,'F'); // zona de cabecera en blanco (no gasta tinta)
    let logo=false;
    try{doc.addImage(PDF_LOGO_GOLD,'PNG',m,10,32,7.33);logo=true;}catch(e){}
    if(!logo){doc.setFont('helvetica','bold');doc.setFontSize(18);doc.setTextColor(...PDFS.GD);doc.text('DEIROS',m,16.5);}
    doc.setFont('jbm','normal');doc.setFontSize(6.5);doc.setTextColor(...PDFS.T2);
    doc.text(_pdfFit(doc,String(title||'').toUpperCase(),110),W-m,11,{align:'right'});
    doc.setFont('jbm','bold');doc.setFontSize(9.5);doc.setTextColor(...PDFS.T);
    if(subs[0])doc.text(_pdfFit(doc,subs[0],110),W-m,16.5,{align:'right'});
    doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(m,23,W-m,23);
    doc.setFont('jbm','normal');doc.setFontSize(6.3);doc.setTextColor(...PDFS.T2);
    doc.text(_pdfFit(doc,info||'DEIROS',W-2*m-42),m,27.5);
    if(subs[1])doc.text(_pdfFit(doc,subs[1],40),W-m,27.5,{align:'right'});
    doc.setFillColor(255,255,255);doc.rect(0,H-14,W,14,'F');
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(m,H-12,W-m,H-12);
    doc.setFont('jbm','normal');doc.setFontSize(6.3);doc.setTextColor(...PDFS.T2);
    doc.text(_pdfFit(doc,pie||co.nombre||'DEIROS',85),m,H-7.5);
    doc.text('Generado el '+hoy,W/2,H-7.5,{align:'center'});
    doc.text('Página '+p+' de '+n,W-m,H-7.5,{align:'right'});
  }
  doc.setPage(n);
}
// Recorta un texto a un ancho (mm) con «…» para que nunca se salga del margen
function _pdfFit(doc,t,w){
  const s=String(t==null?'':t);if(doc.getTextWidth(s)<=w)return s;
  let r=s;while(r.length>1&&doc.getTextWidth(r+'…')>w)r=r.slice(0,-1);
  return r.replace(/\s+$/,'')+'…';
}
// Cabecera de tabla sin relleno: rótulos en mono gris y filete negro debajo. cols: [[texto,x,align]]
function _pdfTh(doc,y,cols,h){
  const m=PDFS.MG,W=doc.internal.pageSize.getWidth();h=h||7;
  doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);
  cols.forEach(([t,x,a])=>doc.text(t,x,y+h/2+1.2,{align:a||'left'}));
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(m,y+h-0.5,W-m,y+h-0.5);doc.setLineWidth(0.2);
  doc.setFont('helvetica','normal'); // las filas que siguen usan setFont(undefined,…): que sigan en helvetica
  return y+h;
}
// Dos firmas: rótulo en mono, «×» morado y línea base (sin recuadros). L y R: [título, nombre, documento]. x0: margen izquierdo opcional
// firma: PR 10, firma en pantalla del cliente (opcional). Si viene, se estampa sobre la línea de la derecha con su fecha y hora; si no, todo igual que antes.
function _pdfSign(doc,y,L,R,x0,firma){
  const W=doc.internal.pageSize.getWidth(),m=x0||PDFS.MG,fw=(W-PDFS.MG-m-12)/2;
  [[m,L],[m+fw+12,R]].forEach(([x,p])=>{
    doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);doc.text(String(p[0]||'').toUpperCase(),x,y+4);
    const _fi=firma&&p===R?firma:null;
    if(!_fi){doc.setFont('jbm','normal');doc.setFontSize(9);doc.setTextColor(...PDFS.P);doc.text('×',x,y+19.5);}
    else{_fiPdfDraw(doc,_fi,x+1,y+5.2,fw-2,15.3);_fiPdfFecha(doc,_fi,x+fw,y+4);}
    doc.setDrawColor(...PDFS.T);doc.setLineWidth(0.3);doc.line(x,y+21,x+fw,y+21);
    doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(...PDFS.T);if(p[1])doc.text(doc.splitTextToSize(String(p[1]),fw)[0],x,y+25.5);
    doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(...PDFS.T2);if(p[2])doc.text(String(p[2]),x,y+29.5);
  });
  return y+36;
}
// Rótulo de sección «Ficha suiza»: filete fino a todo el ancho y «01  PARTES» en mono en la columna izquierda
function _pdfLbl(doc,y,n,t){
  const m=PDFS.MG,W=doc.internal.pageSize.getWidth();
  doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(m,y-4.5,W-m,y-4.5);
  doc.setFont('jbm','bold');doc.setFontSize(7);doc.setTextColor(...PDFS.P);doc.text(String(n).padStart(2,'0'),m,y);
  doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);doc.text(String(t).toUpperCase(),m+6,y);
}
// Título grande del documento (raya dorada + Syne + punto morado) y sello de estado a trazo a la derecha. Devuelve la nueva y
function _pdfTitle(doc,y,txt,stamp){
  const m=PDFS.MG,W=doc.internal.pageSize.getWidth();
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(m,y,m+10,y);doc.setLineWidth(0.2);
  doc.setFont('syne','bold');doc.setFontSize(26);doc.setTextColor(...PDFS.K);doc.text(txt,m,y+12);
  doc.setTextColor(...PDFS.P);doc.text('.',m+doc.getTextWidth(txt)+0.3,y+12);
  if(stamp){
    doc.setFont('jbm','bold');doc.setFontSize(7.5);const sw=doc.getTextWidth(stamp)+8;
    doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.4);doc.rect(W-m-sw,y+4,sw,8,'S');doc.setLineWidth(0.2);
    doc.setTextColor(...PDFS.P);doc.text(stamp,W-m-sw/2,y+9.3,{align:'center'});
  }
  return y+18;
}
// Dato con etiqueta pequeña en mono encima (w: ancho máximo; font: 'helvetica' o 'jbm')
function _pdfField(doc,x,y,lbl,val,w,font){
  doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...PDFS.T2);doc.text(String(lbl).toUpperCase(),x,y);
  doc.setFont(font||'helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(...PDFS.T);
  doc.text(w?_pdfFit(doc,String(val),w):String(val),x,y+4.8);
}
function _pdfDownload(doc,filename,late){
  if(_pdfLate(doc,filename,_pdfDownload,late))return;if(_pdfShareTry(doc,d=>_pdfDownload(d,filename,1),filename))return; // «Enviar»: menú de compartir con el PDF adjunto (#96)
  try{const blob=doc.output('blob');const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},2000);}
  catch(e){const a=document.createElement('a');a.href=doc.output('datauristring');a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),2000);}
}

async function dlReport(vId,month){
  const v=V.find(x=>x.id===vId);if(!v)return;
  try{await _libNeed('jspdf');}catch(e){return;}
  // Incluye extras b.finance; excluye _bfEntry (ampliaciones ya proRata'd en v.finances)
  const fins=_plFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===month).sort((a,b)=>a.date.localeCompare(b.date)));
  const tI=fins.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tE=fins.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tP=tI-tE;
  const [yr,mo]=month.split('-');
  const mLabel=MON_ES[parseInt(mo)-1]+' '+yr;
  const isM=v.vtype==='managed';
  const comm=isM?((v.commission==null||v.commission===''?30:Number(v.commission))):null;
  const _st=isM?_ownerSettle(v,fins,month):null; // cláusula Quinta: desde COMM_RULE_FROM, max(0, facturado − gastos 5.3) × %; antes, facturado × %
  const commAmt=isM?_st.commAmt:null,commBase=isM?_st.base:null;
  const toOwnerM=isM?_st.toOwner:null; // mínimo 0 si tiene propietario
  const fmtE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n||0);
  const incRows=fins.filter(e=>e.type==='income');
  const expRows=fins.filter(e=>e.type==='expense');
  const filename=_pdfName('Informe-coche',[_pdfMat(v.plate),month]);
  const doc=_pdfSetup();
  const W=210,margin=16,cW=W-margin*2;
  const kmStr=v.km?Number(v.km).toLocaleString('es-ES')+' km':'Sin datos';
  let y=_pdfHeader(doc,W,margin,cW,
    v.name,
    v.plate+(v.model?' · '+v.model:'')+(isM?' · EN GESTIÓN':' · FLOTA PROPIA')+' · Km actuales: '+kmStr,
    'INFORME MENSUAL · '+mLabel.toUpperCase(),
    new Date().toLocaleDateString('es-ES')
  );
  // KPI row
  y=_pdfKpiRow(doc,W,margin,cW,y,[
    ['INGRESOS',fmtE(tI),...PDFS.OK],
    ['GASTOS',fmtE(tE),...PDFS.KO],
    ['BENEFICIO',fmtE(tP),tP>=0?4:185,tP>=0?120:28,tP>=0?87:28],
  ]);
  y+=4;
  const addPage=()=>{doc.addPage();return _pdfHeader(doc,W,margin,cW,v.name,null,'INFORME MENSUAL · '+mLabel.toUpperCase()+' (cont.)',new Date().toLocaleDateString('es-ES'));};
  // Ingresos
  y=_pdfSection(doc,margin,cW,y,'INGRESOS  ('+incRows.length+')',...PDFS.OK);
  y=_pdfTableRows(doc,margin,cW,y,incRows,PDFS.OK,265,addPage);
  y=_pdfTotal(doc,margin,cW,y,'Total ingresos',fmtE(tI),...PDFS.OK);
  if(y>252){doc.addPage();y=PDFS.TOP;}else y+=4;
  // Gastos
  y=_pdfSection(doc,margin,cW,y,'GASTOS  ('+expRows.length+')',...PDFS.KO);
  y=_pdfTableRows(doc,margin,cW,y,expRows,PDFS.KO,265,addPage);
  y=_pdfTotal(doc,margin,cW,y,'Total gastos',fmtE(tE),...PDFS.KO);
  // Comisión (managed only)
  if(isM){
    if(y>240){doc.addPage();y=PDFS.TOP;}else y+=6;
    y=_pdfSection(doc,margin,cW,y,'LIQUIDACIÓN COMISIÓN ('+_fmtPct(comm)+'%)',...PDFS.P);
    [['Beneficio neto',fmtE(tP),tP>=0?PDFS.OK:PDFS.KO],
     ['Comisión DEIROS ('+_fmtPct(comm)+'% de '+fmtE(commBase)+(_st.net53?' = facturado - gastos 5.3)':' facturado)'),fmtE(commAmt),PDFS.P],
     ['Queda para el propietario',fmtE(toOwnerM),toOwnerM>=0?PDFS.OK:PDFS.KO]
    ].forEach(([l,val,col])=>{
      doc.setFontSize(8.5);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);doc.text(l,margin+3,y+5);
      doc.setFont(undefined,'bold');doc.setTextColor(...col);doc.text(val,margin+cW-3,y+5,{align:'right'});
      doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(margin,y+7,margin+cW,y+7);y+=9;
    });
  }
  // ROI (only for own vehicles with purchase price)
  if(!isM&&v.purchase_price){
    const pp=Number(v.purchase_price);
    const allFins=_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry);
    const allI=allFins.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
    const allE=allFins.filter(e=>e.type==='expense').reduce((s,e)=>s+(Number(e.amount)||0),0);
    const allP=allI-allE;
    const roi=allP/pp*100;
    const remaining=pp-allP;
    const mthsActive=new Set(allFins.map(e=>e.date.slice(0,7))).size||1;
    const monthlyAvg=allP/mthsActive;
    const mthsToBreak=monthlyAvg>0?Math.ceil(remaining/monthlyAvg):null;
    const roiClr=roi>=100?PDFS.OK:roi>=50?PDFS.GT:PDFS.KO;
    if(y>235){doc.addPage();y=PDFS.TOP;}else y+=6;
    y=_pdfSection(doc,margin,cW,y,'RETORNO DE LA INVERSIÓN (ROI)',...PDFS.GT);
    const roiItems=[
      ['Precio de compra',fmtE(pp),PDFS.T2],
      ['Beneficio acumulado (histórico)',fmtE(allP),allP>=0?PDFS.OK:PDFS.KO],
      ['ROI real acumulado',roi.toFixed(1)+'%',roiClr],
      ['Pendiente de recuperar',fmtE(Math.max(0,remaining)),remaining>0?PDFS.GT:PDFS.OK],
      ['Promedio mensual',fmtE(monthlyAvg),PDFS.P],
      ['Meses estimados para break-even',allP>=pp?'Ya recuperado':(mthsToBreak?mthsToBreak+' meses':'No estimable'),allP>=pp?PDFS.OK:(mthsToBreak?PDFS.GT:PDFS.T2)],
    ];
    roiItems.forEach(([l,val,col])=>{
      doc.setFontSize(8.5);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);doc.text(l,margin+3,y+5);
      doc.setFont(undefined,'bold');doc.setTextColor(...col);doc.text(val,margin+cW-3,y+5,{align:'right'});
      doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(margin,y+7,margin+cW,y+7);y+=9;
    });
    // Progress bar
    const barW=cW;const pct=Math.min(100,Math.max(0,roi));
    doc.setDrawColor(...PDFS.GR);doc.setLineWidth(0.2);doc.line(margin,y+4.75,margin+barW,y+4.75);
    if(pct>0){doc.setFillColor(...roiClr);doc.rect(margin,y+4.1,barW*pct/100,1.3,'F');}
    doc.setFontSize(6);doc.setFont(undefined,'normal');doc.setTextColor(...PDFS.T2);
    doc.text('0%',margin,y+9.5);doc.text('Break-even 100%',margin+cW,y+9.5,{align:'right'});
    y+=14;
  }
  _pdfBrand(doc,'INFORME DE VEHÍCULO',[v.name+' · '+v.plate,mLabel]);
  _pdfDownload(doc,filename);
  if(isM&&v.ownerId){try{_cmGenerated([v.id],month);}catch(e){}} // PR 12: informe mensual de un coche en gestión: pendiente → generada
}

// ═══════════════════════════════════════════════════════════ EXCEL EXPORT
async function exportExcel(vId){
  const v=V.find(x=>x.id===vId);
  if(!v){uiAlert('Vehículo no encontrado');return;}
  if(!await _archExportOk())return;
  try{await _libNeed('xlsx');}catch(e){return;}
  const wb=XLSX.utils.book_new();
  const _xlsFins=_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry).sort((a,b)=>a.date.localeCompare(b.date));
  const finRows=[['Fecha','Tipo','Categoría','Importe €','Descripción']];
  _xlsFins.forEach(e=>{finRows.push([fmtDMY(e.date),e.type==='income'?'Ingreso':'Gasto',e.category||'',Number(e.amount)||0,e.description||'']);});
  const ws1=XLSX.utils.aoa_to_sheet(finRows);ws1['!cols']=[{wch:12},{wch:10},{wch:18},{wch:12},{wch:40}];
  XLSX.utils.book_append_sheet(wb,ws1,'Finanzas');
  const bkRows=[['Inicio','Hora ini','Fin','Hora fin','Días','Plataforma','Importe €','Cliente','Teléfono','DNI','Notas','Estado']];
  [...(v.bookings||[])].sort((a,b)=>a.startDate.localeCompare(b.startDate)).forEach(b=>{bkRows.push([fmtDMY(b.startDate),b.startTime,fmtDMY(b.endDate),b.endTime,_rentDaysNum(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime)),PLATS[b.platform]?.label||b.platform,_bookingClientTotal(b),b.clientName||'',b.clientPhone||'',b.clientDni||'',b.notes||'',b.cancelled?'Cancelado':'']);});
  const ws2=XLSX.utils.aoa_to_sheet(bkRows);ws2['!cols']=[{wch:12},{wch:8},{wch:12},{wch:8},{wch:6},{wch:12},{wch:12},{wch:20},{wch:14},{wch:12},{wch:30},{wch:11}];
  XLSX.utils.book_append_sheet(wb,ws2,'Alquileres');
  const tI=_xlsFins.filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const tE=_xlsFins.filter(e=>e.type==='expense'&&!_isOwnerPaid(v,e)).reduce((s,e)=>s+(Number(e.amount)||0),0);
  const resRows=[['RESUMEN',v.name],['Matrícula',v.plate],['Modelo',v.model||''],['Combustible',v.fuel||''],['Km',v.km||''],[''],['Ingresos totales',tI],['Gastos totales',tE],['Beneficio neto',tI-tE],[''],['Alquileres totales',(v.bookings||[]).filter(b=>!b.cancelled&&!b.cancellation).length],['Días alquilados',tDays(v)]];
  const ws3=XLSX.utils.aoa_to_sheet(resRows);ws3['!cols']=[{wch:20},{wch:20}];
  XLSX.utils.book_append_sheet(wb,ws3,'Resumen');
  const modelPart=(v.model||v.name).replace(/\s+/g,'_');
  const platePart=v.plate.replace(/\s+/g,'');
  XLSX.writeFile(wb,'DEIROS_'+modelPart+'_'+platePart+'_'+todayStr()+'.xlsx');
}

// ── Actas en PDF (#105, PR 2): página 1, el acta completa para firmar en papel; página 2 y siguientes, las fotos con su hora.
// Solo lee (no escribe nada): el alquiler, el acta de la subcolección «actas» y cada foto, primero de este móvil
// (cola sin subir y caché «img») y, si no está, de la nube. Si una foto no se puede leer: su miniatura o «SIN FOTO».
// El texto de conformidad va aquí, en el código (no en los datos). Lo aprobó Rafael en #105.
const ACTA_TX={
  entrega:'El cliente declara haber recibido el vehículo en el estado descrito en esta acta{F}, con los kilómetros y el nivel de combustible indicados.',
  devolucion:'El cliente declara haber devuelto el vehículo en el estado descrito en esta acta{F}, con los kilómetros y el nivel de combustible indicados. Ambas partes lo han revisado juntas.'
};
let _actaBusy=false;
// Km incluidos: la misma regla que la hoja de devolución (openReturnModal). null = ilimitados
function _actaKmInc(v,b){
  const isF=(v.vehicle_type||'turismo').startsWith('l'),ex=b.extras||[];
  if(b.kmIlimitados||ex.some(e=>e.id==='exKmIlimitados'))return null;
  return calcKmIncExacto(b.startDate,safeTime(b.startTime),b.endDate,safeTime(b.endTime),isF)+(Number(b.kmContracted)||0)+(ex.some(e=>e.id==='exBolsa1000')?1000:0)+(ex.some(e=>e.id==='exBolsa500')?500:0)+(ex.some(e=>e.id==='exBolsa200')?200:0)+_kmPrepagoOf(b)+_kmPackOf(b);
}
// Foto para el PDF: lado largo 1024 px y JPEG 0,6; si pasa del cupo por foto, 800 px / 0,5 y luego 640 px / 0,45 (8 fotos < 1 MB)
function _actaJpg(src,L,q){return new Promise(ok=>{const i=new Image();i.onload=()=>{try{const c=_fxCanvas(i,i.naturalWidth,i.naturalHeight,L);ok({d:c.toDataURL('image/jpeg',q),w:c.width,h:c.height});}catch(e){ok(null);}};i.onerror=()=>ok(null);i.src=src;});}
async function _actaFoto(src,cap){
  let r=await _actaJpg(src,1024,0.6);
  if(r&&r.d.length*0.75>cap)r=(await _actaJpg(src,800,0.5))||r;
  if(r&&r.d.length*0.75>cap)r=(await _actaJpg(src,640,0.45))||r;
  return r;
}
async function _actaFotos(aid,F){
  const Q={};try{(await _fxAll('q')).forEach(i=>{if(i.uid===_uid&&i.t==='f'&&i.id===aid&&i.doc)Q[i.fid]=i.doc.img;});}catch(e){}
  const cap=Math.max(45000,Math.min(140000,880000/Math.max(1,F.length)));
  return Promise.all(F.map(async f=>{
    let s=_fxSrc(Q[f.id]),th=false;
    if(!s){try{s=_fxSrc(await _fxGet('img',f.id));}catch(e){}}
    if(!s&&navigator.onLine!==false){try{s=_fxSrc(await _fxImg(aid,f.id));}catch(e){}}
    if(!s&&_fxSrc(f.th)){s=f.th;th=true;}
    const r=s?await _actaFoto(s,cap):null;
    return {f:f,img:r,th:th&&!!r};
  }));
}
async function _actaPDF(bid,fase){
  const vb=_fxVB(bid);if(!vb)return null;
  const v=vb.v,b=vb.b,dev=fase==='devolucion',co=getCompanyData(),aid=_fxAid(bid,fase);
  let a=null,e=null,sinRed=false;
  try{a=await _fxLoad(bid,fase);}catch(x){sinRed=true;}
  if(dev){try{e=await _fxLoad(bid,'entrega');}catch(x){}}
  const borr=!!(a&&a.borradas),ord=(p,q)=>(p.tipo==='dano')-(q.tipo==='dano')||(p.n||0)-(q.n||0);
  const FA=(a&&Array.isArray(a.fotos)?a.fotos:[]).slice().sort(ord),F=borr?[]:FA,nF=F.length;
  const P=nF?await _actaFotos(aid,F):[];
  const at=(a&&a.at)||(dev?b.returnedAt:b.deliveredAt)||'',atD=new Date(at||''),okD=!!at&&!isNaN(atD);
  const dia=okD?ymd(atD):((dev?b.endDate:b.startDate)||todayStr()),hora=okD?_fxHM(at):((dev?b.endTime:b.startTime)||'');
  const lugar=String((a&&a.lugar)||(dev?(b.returnPlace||b.deliveryPlace):b.deliveryPlace)||'').trim();
  const fuE=b.deliveredFuelLevel||(dev?(e&&e.combustible):(a&&a.combustible))||'';
  const km=dev?(Number(b.kmEnd)||Number(a&&a.km)||0):(Number(b.kmStart)||Number(a&&a.km)||0);
  const doc=_pdfSetup(),W=210,mg=PDFS.MG,R=W-mg,L=mg+34,INK=PDFS.T,MID=PDFS.T2;
  const D=s=>fmtDMY(String(s||'').slice(0,10)),fu=s=>s==='Lleno (100%)'?'Lleno':(s||'-'),nm=n=>String(Math.round(Number(n)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.'),kmS=n=>n?nm(n)+' km':'-';
  const num='ACT-'+(dev?'D':'E')+'-'+String(bid).replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase();
  const DN=FA.filter(f=>f.tipo==='dano'),nN=dev?DN.filter(f=>f.nuevo!==false).length:0;
  const top=()=>{doc.addPage();return PDFS.TOP+4;};
  // Título, sello y línea del momento
  let y=_pdfTitle(doc,PDFS.TOP,dev?'Acta de devolución':'Acta de entrega',dev?(nF||DN.length?(nN?'DAÑOS NUEVOS: '+nN:'SIN DAÑOS NUEVOS'):'ESTADO DE LLEGADA'):'ESTADO DE SALIDA');
  const fl=borr?'FOTOS BORRADAS EL '+D(a.borradas):sinRed?'FOTOS NO DISPONIBLES (SIN CONEXIÓN)':nF?nF+(nF===1?' FOTO':' FOTOS'):'SIN FOTOS';
  doc.setFont('jbm','normal');doc.setFontSize(6.8);doc.setTextColor(...MID);
  doc.text(_pdfFit(doc,[(dev?'DEVUELTO EL ':'ENTREGADO EL ')+D(dia)+(hora?' A LAS '+hora:''),lugar.toUpperCase(),fl].filter(Boolean).join('  ·  '),R-mg),mg,y);
  y+=11;
  // 01 Partes (con el conductor adicional si lo hay)
  _pdfLbl(doc,y,1,'Partes');
  const cW=(R-L)/2-6,L2=L+(R-L)/2+4,sm=(t,x,yy)=>{doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);doc.text(_pdfFit(doc,t,cW),x,yy);};
  _pdfField(doc,L,y,'Arrendador',co.nombre||'DEIROS',cW);_pdfField(doc,L2,y,'Cliente',b.clientName||'-',cW);
  [co.nif?'NIF/CIF: '+co.nif:'',co.telefono?'Tel.: '+co.telefono:''].filter(Boolean).forEach((t,i)=>sm(t,L,y+10+i*4));
  [b.clientDni?'DNI/NIE: '+b.clientDni:'',b.clientPhone?'Tel.: '+b.clientPhone:''].filter(Boolean).forEach((t,i)=>sm(t,L2,y+10+i*4));
  y+=21;
  if(String(b.extraDriverName||'').trim()){_pdfField(doc,L2,y,'Conductor adicional',b.extraDriverName,cW);if(b.extraDriverDni)sm('DNI/NIE: '+b.extraDriverDni,L2,y+10);y+=16;}
  y+=2;
  // 02 Vehículo
  _pdfLbl(doc,y,2,'Vehículo');
  const pl=String(v.plate||'').toUpperCase();doc.setFont('jbm','bold');doc.setFontSize(11);const pw=pl?doc.getTextWidth(pl)+8:0;
  doc.setFont('syne','bold');doc.setFontSize(13);doc.setTextColor(...INK);doc.text(_pdfFit(doc,v.name||'',R-L-pw-6),L,y+0.5);
  if(pl){doc.setFont('jbm','bold');doc.setFontSize(11);doc.setDrawColor(...INK);doc.setLineWidth(0.35);doc.roundedRect(R-pw,y-3.4,pw,7.6,1,1,'S');doc.setLineWidth(0.2);doc.text(pl,R-pw/2,y+1.6,{align:'center'});}
  doc.setFont('jbm','normal');doc.setFontSize(7);doc.setTextColor(...MID);
  doc.text(_pdfFit(doc,'ALQUILER DEL '+D(b.startDate)+(b.startTime?' '+b.startTime:'')+' AL '+D(b.endDate)+(b.endTime?' '+b.endTime:''),R-L-pw-6),L,y+6);
  y+=15;
  // 03 Km y combustible (cifras en mono; en la devolución, entrega y devolución con la diferencia en color y con palabra)
  _pdfLbl(doc,y,3,'Km y combustible');
  const cw=(R-L)/3,cell=(x,lb,val,sub,vc,sc)=>{doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...MID);doc.text(lb,x,y);
    doc.setFont('jbm','bold');doc.setFontSize(13);doc.setTextColor(...(vc||INK));doc.text(_pdfFit(doc,val,cw-3),x,y+6.5);
    if(sub){doc.setFont('jbm','normal');doc.setFontSize(6.8);doc.setTextColor(...(sc||MID));doc.text(_pdfFit(doc,sub,cw-3),x,y+11);}};
  const inc=_actaKmInc(v,b),incS=inc===null?'Ilimitados':kmS(inc);
  if(dev){
    const kmE=Number(b.kmStart)||Number(e&&e.km)||0,rec=kmE&&km?km-kmE:null,kc=inc!==null?_actaKmCobrado(b):null,exc=kc?kc.km:(rec!=null&&inc!==null?Math.max(0,rec-inc):0);
    cell(L,'KM ENTREGA',kmS(kmE),'');cell(L+cw,'KM DEVOLUCIÓN',kmS(km),rec!=null?nm(rec)+' km recorridos':'');
    const kq=!!(kc&&kc.amt>0); // devolución registrada con cobro de km: lo cobrado (km incluidos = recorridos − exceso cobrado; el importe sale en los cargos)
    cell(L+2*cw,'KM INCLUIDOS',kq&&kc.km>0&&rec!=null&&rec>=kc.km?kmS(rec-kc.km):incS,kq?'exceso cobrado: '+(kc.km>0?nm(kc.km)+' km':fmtF(kc.amt)):rec==null?'':exc>0?'exceso: '+nm(exc)+' km':'sin exceso',null,kq?PDFS.KO:rec==null?null:exc>0?PDFS.KO:PDFS.OK);
    y+=17;
    const fD=b.returnedFuelLevel||(a&&a.combustible)||'',dif=fuE&&fD?Math.round((_fuelFrac(fuE)-_fuelFrac(fD))*100):null;
    const tk=Number(v.tankL)>0?Number(v.tankL):0,lt=dif>0&&tk?Math.round(tk*dif/10)/10:0,dc=dif==null?null:dif>0?PDFS.KO:PDFS.OK;
    cell(L,'COMBUSTIBLE ENTREGA',fu(fuE),'');cell(L+cw,'COMBUSTIBLE DEVOLUCIÓN',fu(fD),'');
    cell(L+2*cw,'DIFERENCIA',dif==null?'-':dif>0?'-'+dif+' %':dif<0?'+'+(-dif)+' %':'0 %',dif==null?'':dif>0?(lt?'faltan '+lt.toLocaleString('es-ES')+' L':'falta combustible'):'sin falta',dc,dc);
  }else{cell(L,'KM EN LA ENTREGA',kmS(km),'');cell(L+cw,'COMBUSTIBLE',fu(fuE),'');cell(L+2*cw,'KM INCLUIDOS',incS,'');}
  y+=18;
  // 04 Daños (en la devolución, «NUEVO» o «YA EXISTÍA»; también los anotados en la entrega) y notas
  _pdfLbl(doc,y,4,'Daños y notas');
  const lines=DN.map(f=>[dev?(f.nuevo!==false?'NUEVO':'YA EXISTÍA'):'DAÑO',(f.nota||'Sin nota')+'  (foto D'+f.n+')',dev&&f.nuevo!==false?PDFS.KO:PDFS.GT]);
  if(dev&&e)(e.fotos||[]).filter(f=>f.tipo==='dano').forEach(f=>lines.push(['YA EXISTÍA',(f.nota||'Daño')+'  (anotado en la entrega, D'+f.n+')',MID]));
  if(!lines.length)lines.push(['-','Sin daños anotados.',MID]);
  lines.forEach(([t,tx,c])=>{if(y>PDFS.BOT-8)y=top();
    doc.setFont('jbm','bold');doc.setFontSize(6.5);doc.setTextColor(...c);doc.text(t,L,y);
    doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(...INK);doc.text(_pdfFit(doc,tx,R-L-24),L+24,y);
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(L,y+2.4,R,y+2.4);y+=6.5;});
  const nota=String(a&&a.nota||'').trim();
  if(nota){doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...MID);const sl=doc.splitTextToSize('Notas: '+nota,R-L).slice(0,4);doc.text(sl,L,y+1);y+=sl.length*3.6+3;}
  y+=5;
  y=_dnPdfSection(doc,b,dev,y,top); // PR 17: dibujo de daños (solo si hay marcas)
  // 05 Cargos y fianza (devolución): lo que ya guarda la devolución (cobros «_returnCharge») y el estado de la fianza
  if(dev){
    if(y+30>PDFS.BOT)y=top();
    _pdfLbl(doc,y,5,'Cargos y fianza');
    const C=(b.finance||[]).filter(f=>f&&f._returnCharge&&Number(f.amount)>0);
    C.forEach(f=>{doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(...INK);doc.text(_pdfFit(doc,String(f.concept||'Cargo'),46),L,y);
      if(f.notes){doc.setFontSize(7);doc.setTextColor(...MID);doc.text(_pdfFit(doc,String(f.notes).replace(/→/g,'>'),R-L-48-28),L+48,y);}
      doc.setFont('jbm','bold');doc.setFontSize(8.5);doc.setTextColor(...INK);doc.text(fmtF(Number(f.amount)||0),R,y,{align:'right'});
      doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(L,y+2.4,R,y+2.4);y+=6.5;});
    if(C.length){doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...MID);doc.text('TOTAL CARGOS (DETALLE EN EL RECIBO)',L,y);
      doc.setFont('jbm','bold');doc.setFontSize(9);doc.setTextColor(...INK);doc.text(fmtF(C.reduce((s,f)=>s+(Number(f.amount)||0),0)),R,y,{align:'right'});y+=7;}
    else{doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(...PDFS.OK);doc.text('Sin cargos de la devolución.',L,y);y+=7;}
    const fz=Number(b.fianza)||0;
    if(fz>0){const st=_fianzaStatus(b),rt=Math.min(fz,Number(b.fianzaRetainedAmount)||0);
      const lb={pending:'PENDIENTE DE DEVOLVER',returned:'DEVUELTA',retained:'RETENIDA',partial:'RETENIDOS '+fmtF(rt)+', SE DEVUELVEN '+fmtF(fz-rt)}[st];
      doc.setFont('jbm','bold');doc.setFontSize(7.5);doc.setTextColor(...({pending:PDFS.GT,returned:PDFS.OK,retained:PDFS.KO,partial:PDFS.GT}[st]));
      doc.text(_pdfFit(doc,'FIANZA '+fmtF(fz)+': '+lb,R-L),L,y+1);y+=5;
      if((st==='partial'||st==='retained')&&b.fianzaRetainedReason){sm('Motivo: '+b.fianzaRetainedReason,L,y+1);y+=5;}}
    else{doc.setFont('jbm','normal');doc.setFontSize(7);doc.setTextColor(...MID);doc.text('SIN FIANZA',L,y+1);y+=5;}
    y+=6;
  }
  // Conformidad y firmas en papel (el acta se firma entera: si no cabe, pasa a la página siguiente junta)
  const txt=ACTA_TX[fase].replace('{F}',nF?(nF===1?' y en su foto':' y en sus '+nF+' fotos'):'');
  doc.setFont('helvetica','normal');doc.setFontSize(8);const tl=doc.splitTextToSize(txt,R-L);
  if(y+tl.length*3.8+36>PDFS.BOT)y=top();
  _pdfLbl(doc,y,dev?6:5,'Conformidad');
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...INK);doc.text(tl,L,y);y+=tl.length*3.8+2;
  _pdfSign(doc,y-4,['Por el arrendador',co.nombre||'DEIROS',co.nif?'NIF '+co.nif:''],['El cliente',b.clientName||'',b.clientDni?'DNI/NIE '+b.clientDni:''],L,_fiGet(b,fase)); // PR 10
  // Fotos: página propia, 3 columnas a todo el ancho (12 por página), «01 FRONTAL · 09:30» y su nota; daños con borde rojo (nuevo) o dorado
  if(P.length){
    y=top();const gap=5,fw=(R-mg-2*gap)/3,fh=fw*0.75,rowH=fh+14,sec=dev?7:6;
    _pdfLbl(doc,y,sec,'Fotos de '+(dev?'la devolución':'la entrega')+' · '+D(dia));y+=4;
    P.forEach((p,i)=>{
      if(i%3===0&&i>0){y+=rowH;if(y+rowH>PDFS.BOT){y=top();_pdfLbl(doc,y,sec,'Fotos (sigue)');y+=4;}}
      const x=mg+(i%3)*(fw+gap),f=p.f,isD=f.tipo==='dano',t=_fxTipo(f.tipo),nu=isD&&dev&&f.nuevo!==false;
      doc.setFillColor(242,242,242);doc.rect(x,y,fw,fh,'F');
      if(p.img){const k=Math.min(fw/p.img.w,fh/p.img.h),iw=p.img.w*k,ih=p.img.h*k;try{doc.addImage(p.img.d,'JPEG',x+(fw-iw)/2,y+(fh-ih)/2,iw,ih,undefined,'FAST');}catch(er){}}
      else{doc.setFont('jbm','bold');doc.setFontSize(7);doc.setTextColor(...MID);doc.text('SIN FOTO',x+fw/2,y+fh/2+1,{align:'center'});}
      if(p.th){doc.setFillColor(255,255,255);doc.rect(x+1.5,y+1.5,17,4.4,'F');doc.setFont('jbm','normal');doc.setFontSize(5.5);doc.setTextColor(...MID);doc.text('MINIATURA',x+2.6,y+4.6);}
      if(isD){doc.setDrawColor(...(nu?PDFS.KO:PDFS.GD));doc.setLineWidth(0.7);doc.rect(x,y,fw,fh,'S');doc.setLineWidth(0.2);}
      const fd=new Date(f.at||''),hh=isNaN(fd)?'':(ymd(fd)===dia?'':fmtDMY(ymd(fd)).slice(0,5)+' ')+_fxHM(f.at);
      doc.setFont('jbm','bold');doc.setFontSize(6.5);doc.setTextColor(...PDFS.P);doc.text(isD?'D'+f.n:String(f.n||0).padStart(2,'0'),x,y+fh+4);
      doc.setFont('jbm','normal');doc.setTextColor(...(nu?PDFS.KO:INK));doc.text(_pdfFit(doc,(isD?(dev?(nu?'Daño nuevo':'Ya existía'):'Daño'):(t?t[2]:String(f.tipo||''))).toUpperCase(),fw-24),x+5.5,y+fh+4);
      doc.setTextColor(...MID);doc.text(hh,x+fw,y+fh+4,{align:'right'});
      if(f.nota){doc.setFont('helvetica',isD?'bold':'normal');doc.setFontSize(6.8);doc.setTextColor(...(nu?PDFS.KO:MID));doc.text(doc.splitTextToSize(String(f.nota),fw).slice(0,2),x,y+fh+7.6);}
    });
    y+=rowH;
    doc.setFont('jbm','normal');doc.setFontSize(6);doc.setTextColor(...MID);
    doc.text('La fecha y la hora de cada foto son las del móvil al hacerla y van impresas en ella.',mg,Math.min(y+2,PDFS.BOT));
  }
  _pdfBrand(doc,dev?'ACTA DE DEVOLUCIÓN':'ACTA DE ENTREGA',[num,D(dia)]);
  return {doc:doc,name:_pdfName(dev?'Acta-devolucion':'Acta-entrega',[_pdfMat(v.plate),b.clientName,_qtHoyMadrid()]),n:nF,sinRed:sinRed};
}
// «Generar acta» (abre o descarga, como el recibo) y «Enviar acta» (menú de compartir del móvil con el PDF, como «Enviar» #99)
async function _actaGo(bid,fase,send,btn){
  try{await _libNeed('jspdf');}catch(e){return;}
  if(_actaBusy)return;_actaBusy=true;
  const tx=btn?btn.innerHTML:'';if(btn){btn.disabled=true;btn.textContent='Preparando…';}
  try{
    const r=await _actaPDF(bid,fase);if(!r)return;
    if(r.sinRed)_saveToast('Sin conexión: el acta sale sin las fotos que no están en este móvil.','w');
    // Preparar el PDF lleva unos segundos: si el navegador ya no deja abrir o compartir sin otro toque, se pide ese toque
    const ua=navigator.userActivation;
    if(ua&&ua.isActive===false)_actaReady(r,send);else _actaDo(r,send);
  }catch(e){console.warn('[acta]',e);_saveToast('No se ha podido preparar el acta: '+(e&&e.message?e.message:e));}
  finally{_actaBusy=false;if(btn&&document.body.contains(btn)){btn.disabled=false;btn.innerHTML=tx;}}
}
function _actaDo(r,send){if(send){_pdfSendName=r.name;try{_savePDF(r.doc,r.name,1);}finally{_pdfSendName=null;}}else _savePDF(r.doc,r.name,1);}
function _actaToast(msg,acts,ms){
  const o=document.getElementById('actaOf');if(o)o.remove();
  const el=document.createElement('div');el.id='actaOf';el.className='d-toast d-fl ok';el.setAttribute('role','status');el.innerHTML=ico('doc','20');
  const t=document.createElement('span');t.className='grow';t.textContent=msg;
  const r=document.createElement('div');r.className='acts';
  acts.forEach(([x,i,c,fn])=>{const b=document.createElement('button');b.type='button';b.className=c;b.innerHTML=ico(i)+' '+esc(x);b.onclick=()=>fn(b,el);r.appendChild(b);});
  el.append(t,r);document.body.appendChild(el);setTimeout(()=>el.remove(),ms);
}
function _actaReady(r,send){_actaToast('Acta lista: '+r.name,[[send?'Enviar acta':'Abrir acta',send?'send':'doc','btn-pri',(b,el)=>{el.remove();_actaDo(r,send);}]],30000);}
// Al confirmar la entrega o la devolución: acción secundaria durante 12 s (no tapa la barra de abajo)
function _actaOffer(bid,fase){
  _actaToast((fase==='entrega'?'Entrega':'Devolución')+' guardada. El acta está lista para firmar o enviar.',
    [['Enviar acta','send','btn-pri',(b,el)=>_actaGo(bid,fase,1,b).then(()=>el.remove())],['Ver acta','doc','btn-sec',(b,el)=>_actaGo(bid,fase,0,b).then(()=>el.remove())]],12000);
}

async function generateQuotePDF(id){
  const q=QT.find(q=>q.id===id);if(!q)return;
  const v=V.find(v=>v.id===q.vehicleId);
  try{await _libNeed('jspdf');}catch(e){return;}
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
  const W=210,M=16,CW=W-M*2;
  let y=M;

  const isFurg=v&&(v.vehicle_type||'turismo').startsWith('l');
  const kmTotal=q.kmIncTotal||calcKmIncExacto(q.startDate,q.startTime||'',q.endDate,q.endTime||'',isFurg);
  // Add extra km from selected packages
  const _extrasKmBonus=(function(){
    const exs=q.extras||[];
    if(exs.some(function(e){return e.id==='exKmIlimitados';}))return Infinity;
    let bonus=0;
    // Each bolsa adds independently (can stack)
    exs.forEach(function(e){
      if(e.id==='exBolsa1000')bonus+=1000;
      if(e.id==='exBolsa500')bonus+=500;
      if(e.id==='exBolsa200')bonus+=200;
      // Km prepago: km field holds the number of km purchased
      if(e.id==='exKmPrepago'){
        var prepKm=Number(e.km||0);
        bonus+=prepKm;
      }
      if(e.id==='exKmPack')bonus+=_kmPackOf({extras:[e]}); // PR 21
    });
    return bonus;
  })();
  const kmTotalConExtras=_extrasKmBonus===Infinity?'Ilimitados':(kmTotal+_extrasKmBonus)+' km';
  const kmIncDia=q.dur>1?Math.round(kmTotal/q.dur):200;
  const kmIncMes=calcKmInc(30,isFurg);
  const _qD=_rentDaysTxt(_rentDays(q.startDate,q.startTime,q.endDate,q.endTime)); // duración que se muestra (q.dur guardado: el multiplicador de los extras)
  const _kmC=_kmCfg(); // PR 21: precios de km de Ajustes (los mismos que la app)
  const kmExcRate=_kmRateTxt(_kmC.excess)+'€/km';
  const kmPreRate=_kmC.tiers.map(t=>_kmRateTxt(t.price)).join(' / ')+'€/km según tramo';
  const co=getCompanyData();
  const _coPie=[co.nombre||'DEIROS',co.ciudad,co.direccion,co.nif&&('NIF '+co.nif),co.telefono,co.email].filter(Boolean).join(' · ');

  // Recalculate total live from stored data (in case extras were changed)
  const _extrasSum=(q.extras||[]).reduce((s,e)=>s+Number(e.amount||0),0);
  const _liveTotal=Math.max(0,Number(q.baseAmount||0)+_extrasSum-Number(q.discount||0));
  const _liveBase=Number(q.baseAmount||0);

  // ── Estilo «Ficha suiza»: rótulos en la columna izquierda (M) y contenido desde L ──
  const L=M+34,R=W-M,INK=PDFS.T,MID=PDFS.T2,SOFT=PDFS.T2;
  let _n=0;
  y=_pdfTitle(doc,PDFS.TOP,'Presupuesto',null);

  // ── Datos del presupuesto: 4 columnas con filetes verticales ──
  const cols=[['FECHA EMISIÓN',fmtDMY(ymd(new Date(q.createdAt)))],
              ['VÁLIDO HASTA',(()=>{const d=new Date(q.createdAt);d.setDate(d.getDate()+15);return fmtDMY(ymd(d));})()],
              ['DUR.',_qD],
              ['REF.',q.num]];
  y+=3;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(M,y-4.5,R,y-4.5);doc.setLineWidth(0.2);
  const _qcw=CW/4;
  cols.forEach(([lbl,val],i)=>{
    if(i){doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(M+i*_qcw,y-2.5,M+i*_qcw,y+7);}
    _pdfField(doc,M+i*_qcw+(i?3:0),y,lbl,val,_qcw-5,'jbm');
  });
  y+=17;

  // ── Client ──
  if(q.clientName){
    _pdfLbl(doc,y,++_n,'Cliente');
    doc.setFontSize(10);doc.setFont('helvetica','bold');doc.setTextColor(...INK);doc.text(_pdfFit(doc,q.clientName,R-L),L,y);
    y+=11;
  }

  // ── Vehicle ──
  _pdfLbl(doc,y,++_n,'Vehículo');
  doc.setFontSize(13);doc.setFont('syne','bold');doc.setTextColor(...INK);
  {const _tail=v?' · '+String(v.plate||''):'';doc.text(v?_pdfFit(doc,String(v.name||''),R-L-56-doc.getTextWidth(_tail))+_tail:'—',L,y+0.5);}
  if(v){
    const specs=[(v.fuel||''),'Año '+(v.year||''),'Transmisión: '+(v.gearbox||'Manual'),isFurg?'Furgoneta':'Turismo'].filter(Boolean).join('  ·  ');
    doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
    doc.text(_pdfFit(doc,specs.substring(0,70),R-L-56),L,y+6);
  }
  // Km info right side
  doc.setFontSize(6);doc.setFont('jbm','normal');doc.setTextColor(...SOFT);
  doc.text('KM INCLUIDOS',R-50,y-0.5,{align:'left'});
  doc.setFontSize(11);doc.setFont('jbm','bold');doc.setTextColor(...INK);
  doc.text(kmTotal.toLocaleString('es-ES')+' km',R-50,y+5,{align:'left'});
  doc.setFontSize(7);doc.setFont('helvetica','normal');doc.setTextColor(...MID);
  doc.text(_extrasKmBonus>0?kmTotalConExtras:'base '+_qD,R-50,y+9.5,{align:'left'});
  doc.text('Exceso: '+kmExcRate,R-50,y+13.5,{align:'left'}); // PR 21: los paquetes van en «Plan de kilómetros» y en la página 2
  y+=22;

  // ── Dates: inicio → fin ──
  _pdfLbl(doc,y,++_n,'Periodo');
  doc.setFontSize(6);doc.setFont('jbm','normal');doc.setTextColor(...SOFT);
  doc.text('INICIO DEL ALQUILER',L,y);doc.text('FIN DEL ALQUILER',R,y,{align:'right'});
  doc.setFontSize(11);doc.setFont('jbm','bold');doc.setTextColor(...INK);
  doc.text(fmtDMY(q.startDate)+(q.startTime?' · '+q.startTime:''),L,y+6);
  doc.text(fmtDMY(q.endDate)+(q.endTime?' · '+q.endTime:''),R,y+6,{align:'right'});
  {const ax1=L+44,ax2=R-44;
   doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.3);doc.line(ax1,y+4,ax2,y+4);doc.line(ax2-2,y+2.8,ax2,y+4);doc.line(ax2-2,y+5.2,ax2,y+4);doc.setLineWidth(0.2);
   doc.setFontSize(6.5);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);doc.text(_pdfFit(doc,_qD+' · '+kmTotalConExtras,ax2-ax1),(ax1+ax2)/2,y+2,{align:'center'});}
  y+=18;

  // ── Price breakdown ──
  y=_pdfTh(doc,y-4,[['DESGLOSE DEL PRECIO',M+2],['IMPORTE',W-M,'right']])+6;

  // Base
  doc.setFontSize(9.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T);
  // Recalcular desglose si no est\u00e1 guardado (presupuestos anteriores)
  // Mostrar solo d\u00edas totales del alquiler, sin f\u00f3rmulas
  const _qDurLabel=_qD||'alquiler';
  const baseLabel='Alquiler base ('+_qDurLabel+')';
  doc.text(baseLabel,M+2,y);
  doc.setFont('helvetica','bold');doc.text(fmtF(q.baseAmount),W-M,y,{align:'right'});
  y+=7;

  // Extras
  (q.extras||[]).forEach(ex=>{
    if(y>262){doc.addPage();y=PDFS.TOP;doc.setFontSize(9.5);}
    doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
    const lbl=('  + '+ex.label+(ex.km?' ('+ex.km+' km)':'')).substring(0,55);
    doc.text(lbl,M+2,y);
    doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.T);
    doc.text(fmtF(ex.amount),W-M,y,{align:'right'});
    y+=6;
  });

  // Extras subtotal line (only if extras exist)
  if((q.extras||[]).length>0){
    doc.setFontSize(8.5);doc.setFont('helvetica','italic');doc.setTextColor(...PDFS.T2);
    doc.text('  Subtotal extras',M+2,y);
    doc.setFont('helvetica','bold');doc.text('+'+fmtF(_extrasSum),W-M,y,{align:'right'});
    y+=6;
  }

  // Discount
  if(q.discount>0){
    doc.setFont('helvetica','italic');doc.setTextColor(...PDFS.KO);
    doc.text('  Descuento aplicado',M+2,y);
    doc.setFont('helvetica','bold');doc.text('-'+fmtF(q.discount),W-M,y,{align:'right'});
    y+=6;
  }

  // Total: doble filete y cifra protagonista (sin banda de color)
  if(y+24>272){doc.addPage();y=PDFS.TOP;}
  y+=2;doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(M,y,W-M,y);doc.setLineWidth(0.2);doc.line(M,y+0.9,W-M,y+0.9);y+=4;
  doc.setFontSize(11);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);
  doc.text('TOTAL DEL PRESUPUESTO',M+2,y+9);
  doc.setFontSize(20);doc.setTextColor(...PDFS.P);
  doc.text(fmtF(_liveTotal),W-M,y+10,{align:'right'});
  y+=20;

  // ── Fianza ──
  const fianzaAmt=(q.fianza==null||q.fianza==='')?(parseFloat(_fianzaDefault())||0):(Number(q.fianza)||0);
  if(fianzaAmt>0){
  if(y+18>272){doc.addPage();y=PDFS.TOP;}
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(0.8);doc.line(M,y,M,y+13);doc.setLineWidth(0.2);
  doc.setFontSize(7);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.T);
  doc.text('FIANZA REEMBOLSABLE (no incluida en el total)',M+4,y+4);
  doc.setFontSize(13);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.T);
  doc.text(fmtF(fianzaAmt),W-M,y+9,{align:'right'});
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  doc.text('Se abona al inicio del alquiler y se devuelve en su totalidad al finalizar, previa revisión del vehículo.',M+4,y+10);
  y+=20;
  } // fianza 0: el presupuesto no muestra el bloque de fianza

  // ── Km table (salto de página si no cabe) ──
  if(y+47>272){doc.addPage();y=PDFS.TOP;}
  doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
  doc.text('PLAN DE KILÓMETROS',M,y);y+=2.5;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(M,y,W-M,y);doc.setLineWidth(0.2);y+=5;
  const kmRows=[['Km base incluidos',kmTotal+' km']];
  if(_extrasKmBonus===Infinity){kmRows.push(['Km ilimitados','\u221e Ilimitados']);}
  else if(_extrasKmBonus>0){
    kmRows.push(['Km extra contratados','+'+_extrasKmBonus+' km']);
    kmRows.push(['TOTAL KM INCLUIDOS',(kmTotal+_extrasKmBonus)+' km']);
  }
  kmRows.push(['Km por exceso al devolver (penalizaci\u00f3n)',kmExcRate]);
  kmRows.push(['Km extra contratados por adelantado (paquete completo a su tramo)',kmPreRate]);
  kmRows.forEach(([lbl,val],i)=>{
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(M,y+4,W-M,y+4);doc.setLineWidth(0.2);
    doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T);
    doc.text(lbl,M+2,y+2);
    doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.P);
    doc.text(val,W-M-2,y+2,{align:'right'});
    y+=7;
  });
  y+=4;

  // ── Observations (siempre visibles: salto de página si no caben, línea a línea) ──
  if(q.notes){
    doc.setFontSize(8.5);doc.setFont('helvetica','normal');
    const nls=doc.splitTextToSize(q.notes,CW);
    if(y+12>272){doc.addPage();y=PDFS.TOP;}
    doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
    doc.text('OBSERVACIONES',M,y);y+=2.5;
    doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(M,y,W-M,y);doc.setLineWidth(0.2);y+=4;
    nls.forEach(l=>{
      if(y>272){doc.addPage();y=PDFS.TOP;}
      doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
      doc.text(l,M,y);y+=4;
    });
    y+=5;
  }

  // ── Conditions ──
  const conds=[
    '\u2022 Seguro de responsabilidad civil obligatoria incluido en el precio.',
    '\u2022 Km incluidos para '+_qD+': '+kmTotalConExtras+' (progresi\u00f3n logar\u00edtmica: 200km d\u00eda 1, ~3.000km/30d). Km extra por adelantado: '+kmPreRate+'  \u2022  Exceso al devolver: '+kmExcRate,
    '\u2022 Combustible: pol\u00edtica full-to-full. Entrega y devoluci\u00f3n al mismo nivel.',
    '\u2022 Cancelaci\u00f3n gratuita hasta 24 h antes del inicio. Se\u00f1al del 30% no reembolsable si se cancela en menos de 24 h.',
    '\u2022 Conductor con 26 a\u00f1os cumplidos y carnet de conducir en vigor con al menos 2 a\u00f1os de antig\u00fcedad + DNI o pasaporte.',
    '\u2022 Las multas de tr\u00e1fico generadas durante el alquiler son responsabilidad del conductor.',
    '\u2022 Este presupuesto tiene validez de 15 d\u00edas desde la fecha de emisi\u00f3n.',
  ];
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');
  const _cl=conds.map(line=>doc.splitTextToSize(line,CW));
  if(y+10+_cl.reduce((s,ls)=>s+ls.length*4.2,0)>272){doc.addPage();y=PDFS.TOP;}
  doc.setFontSize(7.5);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
  doc.text('CONDICIONES GENERALES',M,y);y+=2.5;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(M,y,W-M,y);doc.setLineWidth(0.2);y+=4;
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  _cl.forEach(ls=>{doc.text(ls,M,y);y+=ls.length*4.2;});

  // ══════════════════════════════════════════════════════════════════════════
  // PÁGINA 2 — Personaliza tu alquiler (packs + bolsas km)
  // ══════════════════════════════════════════════════════════════════════════
  doc.addPage();
  let u=0;

  // ── Header ───────────────────────────────────────────────────────────────
  doc.setDrawColor(...PDFS.GD);doc.setLineWidth(1.2);doc.line(M,PDFS.TOP-4,M+10,PDFS.TOP-4);doc.setLineWidth(0.2);
  doc.setFontSize(17);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);
  doc.text('PERSONALIZA TU ALQUILER',M,PDFS.TOP+5);
  doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  doc.text('Opciones exclusivas para que tu experiencia sea perfecta. Solicítalas al confirmar tu reserva.',M,PDFS.TOP+11);
  u=PDFS.TOP+21;
  // Rótulo de bloque: Syne + descripción + filete negro con arranque morado
  const _blk=(t,desc,dx)=>{
    doc.setFontSize(11);doc.setFont('syne','bold');doc.setTextColor(...PDFS.K);doc.text(t,M,u);
    doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);doc.text(desc,M+dx,u);
    u+=2.5;
    doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(M,u,W-M,u);
    doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.8);doc.line(M,u,M+10,u);doc.setLineWidth(0.2);
    u+=7;
  };

  // ── PAQUETES DE KM EXTRA (PR 21) ─ leídos de la configuración de Ajustes (_kmCfg) ──────────
  _blk('PAQUETES DE KM EXTRA','Contrata ahora y evita el cargo por exceso al devolver ('+_kmRateTxt(_kmC.excess)+'€/km).',76);

  // Tarjetas: paquetes rápidos de Ajustes con su precio (todo el paquete al precio de su tramo) + ilimitados
  const _kItems=_kmC.quick.map(function(k){var p=_kmPackPrice(k,_kmC);return p?['+'+_kmNumTxt(k)+' km',_kmEur(p.amt),_kmRateTxt(p.rate)+' €/km',false]:null;}).filter(Boolean);
  _kItems.push(['Ilimitados',_kmEur(_kmC.unl),'desde '+_kmC.minDays+' dias',true]);
  const _kCols=5,_kW=(CW-(_kCols-1)*3)/_kCols,_kH=24;
  _kItems.forEach(function(card,i){
    var col=i%_kCols,row=Math.floor(i/_kCols);
    var kx=M+col*(_kW+3),ky=u+row*(_kH+3);
    doc.setDrawColor(...(card[3]?PDFS.P:PDFS.LN));doc.setLineWidth(card[3]?0.6:0.3);
    doc.rect(kx,ky,_kW,_kH,'S');doc.setLineWidth(0.2);
    doc.setFont('syne','bold');var _fs=11;doc.setFontSize(_fs);
    while(doc.getTextWidth(card[0])>_kW-6&&_fs>7){_fs-=0.5;doc.setFontSize(_fs);}
    doc.setTextColor(...PDFS.K);doc.text(card[0],kx+3,ky+8);
    doc.setFontSize(10);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
    doc.text(card[1]+'€',kx+3,ky+15.5);
    doc.setFontSize(6);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);
    doc.text(card[2],kx+3,ky+21);
  });
  u+=Math.ceil(_kItems.length/_kCols)*(_kH+3)+2;

  // Tramos y condiciones (entre filetes, sin fondo)
  const _kmTr=_kmC.tiers.map(function(t,i){var from=i?_kmC.tiers[i-1].to+1:1;return _kmNumTxt(from)+' a '+_kmNumTxt(t.to)+' km: '+_kmRateTxt(t.price)+' €/km';}).join('  ·  ');
  doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(M,u,W-M,u);
  doc.setFontSize(7);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);
  var _tl=doc.splitTextToSize('Tramos (todo el paquete al precio de su tramo): '+_kmTr,CW-4);
  doc.text(_tl,M+2,u+5);
  var _y2=u+5+_tl.length*3.6;
  var _tl2=doc.splitTextToSize('Km ilimitados: '+_kmEur(_kmC.unl)+' € por alquiler, solo en alquileres de '+_kmC.minDays+' días o más (sin cargo por exceso al devolver)  ·  Exceso al devolver: '+_kmRateTxt(_kmC.excess)+' €/km sobre los km incluidos + contratados',CW-4);
  doc.text(_tl2,M+2,_y2);
  u=_y2+_tl2.length*3.6+3;
  doc.line(M,u,W-M,u);
  u+=8;

  // ── NUESTROS PACKS ────────────────────────────────────────────────────────
  _blk('NUESTROS PACKS','Todo lo que necesitas, listo desde el primer minuto. Sin preparativos.',64);

  // 6 packs en rejilla 3×2: solo trazo con arranque morado arriba
  var _pW=(CW-2*4)/3; // ~56.7mm
  var _pH=34;
  var _pkData=[
    ['Pack Bebe',    '34,99€','Silla 0+/1, espejo retrovisor y parasol. Tu bebe, protegido.'],
    ['Pack Verano',  '44,99€','Sillas playa, mesa, nevera, toallas y sombrilla. Todo incluido.'],
    ['Pack Invierno','24,99€','Cadenas homologadas, rasqueta y alfombrillas. Seguro en cualquier condicion.'],
    ['Pack Ocio',    '4,99€/d','2 raquetas de padel o tenis con pelotas. El deporte, en el maletero.'],
    ['Pack Camping', '49,99€','Tienda 2 personas, sacos, esterillas y linterna frontal. Aventura total.'],
    ['Pack Mascota', '19,99€','Funda trasera y arnes homologado. Tu mascota viaja comoda y segura.'],
  ];
  _pkData.forEach(function(pk,i){
    var col=i%3,row=Math.floor(i/3);
    var px=M+col*(_pW+4),py=u+row*(_pH+4);
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.3);doc.rect(px,py,_pW,_pH,'S');
    doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.8);doc.line(px,py,px+10,py);doc.setLineWidth(0.2);
    // Nombre pack
    doc.setFontSize(8.5);doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.K);
    doc.text(pk[0],px+4,py+9);
    // Precio
    doc.setFontSize(9);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
    doc.text(pk[1],px+_pW-3,py+9,{align:'right'});
    // Separador
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.2);doc.line(px+4,py+12,px+_pW-3,py+12);
    // Descripcion
    doc.setFontSize(6.8);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
    var dl=doc.splitTextToSize(pk[2],_pW-8);
    doc.text(dl,px+4,py+17);
  });
  var _pRows=Math.ceil(_pkData.length/3);
  u+=_pRows*(_pH+4);

  // Pack Confort — ancho completo, marco dorado fino
  doc.setDrawColor(...PDFS.P);doc.setLineWidth(0.6);doc.rect(M,u,CW,19,'S');doc.setLineWidth(0.2);
  doc.setFontSize(6.5);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
  doc.text('PREMIUM',M+5,u+6);
  doc.setFontSize(9.5);doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.K);
  doc.text('Pack Confort',M+5,u+13);
  doc.setFontSize(10.5);doc.setFont('jbm','bold');doc.setTextColor(...PDFS.P);
  doc.text('174,99€',W-M-3,u+13,{align:'right'});
  doc.setFontSize(6.8);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  doc.text('Conductor adicional + Km ilimitados + Deposito bonificado  ·  La opcion todo incluido para alquileres de 5 o mas dias.',M+55,u+13,{maxWidth:CW-75});
  u+=25;

  // ── CTA (texto entre filetes, sin bloque de color) ───────────────────────
  if(u+18<272){
    doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.35);doc.line(M,u,W-M,u);doc.setLineWidth(0.2);
    doc.setFontSize(9);doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.K);
    doc.text('Solicita cualquiera de estas opciones al confirmar tu reserva',M,u+7.5);
    doc.setFontSize(7.5);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.P);
    doc.text([co.telefono,co.email].filter(Boolean).join('  ·  ')||_coPie,M,u+14);
  }

  _pdfBrand(doc,'PRESUPUESTO',[q.num,'Emitido el '+fmtDMY(ymd(new Date(q.createdAt)))]);

  _savePDF(doc,_pdfName('Presupuesto',[_pdfMat(v&&v.plate),q.clientName,_qtHoyMadrid(),q.num]));
}
// ═══════════════════════════════════════════════════════════ PR 8: resumen trimestral de IVA para la gestoría (PDF y Excel)
// Usa _ivaTriCalc (js/datos_clientes.js), con las mismas reglas que la tarjeta «IVA» de Negocio. No cambia datos ni los informes mensuales.
function _ivaTriNombre(T,ext){return 'DEIROS_IVA_'+T.q+'T_'+T.y+'.'+ext;}
function _ivaTriEmpresa(){const co=getCompanyData()||{};return [['Empresa',co.nombre||''],['NIF/CIF',co.nif||''],['Dirección',[co.direccion,co.ciudad&&!(co.direccion||'').includes(co.ciudad)?co.ciudad:''].filter(Boolean).join(', ')],
  ['Teléfono',co.telefono||''],['Email',co.email||'']].filter(x=>x[1]);}
function _ivaTriNotas(T){
  const n=['Los precios llevan el IVA incluido: IVA = cobrado con IVA × '+IVA_PCT+'/'+(100+IVA_PCT)+'. Base imponible = cobrado con IVA − IVA.',
    'Llevan IVA: '+_ivaLabels()+'. No llevan IVA: efectivo, plataforma y cobros sin método indicado. Solo cuenta lo cobrado.',
    'Las fianzas, también las retenidas, no llevan IVA y no se incluyen. Un alquiler cancelado solo cuenta si se cobró la penalización.',
    'Pago dividido: cada línea cuenta con su propio método. Lo cobrado se reparte entre el alquiler, sus ampliaciones, extras y otros cargos en proporción a su importe.',
    IVA_GESTION==='alquiler'?'Coches en gestión: el IVA se calcula sobre el alquiler completo cobrado al cliente, en proporción a la parte pagada con métodos que llevan IVA.':'Coches en gestión: el IVA se calcula solo sobre la parte que es comisión del negocio.',
    'Cada mes se redondea al céntimo como la tarjeta «IVA» de Negocio; el total del trimestre es la suma de los 3 meses. En el detalle, cada fila se redondea por separado.'];
  if(T.archivoMal)n.push('Aviso: no se ha podido cargar el historial archivado; el resumen de años archivados puede salir incompleto.');
  return n;
}
async function dlIvaTrimestrePDF(){
  const c=_ivaTriCur();
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  const T=_ivaTriCalc(c.y,c.q);
  const doc=_pdfSetup();
  const W=doc.internal.pageSize.getWidth(),mg=PDFS.MG,cW=W-2*mg,BOT=PDFS.BOT-6;
  const fE=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(n||0);
  const newPage=()=>{doc.addPage();return PDFS.TOP;};
  const need=(y,h)=>y+h>BOT?newPage():y;
  let y=PDFS.TOP+2;
  y=_pdfHeader(doc,W,mg,cW,'Resumen trimestral de IVA — '+T.etiqueta,T.rango.charAt(0).toUpperCase()+T.rango.slice(1)+' de '+T.y,'Para la gestoría · IVA incluido del '+IVA_PCT+' %',new Date().toLocaleDateString('es-ES'));
  // Datos de empresa
  const emp=_ivaTriEmpresa();
  if(emp.length){
    y=_pdfSection(doc,mg,cW,y,'DATOS DE LA EMPRESA',...PDFS.P);
    emp.forEach(([k,v])=>{
      doc.setFontSize(7);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);doc.text(k.toUpperCase(),mg,y+3.5);
      doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T);
      const ls=doc.splitTextToSize(String(v),cW-34);doc.text(ls,mg+34,y+3.5);y+=Math.max(5,ls.length*4+1);
    });
    y+=4;
  }
  // Resumen por meses
  y=_pdfSection(doc,mg,cW,y,'RESUMEN DEL TRIMESTRE',...PDFS.P);
  const cols=[['MES',mg+2,'left'],['COBRADO CON IVA',mg+78,'right'],['BASE IMPONIBLE',mg+112,'right'],['IVA '+IVA_PCT+' % A DECLARAR',mg+148,'right'],['COBRADO SIN IVA',mg+cW-2,'right']];
  const fila=(f,bold)=>{
    doc.setFontSize(8);doc.setFont('helvetica',bold?'bold':'normal');doc.setTextColor(...PDFS.T);
    doc.text(f[0],cols[0][1],y+4);
    doc.setFont('jbm',bold?'bold':'normal');
    for(let i=1;i<5;i++){doc.setTextColor(...(i===3?PDFS.P:PDFS.T));doc.text(f[i],cols[i][1],y+4,{align:'right'});}
    doc.setFont('helvetica','normal');
  };
  y=_pdfTh(doc,y,cols);
  T.meses.forEach(f=>{
    fila([f.nombre,fE(f.con),fE(f.base),fE(f.iva),fE(f.sin)],false);
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(mg,y+6.5,mg+cW,y+6.5);y+=7;
  });
  y+=1;
  doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(mg,y,mg+cW,y);doc.setLineWidth(0.2);doc.line(mg,y+0.9,mg+cW,y+0.9);y+=1.5;
  fila(['Total trimestre',fE(T.total.con),fE(T.total.base),fE(T.total.iva),fE(T.total.sin)],true);
  y+=10;
  if(!T.n){doc.setFontSize(8);doc.setFont('helvetica','italic');doc.setTextColor(...PDFS.T2);doc.text('Sin cobros en este trimestre.',mg+2,y);doc.setFont('helvetica','normal');y+=7;}
  // Desglose por método
  y=need(y,16+7*7);
  y=_pdfSection(doc,mg,cW,y,'DESGLOSE POR MÉTODO DE PAGO',...PDFS.P);
  const mc=[['MÉTODO',mg+2,'left'],['¿LLEVA IVA?',mg+70,'left']].concat(T.meses.map((f,i)=>[f.nombre.slice(0,3).toUpperCase(),mg+112+i*22,'right'])).concat([['TRIMESTRE',mg+cW-2,'right']]);
  y=_pdfTh(doc,y,mc);
  T.metodos.forEach(m=>{
    doc.setFontSize(8);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T);doc.text(m.nombre,mc[0][1],y+4);
    doc.setTextColor(...(m.iva?PDFS.P:PDFS.T2));doc.text(m.iva?'Sí':'No',mc[1][1],y+4);
    doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T);
    m.meses.forEach((v,i)=>doc.text(fE(v),mc[2+i][1],y+4,{align:'right'}));
    doc.setFont('jbm','bold');doc.text(fE(m.importe),mc[5][1],y+4,{align:'right'});
    doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(mg,y+6.5,mg+cW,y+6.5);y+=7;
  });
  y+=1;doc.setDrawColor(...PDFS.K);doc.setLineWidth(0.5);doc.line(mg,y,mg+cW,y);doc.setLineWidth(0.2);doc.line(mg,y+0.9,mg+cW,y+0.9);y+=1.5;
  doc.setFontSize(8);doc.setFont('helvetica','bold');doc.setTextColor(...PDFS.T);doc.text('Total cobrado',mc[0][1],y+4);
  doc.setFont('jbm','bold');doc.text(fE(T.total.con+T.total.sin),mc[5][1],y+4,{align:'right'});
  doc.setFont('helvetica','normal');y+=11;
  // Detalle (resumido): una línea por concepto cobrado
  if(T.n){
    y=need(y,24);
    y=_pdfSection(doc,mg,cW,y,'DETALLE DE COBROS ('+T.n+')',...PDFS.P);
    const dc=[['MES',mg+2,'left'],['CLIENTE',mg+14,'left'],['MATRÍCULA',mg+50,'left'],['CONCEPTO',mg+69,'left'],['MÉTODO(S)',mg+99,'left'],['CON IVA',mg+140,'right'],['IVA',mg+158,'right'],['SIN IVA',mg+cW-2,'right']];
    y=_pdfTh(doc,y,dc);
    T.detalle.forEach(d=>{
      doc.setFontSize(7);doc.setFont('helvetica','normal');
      const cli=doc.splitTextToSize(d.cliente||'—',34).slice(0,2),con=doc.splitTextToSize(d.concepto+(d.gestion?' (gestión)':''),28).slice(0,2),met=doc.splitTextToSize(d.metodos,24).slice(0,3);
      const nl=Math.max(cli.length,con.length,met.length),h=Math.max(6,nl*3.4+2.6);
      if(y+h>BOT){y=newPage();y=_pdfTh(doc,y,dc);}
      doc.setTextColor(...PDFS.T2);doc.text(d.mesNombre.slice(0,3),dc[0][1],y+4);
      doc.setTextColor(...PDFS.T);doc.text(cli,dc[1][1],y+4);doc.text(_pdfFit(doc,d.matricula||'—',18),dc[2][1],y+4);doc.text(con,dc[3][1],y+4);
      doc.setTextColor(...PDFS.T2);doc.text(met,dc[4][1],y+4);
      doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T);
      doc.text(fE(d.con),dc[5][1],y+4,{align:'right'});doc.text(fE(d.iva),dc[6][1],y+4,{align:'right'});doc.text(fE(d.sin),dc[7][1],y+4,{align:'right'});
      doc.setFont('helvetica','normal');
      doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(mg,y+h-0.8,mg+cW,y+h-0.8);y+=h;
    });
    y+=6;
  }
  // Notas
  y=need(y,14+T.archivoMal*8+6*8);
  y=_pdfSection(doc,mg,cW,y,'REGLAS APLICADAS',...PDFS.P);
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  _ivaTriNotas(T).forEach(t=>{const ls=doc.splitTextToSize('· '+t,cW-2);y=need(y,ls.length*3.6+1);doc.text(ls,mg+1,y+3);y+=ls.length*3.6+1.2;});
  _pdfBrand(doc,'RESUMEN TRIMESTRAL DE IVA',[T.etiqueta+' · '+T.rango,'IVA a declarar '+fE(T.total.iva)]);
  _savePDF(doc,_ivaTriNombre(T,'pdf'));
  }catch(e){uiAlert('Error al generar el resumen trimestral de IVA:\n'+e.message);}
}
async function dlIvaTrimestreExcel(){
  const c=_ivaTriCur();
  try{await _libNeed('xlsx');}catch(e){return;}
  try{
  const T=_ivaTriCalc(c.y,c.q),wb=XLSX.utils.book_new();
  const R=[
    ['RESUMEN TRIMESTRAL DE IVA — DEIROS',''],
    ['Trimestre',T.etiqueta+' ('+T.rango+')'],
    ['Exportado',new Date().toLocaleDateString('es-ES')],
  ];
  _ivaTriEmpresa().forEach(x=>R.push(x));
  R.push([''],['Mes','Cobrado con IVA (€)','Base imponible (€)','IVA '+IVA_PCT+' % a declarar (€)','Cobrado sin IVA (€)']);
  T.meses.forEach(f=>R.push([f.nombre+' '+T.y,f.con,f.base,f.iva,f.sin]));
  R.push(['Total trimestre',T.total.con,T.total.base,T.total.iva,T.total.sin]);
  if(!T.n)R.push(['Sin cobros en este trimestre']);
  R.push([''],['DESGLOSE POR MÉTODO DE PAGO'],['Método','¿Lleva IVA?'].concat(T.meses.map(f=>f.nombre+' (€)')).concat(['Trimestre (€)']));
  T.metodos.forEach(m=>R.push([m.nombre,m.iva?'Sí':'No'].concat(m.meses).concat([m.importe])));
  R.push(['Total cobrado',''].concat(T.meses.map(f=>Math.round((f.con+f.sin)*100)/100)).concat([Math.round((T.total.con+T.total.sin)*100)/100]));
  R.push(['']);
  _ivaTriNotas(T).forEach(t=>R.push([t]));
  const ws0=XLSX.utils.aoa_to_sheet(R);
  ws0['!cols']=[{wch:34},{wch:20},{wch:20},{wch:24},{wch:20},{wch:16}];
  XLSX.utils.book_append_sheet(wb,ws0,'Resumen');
  const D=[['Mes','Fecha','Cliente','Vehículo','Matrícula','Concepto','En gestión','Método(s) de pago','Cobrado con IVA (€)','Base imponible (€)','IVA '+IVA_PCT+' % (€)','Cobrado sin IVA (€)']];
  T.detalle.forEach(d=>D.push([d.mesNombre+' '+T.y,d.fecha?fmtDMY(d.fecha):'',d.cliente,d.coche,d.matricula,d.concepto,d.gestion?'Sí':'No',d.metodos,d.con,d.base,d.iva,d.sin]));
  if(!T.n)D.push(['Sin cobros en este trimestre']);
  D.push(['Total trimestre (como Negocio)','','','','','','','',T.total.con,T.total.base,T.total.iva,T.total.sin]);
  const ws1=XLSX.utils.aoa_to_sheet(D);
  ws1['!cols']=[{wch:16},{wch:11},{wch:28},{wch:16},{wch:11},{wch:28},{wch:11},{wch:34},{wch:18},{wch:18},{wch:14},{wch:18}];
  XLSX.utils.book_append_sheet(wb,ws1,'Detalle');
  XLSX.writeFile(wb,_ivaTriNombre(T,'xlsx'));
  }catch(e){uiAlert('Error al generar el Excel trimestral de IVA:\n'+e.message);}
}

// ═══════════════════════════════════════════════════════════ PR 9: PDF «Identificación de conductor» de una multa
// Mismo estilo que el resto de PDF de DEIROS (_pdfSetup, _pdfHeader, _pdfSection, _pdfBrand, _savePDF). Solo lee datos.
async function dlMultaIdentPDF(id){
  const f=_muGet(id);if(!f)return;
  try{await _libNeed('jspdf');}catch(e){return;}
  try{
  const D=_muDatos(f);
  const doc=_pdfSetup();
  const W=doc.internal.pageSize.getWidth(),mg=PDFS.MG,cW=W-2*mg,BOT=PDFS.BOT-6;
  let y=PDFS.TOP+2;
  y=_pdfHeader(doc,W,mg,cW,'Identificación de conductor',(D.matricula||'')+(f.expediente?' · Exp. '+f.expediente:''),'Multa del '+fmtDMY(f.date)+(f.time?' a las '+f.time:''),new Date().toLocaleDateString('es-ES'));
  const fila=(k,v)=>{
    v=String(v==null||v===''?'—':v);
    doc.setFontSize(7);doc.setFont('jbm','normal');doc.setTextColor(...PDFS.T2);doc.text(String(k).toUpperCase(),mg,y+3.5);
    doc.setFontSize(9);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T);
    const ls=doc.splitTextToSize(v,cW-48);if(y+ls.length*4.4>BOT){doc.addPage();y=PDFS.TOP;}
    doc.text(ls,mg+48,y+3.5);y+=Math.max(5.5,ls.length*4.4+1);
  };
  const emp=_ivaTriEmpresa();
  if(emp.length){y=_pdfSection(doc,mg,cW,y,'DATOS DE LA EMPRESA',...PDFS.P);emp.forEach(([k,v])=>fila(k,v));y+=4;}
  y=_pdfSection(doc,mg,cW,y,'DATOS DEL VEHÍCULO',...PDFS.P);
  fila('Matrícula',D.matricula);fila('Vehículo',D.coche);y+=4;
  y=_pdfSection(doc,mg,cW,y,'DATOS DE LA INFRACCIÓN',...PDFS.P);
  fila('Fecha',fmtDMY(f.date));if(f.time)fila('Hora',f.time);fila('Expediente',f.expediente);fila('Organismo',f.organismo);
  fila('Importe',fmt(f.amount).replace(/[\u00a0\u202f]/g,' '));if(f.notes)fila('Notas',f.notes);y+=4;
  y=_pdfSection(doc,mg,cW,y,'DATOS DEL CONDUCTOR',...PDFS.P);
  if(!D.b){doc.setFontSize(9);doc.setFont('helvetica','italic');doc.setTextColor(...PDFS.T2);doc.text('Sin conductor vinculado a esta multa.',mg,y+3.5);doc.setFont('helvetica','normal');y+=8;}
  else{
    fila('Nombre y apellidos',D.nombre);fila('DNI/NIE',D.dni);fila('Nº permiso de conducir',D.carnet);fila('Domicilio',D.direccion);
    if(D.telefono)fila('Teléfono',D.telefono);if(D.email)fila('Email',D.email);
    if(D.extra)fila('Conductor adicional',D.extra.nombre+(D.extra.dni?' · DNI/NIE '+D.extra.dni:'')+(D.extra.carnet?' · permiso '+D.extra.carnet:''));
    y+=4;
    y=_pdfSection(doc,mg,cW,y,'PERIODO DEL ALQUILER',...PDFS.P);
    const p=D.periodo;
    fila('Entrega',fmtDMY(p.sd)+' · '+p.st);fila('Devolución',fmtDMY(p.ed)+' · '+p.et+(p.real?' (devolución real)':''));
    if(D.x&&D.x.arch)fila('Historial','Alquiler archivado '+D.x.arch);
  }
  y+=6;
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(...PDFS.T2);
  doc.splitTextToSize('Datos del conductor que tenía el vehículo en el momento de la infracción, según los alquileres registrados en la aplicación.',cW).forEach(l=>{doc.text(l,mg,y+3);y+=3.8;});
  _pdfBrand(doc,'IDENTIFICACIÓN DE CONDUCTOR',[D.matricula||'','Multa del '+fmtDMY(f.date)]);
  _savePDF(doc,_pdfName('Identificacion_conductor',[D.matricula,f.date]));
  }catch(e){uiAlert('Error al generar el PDF de identificación del conductor:\n'+e.message);}
}

// ── PR 10 · Firma en pantalla estampada en los PDF (contrato y actas) ──
// Dibuja los trazos vectoriales de una firma, recortados a su tinta y centrados en el rectángulo (x, y, w, h), sin deformar ni salirse.
function _fiPdfDraw(doc,f,x,y,w,h){
  if(!_fiOk(f))return;
  const r=f.r/1000;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  f.p.forEach(s=>{for(let i=0;i<s.length;i+=2){const px=s[i]/1000,py=s[i+1]/1000/r;x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);}});
  const bw=Math.max(x1-x0,0.004),bh=Math.max(y1-y0,0.004),k=Math.min(w/bw,h/bh);
  const ox=x+(w-bw*k)/2-x0*k,oy=y+(h-bh*k)/2-y0*k;
  const X=v=>ox+v/1000*k,Y=v=>oy+v/1000/r*k;
  doc.setDrawColor(20,24,46);doc.setFillColor(20,24,46);doc.setLineWidth(0.38);
  try{doc.setLineCap('round');doc.setLineJoin('round');}catch(e){}
  f.p.forEach(s=>{
    if(s.length===2){doc.circle(X(s[0]),Y(s[1]),0.2,'F');return;}
    const seg=[];for(let i=2;i<s.length;i+=2)seg.push([X(s[i])-X(s[i-2]),Y(s[i+1])-Y(s[i-1])]);
    doc.lines(seg,X(s[0]),Y(s[1]),[1,1],'S',false);
  });
  doc.setLineWidth(0.2);
}
// Fecha y hora de la firma, pequeña, a la derecha del rótulo de la columna de firma (no pisa la firma ni el nombre)
function _fiPdfFecha(doc,f,xr,yb){
  doc.setFont('helvetica','normal');doc.setFontSize(5.6);doc.setTextColor(...PDFS.T2);
  doc.text('Firmado '+_fiCuando(f.at),xr,yb,{align:'right'});
}

// ── PR 17 · Dibujo de daños en las actas PDF (entrega y devolución) ──
// Dibujo vectorial con jsPDF (sin imágenes ni base64) del mismo coche cenital que la pantalla (lienzo 300 × 480, frontal arriba),
// con las marcas numeradas y, al lado, la leyenda y la lista. Solo se añade si hay alguna marca: sin marcas, el acta sale igual que antes.
function _dnPdfCar(doc,x,y,w,h){
  const X=u=>x+u/300*w,Y=v=>y+v/480*h,K=w/300,M=2.83465;
  const pts=P=>P.map(p=>[X(p[0]),Y(p[1])]);
  const poly=(P,st)=>{const Q=pts(P),seg=[];for(let i=1;i<Q.length;i++)seg.push([Q[i][0]-Q[i-1][0],Q[i][1]-Q[i-1][1]]);doc.lines(seg,Q[0][0],Q[0][1],[1,1],st,true);};
  const bez=(p0,c1,c2,p3,n)=>{const o=[];for(let i=1;i<=(n||10);i++){const t=i/(n||10),a=(1-t)**3,b=3*(1-t)**2*t,c=3*(1-t)*t*t,d=t**3;o.push([a*p0[0]+b*c1[0]+c*c2[0]+d*p3[0],a*p0[1]+b*c1[1]+c*c2[1]+d*p3[1]]);}return o;};
  const quad=(p0,c,p1)=>bez(p0,[p0[0]+2/3*(c[0]-p0[0]),p0[1]+2/3*(c[1]-p0[1])],[p1[0]+2/3*(c[0]-p1[0]),p1[1]+2/3*(c[1]-p1[1])],p1,8);
  try{doc.setLineJoin('round');doc.setLineCap('round');}catch(e){}
  // fondo limpio para imprimir
  doc.setFillColor(255,255,255);doc.setDrawColor(205,205,205);doc.setLineWidth(0.2);doc.roundedRect(x,y,w,h,2,2,'FD');
  // ruedas
  doc.setFillColor(70,74,80);doc.setDrawColor(40,40,40);doc.setLineWidth(0.3);
  [[50,92],[224,92],[50,326],[224,326]].forEach(([u,v])=>doc.roundedRect(X(u),Y(v),26*K,62*K,9*K,9*K,'FD'));
  // retrovisores
  doc.setFillColor(225,227,230);poly([[70,176],[50,170],[46,180],[68,188]],'FD');poly([[230,176],[250,170],[254,180],[232,188]],'FD');
  // carrocería
  let B=[[150,34]];
  B=B.concat(bez([150,34],[104,34],[76,50],[72,92]));B.push([68,200],[68,330]);
  B=B.concat(bez([68,330],[68,392],[84,440],[112,446]));B.push([188,446]);
  B=B.concat(bez([188,446],[216,440],[232,392],[232,330]));B.push([232,200],[228,92]);
  B=B.concat(bez([228,92],[224,50],[196,34],[150,34]));
  doc.setFillColor(236,237,239);doc.setDrawColor(60,60,60);doc.setLineWidth(0.35);poly(B,'FD');
  // capó y maletero
  doc.setDrawColor(130,130,130);doc.setLineWidth(0.2);
  poly([[92,78]].concat(quad([92,78],[150,66],[208,78])),'S');poly([[84,404]].concat(quad([84,404],[150,416],[216,404])),'S');
  // faros y pilotos
  doc.setFillColor(205,208,212);doc.setDrawColor(110,110,110);
  poly([[84,52]].concat(quad([84,52],[98,44],[116,44]),[[112,58]],quad([112,58],[98,58],[88,64])),'FD');
  poly([[216,52]].concat(quad([216,52],[202,44],[184,44]),[[188,58]],quad([188,58],[202,58],[212,64])),'FD');
  doc.roundedRect(X(80),Y(420),34*K,12*K,4*K,4*K,'FD');doc.roundedRect(X(186),Y(420),34*K,12*K,4*K,4*K,'FD');
  // parabrisas y luneta
  doc.setFillColor(190,205,220);doc.setDrawColor(60,60,60);doc.setLineWidth(0.3);
  poly([[84,150]].concat(quad([84,150],[150,134],[216,150]),[[204,196]],quad([204,196],[150,186],[96,196])),'FD');
  poly([[94,318]].concat(quad([94,318],[150,310],[206,318]),[[214,356]],quad([214,356],[150,368],[86,356])),'FD');
  // techo y ventanillas laterales
  doc.setFillColor(222,224,227);doc.roundedRect(X(92),Y(206),116*K,102*K,14*K,14*K,'FD');
  doc.setFillColor(190,205,220);doc.setLineWidth(0.2);
  poly([[78,160],[90,168],[90,306],[76,312]],'FD');poly([[222,160],[210,168],[210,306],[224,312]],'FD');
  // orientación
  doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.setTextColor(90,90,90);
  doc.text('FRONTAL',X(150),Y(22),{align:'center',baseline:'middle'});
  doc.text('TRASERA',X(150),Y(470),{align:'center',baseline:'middle'});
  doc.text('IZQ.',X(26),Y(246),{align:'center',baseline:'middle',angle:90});
  doc.text('DER.',X(274),Y(246),{align:'center',baseline:'middle',angle:-90});
  doc.setLineWidth(0.2);
  return {X:X,Y:Y};
}
// Marca numerada en el PDF. kind: 'ent' (entrega), 'prev' (previo de la entrega) o 'new' (nuevo en la devolución)
function _dnPdfMark(doc,cx,cy,n,kind){
  const r=2.5;
  if(kind==='new'){doc.setFillColor(185,28,28);doc.setDrawColor(120,20,20);}
  else if(kind==='prev'){doc.setFillColor(255,255,255);doc.setDrawColor(30,64,120);}
  else{doc.setFillColor(255,215,0);doc.setDrawColor(20,20,20);}
  doc.setLineWidth(kind==='prev'?0.45:0.3);
  if(kind==='prev'){try{doc.setLineDashPattern([0.7,0.5],0);}catch(e){}}
  doc.circle(cx,cy,r,'FD');
  try{doc.setLineDashPattern([],0);}catch(e){}
  doc.setFont('helvetica','bold');doc.setFontSize(n>9?5.6:6.4);doc.setTextColor(...(kind==='new'?[255,255,255]:kind==='prev'?[30,64,120]:[20,20,20]));
  doc.text(String(n),cx,cy,{align:'center',baseline:'middle'});
  doc.setLineWidth(0.2);
}
// Sección del dibujo de daños dentro del acta. Devuelve la y siguiente.
function _dnPdfSection(doc,b,dev,y,top){
  const E=_dnGet(b,'entrega'),D=dev?_dnGet(b,'devolucion'):[];
  if(!E.length&&!D.length)return y;
  const mg=PDFS.MG,R=210-mg,L=mg+34,INK=PDFS.T,MID=PDFS.T2;
  const items=E.map(m=>({m:m,k:dev?'prev':'ent'})).concat(D.map(m=>({m:m,k:'new'})));
  const dw=50,dh=80;
  const lines=items.map((it,i)=>({it:it,n:i+1,tx:(DN_NOM[it.m.t]||it.m.t)+(it.m.n?' · '+it.m.n:'')}));
  doc.setFont('helvetica','normal');doc.setFontSize(8);
  const txW=R-(L+dw+8)-22;
  lines.forEach(l=>{l.sl=doc.splitTextToSize(l.tx,txW);});
  const head=dev?14:6;
  const need=Math.max(dh+4,head+lines.reduce((s,l)=>s+l.sl.length*3.8+1.6,0)+4);
  if(y+need>PDFS.BOT)y=top();
  doc.setFont('jbm','bold');doc.setFontSize(7.5);doc.setTextColor(...PDFS.P);
  doc.text('DIBUJO DE DAÑOS',L,y);
  doc.setDrawColor(...PDFS.LN);doc.setLineWidth(0.15);doc.line(L+doc.getTextWidth('DIBUJO DE DAÑOS')+3,y-1,R,y-1);
  y+=5;
  const y0=y;
  const c=_dnPdfCar(doc,L,y0,dw,dh);
  items.forEach((it,i)=>_dnPdfMark(doc,c.X(it.m.x*300),c.Y(it.m.y*480),i+1,it.k));
  // leyenda y lista a la derecha
  const lx=L+dw+8;let yy=y0+3;
  const leg=(kx,ky,kind,t)=>{_dnPdfMark(doc,kx,ky-1,'',kind);doc.setFont('helvetica','normal');doc.setFontSize(7.2);doc.setTextColor(...INK);doc.text(t,kx+4,ky);};
  if(dev){
    leg(lx+2.5,yy,'prev','Previo: ya estaba en la entrega ('+E.length+')');yy+=5.5;
    leg(lx+2.5,yy,'new','Nuevo: marcado en la devolución ('+D.length+')');yy+=7;
  }else yy+=1;
  lines.forEach(l=>{
    const hgt=l.sl.length*3.8+1.6;
    if(yy+hgt>PDFS.BOT){ // sigue en otra página (el dibujo ya está en la anterior)
      y=top();yy=y+2;
      doc.setFont('jbm','bold');doc.setFontSize(7.5);doc.setTextColor(...PDFS.P);doc.text('DIBUJO DE DAÑOS (SIGUE)',L,yy);yy+=6;
    }
    const k=l.it.k;
    doc.setFont('jbm','bold');doc.setFontSize(7);doc.setTextColor(...(k==='new'?PDFS.KO:k==='prev'?[30,64,120]:INK));
    doc.text(String(l.n)+(dev?(k==='new'?' NUEVO':' PREVIO'):''),lx,yy);
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...INK);
    doc.text(l.sl,lx+22,yy);
    yy+=hgt;
  });
  return Math.max(y0+dh,yy)+5;
}
