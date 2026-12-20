# Margen para encuadernar (Rafael, 12/12/2026): Rafael imprime los PDF a una cara y los taladra para archivarlos en carpetas de anillas.
# TODOS los PDF dejan 25 mm a la izquierda (PDFS.ML) y unos 13 mm a la derecha (PDFS.MR) en todas las páginas: nada (texto, filete, recuadro,
# imagen, foto ni gráfico) empieza a menos de 25 mm del borde izquierdo ni pasa de 198 mm (12 mm a la derecha como mínimo); ninguna palabra encima de otra ni de una foto;
# las páginas no crecen; nombres de fichero y textos de siempre.
# Genera con datos INVENTADOS los 13 tipos de PDF (contrato de alquiler, contrato de gestión, presupuesto con su página de extras, recibo,
# anexo de ampliación, actas de entrega y devolución con 9 fotos, liquidación, informe del coche, mantenimientos, informe de negocio,
# informe de Analítica y estado de cuenta del cliente) y los mide con pdfplumber (letras, filetes, recuadros e imágenes) y pdftotext -bbox (palabras).
# Uso: python3 tests/test_pdf_margenes.py   ·   DEIROS_PDF_OUT=/carpeta guarda ahí los PDF generados.
import sys,os,re,json,base64,subprocess,html,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
OUT=os.environ.get('DEIROS_PDF_OUT') or tempfile.mkdtemp(prefix='deiros_pdfmargen_')
os.makedirs(OUT,exist_ok=True)
MM=72/25.4;PW=210;ML=25;MR=12;TOL=0.3   # mm: izquierda 25 y derecha 12 como mínimo (PDFS.MR=13 y algunas líneas justificadas pasan ~1 mm) · TOL: redondeo de jsPDF
M,PM=H.MES,H.MES_ANT
# ── Datos inventados: los de siempre + nombres y textos largos (como test_pdf_textos.py) ──
D=H.datos()
VV={v['id']:v for v in D['vehicles']}
o=D['owners'][0];o['name']='Ana Propietaria Ejemplo de la Fuente y Santamaría'
v2=VV['v2'];v2['name']='Fiat Fiorino Combi Maxi Adaptada';v2['model']='Fiorino Combi 1.3 Multijet Largo'
v2['finances']+=[{'id':'e53','type':'expense','amount':48.5,'date':M+'-12','category':'Limpieza','desc':'Limpieza integral de tapicería, factura 2026/1187 del taller Lavados Express Pinto Sur, con recogida','description':'Limpieza integral de tapicería, factura 2026/1187 del taller Lavados Express Pinto Sur, con recogida'},
                 {'id':'e54','type':'expense','amount':1234.56,'date':M+'-13','category':'Combustible','desc':'Repostaje 45 L','description':'Repostaje 45 L'}]
b2=v2['bookings'][0];b2['clientName']='Esteban Marculescu Popescu';b2['notes']='Entrega en el aeropuerto, terminal 4, llamar 30 minutos antes'
b2['deliveryPlace']='Aeropuerto Adolfo Suárez Madrid-Barajas, Terminal 4, planta de llegadas, puerta 10, parking P4'
v2['bookings']+=[H._bk(21,-25,-19,'Ioana Radulescu',120,'amovens','10:00','10:00'),
  dict(H._bk(22,-15,-3,'Bartolomé Wójcik Lucas',200,'sinapp','09:00','09:00',fianza=200,delivered=True,clientPhone='600 000 009',notes='Furgoneta para mudanza larguísima con varias paradas por la Comunidad de Madrid'),
       finance=[{'id':'amp22','type':'income','concept':'Ampliación alquiler ('+H.d(-10)+' → '+H.d(-3)+')','amount':120,'date':H.d(-10),'notes':'Total anterior: 200 · Nuevo total: 320'}])]
v2['bookings'][1]['startDate']=PM+'-26';v2['bookings'][1]['endDate']=M+'-01'
v3=VV['v3'];b3=v3['bookings'][0];b3['clientName']='Alejandro José Martínez de la Fuente y Rodríguez-Santamaría'
b3['finance']=[{'id':'T_amp','type':'income','concept':'Ampliación alquiler ('+b3['endDate']+' → '+H.d(30)+')','amount':60,'date':H.d(0),'notes':'Total anterior: 414.99 · Nuevo total: 474.99'},
               {'id':'fu1','type':'income','concept':'Combustible faltante','amount':31.2,'date':H.d(0),'notes':'Faltan 12 L (Lleno (100%) → 1/4) · 2,60 €/L'}]
