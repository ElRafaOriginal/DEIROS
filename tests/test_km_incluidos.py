# Km incluidos en la pastilla del alquiler, en la ficha y en el anexo de ampliación (13/12/2026).
# Una sola regla (_bkKmInc) = la de «Registrar devolución» (openReturnModal) y la del acta (_actaKmInc): calcKmIncExacto hasta el fin
# vigente (una ampliación ya lo mueve) + km contratados + bolsas + km sueltos; ilimitados = null. Se calcula al vuelo: sin campos nuevos.
# Uso: python3 tests/test_km_incluidos.py   (DEIROS_CAPTURAS=<carpeta> guarda la pastilla y la ficha en oscuro)
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;N=H.N
D=H.datos()
v4=[v for v in D['vehicles'] if v['id']=='v4'][0]
v4['bookings']+=[
  # Bolsa +500, 100 km contratados y 50 km sueltos prepagados (3 días: 528 km base)
  {'id':'bK1','startDate':H.d(-1),'startTime':'10:00','endDate':H.d(2),'endTime':'10:00','platform':'sinapp','amount':90,'clientName':'Cliente Bolsa','kmContracted':100,
   'extras':[{'id':'exBolsa500','label':'Bolsa +500 km','amount':39.99},{'id':'exKmPrepago','label':'Km sueltos (50 km × 0,15€)','amount':7.5}],'finance':[]},
  # Km ilimitados
  {'id':'bK2','startDate':H.d(4),'startTime':'10:00','endDate':H.d(6),'endTime':'10:00','platform':'sinapp','amount':60,'clientName':'Cliente Ilimitado',
   'extras':[{'id':'exKmIlimitados','label':'Km ilimitados','amount':79.99}],'finance':[]},
  # Devuelto con km: 1.050 recorridos (3 días: 528 incluidos)
  {'id':'bK3','startDate':H.d(-12),'startTime':'10:00','endDate':H.d(-9),'endTime':'10:00','platform':'sinapp','amount':90,'clientName':'Cliente Devuelto',
   'delivered':True,'returned':True,'kmStart':40000,'kmEnd':41050,'extras':[],'finance':[]},
  # Cancelado
  {'id':'bK4','startDate':H.d(7),'startTime':'10:00','endDate':H.d(9),'endTime':'10:00','platform':'sinapp','amount':60,'clientName':'Cliente Cancelado',
   'cancelled':True,'extras':[],'finance':[]}]
v6=[v for v in D['vehicles'] if v['id']=='v6'][0]
v6['bookings']=[
  # Plataformas (solo Sin app muestra km incluidos): Amovens, Getaround, 'direct' antiguo y sin plataforma
  {'id':'bP1','startDate':H.d(-4),'startTime':'10:00','endDate':H.d(-3),'endTime':'10:00','platform':'amovens','amount':60,'clientName':'Cliente Amovens','extras':[],'finance':[]},
  {'id':'bP2','startDate':H.d(-3),'startTime':'10:00','endDate':H.d(-2),'endTime':'10:00','platform':'getaround','amount':60,'clientName':'Cliente Getaround','extras':[],'finance':[]},
  {'id':'bP3','startDate':H.d(-2),'startTime':'10:00','endDate':H.d(-1),'endTime':'10:00','platform':'direct','amount':60,'clientName':'Cliente Direct','extras':[],'finance':[]},
  {'id':'bP4','startDate':H.d(-1),'startTime':'10:00','endDate':H.d(0),'endTime':'10:00','amount':60,'clientName':'Cliente SinPlat','extras':[],'finance':[]}]
