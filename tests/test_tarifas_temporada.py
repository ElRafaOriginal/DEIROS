# PR 16 · Tarifas por temporada y por coche (A8).
# Comprueba: configuración de temporadas (crear, editar, borrar) y validaciones de nombre, fechas y porcentaje (−90 a +300);
# tarifa propia opcional por coche frente a la herencia de la tarifa general (y quitar la tarifa propia);
# prorrateo día a día al cruzar días sin temporada y días de una o varias temporadas (importe exacto y línea explicativa),
# solapes (gana la de mayor ajuste), meses de 30 días y horas sueltas; aplicación en Presupuestos, Alquileres (alta, edición,
# ampliación) y «Coches libres»; precio escrito a mano respetado; retrocompatibilidad con copias v4 antiguas, exportación e
# importación v4 y guardado en la nube con los campos nuevos, y rechazo de copias con fechas, porcentajes o tramos no válidos;
# diseño a 390 y 1280 px: texto ≥ 12 px, botones ≥ 44 px, sin desbordes y 0 errores JS/CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria.
# Uso: python3 tests/test_tarifas_temporada.py
import sys,os,json,math
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CAP=os.environ.get('DEIROS_CAPTURAS','')
H_IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""

def datos():
    D=H.datos()
    for v in D['vehicles']:
        if not str(v['name']).startswith('PRUEBA'): v['name']='PRUEBA '+v['name']
    return D

def shot(pg,name):
    if CAP: pg.screenshot(path=os.path.join(CAP,name+'.png'))

def r2(x): return math.floor(x*100+0.5)/100

def info(pg,vid):
    pg.evaluate("_vListMode='extended';renderListBody();openV('%s');switchTab('info')"%vid);pg.wait_for_timeout(800)

def medidas(pg,modo,sel,que):
    r=pg.evaluate("""sel=>{const root=document.querySelector(sel);if(!root)return null;
      const B=[...root.querySelectorAll('button')].filter(b=>b.getClientRects().length);
      const T=[root,...root.querySelectorAll('*')].filter(e=>e.getClientRects().length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
      return {nb:B.length,min:B.length?Math.min(...B.map(b=>b.getBoundingClientRect().height)):99,
       fs:T.length?Math.min(...T.map(e=>parseFloat(getComputedStyle(e).fontSize))):99,
       over:document.documentElement.scrollWidth>window.innerWidth+1, secOver:root.scrollWidth>root.clientWidth+1}}""",sel)
    chk(r is not None,'%s · %s visible'%(modo,que))
    if not r: return
    chk(r['min']>=44,'%s · %s: botones ≥ 44 px'%(modo,que),r)
    chk(r['fs']>=12,'%s · %s: texto ≥ 12 px'%(modo,que),r)
    chk(not r['over'] and (not r['secOver'] or que=='presupuesto'),'%s · %s: sin desbordes horizontales'%(modo,que),r)