b3['deliveryPlace']='Calle de la Constitución Española de 1978, 123, portal 4, Pinto (Madrid)'
b3['extras']=[{'id':'x1','label':'Silla infantil grupo 2/3 con respaldo «premium»','amount':25},{'id':'x2','label':'Entrega a domicilio','amount':50}]
c1=D['clients'][0];c1['name']=b3['clientName'];c1['address']='Calle de la Constitución Española de 1978, 123, portal 4, escalera B, 3º izquierda, 28320 Pinto (Madrid)'
q=D['quotes'][0];q['clientName']='Esteban Marculescu Popescu';q['extras']=[{'id':'x1','label':'Silla infantil grupo 2/3 con respaldo «premium», incluida','amount':25,'price':25}]
q['notes']='Precio especial, válido 7 días'
D['bizFinances'].append({'id':'f9','type':'expense','amount':12.5,'date':M+'-08','category':'Suscripción','desc':'Software de flota, plan «Pro» (renovación anual con descuento por pago adelantado)'})
# Acta con 9 fotos en entrega y devolución (b41, Peugeot 3333DDD), fotos sintéticas del arnés
for b in VV['v4']['bookings']:
    if b['id']=='b41':b.update({'kmStart':46000,'kmEnd':46200,'deliveredFuelLevel':'Lleno (100%)','returnedFuelLevel':'1/4','clientDni':'00000003A','deliveryPlace':'Estación de Pinto','returnPlace':'C/ Real 12, Pinto',
                                'deliveredAt':H.iso(-40,10,5),'returnedAt':H.iso(-37,10,20),'fianzaStatus':'partial','fianzaRetainedAmount':60,'fianzaRetainedReason':'Arañazo en el paragolpes trasero'})