KEYS0={b['id']:sorted(b.keys()) for v in D['vehicles'] for b in v['bookings']}
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;",accept_downloads=True)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=150:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)
    KI=lambda bid:J("id=>{const v=V.find(v=>(v.bookings||[]).some(b=>b.id===id));return _bkKmInc(v,v.bookings.find(b=>b.id===id))}",bid)
    def pill(vid,name):
        J("v=>{try{closeSheet()}catch(e){};openV(v)}",vid);W(500)
        loc=pg.locator('#PC .fl-bk').filter(has_text=name)
        return N(loc.inner_text()) if loc.count() else None
    # ── 1. Una sola regla: = devolución (openReturnModal) = acta (_actaKmInc), en todos los alquileres ──
    dif=J("(()=>{const o=[];V.forEach(v=>(v.bookings||[]).forEach(b=>{if(_bkKmInc(v,b)!==_actaKmInc(v,b))o.push(b.id)}));return o})()")
    chk(not dif,'_bkKmInc = _actaKmInc en todos los alquileres de prueba (turismo, furgoneta, plataformas)',dif)
    for vid,bid in (('v3','b3'),('v4','bK1'),('v4','bK2'),('v2','b2')):
        J("([v,b])=>{try{closeSheet()}catch(e){};openV(v);openReturnModal(b)}",[vid,bid]);W(400)
        lim=J("window._retKmLimit");k=KI(bid)
        chk((k is None and lim==9999999) or lim==k,'Devolución %s: km incluidos de la hoja = _bkKmInc (%s)'%(bid,k),lim)
    chk(KI('b3')==5219,'b3 (19/10 21:00 → 07/12 20:00): 5.219 km',KI('b3'))
    chk(KI('bK1')==528+100+500+50,'bK1: 528 (3 días) + 100 contratados + 500 de bolsa + 50 sueltos = 1.178',KI('bK1'))
    chk(KI('bK2') is None,'bK2: km ilimitados → null')
    chk(J("[_kmTxt(1050),_kmTxt(528),_kmTxt(12345),_kmTxt(0)]")==['1.050 km','528 km','12.345 km','0 km'],'_kmTxt: punto de miles también con 4 cifras')
    # ── 2. Pastilla (lista del coche) ──
    t=pill('v3','Alejandro')
    chk(t and '5.219 km incl.' in t,'Pastilla b3: «5.219 km incl.»',t)
    t=pill('v4','Cliente Bolsa');chk(t and '1.178 km incl.' in t,'Pastilla con bolsa, contratados y sueltos: «1.178 km incl.»',t)
    t=pill('v4','Cliente Ilimitado');chk(t and 'Km ilimitados' in t and 'incl.' not in t,'Pastilla con km ilimitados: «Km ilimitados»',t)
    t=pill('v4','Cliente Devuelto');chk(t and '528 km incl.' in t and '1.050 km recorridos' in t,'Pastilla devuelta: «528 km incl.» y «1.050 km recorridos»',t)
    t=pill('v4','Cliente Cancelado');chk(t is not None and 'incl.' not in t and 'ilimitados' not in t,'Pastilla cancelada: sin km incluidos',t)
    t=pill('v2','María');chk(t and '1.967 km incl.' in t,'Pastilla de furgoneta (b2): «1.967 km incl.»',t)
    ic=J("(()=>{const r=[...document.querySelectorAll('#PC .fl-bk .fl-km')].map(e=>!!e.querySelector('svg'));return r.length&&r.every(Boolean)})()")
    chk(ic,'La línea de km lleva icono (no solo texto o color)')
    # ── 3. Ampliar b3 tres días: la pastilla, la ficha y la devolución suben a la vez ──
    J("()=>{try{closeSheet()}catch(e){};openV('v3');openExtendBooking('b3')}");W(500)
    pg.fill('#extNewEnd',H.d(20));W();pg.fill('#extPd','20');W()
    J("_confirmExtend()");W(500)
    K1=J("calcKmIncExacto(%s,'21:00',%s,'20:00',false)"%(json.dumps(H.d(-32)),json.dumps(H.d(20))))
    chk(K1==5453 and KI('b3')==5453,'Tras ampliar hasta el 10/12: 5.453 km (= calcKmIncExacto hasta el nuevo fin)',(K1,KI('b3')))
    t=pill('v3','Alejandro');chk(t and '5.453 km incl.' in t and '5.219' not in t,'Pastilla tras la ampliación: «5.453 km incl.»',t)
    if H.CAPTURAS:
        pg.locator('#PC .fl-bk').filter(has_text='Alejandro').scroll_into_view_if_needed();W(300)
        pg.screenshot(path=os.path.join(H.CAPTURAS,'km-1-pastilla.png'))
    J("openReturnModal('b3')");W(400)
    chk(J("window._retKmLimit")==5453 and '5453 km' in N(J("document.getElementById('SC').innerText")),'Devolución tras ampliar: 5.453 km incluidos (el exceso ya cuenta la ampliación)',J("window._retKmLimit"))
    J("closeSheet();showBookingById('b3')");W(500)
    sc=N(J("document.getElementById('SC').innerText"))
    chk('Km incluidos' in sc and '5.453 km' in sc and 'con la ampliación' in sc,'Ficha: «Km incluidos 5.453 km · con la ampliación»',sc[:400])
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'km-2-ficha.png'))
    # ── 4. Anexo: fila «Km incluidos» antes → después; el resto, igual ──
    t=N(' '.join(J("__pdfText(()=>generateExtensionPDF('b3'),true)")))
    chk('ERROR' not in t and 'Km incluidos 5.219 km 5.453 km (+234 km)' in t,'Anexo: «Km incluidos 5.219 km → 5.453 km (+234 km)»',t[t.find('Duración'):t.find('Duración')+160])
    if H.CAPTURAS:
        import subprocess,tempfile
        with pg.expect_download(timeout=30000) as dl:J("generateExtensionPDF('b3')")
        dp=os.path.join(tempfile.mkdtemp(),'anexo.pdf');dl.value.save_as(dp)
        subprocess.run(['pdftoppm','-r','110','-png','-f','1','-l','1','-singlefile',dp,os.path.join(H.CAPTURAS,'km-3-anexo-p1')])
    chk('3 días adicionales' in t and '474,99 €' in t and '60,00 €' in t,'Anexo: duración e importes de siempre',t[:300])
    chk('permanecen vigentes e inalteradas' in t,'Anexo: cláusulas sin cambios')
    # Anexo con km ilimitados
    J("()=>{const b=V.find(v=>v.id==='v4').bookings.find(b=>b.id==='bK2');closeSheet();openV('v4');openExtendBooking('bK2')}");W(500)
    pg.fill('#extNewEnd',H.d(8));W();pg.fill('#extPd','20');W();J("_confirmExtend()");W(500)
    t=N(' '.join(J("__pdfText(()=>generateExtensionPDF('bK2'),true)")))
    chk('Km incluidos Ilimitados Ilimitados' in t,'Anexo con km ilimitados: «Ilimitados» en las dos columnas',t[t.find('Duración'):t.find('Duración')+120])
    t=pill('v4','Cliente Ilimitado');chk(t and 'Km ilimitados' in t,'Pastilla ilimitada tras ampliar: sigue «Km ilimitados»',t)
    # ── 4b. Solo Sin app: Amovens y Getaround no muestran nada; 'direct' antiguo y sin plataforma, sí ──
    t=pill('v6','Cliente Amovens');chk(t and 'incl.' not in t and 'ilimitados' not in t,'Pastilla Amovens: sin km incluidos',t)
    t=pill('v6','Cliente Getaround');chk(t and 'incl.' not in t and 'ilimitados' not in t,'Pastilla Getaround: sin km incluidos',t)
    t=pill('v6','Cliente Direct');chk(t and 'km incl.' in t,'Pastilla Sin app antiguo (direct): con km incluidos',t)
    t=pill('v6','Cliente SinPlat');chk(t and 'km incl.' in t,'Pastilla sin plataforma: con km incluidos',t)
    for bid,esp in (('bP1',False),('bP2',False),('bP3',True),('bP4',True)):
        J("id=>{closeSheet();showBookingById(id)}",bid);W(400)
        sc=N(J("document.getElementById('SC').innerText"))
        chk(('Km incluidos' in sc)==esp,'Ficha %s: %s celda de km incluidos'%(bid,'con' if esp else 'sin'),sc[:200])
    # Cláusula 3 del anexo (orden de Rafael, 13/12/2026)
    t=N(' '.join(J("__pdfText(()=>generateExtensionPDF('b3'),true)")))
    chk('se recalculan para la nueva duración' in t and 'kilómetros incluidos, seguros' not in t and 'incluidos, seguros' not in t,'Anexo: cláusula 3 recalcula los km incluidos y ya no los da por inalterados',t[-500:])
    # ── 5. Sin campos nuevos ──
    K=J("(()=>{const o={};V.forEach(v=>(v.bookings||[]).forEach(b=>{o[b.id]=Object.keys(b).sort()}));return o})()")
    nuevos={k:[x for x in K[k] if x not in KEYS0.get(k,[])+['financeIds','financeId']] for k in K}
    chk(not any(nuevos.values()),'Sin campos nuevos en los alquileres (solo financeIds/financeId de la ampliación, como siempre)',nuevos)
    # ── 6. 390 px: la pastilla no se sale ──
    J("closeSheet();openV('v4')");W(500)
    o=J("[...document.querySelectorAll('#PC .fl-km, #PC .fl-km *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>391||r.left<-1)}).length")
    chk(o==0,'A 390 px la línea de km cabe',o)
    ctx.close();br.close()
H.fin()
