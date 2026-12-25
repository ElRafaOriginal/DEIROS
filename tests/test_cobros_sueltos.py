# Cobros sueltos (#218, Rafael 16/12/2026): en «Cobros y fianza» de la ficha del alquiler cada cobro se apunta por separado (importe + forma de pago + fecha)
# y se SUMA a lo recibido; el campo se vacía. Campo opcional nuevo b.cobros = [{a, m, d}] (detalle de lo recibido): b.abonoReserva sigue siendo
# la cantidad recibida y vale la suma (con una fila «sin detalle» para lo que no explica la lista: alquileres antiguos y ajustes de la fianza).
# Forma de pago en un desplegable. «Todo» / «Solo alquiler», el botón principal «Cobrar X €», «Cobrar» de la lista del coche (abre la ficha) y de
# «Antes de entregar» (formulario dentro de la franja) rellenan lo que falta; nada se guarda sin forma. × borra un cobro; «Quitar cobro» lo quita todo.
# IVA: los cobros con forma y fecha llevan el IVA de su forma en el MES DE SU FECHA (primero cubren el alquiler, luego la fianza); lo sin detalle
# (antiguo, sin forma o sin fecha) va como siempre (prorrateo y Método de pago). Copia v4: viaja dentro del alquiler; lo inválido se descarta.
# Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_cobros_sueltos.py
import sys,os,json,copy
from fractions import Fraction
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;N=H.N
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""
BK="id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return JSON.parse(JSON.stringify(b));}}"
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2'].includes(v.id));
V.forEach(v=>{v.bookings=[];v.finances=[];});BF.length=0;
const v1=V.find(v=>v.id==='v1');v1.vtype='own';
const bk=(id,x)=>Object.assign({id,startDate:'2026-11-10',startTime:'10:00',endDate:'2026-11-13',endTime:'10:00',platform:'sinapp',amount:300,clientName:'PRUEBA '+id,
  finance:[],extras:[],fianza:200,delivered:true,paid:false},x||{});
