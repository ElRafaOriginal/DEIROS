# Nombres de fichero de TODOS los PDF (Rafael, 29/11/2026): «Tipo_Dato_Dato_…_Fecha.pdf», sin tildes, eñes, espacios ni signos
# (las palabras de cada dato con «-»), matrícula sin espacios ni guiones, dato vacío omitido (nunca «__»), fecha de generación
# (hoy en Madrid) salvo en los informes de período (su mes o meses). La liquidación no lleva DNI.
# Comprueba cada PDF por descarga y, los que tienen «Enviar», también por el menú de compartir (mismo nombre); el aviso
# «PDF listo» sin toque activo; el móvil (Android e iOS: descarga con nombre, sin abrir una pestaña con el blob; un navegador
# sin «download» hace lo de antes) y descargas reales de Chromium (escritorio y móvil) con su nombre sugerido.
# Uso: python3 tests/test_pdf_nombres.py
import sys,os,re,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d;HOY=H.HOY.isoformat();MES=H.MES
# ── Datos: los de siempre con nombres difíciles (tildes, ñ, espacios, signos, nombre largo, dato vacío) ──
D=H.datos()
VV={v['id']:v for v in D['vehicles']}
VV['v3']['plate']='2135 LGK'
b3=[b for b in VV['v3']['bookings'] if b['id']=='b3'][0]
b3['finance'].append({'id':'T_amp','type':'income','concept':'Ampliación '+b3['endDate']+' → '+d(30),'amount':60,'date':HOY,'notes':'Total anterior: 300 · Nuevo total: 360'})
VV['v4']['plate']='3333-DDD'
for b in VV['v4']['bookings']:
    if b['id']=='b41':b.update({'kmStart':46000,'kmEnd':46200,'deliveredFuelLevel':'Lleno (100%)','returnedFuelLevel':'3/4'})
def bk(i,s,e,cl,**k):
    b={'id':i,'startDate':d(s),'startTime':'10:00','endDate':d(e),'endTime':'10:00','platform':'sinapp','amount':100,'clientName':cl,'finance':[],'extras':[]};b.update(k);return b