def actas():
    from PIL import Image
    import io
    F=H.fotos_prueba();A={};GU=['frontal','lat_der','trasera','lat_izq','interior','km','combustible']
    for fase,dia in (('entrega',-40),('devolucion',-37)):
        L=[];k=0
        for i,t in enumerate(GU+['dano','dano']):
            im=Image.open(os.path.join(F,'%s_%s.jpg'%(fase,{'km':'km','combustible':'combustible','dano':'dano1'}.get(t,t))))
            b=io.BytesIO();im.save(b,'JPEG',quality=55);big='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
            th=im.copy();th.thumbnail((240,240));b2=io.BytesIO();th.save(b2,'JPEG',quality=55);tb='data:image/jpeg;base64,'+base64.b64encode(b2.getvalue()).decode()
            if t=='dano':k+=1
            fid='b41%s%d'%(fase[0],i);at=H.iso(dia,10,i)
            f={'id':fid,'tipo':t,'n':k if t=='dano' else GU.index(t)+1,'at':at,'nota':'Roce en la puerta trasera derecha' if t=='dano' else '','kb':len(b.getvalue())//1024,'th':tb}
            if t=='dano' and fase=='devolucion':f['nuevo']=(k==1)
            L.append(f);A['users/demo/actas/b41__%s/fotos/%s'%(fase,fid)]={'v':1,'bid':'b41','fase':fase,'tipo':t,'at':at,'kb':f['kb'],'img':big}
        A['users/demo/actas/b41__'+fase]={'v':1,'bid':'b41','vid':'v4','fase':fase,'at':H.iso(dia,10,9),'km':46000 if fase=='entrega' else 46200,'combustible':'Lleno (100%)' if fase=='entrega' else '1/4',
            'lugar':'Estación de Pinto' if fase=='entrega' else '','nota':'Cliente avisado del roce trasero' if fase=='entrega' else '','keep':False,'kb':sum(x['kb'] for x in L),'fotos':L,'subida':{'seconds':1}}
    return A
# (clave, tipo, pasos) — todos los tipos de PDF de la app (ver _pdfName)
JOBS=[('contrato-b3','Contrato de alquiler',["openContractForm('v3','b3')","document.getElementById('ctClNac').value='1990-05-14';_ctGo(4)","generateContractPDF('v3','b3')"]),
      ('contrato-b2','Contrato de alquiler',["openContractForm('v2','b2')","document.getElementById('ctClNac').value='1985-02-03';_ctGo(4)","generateContractPDF('v2','b2')"]),
      ('contrato-gestion','Contrato de gestión',["openMgmtContractForm('o1','v2')","generateMgmtContractPDF('o1','v2')"]),
      ('presupuesto-q1','Presupuesto',["generateQuotePDF('q1')"]),('presupuesto-q3','Presupuesto',["generateQuotePDF('q3')"]),
      ('recibo-b3','Recibo',["generateReceiptPDF('b3')"]),('recibo-b22','Recibo',["generateReceiptPDF('b22')"]),
      ('anexo-b3','Anexo de ampliación',["showBookingById('b3')","generateExtensionPDF('b3')"]),('anexo-b22','Anexo de ampliación',["showBookingById('b22')","generateExtensionPDF('b22')"]),
      ('liquidacion','Liquidación',["dlOwnerReport('o1','%s')"%M]),('liquidacion-ant','Liquidación',["dlOwnerReport('o1','%s')"%PM]),
      ('informe-coche-v2','Informe del coche',["dlReport('v2','%s')"%M]),('informe-coche-v3','Informe del coche',["dlReport('v3','%s')"%M]),
      ('mantenimiento-v3','Mantenimientos',["dlMaintReport('v3')"]),
      ('negocio','Informe de negocio',["dlBizReport('%s','%s','Periodo')"%(PM,M)]),('negocio-todo','Informe de negocio',["dlBizReport('','','COMPLETO')"]),
      ('analitica','Informe de Analítica',["generateAnalyticsPDF('%s','%s')"%(PM,M)]),('analitica-anual','Informe de Analítica',["generateAnalyticsPDF('2025-12','%s')"%M]),
      ('estado-cuenta','Estado de cuenta',["generateClientStatementPDF('c1',true)"]),('estado-cuenta-c3','Estado de cuenta',["generateClientStatementPDF('c3',false)"])]
ACTAS=[('acta-entrega','Acta de entrega','entrega'),('acta-devolucion','Acta de devolución','devolucion')]
SCEN=r"""(()=>{window.__PDF={};window.__AL=[];window.alert=m=>window.__AL.push(String(m));window.confirm=()=>true;
 _savePDF=_pdfDownload=function(doc,fn){window.__PDF[window.__K]={name:fn,u:doc.output('datauristring')};};return true;})()"""
# Páginas de cada PDF en main (c914621) con estos datos: el margen no puede hacer que crezcan (contratos 5 → 6 el 20/12/2026: la cláusula 4.1 gana una línea y la liquidación final pasa a la última página)
PAGS={'contrato-b3':6,'contrato-b2':6,'contrato-gestion':4,'presupuesto-q1':3,'presupuesto-q3':2,'recibo-b3':1,'recibo-b22':1,'anexo-b3':1,'anexo-b22':1,
      'liquidacion':1,'liquidacion-ant':1,'informe-coche-v2':1,'informe-coche-v3':1,'mantenimiento-v3':1,'negocio':4,'negocio-todo':4,'analitica':4,'analitica-anual':4,
      'acta-entrega':2,'acta-devolucion':2,'estado-cuenta':1,'estado-cuenta-c3':1}
def words(p):
    o=subprocess.run(['pdftotext','-bbox',p,'-'],capture_output=True,text=True).stdout
    pages=[];cur=None
    for l in o.splitlines():
        if '<page ' in l:cur=[];pages.append(cur)
        m=re.search(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*)</word>',l)
        if m and cur is not None:cur.append((float(m[1]),float(m[2]),float(m[3]),float(m[4]),html.unescape(m[5])))
    return pages
def _blanco(c):
    return c is not None and all(abs(float(x)-1)<0.01 for x in (c if isinstance(c,(list,tuple)) else [c]))
def medir(p):
    """Por página: lo que empieza a menos de ML mm, lo que pasa de PW-MR mm, palabras encima de otras y palabras encima de una foto."""
    import pdfplumber
    izq,der,sol=[],[],[];X0=(ML-TOL)*MM;X1=(PW-MR+TOL)*MM;ext=[999,0]
    with pdfplumber.open(p) as pdf:
        for n,pg in enumerate(pdf.pages,1):
            objs=[('letra «%s»'%c['text'],c) for c in pg.chars if c['text'].strip()]
            objs+=[('línea',l) for l in pg.lines]+[('curva',c) for c in pg.curves]+[('imagen',i) for i in pg.images]
            # recuadros: los rellenos blancos sin trazo (zonas en blanco de cabecera y pie, que no gastan tinta) no cuentan
            objs+=[('recuadro',r) for r in pg.rects if r.get('stroke') or not (r.get('fill') and _blanco(r.get('non_stroking_color')))]
            for k,o in objs:
                ext[0]=min(ext[0],o['x0']/MM);ext[1]=max(ext[1],o['x1']/MM)
                if o['x0']<X0:izq.append('p%d %s a %.1f mm del borde izquierdo (y=%.0f mm)'%(n,k,o['x0']/MM,o['top']/MM))
                if o['x1']>X1:der.append('p%d %s llega a %.1f mm (máx. %d)'%(n,k,o['x1']/MM,PW-MR))
            ims=[(i['x0'],i['top'],i['x1'],i['bottom']) for i in pg.images if (i['x1']-i['x0'])>15*MM]  # fotos (no el logo)
            ws=sorted(words(p)[n-1],key=lambda w:w[0])
            for i,a in enumerate(ws):
                for b in ws[i+1:]:
                    if b[0]>=a[2]:break
                    ox=min(a[2],b[2])-max(a[0],b[0]);oy=min(a[3],b[3])-max(a[1],b[1])
                    if ox>0.8 and oy>0.5*min(a[3]-a[1],b[3]-b[1]):sol.append('p%d «%s» encima de «%s» (%.1f mm)'%(n,a[4][:30],b[4][:30],ox/MM))
                for im in ims:
                    ox=min(a[2],im[2])-max(a[0],im[0]);oy=min(a[3],im[3])-max(a[1],im[1])
                    if ox>0.8 and oy>0.8:sol.append('p%d «%s» encima de una foto'%(n,a[4][:30]))
        return izq,der,sol,len(pdf.pages),ext
PDFS={}
with H.playwright() as pw:
    br=H.launch(pw);ctx,pg=H.open_app(br,data=D,actas=actas())
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    J(SCEN)
    v3m=[{'id':'m1','type':'expense','date':'2026-03-10','category':'Mantenimiento periódico','amount':180,'description':'Revisión completa con cambio de aceite y filtros, próxima en 15.000 km','maint':{'work':'Aceite y filtros + revisión de frenos completa','km':140000,'nextKm':155000,'nextDate':'2027-03-10','shop':'Taller Mecánico Hermanos Ejemplo de Pinto Sur'}},
         {'id':'m2','type':'expense','date':'2025-09-02','category':'ITV','amount':45,'description':'ITV favorable','maint':{'work':'ITV periódica','km':132000,'shop':'Estación ITV Pinto'}}]
    J("f=>{V.find(v=>v.id==='v3').finances.push(...f);V.forEach(v=>(v.bookings||[]).forEach(b=>_syncBookingToVFinances(v,b)));}",v3m)
    for key,tipo,steps in JOBS:
        J("k=>{window.__K=k;window.__AL=[];try{closeSheet()}catch(e){}}",key);W(200);err=''
        for s in steps:
            try:J("async()=>{await (async()=>{return %s})();}"%s);W(450)
            except Exception as e:err=str(e).split('\n')[0][:200]
        W(300);r=J("k=>window.__PDF[k]||null",key)
        if not r:chk(False,'%s («%s»): se genera'%(tipo,key),{'error':err,'alertas':J("window.__AL")});continue
        f=os.path.join(OUT,key+'.pdf');open(f,'wb').write(base64.b64decode(r['u'].split(',',1)[1]));PDFS[key]=(tipo,f,r['name'])
    J("try{closeSheet()}catch(e){}")
    for key,tipo,fase in ACTAS:
        try:
            r=J("f=>_actaPDF('b41',f).then(r=>({name:r.name,n:r.n,u:r.doc.output('datauristring')}))",fase)
            chk(r['n']==9,'%s: con las 9 fotos de la nube'%tipo,r['n'])
            f=os.path.join(OUT,key+'.pdf');open(f,'wb').write(base64.b64decode(r['u'].split(',',1)[1]));PDFS[key]=(tipo,f,r['name'])
        except Exception as e:chk(False,'%s: se genera'%tipo,str(e)[:200])
    br.close()
tipos=sorted(set(t for t,_,_ in PDFS.values()))
chk(len(PDFS)==len(JOBS)+len(ACTAS) and len(tipos)==13,'Se generan los %d PDF de los 13 tipos'%(len(JOBS)+len(ACTAS)),tipos)
RX=re.compile(r'^[A-Za-z0-9-]+(_[A-Za-z0-9-]+)*\.pdf$')
RES={}
for key,(tipo,f,name) in sorted(PDFS.items()):
    izq,der,sol,np_,ext=medir(f);RES[key]=(np_,ext)
    chk(not izq,'%s («%s»): nada empieza a menos de %d mm del borde izquierdo'%(tipo,key,ML),izq[:4])
    chk(not der,'%s («%s»): nada pasa de %d mm (margen derecho de %d mm)'%(tipo,key,PW-MR,MR),der[:4])
    chk(not sol,'%s («%s»): sin palabras encima de otras ni de las fotos'%(tipo,key),sol[:4])
    chk(ML-TOL<=ext[0]<=ML+0.5 and ext[1]>=PW-MR-3,'%s («%s»): el contenido va de %.1f a %.1f mm (empieza en %d mm y no se encoge de más)'%(tipo,key,ext[0],ext[1],ML))
    if key in PAGS:chk(np_<=PAGS[key],'%s («%s»): %d página(s), no más que antes (%d)'%(tipo,key,np_,PAGS[key]))
    chk(RX.match(name) and '__' not in name,'%s («%s»): nombre de fichero «%s» (como test_pdf_nombres.py)'%(tipo,key,name))
print('Páginas y extensión horizontal (mm):',json.dumps({k:[v[0],round(v[1][0],1),round(v[1][1],1)] for k,v in RES.items()}))
H.fin()
