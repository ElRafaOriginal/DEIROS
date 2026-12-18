# Estado de cuenta del cliente (Rafael, 18/12/2026): «Necesito poder generar un documento por cliente para saber cuánto debe, ya que puede deber
# alquileres de distintos vehículos». Ficha del cliente: «Debe X €» (o «Al día») con «Estado de cuenta»; hoja con lo pendiente, «Incluir los ya
# pagados», PDF y Enviar (menú de compartir); en «Por cobrar» del Inicio, acceso por cliente si debe 2 alquileres o más.
# Cálculo: el de «Por cobrar» (_porCobrar de cada coche, también archivados, y _bkCobro): sin fianza, restando lo recibido (cobros sueltos #218),
# sin Amovens/Getaround ni futuros sin entregar; cancelado solo con penalización pendiente. Sin campos nuevos: no cambia ni guarda nada.
# Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_estado_cuenta.py · DEIROS_PDF_OUT=/carpeta guarda los PDF
import sys,os,json,base64,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;N=H.N;d=H.d
OUT=os.environ.get('DEIROS_PDF_OUT') or tempfile.mkdtemp(prefix='deiros_ec_')
os.makedirs(OUT,exist_ok=True)
D=H.datos();VV={v['id']:v for v in D['vehicles']}
bk=H._bk
# Rosa (c9) debe en 4 coches: Ford (devuelto: cargos de km, combustible y retraso; pagado en parte con 2 cobros sueltos), Peugeot (en curso,
# extra, parcial: 1 cobro suelto + 50 € sin detalle, fianza sin entregar), Fiat (cancelado por ella con 50 € de penalización, fecha futura)
# y Seat archivado (devuelto sin cobrar). No cuentan: Amovens, un futuro sin entregar ni un cancelado sin penalización. Pagado: Renault.
VV['v1']['bookings']+=[
  dict(bk(91,-30,-20,'Rosa Ejemplo Deudora',300,'sinapp',delivered=True,returned=True,clientDni='00000009X',abonoReserva=150,
          cobros=[{'a':100,'m':'bizum','d':d(-30)},{'a':50,'m':'efectivo','d':d(-25)}]),
       finance=[{'id':'rc1','type':'income','concept':'Exceso de km','amount':19,'date':d(-20),'notes':'100 km extra en devolución','_returnCharge':True},
                {'id':'rc2','type':'income','concept':'Combustible faltante','amount':31.2,'date':d(-20),'notes':'Faltan 12 L','_returnCharge':True},
                {'id':'rc3','type':'income','concept':'Retraso en la devolución','amount':15,'date':d(-20),'notes':'2 h','_returnCharge':True}]),
  bk(95,-50,-48,'Rosa Ejemplo Deudora',90,'amovens',delivered=True,returned=True)]
VV['v4']['bookings']+=[bk(92,-10,2,'Rosa Ejemplo Deudora',240,'sinapp',delivered=True,fianza=200,abonoReserva=150,
                          cobros=[{'a':100,'m':'transferencia','d':d(-10)}],extras=[{'id':'x1','label':'Silla infantil','amount':20}])]
VV['v2']['bookings']+=[dict(bk(93,5,8,'Rosa Ejemplo Deudora',180,'sinapp',fianza=200,cancelled=True,cancellation={'by':'client','penalty':50,'date':d(0)}),
                            finance=[{'id':'pen_b93','date':d(0),'concept':'Penalización cancelación (cliente)','amount':50,'type':'income','notes':'','_cancellation':True}]),
                       dict(bk(99,9,10,'Rosa Ejemplo Deudora',60,'sinapp',cancelled=True,cancellation={'by':'deiros','penalty':0,'date':d(0)}))]
VV['v5']['bookings']+=[bk(96,30,35,'Rosa Ejemplo Deudora',200,'sinapp',fianza=200)]
VV['v6']['bookings']+=[bk(97,-90,-85,'Rosa Ejemplo Deudora',80,'sinapp',delivered=True,returned=True)]
VV['v3']['bookings']+=[bk(94,-60,-55,'Rosa Ejemplo Deudora',100,'sinapp',delivered=True,returned=True,abonoReserva=100),
                       bk(98,-100,-95,'Pablo Al Día',150,'sinapp',delivered=True,returned=True,abonoReserva=150)]
D['clients']+=[{'id':'c9','name':'Rosa Ejemplo Deudora','dni':'00000009X','phone':'600 000 009','address':'C/ Prueba 9, 28320 Pinto','rating':0,
                'bookingIds':['b91','b92','b93','b94','b95','b96','b97','b99']},
               {'id':'c10','name':'Pablo Al Día','dni':'00000010Y','phone':'600 000 010','rating':0,'bookingIds':['b98']}]