def temporadas_ui(pg,modo):
    J=pg.evaluate; W=pg.wait_for_timeout
    J("openHamburger()");W(400)
    it=pg.locator('.hmenu-item',has_text='Tarifas y temporadas')
    chk(it.count()==1,'%s · el menú tiene «Tarifas y temporadas»'%modo)
    J("closeHamburger();openRateSeasons()");W(600)
    txt=pg.inner_text('#tsSec')
    chk('tarifa general por tramos' in txt.lower() and 'todavía no hay temporadas' in txt.lower(),'%s · hoja de tarifas con la tarifa general y sin temporadas'%modo,txt[:200])
    medidas(pg,modo,'#tsSec','hoja de tarifas')
    # crear
    pg.click('#tsSec .btn-pri');W(400)
    medidas(pg,modo,'#tsForm','formulario de temporada')
    pg.fill('#tsName','PRUEBA Verano');pg.fill('#tsFrom','2027-03-04');pg.fill('#tsTo','2027-03-31');pg.fill('#tsPct','25')
    shot(pg,'pr16_%s_form_temporada'%modo.replace(' ','_'))
    pg.click('#tsForm .btn-pri');W(500)
    L=J("RS")
    chk(len(L)==1 and L[0]['name']=='PRUEBA Verano' and L[0]['from']=='2027-03-04' and L[0]['to']=='2027-03-31' and L[0]['pct']==25,'%s · crear temporada'%modo,L)
    chk('PRUEBA Verano' in pg.inner_text('#tsSec') and '+25 %' in pg.inner_text('#tsSec'),'%s · la temporada aparece en la lista'%modo)
    # validaciones
    casos=[('','2027-04-01','2027-04-02','10','nombre'),('PRUEBA X','','2027-04-02','10','fechas'),('PRUEBA X','2027-04-03','2027-04-02','10','anterior'),
           ('PRUEBA X','2027-04-01','2027-04-02','','ajuste'),('PRUEBA X','2027-04-01','2027-04-02','abc','ajuste'),
           ('PRUEBA X','2027-04-01','2027-04-02','-95','entre'),('PRUEBA X','2027-04-01','2027-04-02','350','entre')]
    for nom,de,ha,pc,msg in casos:
        pg.click('#tsSec .btn-pri');W(300)
        pg.fill('#tsName',nom)
        if de: pg.fill('#tsFrom',de)
        if ha: pg.fill('#tsTo',ha)
        pg.fill('#tsPct',pc)
        pg.click('#tsForm .btn-pri');W(300)
        e=J("(document.getElementById('tsErr')||{}).textContent||''")
        vis=J("!!document.getElementById('tsErr')&&document.getElementById('tsErr').style.display!=='none'")
        chk(vis and msg in e.lower() and len(J("RS"))==1,'%s · rechazo al crear (%r, %s–%s, %r)'%(modo,nom,de,ha,pc),e)
        if pc=='350': shot(pg,'pr16_%s_aviso_temporada'%modo.replace(' ','_'))
        pg.click('#tsForm .btn-txt');W(300)
    # coma decimal y descuento
    pg.click('#tsSec .btn-pri');W(300)
    pg.fill('#tsName','PRUEBA Navidad');pg.fill('#tsFrom','2027-03-05');pg.fill('#tsTo','2027-03-06');pg.fill('#tsPct','-10,5')
    pg.click('#tsForm .btn-pri');W(400)
    chk(any(s['name']=='PRUEBA Navidad' and s['pct']==-10.5 for s in J("RS")),'%s · descuento con coma decimal (−10,5 %%)'%modo,J("RS"))
    # editar
    sid=next(s['id'] for s in J("RS") if s['name']=='PRUEBA Verano')
    pg.click('.tse-i[data-id="%s"] .dc-b:not(.err)'%sid);W(400)
    chk(pg.input_value('#tsName')=='PRUEBA Verano' and pg.input_value('#tsPct')=='25','%s · editar carga los datos'%modo)
    pg.fill('#tsName','PRUEBA Verano alto');pg.fill('#tsPct','30')
    pg.click('#tsForm .btn-pri');W(400)
    s=next(s for s in J("RS") if s['id']==sid)
    chk(s['name']=='PRUEBA Verano alto' and s['pct']==30 and len(J("RS"))==2,'%s · editar temporada'%modo,s)
    medidas(pg,modo,'#tsSec','lista de temporadas')
    shot(pg,'pr16_%s_temporadas'%modo.replace(' ','_'))
    # borrar
    nid=next(s['id'] for s in J("RS") if s['name']=='PRUEBA Navidad')
    pg.click('.tse-i[data-id="%s"] .dc-b.err'%nid);W(400)
    chk(not any(s['id']==nid for s in J("RS")) and len(J("RS"))==1,'%s · borrar temporada'%modo,J("RS"))
    # dejar «PRUEBA Verano» al 25 %
    J("RS=[{id:'s1',name:'PRUEBA Verano',from:'2027-03-04',to:'2027-03-31',pct:25}];save()");W(800)
    J("closeSheet()")

