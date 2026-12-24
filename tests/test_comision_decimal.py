# % de comisión con decimales (PR 1, auditoría I1): se puede escribir 27,5 o 27.5 en la ficha del coche (saveComm) y en el contrato de gestión (_mgPct);
# se guarda como número (mismo formato de Firebase y de la copia v4), el cálculo usa el decimal y Negocio, el contrato, la ficha, propietarios y los PDF
# enseñan el mismo porcentaje con coma decimal (27,5), sin redondear a entero; 30 sigue saliendo «30», sin «.0».
# Datos de prueba inventados (PRUEBA). Firebase simulado en memoria. Uso: python3 tests/test_comision_decimal.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
D=H.datos()
v2=[v for v in D['vehicles'] if v['id']=='v2'][0]
v2['name']='PRUEBA Gestión'
v2['finances']=[{'id':'f1','type':'income','date':'2026-11-03','amount':1000,'category':'Alquiler','description':'PRUEBA alquiler'},
                {'id':'f2','type':'expense','date':'2026-11-10','amount':100,'category':'Limpieza','description':'PRUEBA limpieza'}]
v2['bookings']=[]
# Segundo coche en gestión a 25 %, para la comisión media del propietario: (27,5 + 25) / 2 = 26,25
D['vehicles'].append({'id':'vC2','name':'PRUEBA Comision','plate':'9999CCC','vtype':'managed','commission':25,'ownerId':'o1','color':H.MAN,'vehicle_type':'turismo','fuel':'Gasolina','km':1000,'finances':[],'bookings':[]})
EXTRA=("window.__CF=[];window.__CFR=true;window.__AL=[];"
       "window.confirm=m=>{__CF.push(String(m));return window.__CFR};"
       "window.alert=m=>{__AL.push(String(m))};")