VV['v4']['bookings'].append(bk('T_nn',-30,-28,'  Íñigo   Ñúñez Peña  ',delivered=True,returned=True,fianza=200))
VV['v1']['bookings'].append(bk('T_lg',-26,-25,'María de los Ángeles Fernández-Villaverde y Castañeda',delivered=True,returned=True))
VV['v1']['bookings'].append(bk('T_raro',-24,-23,"O'Brien / Søren & Łukasz Straße",delivered=True,returned=True))
VV['v5']['bookings'].append(bk('T_vac',-22,-21,'',delivered=True,returned=True))
D['owners'][0]['name']='Ana López Ñandú'
D['owners'].append({'id':'o2','name':'  Ana   López ','dni':'11111111H','phone':'600 000 099'})
Q={q['id']:q for q in D['quotes']}
Q['q2'].update({'vehicleId':'v3','clientName':'Alejandro José Martínez de la Fuente'})
Q['q3']['vehicleId']=''
q4=dict(Q['q1']);q4.update({'id':'q4','num':'PRE-2026-0050','vehicleId':'','clientName':''});D['quotes'].append(q4)
# ── Capturas: clics en enlaces (descargas), blobs, pestañas, menú de compartir ──
INIT=r"""window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m));};window.confirm=m=>true;
window.__OPEN=[];window.open=function(u,t){window.__OPEN.push(String(u));return {document:{write(){}}};};
window.__AC=[];window.__clk=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){window.__AC.push({href:this.href,download:this.getAttribute('download')||'',target:this.target||''});};
window.__BL={};const _cou=URL.createObjectURL.bind(URL);URL.createObjectURL=function(b){const u=_cou(b);window.__BL[u]={file:b instanceof File,name:b&&b.name||'',type:b&&b.type||''};return u;};
window.__SH=[];window.__shareOn=function(){navigator.share=function(x){window.__SH.push(x.files[0].name);return Promise.resolve();};navigator.canShare=function(x){return !!(x&&x.files&&x.files.length);};};
window.__shareOff=function(){navigator.share=undefined;navigator.canShare=undefined;};"""
LAST="(()=>{const a=__AC[__AC.length-1];return a?Object.assign({n:__AC.length,op:__OPEN.length,bl:__BL[a.href]||null},a):{n:0,op:__OPEN.length};})()"
RX=re.compile(r'^[A-Za-z0-9-]+(_[A-Za-z0-9-]+)*\.pdf$')
CL3='Alejandro-Jose-Martinez-de-la-Fuente'
# (nombre, pasos, nombre esperado, clave de «Enviar» o None)
JOBS=[
 ('Contrato de alquiler',["openContractForm('v3','b3')","document.getElementById('ctClNac').value='1990-05-14';_ctGo(4)","generateContractPDF('v3','b3')"],'Contrato_2135LGK_%s_%s.pdf'%(CL3,HOY),"_pdfSend('ct','v3','b3')"),
 ('Presupuesto',["generateQuotePDF('q2')"],'Presupuesto_2135LGK_%s_%s_PRE-2026-0041.pdf'%(CL3,HOY),"_pdfSend('qt','q2')"),
 ('Presupuesto sin coche',["generateQuotePDF('q3')"],'Presupuesto_Mudanzas-Ejemplo-S-L_%s_PRE-2026-0039.pdf'%HOY,"_pdfSend('qt','q3')"),
 ('Presupuesto sin coche ni cliente',["generateQuotePDF('q4')"],'Presupuesto_%s_PRE-2026-0050.pdf'%HOY,None),
 ('Recibo (tildes, ñ y espacios)',["generateReceiptPDF('T_nn')"],'Recibo_3333DDD_Inigo-Nunez-Pena_%s.pdf'%HOY,"_pdfSend('rc','T_nn')"),
 ('Recibo (nombre largo)',["generateReceiptPDF('T_lg')"],'Recibo_0000AAA_Maria-de-los-Angeles-Fernandez_%s.pdf'%HOY,None),
 ('Recibo (signos y letras raras)',["generateReceiptPDF('T_raro')"],'Recibo_0000AAA_O-Brien-Soren-Lukasz-Strasse_%s.pdf'%HOY,None),
 ('Recibo sin cliente',["generateReceiptPDF('T_vac')"],'Recibo_4444EEE_%s.pdf'%HOY,"_pdfSend('rc','T_vac')"),
 ('Anexo de ampliación',["showBookingById('b3')","generateExtensionPDF('b3')"],'Anexo-ampliacion_2135LGK_%s_%s.pdf'%(CL3,HOY),"_pdfSend('ax','b3')"),
 ('Contrato de gestión',["openMgmtContractForm('o1','v2')","generateMgmtContractPDF('o1','v2')"],'Contrato-gestion_1111BBB_Ana-Lopez-Nandu_%s.pdf'%HOY,None),
 ('Contrato de gestión sin coche',["openMgmtContractForm('o2')","generateMgmtContractPDF('o2')"],'Contrato-gestion_Ana-Lopez_%s.pdf'%HOY,None),
 ('Liquidación',["dlOwnerReport('o1','%s')"%MES],'Liquidacion_Ana-Lopez-Nandu_%s.pdf'%MES,"_pdfSend('lq','o1','%s')"%MES),
 ('Informe del coche',["dlReport('v3','%s')"%MES],'Informe-coche_2135LGK_%s.pdf'%MES,None),
 ('Mantenimientos',["dlMaintReport('v3')"],'Mantenimientos_2135LGK_%s.pdf'%HOY,None),
 ('Informe de negocio (rango)',["dlBizReport('2026-09','2026-11','x')"],'Informe-negocio_2026-09_2026-11.pdf',None),
 ('Informe de negocio (un mes)',["dlBizReport('2026-11','2026-11','MES: Nov 2026')"],'Informe-negocio_2026-11.pdf',None),
 ('Informe de negocio (todo)',["dlBizReport('','','COMPLETO')"],'Informe-negocio_Todo_%s.pdf'%HOY,None),
 ('Informe de Analítica (rango)',["generateAnalyticsPDF('2026-09','2026-11')"],'Informe-analitica_2026-09_2026-11.pdf',None),
 ('Informe de Analítica (al revés)',["generateAnalyticsPDF('2026-11','2026-09')"],'Informe-analitica_2026-09_2026-11.pdf',None),
 ('Informe de Analítica (un mes)',["generateAnalyticsPDF('2026-11','2026-11')"],'Informe-analitica_2026-11.pdf',None)]
ACTAS=[('entrega','Acta-entrega_3333DDD_Marta-Ruiz_%s.pdf'%HOY),('devolucion','Acta-devolucion_3333DDD_Marta-Ruiz_%s.pdf'%HOY)]
def gen(pg,steps):
    pg.evaluate("window.__AC=[];window.__OPEN=[];window.__SH=[];window.__AL=[];document.getElementById('actaOf')?.remove();document.getElementById('ownerRepOv')?.remove();try{closeSheet()}catch(e){}");pg.wait_for_timeout(150)
    for s in steps:pg.evaluate("async()=>{await (async()=>{return %s})();}"%s);pg.wait_for_timeout(350)
    pg.wait_for_timeout(250);return pg.evaluate(LAST)