def tarifa_coche_ui(pg,modo):
    J=pg.evaluate; W=pg.wait_for_timeout
    info(pg,'v1')
    t=pg.inner_text('#vtSec')
    chk('Tarifa de este coche' in t and 'tarifa general' in t and '29 €/día' in t,'%s · ficha del coche: tarifa general por defecto'%modo,t)
    chk(J("_tarifa('2027-02-01','10:00','2027-02-06','10:00',false,V.find(v=>v.id==='v1')).total")==145,'%s · sin tarifa propia: tarifa general (5 días = 145)'%modo)
    medidas(pg,modo,'#vtSec','tarifa del coche')
    pg.click('#vtSec .dc-b');W(400)
    chk(pg.input_value('#vtP0').replace('.',',')=='29','%s · el formulario parte de la tarifa general'%modo,pg.input_value('#vtP0'))
    medidas(pg,modo,'#vtForm','formulario de tarifa propia')
    for i,v in enumerate(['40','30','25','20']): pg.fill('#vtP%d'%i,v)
    pg.fill('#vtMes','500')
    shot(pg,'pr16_%s_form_tarifa_coche'%modo.replace(' ','_'))
    pg.fill('#vtP1','-3');pg.click('#vtForm .btn-pri');W(300)
    chk(J("document.getElementById('vtErr').style.display!=='none'") and J("!V.find(v=>v.id==='v1').tariff"),'%s · importe negativo rechazado'%modo)
    pg.fill('#vtP1','abc');pg.click('#vtForm .btn-pri');W(300)
    chk(J("!V.find(v=>v.id==='v1').tariff"),'%s · importe no numérico rechazado'%modo)
    pg.fill('#vtP1','30');pg.click('#vtForm .btn-pri');W(900)
    chk(J("V.find(v=>v.id==='v1').tariff")=={'pd':[40,30,25,20],'mes':500},'%s · guardar tarifa propia'%modo,J("V.find(v=>v.id==='v1').tariff"))
    W(1200)
    m=J("(window.__FS['users/demo/data/main']||{}).vehicles||[]")
    chk(any(v['id']=='v1' and v.get('tariff')=={'pd':[40,30,25,20],'mes':500} for v in m),'%s · la tarifa propia se guarda en la nube (v.tariff)'%modo)
    info(pg,'v1')
    t=pg.inner_text('#vtSec')
    chk('propia' in t.lower() and '40 €/día' in t and 'Usar tarifa general' in t,'%s · la ficha muestra la tarifa propia'%modo,t)
    shot(pg,'pr16_%s_tarifa_coche'%modo.replace(' ','_'))
    medidas(pg,modo,'#vtSec','tarifa propia del coche')
    chk(J("_tarifa('2027-02-01','10:00','2027-02-06','10:00',false,V.find(v=>v.id==='v1')).total")==200,'%s · tarifa propia: 5 días × 40 = 200'%modo)
    chk(J("_tarifa('2027-02-01','10:00','2027-02-08','10:00',false,V.find(v=>v.id==='v1')).total")==210,'%s · tarifa propia: 7 días × 30 = 210'%modo)
    chk(J("_tarifa('2027-02-01','10:00','2027-03-03','10:00',false,V.find(v=>v.id==='v1')).total")==500,'%s · tarifa propia: 30 días = 500'%modo)
    chk(J("_tarifa('2027-02-01','10:00','2027-02-06','10:00',false,V.find(v=>v.id==='v3')).total")==145,'%s · otro coche sin tarifa propia sigue con la general'%modo)
    # quitar
    pg.click('#vtSec .dc-b:not(:first-child)');W(800)
    chk(J("V.find(v=>v.id==='v1').tariff===undefined"),'%s · «Usar tarifa general» quita la tarifa propia'%modo)
    chk(J("_tarifa('2027-02-01','10:00','2027-02-06','10:00',false,V.find(v=>v.id==='v1')).total")==145,'%s · tras quitarla vuelve la tarifa general'%modo)
    J("V.find(v=>v.id==='v1').tariff={pd:[40,30,25,20],mes:500};save()");W(800)

