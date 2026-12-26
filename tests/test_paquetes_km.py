# PR 21 · Paquetes de km extra (decisión de Rafael, 26/12/2026).
# Tramos (todo el paquete al precio de su tramo): 1–499 km 0,15 €/km · 500–1.499 0,14 · 1.500–3.000 0,13 · más de 3.000: sin tramo, se ofrecen ilimitados.
# Ilimitados 420 € por alquiler, solo desde 7 días. Exceso al devolver 0,20 €/km en alquileres nuevos (campo opcional kmV:2); los antiguos siguen a 0,19.
# Configuración en settings.kmPacks (solo si no es la de por defecto). Presupuestos: selector, PDF (texto con pdfplumber) y conversión.
# Datos de PRUEBA, Firebase simulado. Uso: python3 tests/test_paquetes_km.py
import sys,os,json,base64,tempfile,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d
TMP=tempfile.mkdtemp(prefix='km_packs_')
CAPTURAS=os.environ.get('DEIROS_CAPTURAS','')

def datos():
    D=H.datos()
    D['clients'].append({'id':'ck','name':'Cliente PRUEBA KM','dni':'00000088T','phone':'600 000 088','email':'','notes':'','rating':0,'birthdate':'1985-01-01','bookingIds':[]})
    v1=[v for v in D['vehicles'] if v['id']=='v1'][0]
    v2=[v for v in D['vehicles'] if v['id']=='v2'][0]   # en gestión
    v1['bookings']+=[
      # Antiguo con bolsa +500 y km sueltos (3 días)
      H._bk(81,-1,2,'Cliente PRUEBA Antiguo',90,kmStart=50000,extras=[{'id':'exBolsa500','label':'Bolsa +500 km','amount':39.99},{'id':'exKmPrepago','label':'Km sueltos (50 km × 0,15€)','amount':7.5}]),
      # Nuevo con paquete de 575 km
      H._bk(82,3,6,'Cliente PRUEBA Paquete',90,kmStart=50000,kmV=2,extras=[{'id':'exKmPack','label':'Paquete 575 km (575 km × 0,14€/km)','amount':80.5}]),
      # Nuevo con ilimitados
      H._bk(83,8,16,'Cliente PRUEBA Ilim',200,kmStart=50000,kmV=2,extras=[{'id':'exKmIlimitados','label':'Km ilimitados','amount':420}]),
      # Nuevo sin paquete
      H._bk(84,18,21,'Cliente PRUEBA Nuevo',90,kmStart=50000,kmV=2),
    ]
    v2['bookings']+=[H._bk(85,3,6,'Cliente PRUEBA Gestion',90,kmStart=50000,kmV=2,extras=[{'id':'exKmPack','label':'Paquete 1.000 km (1.000 km × 0,14€/km)','amount':140}])]
    def qt(i,veh,s,e,**k):
        q={'id':i,'num':'PRE-2026-'+i.upper(),'vehicleId':veh,'clientName':'Cliente PRUEBA KM','clientId':'ck','createdAt':d(-3)+'T10:00:00',
           'startDate':d(s),'startTime':'10:00','endDate':d(e),'endTime':'10:00','dur':e-s,'baseAmount':100,'extras':[],'discount':0,'fianza':200,'status':'pendiente','totalAmount':100,'notes':'PRUEBA'}
        q.update(k);return q
    D['quotes']+= [
      qt('qn', 'v1', 25, 33, kmV=2, extras=[{'id':'exKmPack','label':'Paquete 575 km (575 km × 0,14€/km)','amount':80.5,'km':575}], extrasAmount=80.5, totalAmount=180.5),
      qt('qu', 'v1', 40, 48, kmV=2, extras=[{'id':'exKmIlimitados','label':'Km ilimitados','amount':420}], extrasAmount=420, totalAmount=520),
      qt('qa', 'v1', 55, 58, extras=[{'id':'exBolsa500','label':'Bolsa +500 km','amount':39.99}], extrasAmount=39.99, totalAmount=139.99),
    ]
    return D