def forma(n):return bool(n) and RX.match(n) and '__' not in n and not re.search(r'[^\x00-\x7f]',n)
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra=INIT)
    pg.evaluate("ensureLib('jspdf')");pg.wait_for_timeout(500)
    # ── 1 · Nombre al descargar (escritorio) y al «Enviar» (menú de compartir), en todos los PDF ──
    for name,steps,exp,send in JOBS:
        pg.evaluate("__shareOff()")
        r=gen(pg,steps);al=pg.evaluate("window.__AL")
        chk(r['n']==1 and r['download']==exp and forma(r['download']) and not al,'%s · descarga «%s»'%(name,r.get('download')),{'esperado':exp,'alertas':al})
        if send:
            pg.evaluate("__shareOn()");gen(pg,[send]);sh=pg.evaluate("window.__SH")
            chk(sh==[exp] and pg.evaluate("__AC.length")==0,'%s · «Enviar» comparte «%s» (el mismo nombre)'%(name,sh[0] if sh else None),sh)
            pg.evaluate("__shareOff()");r2=gen(pg,[send])
            chk(r2['download']==exp,'%s · «Enviar» sin menú de compartir: descarga con el mismo nombre'%name,r2.get('download'))
    for fase,exp in ACTAS:
        pg.evaluate("__shareOff()");pg.evaluate("window.__AC=[];window.__SH=[]")
        pg.evaluate("f=>_actaPDF('b41',f).then(r=>{window.__R=r;_actaDo(r,0);})",fase);pg.wait_for_timeout(300);r=pg.evaluate(LAST)
        chk(r['download']==exp and forma(exp),'Acta de %s · «Generar acta» descarga «%s» (fecha de hoy, no la del alquiler)'%(fase,r.get('download')),exp)
        pg.evaluate("__shareOn()");pg.evaluate("window.__AC=[];window.__SH=[];_actaDo(window.__R,1)");pg.wait_for_timeout(300)
        chk(pg.evaluate("window.__SH")==[exp],'Acta de %s · «Enviar acta» comparte el mismo nombre'%fase,pg.evaluate("window.__SH"))
        chk(pg.evaluate("window.__R.name")==exp,'Acta de %s · aviso «Acta lista» con el mismo nombre'%fase)
    # ── 2 · Reglas: sin «__», sin DNI en la liquidación, nada de los nombres antiguos ──
    pg.evaluate("__shareOff()")
    liq=gen(pg,["dlOwnerReport('o1','%s')"%MES])['download']
    chk('00000000T' not in liq and 'INFORME' not in liq and 'SNDNI' not in liq,'Liquidación sin DNI (antes «INFORME_<dni>_…»)',liq)
    ow2=gen(pg,["dlOwnerReport('o2','%s')"%MES])['download']
    chk(ow2=='Liquidacion_Ana-Lopez_%s.pdf'%MES and '11111111H' not in ow2,'Liquidación de un propietario sin coches: «%s», sin DNI'%ow2)
    U=pg.evaluate(r"""[_pdfName('Recibo',['', null, undefined, '  ', '---', '2135LGK', 'Juan Pérez', '2026-11-20']),_pdfName('Contrato',[_pdfMat(' 2135 lgk '),'Ñandú  Ç','x'.repeat(60)]),
      _pdfName('Presupuesto',[_pdfMat(''),'',HOY='2026-11-20','P-2026-053']),_pdfMat('21-35 · L.G.K')]""".replace("HOY='2026-11-20'","'2026-11-20'"))
    chk(U==['Recibo_2135LGK_Juan-Perez_2026-11-20.pdf','Contrato_2135lgk_Nandu-C_'+'x'*40+'.pdf','Presupuesto_2026-11-20_P-2026-053.pdf','2135LGK'],
        '_pdfName: datos vacíos fuera (sin «__»), ñ y ç sin tilde, dato de más de 40 letras recortado, matrícula sin espacios, puntos ni guiones',U)
    # ── 3 · Aviso «PDF listo» (sin toque activo): enseña el nombre y, al tocarlo, descarga o comparte con ese nombre ──
    pg.evaluate("window.__UA=navigator.userActivation;Object.defineProperty(navigator,'userActivation',{configurable:true,get:()=>({isActive:false,hasBeenActive:true})})")
    exp='Recibo_3333DDD_Inigo-Nunez-Pena_%s.pdf'%HOY
    gen(pg,["generateReceiptPDF('T_nn')"]);tx=pg.evaluate("(document.getElementById('actaOf')||{}).textContent||''")
    chk(tx.startswith('PDF listo: '+exp) and pg.evaluate("__AC.length")==0,'Sin toque activo: aviso «PDF listo: %s» y aún no descarga'%exp,tx)
    pg.locator('#actaOf button').click();pg.wait_for_timeout(300)
    chk(pg.evaluate("__AC.length&&__AC[__AC.length-1].download")==exp,'Al tocar el aviso, descarga con ese nombre')
    pg.evaluate("__shareOn()");gen(pg,["_pdfSend('rc','T_nn')"]);tx=pg.evaluate("(document.getElementById('actaOf')||{}).textContent||''")
    chk(tx.startswith('PDF listo: '+exp) and 'Enviar' in tx,'«Enviar» sin toque activo: aviso con el mismo nombre y botón Enviar',tx)
    pg.locator('#actaOf button').click();pg.wait_for_timeout(300)
    chk(pg.evaluate("window.__SH")==[exp],'Al tocar «Enviar» del aviso, comparte con ese nombre',pg.evaluate("window.__SH"))
    pg.evaluate("Object.defineProperty(navigator,'userActivation',{configurable:true,get:()=>window.__UA});__shareOff()")
    # ── 4 · Móvil (Android e iOS): descarga con nombre (File con ese nombre) y sin abrir pestaña con el blob ──
    for so,ua in (('Android','Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'),
                  ('iPhone','Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')):
        pg.evaluate("u=>Object.defineProperty(navigator,'userAgent',{configurable:true,get:()=>u})",ua)
        for steps,exp in ((["generateReceiptPDF('T_nn')"],'Recibo_3333DDD_Inigo-Nunez-Pena_%s.pdf'%HOY),(["generateQuotePDF('q2')"],'Presupuesto_2135LGK_%s_%s_PRE-2026-0041.pdf'%(CL3,HOY)),
                          (["dlOwnerReport('o1','%s')"%MES],'Liquidacion_Ana-Lopez-Nandu_%s.pdf'%MES)):
            r=gen(pg,steps)
            chk(r['n']==1 and r['download']==exp and r['op']==0 and not r['target'] and r['bl'] and r['bl']['type']=='application/pdf','%s · %s: descarga «%s» sin abrir pestaña con el blob'%(so,exp.split('_')[0],r.get('download')),r)
        r=gen(pg,["generateReceiptPDF('T_nn')"])
        chk(r['bl'] and r['bl']['file'] and r['bl']['name']=='Recibo_3333DDD_Inigo-Nunez-Pena_%s.pdf'%HOY,'%s · el PDF va como File con su nombre'%so,r.get('bl'))
        pg.evaluate("__shareOn()");gen(pg,["_pdfSend('qt','q2')"])
        chk(pg.evaluate("window.__SH")==['Presupuesto_2135LGK_%s_%s_PRE-2026-0041.pdf'%(CL3,HOY)] and pg.evaluate("__AC.length+__OPEN.length")==0,'%s · «Enviar» comparte con el mismo nombre'%so)
        pg.evaluate("__shareOff()")
    # Navegador antiguo sin «download»: lo de antes (pestaña nueva con el PDF)
    pg.evaluate("delete HTMLAnchorElement.prototype.download")
    r=gen(pg,["generateReceiptPDF('T_nn')"])
    chk(pg.evaluate("'download' in HTMLAnchorElement.prototype")==False and r['op']==1 and r['n']==0,'Móvil sin «download» (navegador antiguo): abre el PDF en otra pestaña, como antes',r)
    ctx.close()
    # ── 5 · Descargas reales de Chromium: el nombre sugerido es el del PDF (escritorio y móvil) y en el móvil no se abre otra pestaña ──
    for so,kw in (('Escritorio',{}),('Móvil Android',{'user_agent':'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36','is_mobile':True,'has_touch':True})):
        c2,p2=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m));};window.confirm=m=>true;",accept_downloads=True,**kw)
        p2.evaluate("ensureLib('jspdf')");p2.wait_for_timeout(400)
        for js,exp in (("generateReceiptPDF('T_nn')",'Recibo_3333DDD_Inigo-Nunez-Pena_%s.pdf'%HOY),("dlOwnerReport('o1','%s')"%MES,'Liquidacion_Ana-Lopez-Nandu_%s.pdf'%MES)):
            try:
                with p2.expect_download(timeout=15000) as dl:p2.evaluate(js)
                fn=dl.value.suggested_filename
            except Exception as e:fn='(sin descarga: %s)'%str(e).split('\n')[0][:80]
            p2.wait_for_timeout(300)
            chk(fn==exp and len(c2.pages)==1,'%s · descarga real «%s», sin pestañas nuevas'%(so,fn),{'esperado':exp,'pestañas':len(c2.pages)})
        c2.close()
    br.close()
H.fin()