const add=b=>{v1.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v1.finances.push(e));return b;};
add(bk('K',{payMethod:'bizum'}));                                                            // nuevo: se cobra en tres veces
add(bk('L',{fianza:0,amount:200,abonoReserva:200,cobrado:true,paid:true,payMethod:'transferencia'}));   // antiguo: cantidad recibida sin lista
add(bk('T',{fianza:0,amount:120}));                                                          // «Cobrar» de la lista del coche
add(bk('Z',{fianza:0,amount:80}));                                                           // sin método: hay que elegir forma
add(bk('A',{abonoReserva:300,cobros:[{a:500,m:'efectivo',d:'2026-11-10'}]}));               // lista mayor que lo recibido (fianza devuelta)
add(bk('M',{startDate:'2026-11-28',endDate:'2026-12-03',fianza:100,abonoReserva:400,cobrado:true,paid:true,cobros:[{a:100,m:'bizum',d:'2026-10-30'},{a:300,m:'efectivo',d:'2026-11-28'}]})); // reserva en octubre
add(bk('R',{fianza:0,payMethod:'transferencia',abonoReserva:250,cobrado:false,cobros:[{a:50,m:'tarjeta',d:'2026-12-01'},{a:20,m:'bizum',d:''}]})); // 180 antiguo + tarjeta en diciembre + bizum sin fecha
add(bk('E',{fianza:0,amount:90}));                                                           // «Antes de entregar»
_invalidateRsCache&&_invalidateRsCache();
_saveToCloud=async()=>{};
window.__AL=[];window.alert=m=>{__AL.push(String(m));};window.__CF=[];window.__CFR=true;window.confirm=m=>{__CF.push(String(m));return window.__CFR;};
return true;})()"""
IVA=r"""id=>{const v=V.find(v=>v.id==='v1'),b=v.bookings.find(x=>x.id===id),o={};_ivaBkParts(v,b).forEach(p=>{const k=p.m+' '+(p.pay||'-');o[k]=Math.round(((o[k]||0)+p.amt)*100)/100;});return o;}"""
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=350:pg.wait_for_timeout(ms)
    J(SETUP)
    F=lambda n:N(J("fmtF(%r)"%n))
    def ficha(bid):J("b=>{try{closeSheet()}catch(e){};showBookingById(b)}",bid);W(450)
    def tap(sel,txt=None):
        loc=pg.locator(sel,has_text=txt) if txt else pg.locator(sel)
        try: loc.first.click(timeout=3000)
        except Exception as e: chk(False,'Toque '+sel+' '+str(txt),str(e).split('\n')[0][:140])
        W()
    chip=lambda:N(J("(document.querySelector('#SC .al-s .al-h .chip')||{}).textContent||''")).strip()
    rows=lambda:[N(x) for x in J("[...document.querySelectorAll('#SC .cb-l .al-mv')].map(r=>r.textContent.replace(/\\s+/g,' ').trim())")]
    sel=lambda bid:J("b=>{const s=document.getElementById('cbM_'+b);return s&&s.value?s.options[s.selectedIndex].textContent:''}",bid)
    forma=lambda bid,f:pg.select_option('#cbM_'+bid,label=f)
    err=lambda bid:J("b=>{const e=document.getElementById('cbE_'+b);return e&&!e.hidden?e.textContent:''}",bid)
    print('── 1. Ficha nueva: Nuevo cobro, forma, fecha y atajos ──')
    ficha('K')
    chk(J("document.querySelector('label[for=abonoInput_K]').textContent")=='Nuevo cobro' and J("document.getElementById('abonoInput_K').value")=='','Campo «Nuevo cobro» vacío')
    chk(J("document.getElementById('cbM_K').tagName")=='SELECT' and J("[...document.querySelectorAll('#cbM_K option')].map(b=>b.textContent)")==['Elegir…','Efectivo','Bizum','Transferencia','Tarjeta','Plataforma'],'Desplegable con las 5 formas de pago')
    chk(sel('K')=='Bizum','Forma propuesta = la del alquiler (Bizum)',sel('K'))
    chk(J("document.getElementById('cbD_K').value")=='2026-11-20','Fecha del cobro = hoy')
    at=[N(x) for x in J("[...document.querySelectorAll('#SC .al-cq button')].map(b=>b.textContent.replace(/\\s+/g,' ').trim())")]
    chk(at[:2]==['Todo '+F(500),'Solo alquiler '+F(300)],'Atajos con lo que falta: Todo 500 € y Solo alquiler 300 €',at)
    chk(J("[...document.querySelectorAll('#cbM_K,#SC .al-in button,#SC .al-cq button,#cbD_K')].every(b=>b.getBoundingClientRect().height>=44)"),'Desplegable, Guardar, atajos y fecha ≥ 44 px')
    chk(J("['cbM_K','cbD_K'].every(i=>document.getElementById(i).getBoundingClientRect().right<=390)"),'Forma y fecha caben en 390 px')
    chk(rows()==[],'Sin cobros: no hay lista')
    if H.CAPTURAS:
        os.makedirs(H.CAPTURAS,exist_ok=True)
        J("document.querySelector('#SC .al-s .al-h').scrollIntoView({block:'start'})");W(300);pg.screenshot(path=os.path.join(H.CAPTURAS,'cobros-00-nuevo-cobro.png'))
    print('── 2. Primer cobro: 100 € en efectivo ──')
    pg.fill('#abonoInput_K','100');forma('K','Efectivo');tap('#SC .al-in button')
    b=J(BK,'K')
    chk(b['abonoReserva']==100 and b['cobros']==[{'a':100,'m':'efectivo','d':'2026-11-20'}] and b['cobrado'] is False,'Guardar: recibido 100 y un cobro {100, efectivo, hoy}',[b.get('abonoReserva'),b.get('cobros')])
    chk(J("document.getElementById('abonoInput_K').value")=='' and chip().endswith('Parcial') and sel('K')=='Efectivo','Campo vacío, «Parcial» y la forma propuesta pasa a Efectivo (la última)')
    chk(rows()==['Efectivo20/11/2026+'+F(100)+'×'],'Lista: un cobro',rows())
    print('── 3. Segundo cobro: 150 € por Bizum con fecha anterior ──')
    pg.fill('#abonoInput_K','150');forma('K','Bizum');pg.fill('#cbD_K','2026-11-18');tap('#SC .al-in button')
    b=J(BK,'K')
    chk(b['abonoReserva']==250 and b['cobros'][1]=={'a':150,'m':'bizum','d':'2026-11-18'},'Se suma: recibido 250 y el cobro con su fecha',b.get('cobros'))
    chk(len(rows())==2 and 'lleva IVA' in rows()[1],'Lista: dos cobros (el de Bizum «lleva IVA»)',rows())
    chk(N(J("(document.querySelector('#SC .al-pd b')||{}).textContent"))==F(50),'Falta por cobrar 50 €')
    print('── 4. Validaciones ──')
    j0=json.dumps(J(BK,'K'));tap('#SC .al-in button')
    chk('importe' in err('K') and json.dumps(J(BK,'K'))==j0,'Sin importe: aviso y nada cambia',err('K'))
    ficha('Z');pg.fill('#abonoInput_Z','80');tap('#SC .al-in button')
    chk(sel('Z')=='' and 'forma' in err('Z') and 'cobros' not in J(BK,'Z'),'Sin forma propuesta (alquiler sin método): «Elige la forma de pago» y no guarda',err('Z'))
    forma('Z','Transferencia');chk(err('Z')=='','Al elegir forma se quita el aviso')
    print('── 5. «Todo» rellena lo que falta (50 + fianza 200) ──')
    ficha('K');tap('#SC .al-cq button','Todo')
    chk(J("document.getElementById('abonoInput_K').value")=='250' and J(BK,'K')['abonoReserva']==250,'«Todo» rellena 250 y no guarda solo')
    forma('K','Tarjeta');tap('#SC .al-in button')
    b=J(BK,'K')
    chk(b['abonoReserva']==500 and b['cobrado'] is True and len(b['cobros'])==3 and chip().endswith('Cobrado'),'Guardar: recibido 500 (alquiler + fianza) y «Cobrado»',b.get('abonoReserva'))
    chk(J("document.querySelectorAll('#SC .al-cq button').length")==0 and 'Quitar cobro' in J("document.querySelector('#SC .al-cq').textContent"),'Sin nada que falte: no hay atajos (solo «Quitar cobro»)')
    chk('K' not in [r['b']['id'] for r in J("_porCobrar()")['rows']],'Fuera de «Por cobrar»')
    print('── 6. IVA por forma y mes del cobro ──')
    chk(J(IVA,'K')=={'2026-11 efectivo':100,'2026-11 bizum':150,'2026-11 tarjeta':50},'Lo cobrado del alquiler (300): 100 efectivo + 150 Bizum + 50 tarjeta (el resto de la tarjeta es fianza)',J(IVA,'K'))
    iv=J(IVA,'M')
    chk(iv=={'2026-10 bizum':100,'2026-11 efectivo':200},'Reserva cobrada en octubre: su IVA (Bizum 100) va a octubre aunque el alquiler sea de nov–dic; el efectivo cubre los 200 restantes en noviembre y lo demás es fianza',iv)
    iv=J(IVA,'R');pr=J("(()=>{const v=V[0],b=v.bookings.find(x=>x.id==='R'),o={};const W=_cbIvaW(b,_bkCobro(b).cub);return Math.round(W.r*1e6)/1e6})()")
    chk(abs(pr-(200/250))<1e-6 and iv.get('2026-12 tarjeta')==50 and iv.get('2026-11 transferencia')==200 and len(iv)==2,'Antiguo 180 + Bizum sin fecha 20 (como siempre: prorrateo y Método de pago = transferencia, 200) + tarjeta 50 en diciembre',iv)
    m10=J("_ivaMes('2026-10')");m12=J("_ivaMes('2026-12')")
    chk(abs(m10['mix']-round(100*21/121,2))<0.006 and abs(m12['mix']-round(50*21/121,2))<0.006,'Tarjeta IVA de Negocio: octubre lleva el IVA de la reserva (17,36) y diciembre el de la tarjeta (8,68)',(m10,m12))
    chk('Método de pago' not in J("document.getElementById('SC').textContent"),'Todo lo cobrado tiene forma: no sale la sección «Método de pago»')
    if H.CAPTURAS:
        os.makedirs(H.CAPTURAS,exist_ok=True)
        J("document.querySelector('#SC .al-s .al-h').scrollIntoView({block:'start'})");W(300);pg.screenshot(path=os.path.join(H.CAPTURAS,'cobros-01-tres-cobros.png'))
    print('── 7. × borra un cobro ──')
    J("__CF=[]");pg.locator('#SC .cb-l .al-mv').nth(1).locator('button').click();W()
    b=J(BK,'K');cf=J("__CF")
    chk(len(cf)==1 and F(150) in N(cf[0]) and F(350) in N(cf[0]) and b['abonoReserva']==350 and [x['m'] for x in b['cobros']]==['efectivo','tarjeta'],'× del cobro de Bizum: una confirmación, recibido 350 y quedan efectivo y tarjeta',cf)
    J("__CF=[];__CFR=false");j0=json.dumps(J(BK,'K'));pg.locator('#SC .cb-l .al-mv').nth(0).locator('button').click();W()
    chk(json.dumps(J(BK,'K'))==j0,'Cancelar la confirmación: nada cambia');J("__CFR=true")
    print('── 8. «Quitar cobro» lo quita todo ──')
    J("__CF=[]");tap('#SC button','Quitar cobro')
    b=J(BK,'K');chk(b['abonoReserva']==0 and 'cobros' not in b and chip().endswith('Pendiente') and rows()==[],'Recibido 0, sin lista y «Pendiente»',b.get('cobros'))
    print('── 9. Alquiler antiguo (cantidad sin lista) ──')
    j0=json.dumps(J(BK,'L'));iv0=J(IVA,'L');ficha('L')
    chk(rows()==['Cobro anteriorSin fecha · forma del alquiler: transferencia+'+F(200)+'×'],'Se ve como «Cobro anterior» con la forma del alquiler',rows())
    chk(json.dumps(J(BK,'L'))==j0 and iv0=={'2026-11 transferencia':200},'Abrir la ficha no cambia sus datos y el IVA es el de siempre',iv0)
    chk('Método de pago' in J("document.getElementById('SC').textContent"),'Sin forma en lo cobrado: sigue la sección «Método de pago»')
    pg.fill('#abonoInput_L','50');forma('L','Efectivo');tap('#SC .al-in button')
    b=J(BK,'L');chk(b['abonoReserva']==250 and b['cobros']==[{'a':50,'m':'efectivo','d':'2026-11-20'}],'Un cobro nuevo se añade sin reescribir el anterior (lista solo con el nuevo)',b.get('cobros'))
    if H.CAPTURAS:
        J("document.querySelector('#SC .al-s .al-h').scrollIntoView({block:'start'})");W(300);pg.screenshot(path=os.path.join(H.CAPTURAS,'cobros-02-antiguo-mas-uno.png'))
    chk(len(rows())==2 and rows()[0].startswith('Sin detalle') and J(IVA,'L')=={'2026-11 transferencia':200},'Lista: «Sin detalle» 200 + efectivo 50; el IVA del alquiler (200) sigue en transferencia',[rows(),J(IVA,'L')])
    print('── 10. «Cobrar» de la lista del coche: abre la ficha con el importe ──')
    J("closeSheet();openV('v1')");W(600)
    tap('#PC .fl-bk:has-text("PRUEBA T") .ck-a button','Cobrar');W(300)
    chk('PRUEBA T' in J("document.getElementById('SC').textContent") and J("document.getElementById('abonoInput_T').value")=='120' and 'cobros' not in J(BK,'T') and not J(BK,'T').get('abonoReserva'),'«Cobrar» abre la ficha del alquiler con 120 en el importe y no guarda nada',J(BK,'T').get('abonoReserva'))
    chk(J("(()=>{const r=document.getElementById('abonoInput_T').getBoundingClientRect();return r.top>=0&&r.bottom<=844})()"),'El importe queda a la vista')
    forma('T','Bizum');tap('#SC .al-in button')
    b=J(BK,'T');chk(b['abonoReserva']==120 and b['cobros']==[{'a':120,'m':'bizum','d':'2026-11-20'}] and b['cobrado'] is True,'Guardar: un cobro Bizum de 120 y «Cobrado»',b.get('cobros'))
    print('── 10b. «Antes de entregar»: formulario dentro de la franja ──')
    J("closeSheet();openV('v1');_fxDeliver('E')");W(600);pg.fill('#fxKm','12345')
    tap('#fxPre button','Cobrar')
    chk(J("document.getElementById('abonoInput_E').value")=='90' and J("!!document.querySelector('#fxPreCb #cbM_E')") and 'cobros' not in J(BK,'E'),'«Cobrar» abre «Nuevo cobro» en la franja con 90 y no guarda')
    if H.CAPTURAS:
        J("document.getElementById('fxPre').scrollIntoView({block:'start'})");W(300);pg.screenshot(path=os.path.join(H.CAPTURAS,'cobros-03-antes-de-entregar.png'))
    tap('#fxPreCb button','Guardar')
    chk('forma' in err('E') and 'cobros' not in J(BK,'E'),'Sin forma no guarda',err('E'))
    forma('E','Efectivo');tap('#fxPreCb button','Guardar')
    b=J(BK,'E');chk(b['abonoReserva']==90 and b['cobros']==[{'a':90,'m':'efectivo','d':'2026-11-20'}],'Guardar: cobro de 90 en efectivo',b.get('cobros'))
    chk(J("document.getElementById('fxKm').value")=='12345' and 'Alquiler cobrado' in J("document.getElementById('fxPre').textContent") and J("document.getElementById('fxPreCb').innerHTML")=='','Sigue la hoja de entrega (km escritos) y la franja dice «Alquiler cobrado»')
    J("closeSheet()")
    print('── 11. Lista mayor que lo recibido (fianza devuelta) ──')
    ficha('A');r=rows()
    chk(r[0]==N('Ajuste de lo recibidoFianza devuelta o corregida−'+F(200)) and len(r)==2,'Fila «Ajuste de lo recibido −200» sin ×',r)
    chk(N(J("[...document.querySelectorAll('#SC .al-sp > div')].map(d=>d.textContent).join('|')")).count(F(300))>=2,'Recibido sigue siendo 300 (abonoReserva)')
    print('── 12. Botón principal «Cobrar X €» rellena ──')
    J("(()=>{const b=V[0].bookings.find(x=>x.id==='Z');b.returned=true;})()");ficha('Z')
    pri=J("(document.querySelector('#SC .al-pri')||{}).textContent||''").strip()
    if pri.startswith('Cobrar'):
        tap('#SC .al-pri');chk(J("document.getElementById('abonoInput_Z').value")=='80' and 'cobros' not in J(BK,'Z'),'«Cobrar 80 €» rellena el importe y no guarda solo')
    else: chk(False,'Botón principal «Cobrar»',pri)
    print('── 13. Copia v4 y normalización ──')
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    gb=lambda o,i:[x for v in o['vehicles'] for x in v['bookings'] if x['id']==i][0]
    chk(gb(bo,'L').get('cobros')==[{'a':50,'m':'efectivo','d':'2026-11-20'}] and ','.join(bo)=='version,exportedAt,vehicles,bizFinances,owners,clients,recurring,quotes,settings,fines,ownerClosings,company,photos' and J("_validateBackup(_backupObject())")=='','La copia lleva cobros dentro del alquiler, mismas claves y válida')
    antes={i:J(BK,i) for i in ('L','T','A','M','R')}
    J(IMP,bo);W(1800)
    chk(all(J(BK,i)==antes[i] for i in antes),'Importarla devuelve los alquileres idénticos',J("window.__AL"))
    old=copy.deepcopy(bo)
    for v in old['vehicles']:
        for x in v['bookings']:x.pop('cobros',None)
    J("o=>{window.__OLD=o}",old);chk(J("_validateBackup(__OLD)")=='','Copia antigua sin cobros: válida')
    J(IMP,old);W(1800)
    chk(not J("window.__AL.length") and 'cobros' not in J(BK,'L') and J(BK,'L')['abonoReserva']==250,'Importarla: sin lista y la misma cantidad recibida',J("window.__AL"))
    mal=copy.deepcopy(bo)
    gb(mal,'L')['cobros']=[{'a':50,'m':'cheque','d':'ayer'},{'a':-5,'m':'bizum','d':'2026-11-01'},{'a':'10','m':'bizum'},{'a':20.004,'m':'tarjeta','d':'2026-11-02'}]
    gb(mal,'T')['cobros']='120 en efectivo'
    J("o=>{window.__MAL=o}",mal);chk(J("_validateBackup(__MAL)")=='','Copia con cobros inválidos: no se rechaza')
    J(IMP,mal);W(1800)
    chk(J(BK,'L').get('cobros')==[{'a':50,'m':'','d':''},{'a':20,'m':'tarjeta','d':'2026-11-02'}] and 'cobros' not in J(BK,'T') and J(BK,'L')['abonoReserva']==250 and J(BK,'T')['abonoReserva']==120,
        'Se descarta lo inválido (importe negativo o no numérico, no es lista); forma o fecha desconocidas quedan vacías; lo recibido no cambia',[J(BK,'L').get('cobros'),J(BK,'T').get('cobros')])
    br.close()
H.fin()