def pdf_text(pg,fn):
    b64=pg.evaluate("""async fn=>{await ensureLib('jspdf');let out=null;const s=window._savePDF;window._savePDF=(doc)=>{out=doc.output('datauristring');};
      try{await eval(fn);}finally{window._savePDF=s;}return out;}""",fn)
    if not b64:return None,''
    import pdfplumber
    f=os.path.join(TMP,'q%d.pdf'%len(os.listdir(TMP)))
    open(f,'wb').write(base64.b64decode(b64.split(',',1)[1]))
    with pdfplumber.open(f) as pdf:
        return f,'\n'.join((p.extract_text() or '') for p in pdf.pages)

UI=r"""()=>{const box=document.getElementById('kmPackBox');if(!box)return null;const bs=[...box.querySelectorAll('button')].filter(b=>b.getClientRects().length);
  const fs=[...box.querySelectorAll('*')].filter(e=>e.getClientRects().length&&e.textContent.trim()&&![...e.children].some(c=>c.textContent.trim()));
  return {small:bs.filter(b=>b.getBoundingClientRect().height<43.5).map(b=>b.textContent),txt:fs.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.textContent.slice(0,30)),
    over:document.documentElement.scrollWidth>innerWidth+1||box.scrollWidth>box.clientWidth+1,n:bs.length,btns:bs.map(b=>b.textContent.replace(/\s+/g,' ').trim()+(b.disabled?' [desact.]':''))};}"""