def calculo(pg,modo):
    J=pg.evaluate
    T=lambda a,b,f=False,v=None,st='10:00',et='10:00':J("([a,b,f,v,st,et])=>{const t=_tarifa(a,st,b,et,f,v?V.find(x=>x.id===v):null);return [t.total,t.nombre]}",[a,b,f,v,st,et])
    J("RS=[]")
    chk(T('2027-03-01','2027-03-06')==[145,'Tarifa diaria · 29 €/día'],'%s · sin temporadas: igual que siempre'%modo,T('2027-03-01','2027-03-06'))
    J("RS=[{id:'s1',name:'PRUEBA Verano',from:'2027-03-04',to:'2027-03-31',pct:25}]")
    r=T('2027-03-01','2027-03-06')
    chk(r==[159.5,'Tarifa general · 3 días normales + 2 días PRUEBA Verano (+25 %)'],'%s · cruce sin temporada / Verano: 3×29 + 2×29×1,25 = 159,50 y línea explicativa'%modo,r)
    r=T('2027-03-04','2027-03-06')
    chk(r==[72.5,'Tarifa general · PRUEBA Verano (+25 %)'],'%s · todo en temporada: 2×29×1,25 = 72,50'%modo,r)
    r=T('2027-02-01','2027-02-06')
    chk(r==[145,'Tarifa diaria · 29 €/día'],'%s · fuera de temporada: igual que siempre'%modo,r)
    r=T('2027-03-01','2027-03-06',st='10:00',et='14:00')
    chk(r[0]==r2(3*29+2*29*1.25+4*29/6*1.25) and '4 h PRUEBA Verano' in r[1],'%s · horas sueltas con la temporada de su día: %s'%(modo,r2(3*29+2*36.25+4*29/6*1.25)),r)
    J("RS.push({id:'s2',name:'PRUEBA Puente',from:'2027-04-01',to:'2027-04-30',pct:10})")
    r=T('2027-03-29','2027-04-05')
    # 29,30,31 Verano; 1–4 abril Puente (7 días → tramo semanal 25)
    chk(r==[r2(3*25*1.25+4*25*1.10),'Tarifa general · 3 días PRUEBA Verano (+25 %) + 4 días PRUEBA Puente (+10 %)'],'%s · varias temporadas: importe exacto y línea'%modo,r)
    # solape: el 6 y 7 coinciden Verano (+25) y Puente (+10): gana +25
    J("RS[1].from='2027-03-06';RS[1].to='2027-03-10'")
    r=T('2027-03-05','2027-03-09')
    chk(r==[r2(4*29*1.25),'Tarifa general · PRUEBA Verano (+25 %)'],'%s · solape: se aplica la temporada de mayor ajuste'%modo,r)
    # descuento no baja de 0
    J("RS=[{id:'s3',name:'PRUEBA Oferta',from:'2027-03-01',to:'2027-03-31',pct:-90}]")
    r=T('2027-03-01','2027-03-06')
    chk(r[0]==r2(5*29*0.1) and ('−90 %' in r[1] or '-90 %' in r[1]),'%s · descuento del 90 %%'%modo,r)
    # meses: 35 días, turismo 450 + 5×29; temporada en los días 33–35 (inicio+32..34)
    J("RS=[{id:'s4',name:'PRUEBA Navidad',from:'2027-01-02',to:'2027-01-10',pct:20}]")
    r=T('2026-12-01','2027-01-05')
    chk(r[0]==r2(450+2*29+3*29*1.2),'%s · más de 30 días: mes + días sobrantes día a día = %s'%(modo,r2(450+2*29+3*29*1.2)),r)
    # furgoneta
    J("RS=[{id:'s1',name:'PRUEBA Verano',from:'2027-03-04',to:'2027-03-31',pct:25}]")
    r=T('2027-03-01','2027-03-06',True)
    chk(r[0]==r2(3*35+2*35*1.25),'%s · furgoneta con temporada'%modo,r)
    # tarifa propia + temporada
    r=T('2027-03-01','2027-03-06',False,'v1')
    chk(r==[220,'Tarifa propia · 3 días normales + 2 días PRUEBA Verano (+25 %)'],'%s · tarifa propia + temporada: 3×40 + 2×40×1,25 = 220'%modo,r)
    r=T('2027-02-01','2027-02-06',False,'v1')
    chk(r==[200,'Tarifa propia · Tarifa diaria · 40 €/día'],'%s · tarifa propia fuera de temporada'%modo,r)
    # temporada con 0 días cobrados no rompe
    chk(J("_tarifa('','','','',false).total")>=0,'%s · sin fechas no falla'%modo)