TOT=round(215.2+110+50+80,2)   # b91: 300+19+31,2+15−150 · b92: 240+20−150 · b93: 50 · b97: 80
SNAP="()=>JSON.stringify({V,CL,QT,rev:typeof _rev!=='undefined'?_rev:null})"
SCEN=r"""(()=>{window.__PDF={};window.__AL=[];window.alert=m=>window.__AL.push(String(m));
 _savePDF=_pdfDownload=function(doc,fn){window.__PDF[window.__K]={name:fn,u:doc.output('datauristring')};};return true;})()"""
with H.playwright() as pw:
    br=H.launch(pw);ctx,pg=H.open_app(br,data=D)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=350:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)
    J("()=>{nav('clients');renderClients(document.getElementById('PC'))}");W(300)   # la lista de clientes ya reparte alquileres por nombre (_clientsMergeBookings, de siempre)
    s0=J(SNAP)
    F=lambda n:N(J("fmtF(%r)"%n))
    print('── 1. Cálculo: el de «Por cobrar» ──')
    R=J("""()=>{const D=_clDeuda(CL.find(c=>c.id==='c9'),true);return {ids:D.rows.map(r=>r.b.id),f:D.rows.map(r=>r.c.falta),tot:D.tot,nV:D.nV,pag:D.pag.map(r=>r.b.id),
      bk:D.rows.map(r=>_bkCobro(r.b).falta),
      pc:V.flatMap(v=>_porCobrar(v.id).rows).filter(r=>['b91','b92','b93','b97'].includes(r.b.id)).map(r=>[r.b.id,r.c.falta]),
      sum:D.rows.map(r=>Math.round(_ecLines(r.b).reduce((s,x)=>s+x[1],0)*100)/100),alq:D.rows.map(r=>r.c.alq)}}""")
    chk(R['ids']==['b97','b91','b92','b93'],'Alquileres pendientes de Rosa, por fecha: Seat archivado, Ford, Peugeot y Fiat cancelado (sin Amovens, futuro ni cancelado sin penalización)',R['ids'])
    chk(R['f']==[80,215.2,110,50] and R['tot']==TOT and R['nV']==4,'Pendiente 80 + 215,20 (cargos de devolución − 2 cobros) + 110 (parcial) + 50 (penalización) = %s en 4 coches'%TOT,R)
    chk(R['f']==R['bk'] and sorted(R['pc'])==sorted([[i,f] for i,f in zip(R['ids'],R['f'])]),'Mismo importe que _bkCobro y que «Por cobrar» de cada coche',R['pc'])
    chk(R['sum']==R['alq'],'Las partidas de cada alquiler suman su total (_bkCobro.alq)',[R['sum'],R['alq']])
    chk(R['pag']==['b94'],'«Ya pagados»: solo el Renault (sin Amovens ni el futuro)',R['pag'])
    chk(J("()=>_clDeuda(CL.find(c=>c.id==='c10')).tot")==0,'Pablo no debe nada')
    L91=[[N(t),a] for t,a in J("()=>_ecLines(V.find(v=>v.id==='v1').bookings.find(b=>b.id==='b91'))")]
    chk([t for t,_ in L91]==['Alquiler (10 días)','Devolución: Exceso de km','Devolución: Combustible faltante','Devolución: Retraso en la devolución'],'Desglose del Ford: alquiler y cargos de la devolución',L91)
    P91=N(J("()=>{const b=V.find(v=>v.id==='v1').bookings.find(b=>b.id==='b91');return _ecPagos(b,_bkCobro(b))}"))
    dmy=lambda n:__import__('datetime').date.fromisoformat(d(n)).strftime('%d/%m/%Y')
    chk(P91=='Pagos: %s Bizum %s · %s Efectivo %s.'%(dmy(-30),F(100),dmy(-25),F(50)),'Pagos del Ford: los 2 cobros sueltos con fecha y forma',P91)
    P92=[N(x) for x in J("()=>{const b=V.find(v=>v.id==='v4').bookings.find(b=>b.id==='b92');return [_ecPagos(b,_bkCobro(b)),_ecFz(b,_bkCobro(b))]}")]
    chk('Transferencia '+F(100) in P92[0] and 'sin detalle '+F(50) in P92[0],'Peugeot: cobro suelto + lo sin detalle',P92[0])
    chk('pendiente de entregar' in P92[1] and 'no se suma' in P92[1],'Peugeot: fianza pendiente de entregar, aparte',P92[1])
    print('── 2. Ficha del cliente ──')
    J("()=>{nav('clients');_clientDetail='c9';renderClientDetail(document.getElementById('PC'));}");W(400)
    dd=N(J("()=>(document.querySelector('#PC .cl-dd')||{}).textContent||''"))
    chk('Debe' in dd and F(TOT) in dd and '4 alquileres en 4 coches' in dd,'Ficha de Rosa: «Debe %s · 4 alquileres en 4 coches»'%F(TOT),dd)
    chk(J("()=>document.querySelector('#PC .cl-dd').classList.contains('hl')"),'Tarjeta con borde de acento (hay deuda) e icono, no solo color')
    hb=J("()=>{const b=[...document.querySelectorAll('#PC .cl-dd button')].find(x=>x.textContent.includes('Estado de cuenta'));return b?b.getBoundingClientRect().height:0}")
    chk(hb>=44,'Botón «Estado de cuenta» de 44 px o más',hb)
    chk('00000009X' not in J("()=>document.getElementById('PC').innerText"),'El DNI sigue oculto en pantalla (#216)')
    if H.CAPTURAS:
        J("()=>{const e=document.querySelector('#PC .cl-dd');e&&e.scrollIntoView({block:'center'})}");W(200);pg.screenshot(path=os.path.join(H.CAPTURAS,'ec-1-ficha.png'))
    J("()=>{_clientDetail='c10';renderClientDetail(document.getElementById('PC'));}");W(300)
    dd=N(J("()=>(document.querySelector('#PC .cl-dd')||{}).textContent||''"))
    chk('Al día' in dd and F(0) in dd and 'Sin cobros pendientes' in dd,'Ficha de Pablo: «Al día»',dd)
    print('── 3. Hoja «Estado de cuenta» ──')
    J("()=>{_clientDetail='c9';renderClientDetail(document.getElementById('PC'));}");W(300)
    pg.locator('#PC .cl-dd button').click();W(500)
    sc=N(J("()=>document.getElementById('SC').innerText"))
    chk('Estado de cuenta' in sc and F(TOT) in sc and J("()=>document.querySelectorAll('#SC .fz-r').length")==4,'La hoja lista los 4 alquileres y el total',sc[:200])
    chk(J("()=>document.getElementById('ecHist').checked")==False and not J("()=>document.getElementById('ecHist').disabled"),'«Incluir los ya pagados» sin marcar (hay deuda) y disponible')
    hs=J("()=>[...document.querySelectorAll('#SC .d-acts button')].map(b=>[b.textContent.trim(),b.getBoundingClientRect().height])")
    chk(len(hs)==2 and all(h>=44 for _,h in hs) and 'Enviar' in hs[1][0],'PDF y Enviar (este a la derecha, al alcance del pulgar) de 44 px',hs)
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'ec-2-hoja.png'))
    J("()=>closeSheet()");W(300)
    J("()=>{_clientDetail='c10';renderClientDetail(document.getElementById('PC'));openClStatement('c10')}");W(400)
    chk(J("()=>!!document.querySelector('#SC .d-empty')") and J("()=>document.getElementById('ecHist').checked"),'Pablo: «Nada pendiente» y los pagados marcados por defecto')
    J("()=>closeSheet()");W(300)
    print('── 4. «Por cobrar» del Inicio ──')
    J("()=>{nav('dashboard');openPorCobrar()}");W(500)
    fc=N(J("()=>(document.querySelector('#SC .fz-cl')||{}).textContent||''"))
    chk('Rosa Ejemplo Deudora' in fc and '4 alquileres' in fc and F(TOT) in fc,'Acceso «Rosa · 4 alquileres · %s» (también el del coche archivado)'%F(TOT),fc)
    chk(J("()=>document.querySelectorAll('#SC .fz-cl button').length")==1,'Solo clientes con 2 o más pendientes')
    pg.locator('#SC .fz-cl button').first.click();W(500)
    chk('Estado de cuenta' in J("()=>document.querySelector('#SC .stitle').textContent"),'Al tocarlo abre su estado de cuenta')
    J("()=>{closeSheet();openPorCobrar('v1')}");W(400)
    chk(not J("()=>!!document.querySelector('#SC .fz-cl')"),'«Por cobrar» de un coche: sin accesos por cliente')
    J("()=>closeSheet()");W(300)
    print('── 5. PDF ──')
    J("()=>{window.__S0=_savePDF;window.__D0=_pdfDownload}");J(SCEN)
    def pdf(k,js):
        J("k=>{window.__K=k}",k);J("async()=>{await %s}"%js);W(500)
        r=J("k=>window.__PDF[k]||null",k)
        if r:open(os.path.join(OUT,k+'.pdf'),'wb').write(base64.b64decode(r['u'].split(',',1)[1]))
        return r
    T=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c9',false),true)")))
    for t in ['Estado de cuenta','PENDIENTE DE PAGO','Rosa Ejemplo Deudora','DNI/NIE: 00000009X','0000AAA','3333DDD','1111BBB','5555FFF','Devolución: Exceso de km','Devolución: Combustible faltante',
              'Devolución: Retraso en la devolución','+ Silla infantil','Penalización por cancelación','Pagos:','Bizum','Transferencia','TOTAL ADEUDADO',F(TOT).replace(' €','\xa0€'),'Concepto del pago: EC-2026-']:
        chk(N(t) in T,'PDF de Rosa: «%s»'%t)
    chk('Pago parcial' in T and 'Sin pagar' in T and 'Cancelado' in T,'Estado de cada alquiler (parcial, sin pagar, cancelado)')
    chk('YA PAGADOS' not in T and '2222CCC' not in T and N(F(90)) not in T,'Sin histórico ni Amovens si no se pide')
    T2=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c9',true),true)")))
    chk('YA PAGADOS' in T2 and '2222CCC' in T2 and 'Pagado' in T2,'Con «Incluir los ya pagados»: sección «Ya pagados» con el Renault')
    T3=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c10',false),true)")))
    chk('AL CORRIENTE' in T3 and 'No hay importes pendientes' in T3 and 'TOTAL ADEUDADO' not in T3,'Pablo: «AL CORRIENTE», sin total adeudado')
    r=pdf('ec-c9',"generateClientStatementPDF('c9',true)")
    chk(r and r['name']=='Estado-cuenta_Rosa-Ejemplo-Deudora_2026-11-20.pdf','Nombre «Estado-cuenta_Cliente_Fecha.pdf» (como _pdfName)',r and r['name'])
    pdf('ec-c10',"generateClientStatementPDF('c10',false)")
    print('── 6. Enviar: menú de compartir con el mismo nombre ──')
    J("()=>{window.__SH=[];navigator.canShare=d=>!!(d&&d.files&&d.files.length);navigator.share=d=>{window.__SH.push(d.files.map(f=>f.name));return Promise.resolve();};}")
    J("()=>{_savePDF=window.__S0;_pdfDownload=window.__D0}")
    J("()=>{_clientDetail='c9';renderClientDetail(document.getElementById('PC'));openClStatement('c9')}");W(400)
    pg.locator('#SC .d-acts .btn-pri').click();W(1500)   # toque real (gesto del usuario), como Rafael
    chk(J("()=>window.__SH")==[['Estado-cuenta_Rosa-Ejemplo-Deudora_2026-11-20.pdf']],'Enviar comparte el PDF con su nombre',J("()=>window.__SH"))
    print('── 6b. Resumen arriba con deuda; al día, debajo de la ficha ──')
    J("()=>{nav('clients');_clientDetail='c9';renderClientDetail(document.getElementById('PC'));}");W(300)
    pos=J("()=>{const dd=document.querySelector('#PC .cl-dd'),c=document.querySelector('#PC .cl-c'),bk=document.querySelector('#PC .back');return {first:dd.previousElementSibling===bk,ant:!!(dd.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING),n:document.querySelectorAll('#PC .cl-dd').length,top:dd.getBoundingClientRect().top-bk.getBoundingClientRect().bottom}}")
    chk(pos['first'] and pos['ant'] and pos['n']==1,'Con deuda: «Debe» justo debajo de «Volver» y antes de la ficha, una sola vez',pos)
    J("()=>{_clientDetail='c10';renderClientDetail(document.getElementById('PC'));}");W(300)
    pos=J("()=>{const dd=document.querySelector('#PC .cl-dd'),c=document.querySelector('#PC .cl-c');return {desp:!!(c.compareDocumentPosition(dd)&Node.DOCUMENT_POSITION_FOLLOWING),n:document.querySelectorAll('#PC .cl-dd').length}}")
    chk(pos['desp'] and pos['n']==1,'Al día: «Al día» queda debajo de la ficha, una sola vez',pos)
    print('── 6c. IBAN y Bizum de la empresa (company.iban / company.bizum) ──')
    CO0=J("()=>JSON.stringify(getCompanyData())")
    chk('iban' not in json.loads(CO0) and 'bizum' not in json.loads(CO0),'Datos de empresa antiguos: sin IBAN ni Bizum, siguen valiendo',CO0[:120])
    J("()=>{_clientDetail='c9';renderClientDetail(document.getElementById('PC'));}");W(200)
    Tn=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c9',false),true)")))
    chk('IBAN:' not in Tn and 'Bizum:' not in Tn and 'Forma de pago' in Tn.replace('FORMA DE PAGO','Forma de pago'),'Sin IBAN ni Bizum: el PDF no los muestra y sigue con su forma de pago')
    J("()=>{openCompanySettings()}");W(400)
    chk(J("()=>!!document.getElementById('coIban')&&!!document.getElementById('coBizum')&&document.getElementById('coIban').value===''"),'Ajustes → Empresa: casillas IBAN y Bizum, vacías en datos antiguos')
    hh=J("()=>[...document.querySelectorAll('#SC input,#SC .d-acts button')].map(e=>e.getBoundingClientRect().height)")
    chk(all(h>=44 for h in hh),'Casillas y botones de 44 px o más',hh)
    pg.fill('#coIban','es91 2100 0418 4502 0005 1332');pg.fill('#coBizum','600 000 001');W(150)
    chk('válido' in N(J("()=>document.getElementById('coIbanSt').textContent")),'El IBAN con formato correcto se marca como válido')
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'ec-3-empresa.png'))
    pg.locator('#SC .btn-pri').click();W(500)
    CO=json.loads(J("()=>JSON.stringify(getCompanyData())"))
    chk(CO.get('iban')=='ES91 2100 0418 4502 0005 1332' and CO.get('bizum')=='600 000 001','Se guardan en company: IBAN en mayúsculas con espacios cada 4 y Bizum',[CO.get('iban'),CO.get('bizum')])
    chk(json.loads(J("()=>localStorage.getItem('deiros_company')")).get('iban')=='ES91 2100 0418 4502 0005 1332','Y en localStorage deiros_company (como el resto de datos de empresa)')
    chk(J("()=>_coBiz(getCompanyData()).iban")=='ES91 2100 0418 4502 0005 1332','Viajan con los datos de empresa a Firestore (_coBiz)')
    chk(J("()=>{const o=_backupObject();return o.company&&o.company.iban==='ES91 2100 0418 4502 0005 1332'&&o.company.bizum==='600 000 001'}"),'La copia v4 los lleva en company')
    chk(J("()=>_validateBackup(JSON.parse(JSON.stringify(_backupObject())))")in('',None),'La copia con IBAN y Bizum se valida')
    chk(J("()=>{const o=JSON.parse(JSON.stringify(_backupObject()));delete o.company.iban;delete o.company.bizum;return _validateBackup(o)}")in('',None),'Una copia antigua sin IBAN ni Bizum se valida')
    chk('texto' in str(J("()=>{const o=JSON.parse(JSON.stringify(_backupObject()));o.company.iban=5;return _validateBackup(o)}")),'Un IBAN que no es texto se rechaza')
    J("()=>{_clientDetail='c9';renderClientDetail(document.getElementById('PC'));}");W(200)
    Ti=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c9',false),true)")))
    chk(N('IBAN: ES91 2100 0418 4502 0005 1332') in Ti and 'Bizum: 600 000 001' in Ti,'PDF, 03 Forma de pago: muestra IBAN y Bizum')
    Tp=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c10',false),true)")))
    chk('IBAN:' not in Tp,'Al día no hay «Forma de pago»: no se muestra')
    r=pdf('ec-c9-iban',"generateClientStatementPDF('c9',false)")
    J("()=>{const c=getCompanyData();saveCompanyData(Object.assign({},c,{iban:'',bizum:''}))}")
    Tv=N(' '.join(J("async()=>await __pdfText(()=>generateClientStatementPDF('c9',false),true)")))
    chk('IBAN:' not in Tv and 'Bizum:' not in Tv,'Vacíos, no se muestran')
    # guardar los valores por defecto del contrato no borra IBAN ni Bizum
    J("()=>{saveCompanyData(Object.assign({},getCompanyData(),{iban:'ES91 2100 0418 4502 0005 1332',bizum:'600 000 001'}))}")
    chk(J("()=>{const k=_coPay();return k.iban==='ES91 2100 0418 4502 0005 1332'&&k.bizum==='600 000 001'}"),'_coPay devuelve los dos para conservarlos al guardar los datos del contrato')
    print('── 7. Sin campos nuevos ni guardados ──')
    chk(J(SNAP)==s0,'Datos (V, CL, QT, rev) idénticos tras ficha, hojas, PDF y Enviar')
    chk(J("()=>window.__AL")==[],'Sin alertas',J("()=>window.__AL"))
    br.close()
print('PDF en',OUT)
H.fin()