def run(br,w,path='/'):
    errs=[]
    D=datos()
    ctx,pg=H.open_app(br,data=D,errs=errs,extra="window.confirm=()=>true;",viewport={'width':w,'height':900 if w>500 else 844},tag=path.strip('/') or 'raiz')
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=250:pg.wait_for_timeout(ms)
    tag='%d px %s'%(w,path)
    # ── Precios por tramo ──
    P=J("[1,300,499,500,575,1000,1499,1500,2000,3000,3001,0].map(k=>{const p=_kmPackPrice(k);return p?p.amt:null})")
    exp=[0.15,45,74.85,70,80.5,140,209.86,195,260,390,None,None]
    chk(P==exp,'%s: precios por tramo (límites 1/499/500/1.499/1.500/3.000, ejemplos de Rafael, >3.000 sin precio)'%tag,P)
    chk(J("_kmPackLine(575)")=='575 km × 0,14 €/km = 80,50 €','%s: línea explicativa «575 km × 0,14 €/km = 80,50 €»'%tag,J("_kmPackLine(575)"))
    # ── Retrocompatibilidad: km incluidos y exceso de alquileres antiguos ──
    KI=lambda bid:J("id=>{const v=V.find(v=>(v.bookings||[]).some(b=>b.id===id));return _bkKmInc(v,v.bookings.find(b=>b.id===id))}",bid)
    base3=J("calcKmIncExacto(H_a,'10:00',H_b,'10:00',false)".replace('H_a',json.dumps(d(-1))).replace('H_b',json.dumps(d(2))))
    chk(KI('b81')==base3+550,'%s: alquiler antiguo con bolsa +500 y 50 km sueltos: km incluidos = base + 550'%tag,[KI('b81'),base3])
    baseN=J("calcKmIncExacto(%s,'10:00',%s,'10:00',false)"%(json.dumps(d(3)),json.dumps(d(6))))
    chk(KI('b82')==baseN+575,'%s: alquiler nuevo con paquete de 575: km incluidos = base + 575'%tag,[KI('b82'),baseN])
    chk(KI('b83') is None,'%s: ilimitados nuevos → sin límite'%tag)
    def ret(bid,extra):
        J("id=>{const v=V.find(v=>(v.bookings||[]).some(b=>b.id===id));openV(v.id);openReturnModal(id)}",bid);W(500)
        J("""a=>{const k=document.getElementById('retKm');k.value=String(50000+a);k.dispatchEvent(new Event('input',{bubbles:true}));const f=document.querySelector('.al-fu[data-for="retFuel"] button[data-v="Lleno (100%)"]');if(f)f.click();}""",extra);W(300)
        r=J("({rate:_retKmRate,lim:_retKmLimit,ex:document.getElementById('retKmExtra').value,amt:document.getElementById('retKmAmt').value})")
        J("try{closeSheet()}catch(e){}");W(200)
        return r
    r=ret('b81',base3+550+100)
    chk(r['rate']==0.19 and abs(float(r['amt'] or 0)-19)<0.01,'%s: devolución de alquiler antiguo: exceso a 0,19 €/km (100 km = 19 €), como antes'%tag,r)
    r=ret('b82',baseN+575+100)
    chk(r['rate']==0.2 and r['lim']==baseN+575 and abs(float(r['amt'] or 0)-20)<0.01,'%s: devolución de alquiler nuevo: límite = incluidos + 575 contratados; 100 km × 0,20 = 20 €'%tag,r)
    if CAPTURAS and w==390: pg.screenshot(path=os.path.join(CAPTURAS,'pr21_devolucion_%d.png'%w))
    r=ret('b84',baseN+100) if False else None
    J("openV('v1');openReturnModal('b83')");W(400)
    J("""(()=>{const k=document.getElementById('retKm');k.value='53000';k.dispatchEvent(new Event('input',{bubbles:true}));const f=document.querySelector('.al-fu[data-for="retFuel"] button[data-v="Lleno (100%)"]');if(f)f.click();})()""");W(300)
    r=J("({lim:_retKmLimit,amt:document.getElementById('retKmAmt').value})")
    chk(float(r['amt'] or 0)==0,'%s: con ilimitados no se cobra exceso al devolver'%tag,r)
    J("try{closeSheet()}catch(e){}");W(200)
    # ── Presupuesto nuevo: selector, campo libre, ilimitados según días ──
    J("openNewQuote()");W(400)
    J("document.getElementById('qVehicle').value='v1'")
    J("e=>{document.getElementById('qEnd').value=e;document.getElementById('qEnd').dispatchEvent(new Event('change',{bubbles:true}))}",d(3));W(200)
    J("_qwGo(2)");W(400)
    bx=J("document.getElementById('kmPackBox')?.innerText") or ''
    chk('100 km' in bx and '3.000 km' in bx and '390,00 €' in bx and 'Ilimitados' in bx and 'Bolsa' not in bx and 'Km sueltos' not in bx,'%s: presupuesto: botones rápidos nuevos y ningún pack antiguo'%tag,bx[:200])
    chk(J("document.querySelector('#kmPackBox .kmp-u')?.disabled") is True and '7 días' in bx,'%s: presupuesto de pocos días: «Ilimitados» desactivado con explicación'%tag,bx[-160:])
    ui=J(UI);chk(ui and ui['n']>=10 and not ui['small'] and not ui['txt'] and not ui['over'],'%s: selector de km: botones ≥ 44 px, texto ≥ 12 px, sin desbordes'%tag,ui)
    if CAPTURAS: pg.locator('#kmPackBox').screenshot(path=os.path.join(CAPTURAS,'pr21_presupuesto_botones_%d_%s.png'%(w,path.strip('/') or 'raiz')))
    J("_kmPackPick(300)");W(200)
    ex=J("(_calcQuoteTotal(),(window._qCalc||{}).extrasSelected)")
    chk(ex and any(e['id']=='exKmPack' and e['amount']==45 and e.get('km')==300 for e in ex),'%s: presupuesto: botón 300 km → extra 45 €'%tag,ex)
    J("(()=>{const i=document.getElementById('kmFreeN');i.value='575';_kmPackFree('575');})()");W(200)
    ln=J("document.getElementById('kmPackLine').textContent")
    ex=J("(window._qCalc||{}).extrasSelected")
    chk(ln=='575 km × 0,14 €/km = 80,50 €' and any(e['id']=='exKmPack' and e['amount']==80.5 for e in ex),'%s: campo libre 575 → «575 km × 0,14 €/km = 80,50 €» y 80,50 €'%tag,[ln,ex])
    if CAPTURAS: pg.locator('#kmPackBox').screenshot(path=os.path.join(CAPTURAS,'pr21_campo_libre_%d_%s.png'%(w,path.strip('/') or 'raiz')))
    J("(()=>{const i=document.getElementById('kmFreeN');i.value='3500';_kmPackFree('3500');})()");W(200)
    ln=J("document.getElementById('kmPackLine').textContent")
    chk('Más de 3.000 km' in ln and not any(e['id']=='exKmPack' for e in J("(window._qCalc||{}).extrasSelected")),'%s: campo libre > 3.000 km: sugiere ilimitados y no añade importe'%tag,ln)
    # 7 días o más: ilimitados
    J("e=>{document.getElementById('qEnd').value=e;document.getElementById('qEnd').dispatchEvent(new Event('change',{bubbles:true}));_calcQuoteTotal()}",d(8));W(300)
    chk(J("document.querySelector('#kmPackBox .kmp-u')?.disabled") is False,'%s: presupuesto de 8 días: «Ilimitados» disponible'%tag)
    J("_kmPackPick('unl')");W(200)
    ex=J("(window._qCalc||{}).extrasSelected")
    chk(any(e['id']=='exKmIlimitados' and e['amount']==420 for e in ex),'%s: ilimitados = 420 €'%tag,ex)
    if CAPTURAS: pg.locator('#kmPackBox').screenshot(path=os.path.join(CAPTURAS,'pr21_ilimitados_%d_%s.png'%(w,path.strip('/') or 'raiz')))
    # se acorta a menos de 7 días: se quitan los ilimitados nuevos
    J("e=>{document.getElementById('qEnd').value=e;document.getElementById('qEnd').dispatchEvent(new Event('change',{bubbles:true}));_calcQuoteTotal()}",d(3));W(300)
    ex=J("(window._qCalc||{}).extrasSelected")
    chk(not any(e['id']=='exKmIlimitados' for e in ex),'%s: si el presupuesto se acorta a menos de 7 días, se quitan los ilimitados'%tag,ex)
    # guardar presupuesto con 575
    J("(()=>{const i=document.getElementById('kmFreeN');i.value='575';_kmPackFree('575');})()");W(200)
    J("_qwGo(3)");W(300)
    J("_saveQuote()");W(800)
    q=J("QT.find(q=>q.notes!=='PRUEBA'&&(q.extras||[]).some(e=>e.id==='exKmPack'))")
    chk(q and q.get('kmV')==2 and any(e['id']=='exKmPack' and e['amount']==80.5 for e in q['extras']),'%s: presupuesto guardado con paquete de 575 km (80,50 €) y kmV 2'%tag,q and q.get('extras'))
    J("try{closeSheet()}catch(e){}");W(200)
    # ── Editar presupuesto antiguo: conserva la bolsa antigua y su importe ──
    J("openEditQuote('qa')");W(500)
    bx=J("document.getElementById('kmPackBox')?.innerText") or ''
    chk('Paquete anterior conservado' in bx and 'Bolsa +500 km' in bx,'%s: editar presupuesto antiguo: avisa del paquete anterior conservado'%tag,bx[-160:])
    J("_calcQuoteTotal()")
    ex=J("(window._qCalc||{}).extrasSelected")
    chk(any(e['id']=='exBolsa500' and e['amount']==39.99 for e in ex),'%s: presupuesto antiguo: la bolsa +500 sigue con 39,99 €'%tag,ex)
    J("try{closeSheet()}catch(e){}");W(200)
    # ── PDF del presupuesto ──
    f,T=pdf_text(pg,"generateQuotePDF('qn')")
    need=['PAQUETES DE KM EXTRA','+100 km','15,00€','+200 km','30,00€','+300 km','45,00€','+500 km','70,00€','+750 km','105,00€','+1.000 km','140,00€','+1.500 km','195,00€','+2.000 km','260,00€','+3.000 km','390,00€','Ilimitados','420,00€','desde 7 dias','0,20€/km','+575 km','Paquete 575 km']
    miss=[x for x in need if x not in T]
    chk(f and not miss,'%s: PDF del presupuesto: paquetes nuevos con su precio, ilimitados 420 € desde 7 días, exceso 0,20 €/km y el paquete de 575 km'%tag,miss)
    chk('BOLSAS' not in T and '79,99' not in T and '0,19€/km' not in T and 'Km sueltos' not in T,'%s: PDF del presupuesto: sin packs ni precios antiguos'%tag,[x for x in ['BOLSAS','79,99','0,19€/km','Km sueltos'] if x in T])
    chk('80,50' in T,'%s: PDF del presupuesto: importe del paquete 80,50 €'%tag)
    if f and w==1280:
        import pdfplumber
        with pdfplumber.open(f) as pdf:
            if len(pdf.pages)>1: pdf.pages[1].to_image(resolution=80).save(os.path.join(CAPTURAS or TMP,'pr21_pdf_presupuesto_p2.png'))
        open(os.path.join(CAPTURAS or TMP,'pr21_pdf_presupuesto.txt'),'w').write(T)
    # PDF con configuración modificada en Ajustes
    J("AJ=Object.assign(_ajNorm(AJ),{kmPacks:{tiers:[{to:499,price:0.2},{to:1499,price:0.18},{to:3000,price:0.16}],excess:0.25,quick:[100,400,1000],unl:500,minDays:5}});save()");W(300)
    f,T=pdf_text(pg,"generateQuotePDF('qn')")
    need=['+400 km','80,00€','500,00€','desde 5 dias','0,25€/km','0,20 €/km']
    miss=[x for x in need if x not in T]
    chk(f and not miss and '+750 km' not in T,'%s: PDF del presupuesto con Ajustes modificados: lee la misma configuración'%tag,miss)
    J("delete AJ.kmPacks;save()");W(200)
    # ── Conversión de presupuesto a alquiler ──
    for qid,eid in (('qn','exKmPack'),('qu','exKmIlimitados'),('qa','exBolsa500')):
        J("closeSheet();nav('quotes');_quoteEditId='%s';showQuoteDetail(document.getElementById('PC'))"%qid);W(300);J("convertQuoteToBooking('%s')"%qid);W(1200)
        J("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/convertir|aceptar|continuar/i.test(b.textContent)&&b.getClientRects().length&&b.closest('.ui-dlg,#uiDlg,.dlg'));if(b)b.click();})()");W(800)
    B=J("Object.fromEntries(V.flatMap(v=>(v.bookings||[]).filter(b=>/Generado desde presupuesto/.test(b.notes||'')).map(b=>[b.notes.match(/PRE-2026-\\w+/)[0],{kmV:b.kmV,extras:b.extras,inc:_bkKmInc(v,b)}])))")
    bn=B.get('PRE-2026-QN');bu=B.get('PRE-2026-QU');ba=B.get('PRE-2026-QA')
    chk(bn and bn['kmV']==2 and any(e['id']=='exKmPack' and e['amount']==80.5 for e in bn['extras']),'%s: convertir presupuesto con paquete de 575: el alquiler conserva el paquete y kmV 2'%tag,bn)
    chk(bu and bu['kmV']==2 and bu['inc'] is None and any(e['id']=='exKmIlimitados' and e['amount']==420 for e in bu['extras']),'%s: convertir presupuesto con ilimitados: el alquiler queda con ilimitados'%tag,bu)
    chk(ba and not ba.get('kmV') and any(e['id']=='exBolsa500' for e in ba['extras']),'%s: convertir presupuesto antiguo: conserva la bolsa antigua y las reglas antiguas'%tag,ba)
    # ── Alta de alquiler ──
    J("openNewRental()");W(500)
    chk(J("!!document.getElementById('kmPackBox')") and 'Bolsa' not in (J("document.getElementById('kmPackBox')?.innerText") or 'Bolsa'),'%s: alta de alquiler: selector nuevo'%tag)
    J("try{closeSheet()}catch(e){}");W(200)
    # ── Edición de alquiler antiguo ──
    J("editBooking('b81')");W(500)
    bx=J("document.getElementById('kmPackBox')?.innerText") or ''
    chk('Paquete anterior conservado' in bx,'%s: editar alquiler antiguo: conserva sus packs antiguos'%tag,bx[-160:])
    J("try{closeSheet()}catch(e){}");W(200)
    # ── Contrato ──
    J("openContractForm('v1','b82')");W(600)
    chk(J("!!document.getElementById('kmPackBox')") and J("document.getElementById('kmPackBox').innerText").find('575')>=0,'%s: contrato: selector nuevo con el paquete del alquiler'%tag,J("document.getElementById('kmPackBox')?.innerText"))
    chk(J("document.getElementById('ctKmExtra')?.value")=='0.2','%s: contrato de alquiler nuevo: km excedido 0,20'%tag,J("document.getElementById('ctKmExtra')?.value"))
    J("try{closeSheet()}catch(e){}");W(200)
    J("openContractForm('v1','b81')");W(600)
    chk(J("document.getElementById('ctKmExtra')?.value")=='0.19','%s: contrato de alquiler antiguo: km excedido 0,19 como antes'%tag,J("document.getElementById('ctKmExtra')?.value"))
    J("try{closeSheet()}catch(e){}");W(200)
    # ── Ampliación ──
    J("openExtendBooking('b84')");W(500)
    chk(J("!!document.getElementById('kmPackBox')"),'%s: ampliación: selector de paquetes de km'%tag)
    J("try{closeSheet()}catch(e){}");W(200)
    # ── Coche en gestión: el paquete es un extra más ──
    g=J("(()=>{const v=V.find(v=>v.id==='v2'),b=v.bookings.find(b=>b.id==='b85');return {ex:b.extras,inc:_bkKmInc(v,b)};})()")
    chk(g['ex'] and g['ex'][0]['id']=='exKmPack','%s: coche en gestión: paquete guardado como extra del alquiler'%tag,g)
    # ── Ajustes ──
    J("openKmPackSettings()");W(400)
    chk(J("document.getElementById('kmsExc')?.value")=='0,2' and J("document.getElementById('kmsUnl')?.value")=='420','%s: Ajustes → Paquetes de km muestra los valores por defecto'%tag)
    J("(()=>{document.getElementById('kmsExc').value='0,25';document.getElementById('kmsTo0').value='600';document.getElementById('kmsTo1').value='400';})()")
    J("_kmCfgSave()");W(300)
    chk(J("!AJ.kmPacks") and J("!!document.getElementById('kmsErr')"),'%s: Ajustes: tramos desordenados → no se guarda y avisa'%tag,J("document.getElementById('kmsErr')?.textContent"))
    J("(()=>{document.getElementById('kmsTo1').value='1499';document.getElementById('kmsPr0').value='0,16';})()")
    J("_kmCfgSave()");W(300)
    chk(J("AJ.kmPacks&&AJ.kmPacks.excess===0.25&&AJ.kmPacks.tiers[0].to===600") and J("_kmPackPrice(550).amt")==88,'%s: Ajustes: guardar tramos y exceso modificados (550 km × 0,16 = 88 €)'%tag,J("AJ.kmPacks"))
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    chk(bo.get('settings',{}).get('kmPacks',{}).get('excess')==0.25 and J("_validateBackup(_backupObject())")=='','%s: la copia v4 lleva settings.kmPacks y es válida'%tag,bo.get('settings'))
    bad=copy.deepcopy(bo);bad['settings']['kmPacks']={'tiers':[]}
    chk(J("o=>_validateBackup(o)",bad)!='','%s: importar copia con kmPacks mal formado → rechazada'%tag,J("o=>_validateBackup(o)",bad))
    J("(()=>{window.__AL=[];const f=new File([JSON.stringify(%s)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});})()"%json.dumps(bo));W(800)
    W(1200)
    chk(J("AJ.kmPacks&&AJ.kmPacks.excess===0.25"),'%s: ida y vuelta exportar/importar conserva la configuración de km'%tag,J("AJ.kmPacks"))
    J("openKmPackSettings()");W(300)
    J("_kmCfgReset()");W(300)
    chk(J("!AJ.kmPacks") and J("_kmCfg().excess")==0.2,'%s: restaurar valores por defecto'%tag,J("AJ"))
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    chk('kmPacks' not in bo.get('settings',{}),'%s: con valores por defecto la copia v4 no añade kmPacks'%tag,bo.get('settings'))
    old=copy.deepcopy(bo);old.get('settings',{}).pop('kmPacks',None)
    chk(J("o=>_validateBackup(o)",old)=='','%s: copia v4 antigua (sin kmPacks) sigue siendo válida'%tag,J("o=>_validateBackup(o)",old))
    chk(not errs,'%s: 0 errores JS/CSP'%tag,errs[:3])
    ctx.close()

with H.playwright() as p:
    br=H.launch(p)
    for w in (390,1280):
        run(br,w)
    br.close()
H.fin() if hasattr(H,'fin') else None