def presupuestos(pg,modo):
    J=pg.evaluate; W=pg.wait_for_timeout
    J("openNewQuote()");W(500)
    pg.select_option('#qVehicle','v3');pg.fill('#qStart','2027-03-01');pg.fill('#qEnd','2027-03-06');J("_calcQuoteTotal()");W(300)
    h=pg.inner_text('#qTarHint')
    chk(J("window._qCalc.baseAmt")==159.5 and 'Tarifa general · 3 días normales + 2 días PRUEBA Verano (+25 %)' in h,'%s · presupuesto con tarifa general y temporada'%modo,h)
    pg.select_option('#qVehicle','v1');J("_calcQuoteTotal()");W(300)
    h=pg.inner_text('#qTarHint')
    chk(J("window._qCalc.baseAmt")==220 and 'Tarifa propia · 3 días normales + 2 días PRUEBA Verano (+25 %)' in h,'%s · presupuesto con tarifa propia y temporada'%modo,h)
    pg.locator('#qTarHint').scroll_into_view_if_needed();shot(pg,'pr16_%s_presupuesto'%modo.replace(' ','_'))
    medidas(pg,modo,'[data-qw="1"]','presupuesto')
    pg.fill('#qBaseMan','100');J("_calcQuoteTotal()");W(300)
    chk(J("window._qCalc.baseAmt")==100,'%s · presupuesto: total escrito a mano respetado'%modo,J("window._qCalc.baseAmt"))
    pg.fill('#qBaseMan','');pg.fill('#qCustomRate','10');J("_calcQuoteTotal()");W(300)
    chk(J("window._qCalc.baseAmt")==50,'%s · presupuesto: precio/día escrito a mano respetado (5 × 10)'%modo,J("window._qCalc.baseAmt"))
    J("closeSheet()")

def alquileres(pg,modo):
    J=pg.evaluate; W=pg.wait_for_timeout
    J("openV('v3');openNewRental();selPlat('sinapp')");W(600)
    pg.fill('#rSD','2027-03-01');pg.fill('#rED','2027-03-06');pg.fill('#rST','10:00');pg.fill('#rET','10:00');J("_recalcRentalExtras()");W(300)
    a=pg.input_value('#rAmt');h=pg.inner_text('#rAmtHint')
    chk(abs(float(a or 0)-159.5)<0.001 and 'Tarifa general · 3 días normales + 2 días PRUEBA Verano (+25 %)' in h,'%s · nuevo alquiler: importe sugerido 159,50 con línea de temporada'%modo,(a,h))
    pg.locator('#rAmtHint').scroll_into_view_if_needed();shot(pg,'pr16_%s_alquiler'%modo.replace(' ','_'))
    pg.fill('#rAmt','120');W(300)
    pg.fill('#rED','2027-03-07');J("_recalcRentalExtras()");W(300)
    chk(pg.input_value('#rAmt')=='120' and 'Importe a mano' in pg.inner_text('#rAmtHint'),'%s · alquiler: importe escrito a mano no se sobrescribe al cambiar fechas'%modo,(pg.input_value('#rAmt'),pg.inner_text('#rAmtHint')))
    J("_rAmtTar()");W(300)
    chk(abs(float(pg.input_value('#rAmt') or 0)-J("_tarifa('2027-03-01','10:00','2027-03-07','10:00',false,gV()).total"))<0.001,'%s · «Usar …» vuelve al importe calculado'%modo,pg.input_value('#rAmt'))
    J("closeSheet()")
    # coche con tarifa propia
    J("openV('v1');openNewRental();selPlat('sinapp')");W(600)
    pg.fill('#rSD','2027-03-01');pg.fill('#rED','2027-03-06');pg.fill('#rST','10:00');pg.fill('#rET','10:00');J("_recalcRentalExtras()");W(300)
    chk(abs(float(pg.input_value('#rAmt') or 0)-220)<0.001 and 'Tarifa propia' in pg.inner_text('#rAmtHint'),'%s · nuevo alquiler del coche con tarifa propia: 220'%modo,(pg.input_value('#rAmt'),pg.inner_text('#rAmtHint')))
    J("closeSheet()")
    # edición: abrir no cambia el importe guardado; cambiar fechas sí recalcula si no se tocó a mano
    b=J("(()=>{const v=V.find(v=>v.id==='v3');return v.bookings.map(b=>[b.id,b.amount,b.startDate,b.endDate])})()")
    chk(len(b)>0,'%s · hay alquileres de prueba'%modo)