N=lambda s:str(s).replace('\u00a0',' ').replace('\u202f',' ')
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra=EXTRA)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)

    # ── Lectura del % ──
    r=J("[_commParse('27,5'),_commParse('27.5'),_commParse(' 27,5 % '),_commParse(30),_commParse('30'),_commParse('0,25')]")
    chk(r==[27.5,27.5,27.5,30,30,0.25],'_commParse: coma o punto, espacios y % admitidos',r)
    r=J("[_commParse(''),_commParse('abc'),_commParse('27,5,1'),_commParse('27.5.1'),_commParse('-5'),_commParse(null)].map(x=>Number.isNaN(x)?null:x)")
    chk(all(x is None for x in r),'_commParse: vacío o no numérico → no es un número',r)
    r=J("[_mgPct('27,5'),_mgPct('27.5'),_mgPct(27.5),_mgPct(''),_mgPct(null),_mgPct('x'),_mgPct('150'),_mgPct('-5'),_mgPct('0')]")
    chk(r==[27.5,27.5,27.5,30,30,30,100,30,0],'_mgPct (contrato): decimales con coma o punto; vacío/no numérico = 30; fuera de rango se acota o se descarta',r)
    r=J("[30,27.5,'27.5',27.50,26.25,0,100,33.333].map(_fmtPct)")
    chk(r==['30','27,5','27,5','27,5','26,25','0','100','33,33'],'_fmtPct: 30 sin «.0», coma decimal, hasta 2 decimales',r)

    # ── Ficha del coche: escribir «27,5» y guardar ──
    J("openV('v2');switchTab('info')");W(500)
    inp=J("(()=>{const e=document.getElementById('commInput');return e&&{t:e.type,v:e.value,im:e.inputMode};})()")
    chk(inp and inp['v']=='30' and inp['im']=='decimal','Ficha: el campo de comisión sale con 30 y teclado decimal',inp)
    J("document.getElementById('commInput').value='27,5';saveComm('v2')");W(1500)
    c=J("V.find(v=>v.id=='v2').commission")
    chk(c==27.5 and isinstance(c,(int,float)),'Ficha: «27,5» se guarda como número 27.5 (antes quedaba 27)',c)
    chk(not J("window.__AL"),'Ficha: «27,5» no da aviso de error',J("window.__AL"))
    chk(J("document.getElementById('commInput').value")=='27,5','Ficha: tras guardar, el campo enseña 27,5')
    fs=J("(()=>{const d=JSON.parse(JSON.stringify(window.__FS['users/demo/data/main']||{}));const v=(d.vehicles||[]).find(x=>x.id=='v2')||{};return [v.commission,typeof v.commission];})()")
    chk(fs==[27.5,'number'],'Persistencia: data/main en la nube guarda commission = 27.5 como número (formato sin cambios)',fs)
    # «27.5» con punto
    J("document.getElementById('commInput').value='27.5';saveComm('v2')");W(800)
    chk(J("V.find(v=>v.id=='v2').commission")==27.5,'Ficha: «27.5» con punto también se guarda como 27.5')
    # valores no válidos
    for bad in ['abc','120','','-3']:
        J("window.__AL=[];document.getElementById('commInput').value="+json.dumps(bad)+";saveComm('v2')");W(300)
        chk(J("V.find(v=>v.id=='v2').commission")==27.5 and len(J("window.__AL"))==1,'Ficha: '+repr(bad)+' no es válido, avisa y no cambia el 27,5',J("window.__AL"))
    # entero sigue igual
    J("document.getElementById('commInput').value='35';saveComm('v2')");W(500)
    chk(J("V.find(v=>v.id=='v2').commission")==35 and J("document.getElementById('commInput').value")=='35','Ficha: un entero (35) sigue funcionando igual')
    J("document.getElementById('commInput').value='27,5';saveComm('v2')");W(1500)

    # ── Cálculo: max(0, 1000 − 100) × 27,5 % = 247,50 ──
    st=J("(()=>{const v=V.find(x=>x.id=='v2');return _ownerSettle(v,_getVehicleAllFinances(v).filter(e=>e.date.slice(0,7)=='2026-11'),'2026-11');})()")
    chk(st['comm']==27.5 and abs(st['commAmt']-247.5)<1e-9,'Cálculo nov-2026: max(0, 1000−100) × 27,5 % = 247,50',st)

    # ── Ficha: pestañas Finanzas e Info ──
    J("openV('v2');switchTab('finances')");W(500)
    fin=N(J("document.getElementById('PC').innerText"))
    chk('27,5%' in fin.replace(' ','') and '27.5' not in fin,'Ficha › Finanzas: enseña «27,5 %»',[l for l in fin.split('\n') if 'omisi' in l][:4])
    J("switchTab('info')");W(400)
    chk(J("document.getElementById('commInput').value")=='27,5','Ficha › Info: el campo enseña 27,5')

    # ── Negocio: lista de gestión ──
    J("nav('biz');bizMonth='2026-11';renderBiz(document.getElementById('PC'))");W(600)
    nb=N(J("[...document.querySelectorAll('.nb-mm')].map(e=>e.innerText).join(' | ')"))
    chk('27,5%' in nb.replace(' ','') and '28%' not in nb.replace(' ',''),'Negocio › Gestión: «Comisión 27,5 %» (antes redondeaba a 28 %)',nb)

    # ── Propietarios ──
    J("openOwnerProfile('o1')");W(500)
    ow=N(J("document.getElementById('PC').innerText"))
    chk('27,5%' in ow.replace(' ','') and 'comisión media 26,25%' in ow.replace('  ',' '),'Propietario: chip «27,5 %» y «comisión media 26,25 %» (antes enteros)',[l for l in ow.split('\n') if 'om' in l][:6])
    J("openOwnerReport('o1')");W(500)
    rp=N(J("document.getElementById('PC').innerText"))
    chk('27,5%' in rp.replace(' ',''),'Informe del propietario (pantalla): «27,5 %»',[l for l in rp.split('\n') if '27' in l][:6])
    lq=J("async()=>(await __pdfText(()=>dlOwnerReport('o1','2026-11'))).map(x=>String(x).replace(/[\\u00a0\\u202f]/g,' '))")
    chk(any('27,5%' in x for x in lq) and any('247,50' in x for x in lq) and not any(x.startswith('ERROR') for x in lq),
        'PDF de liquidación del propietario: «27,5 %» y 247,50 €',[x for x in lq if '27' in x or '247' in x or 'ERROR' in x][:6])
    # Informe / liquidación del coche
    vr=J("async()=>(await __pdfText(()=>dlReport('v2','2026-11'))).map(x=>String(x).replace(/[\\u00a0\\u202f]/g,' '))")
    chk(any('27,5%' in x for x in vr) and not any(x.startswith('ERROR') for x in vr),'PDF del informe del coche: «27,5 %»',[x for x in vr if '27' in x or 'OMISI' in x.upper()][:6])

    # ── Contrato de gestión ──
    J("window.__CF=[];window.__CFR=true;openMgmtContractForm('o1','v2')");W(400)
    chk(J("document.getElementById('mgComision').value")=='27,5','Contrato: el campo sale con el 27,5 del coche (antes 27)')
    ct=J("async()=>(await __pdfText(()=>generateMgmtContractPDF('o1','v2'))).map(x=>String(x).replace(/[\\u00a0\\u202f]/g,' '))")
    chk(not J("window.__CF") and any('comisión del 27,5%' in x for x in ct) and not any(x.startswith('ERROR') for x in ct),
        'Contrato PDF: «comisión del 27,5 %», sin preguntar porque coincide con el coche',[x for x in ct if 'omisi' in x or 'ERROR' in x][:4])
    # escribir «28,25» con coma en el contrato: pregunta con los decimales y, al confirmar, actualiza el coche
    J("window.__CF=[];window.__CFR=true;openMgmtContractForm('o1','v2')");W(400)
    J("document.getElementById('mgComision').value='28,25'")
    J("async()=>{await generateMgmtContractPDF('o1','v2');}");W(800)
    cf=J("window.__CF");c=J("V.find(v=>v.id=='v2').commission")
    chk(len(cf)==1 and '27,5 %' in cf[0] and '28,25 %' in cf[0] and c==28.25,'Contrato: «28,25» con coma; pregunta «27,5 %» → «28,25 %» y guarda 28.25 en el coche',{'cf':cf,'c':c})
    J("closeSheet()");W(300)
    J("openV('v2');switchTab('info')");W(400)
    chk(J("document.getElementById('commInput').value")=='28,25','Ficha: tras el contrato, el campo enseña 28,25')
    # volver a 27,5 desde el contrato con punto
    J("window.__CF=[];openMgmtContractForm('o1','v2')");W(400)
    J("document.getElementById('mgComision').value='27.5';");J("async()=>{await generateMgmtContractPDF('o1','v2');}");W(800)
    chk(J("V.find(v=>v.id=='v2').commission")==27.5,'Contrato: «27.5» con punto guarda 27.5 en el coche')
    J("closeSheet()");W(300)

    # ── Copia de seguridad v4: el % decimal va y vuelve como número ──
    bk=J("(()=>{try{const s=JSON.stringify({vehicles:V});return JSON.parse(s).vehicles.find(v=>v.id=='v2').commission;}catch(e){return 'ERR '+e.message;}})()")
    chk(bk==27.5,'Copia: commission 27.5 se serializa como número',bk)
    br.close()
H.fin()