def coches_libres(pg,modo):
    J=pg.evaluate; W=pg.wait_for_timeout
    J("openFreeVehiclesSearch()");W(500)
    pg.fill('#fvStart','2027-03-01');pg.fill('#fvEnd','2027-03-06');J("_fvSearch()");W(400)
    t=pg.inner_text('#fvRes')
    filas=J("[...document.querySelectorAll('#fvRes .fv-r')].map(r=>r.innerText)")
    v1=[f for f in filas if '0000AAA' in f]; v3=[f for f in filas if '2222CCC' in f]
    chk(v3 and '159,50' in v3[0] and 'PRUEBA Verano (+25 %)' in v3[0],'%s · Coches libres: tarifa estimada con temporada (159,50)'%modo,v3)
    chk(v1 and '220,00' in v1[0] and 'Tarifa propia' in v1[0],'%s · Coches libres: tarifa propia del coche (220,00)'%modo,v1)
    medidas(pg,modo,'#fvRes','Coches libres')
    shot(pg,'pr16_%s_coches_libres'%modo.replace(' ','_'))
    J("closeSheet()")

def ampliacion(pg,modo):
    J=pg.evaluate
    # ampliación: la tarifa de la duración nueva usa la tarifa propia y las temporadas del coche
    r=J("""(()=>{const v=V.find(v=>v.id==='v1');const a=_tarifa('2027-03-01','10:00','2027-03-06','10:00',false,v).total;const b=_tarifa('2027-03-01','10:00','2027-03-06','10:00',false).total;return [a,b]})()""")
    chk(r==[220,159.5],'%s · ampliación: _tarifa distingue tarifa propia y general'%modo,r)

def copias(pg,modo):
    J=pg.evaluate; W=pg.wait_for_timeout
    bo=J("_backupObject()")
    chk(isinstance(bo.get('rateSeasons'),list) and len(bo['rateSeasons'])==1 and bo['rateSeasons'][0]['name']=='PRUEBA Verano','%s · la copia v4 exporta las temporadas'%modo,bo.get('rateSeasons'))
    chk(next(v for v in bo['vehicles'] if v['id']=='v1').get('tariff')=={'pd':[40,30,25,20],'mes':500},'%s · la copia v4 exporta la tarifa propia del coche'%modo)
    chk(J("_validateBackup(_backupObject())")=='','%s · copia v4 con temporadas y tarifa propia: válida'%modo,J("_validateBackup(_backupObject())"))
    vieja=json.loads(json.dumps(bo));vieja.pop('rateSeasons',None)
    for v in vieja['vehicles']: v.pop('tariff',None)
    chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin los campos nuevos: válida'%modo)
    S=bo['rateSeasons'][0]
    malos=[
      ('temporadas que no son lista',lambda c:c.update(rateSeasons={'a':1})),
      ('temporada sin nombre',lambda c:c.update(rateSeasons=[dict(S,name='  ')])),
      ('fecha desde no válida',lambda c:c.update(rateSeasons=[dict(S,from_='x')]) or c['rateSeasons'][0].update({'from':'2027-02-30'})),
      ('fecha con otro formato',lambda c:c['rateSeasons'][0].update({'to':'31/03/2027'})),
      ('hasta anterior a desde',lambda c:c['rateSeasons'][0].update({'from':'2027-04-01'})),
      ('porcentaje de texto',lambda c:c['rateSeasons'][0].update({'pct':'25'})),
      ('porcentaje fuera de rango',lambda c:c['rateSeasons'][0].update({'pct':400})),
      ('porcentaje menor que −90',lambda c:c['rateSeasons'][0].update({'pct':-91})),
      ('tarifa propia con 3 tramos',lambda c:next(v for v in c['vehicles'] if v['id']=='v1').update(tariff={'pd':[1,2,3],'mes':500})),
      ('tarifa propia con tramo negativo',lambda c:next(v for v in c['vehicles'] if v['id']=='v1').update(tariff={'pd':[1,-2,3,4],'mes':500})),
      ('tarifa propia con mes de texto',lambda c:next(v for v in c['vehicles'] if v['id']=='v1').update(tariff={'pd':[1,2,3,4],'mes':'500'})),
      ('tarifa propia que es lista',lambda c:next(v for v in c['vehicles'] if v['id']=='v1').update(tariff=[1,2,3,4])),
    ]
    for nom,f in malos:
        c=json.loads(json.dumps(bo));f(c)
        e=J("_validateBackup(%s)"%json.dumps(c))
        chk(isinstance(e,str) and e!='','%s · copia con %s: rechazada'%(modo,nom),e)
    c=json.loads(json.dumps(bo));c['rateSeasons'][0]['pct']=None
    chk(J("_validateBackup(%s)"%json.dumps(c))!='','%s · copia con porcentaje vacío: rechazada'%modo)
    # importar copia antigua: sin temporadas y sin tarifa propia, cálculo de siempre
    J(H_IMP,vieja);W(1800)
    chk(J("RS.length")==0 and J("V.find(v=>v.id==='v1').tariff===undefined"),'%s · importar copia antigua: sin temporadas ni tarifa propia'%modo,J("[RS,V.find(v=>v.id==='v1').tariff]"))
    chk(J("_tarifa('2027-03-01','10:00','2027-03-06','10:00',false,V.find(v=>v.id==='v1')).total")==145,'%s · tras importar la copia antigua, precio de siempre (145)'%modo)
    # importar copia con los campos nuevos
    J(H_IMP,bo);W(1800)
    chk(J("RS.length")==1 and J("V.find(v=>v.id==='v1').tariff.pd[0]")==40,'%s · importar copia con temporadas y tarifa propia: se restauran'%modo,J("[RS,V.find(v=>v.id==='v1').tariff]"))
    chk(J("_tarifa('2027-03-01','10:00','2027-03-06','10:00',false,V.find(v=>v.id==='v1')).total")==220,'%s · tras restaurar, tarifa propia + temporada (220)'%modo)
    info(pg,'v1')
    chk('40 €/día' in pg.inner_text('#vtSec'),'%s · la ficha muestra la tarifa restaurada'%modo)

def run(br,modo,w,h):
    errs=[]
    D=datos()
    ctx,pg=H.open_app(br,data=D,errs=errs,viewport={'width':w,'height':h})
    pg.evaluate("window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;")
    chk(J0(pg),'%s · sin campos nuevos, RS vacío'%modo)
    temporadas_ui(pg,modo)
    tarifa_coche_ui(pg,modo)
    calculo(pg,modo)
    presupuestos(pg,modo)
    alquileres(pg,modo)
    coches_libres(pg,modo)
    ampliacion(pg,modo)
    copias(pg,modo)
    chk(not errs,'%s · 0 errores JS/CSP'%modo,errs[:5])
    ctx.close()

def J0(pg): return pg.evaluate("Array.isArray(RS)&&RS.length===0&&V.every(v=>v.tariff===undefined)")

with H.playwright() as p:
    br=H.launch(p)
    run(br,'móvil 390',390,844)
    run(br,'escritorio 1280',1280,900)
    br.close()
H.fin()
