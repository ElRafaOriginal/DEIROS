# IVA · método de pago (Rafael, 09/12/2026): el alquiler, cada extra y cada ampliación tienen su método (campo opcional payMethod).
# Alta y edición lo escriben (los extras nuevos empiezan con el del alquiler y cada extra conserva el suyo al editar), la ficha del alquiler
# los cambia uno a uno, «Ampliar» lo pregunta (empieza con el del alquiler), la copia de seguridad v4 lo conserva y las copias antiguas sin él valen.
# Sin elegir método no se escribe ningún campo nuevo. Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid).
# Uso: python3 tests/test_iva_metodo.py
import sys,os,re,json,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""
BK="id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return JSON.parse(JSON.stringify(b));}}"
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)
    ids=lambda:J("V.find(v=>v.id==='v1').bookings.map(b=>b.id)")
    print('── 1. Alta ──')
    n0=len(ids())
    J("closeSheet();openV('v1');openNewRental();0");W(500)
    chk(J("(()=>{const s=document.getElementById('rPay');return s?[...s.options].map(o=>o.value+'|'+o.textContent).join(','):null})()")=='|Sin indicar,efectivo|Efectivo,bizum|Bizum,transferencia|Transferencia,tarjeta|Tarjeta,plataforma|Plataforma','El formulario de alta tiene «Método de pago»: Sin indicar, Efectivo, Bizum, Transferencia, Tarjeta y Plataforma')
    J("([s,e])=>{const g=id=>document.getElementById(id);g('rSD').value=s;g('rED').value=e;g('rAmt').value='120';g('rClientPicker').value='Ana PRUEBA IVA';g('rCN').value='Ana PRUEBA IVA';g('rClBirth').value='1980-01-01';g('rCDNIvis').value='00000099A';g('rCDNI').value='00000099A';}",[H.d(60),H.d(63)])
    J("document.getElementById('row_ex_exSeguroLimpieza').click();0");W(200)
    J("document.getElementById('rPay').value='bizum';0")
    J("submitRental();0");W(600)
    ids1=ids();chk(len(ids1)==n0+1,'Se crea el alquiler',[n0,len(ids1)])
    nid=ids1[-1];b=J(BK,nid)
    chk(b.get('payMethod')=='bizum' and [e.get('payMethod') for e in b['extras']]==['bizum'] and len(b['extras'])==1,'Alta con Bizum: el alquiler y su extra (empieza con el del alquiler) llevan payMethod «bizum»',[b.get('payMethod'),b['extras']])
    # sin elegir método: ningún campo nuevo
    J("closeSheet();openV('v1');openNewRental();0");W(500)
    J("([s,e])=>{const g=id=>document.getElementById(id);g('rSD').value=s;g('rED').value=e;g('rAmt').value='90';g('rClientPicker').value='Ben PRUEBA IVA';g('rCN').value='Ben PRUEBA IVA';g('rClBirth').value='1980-01-01';g('rCDNIvis').value='00000098B';g('rCDNI').value='00000098B';}",[H.d(70),H.d(72)])
    J("document.getElementById('row_ex_exSeguroLimpieza').click();0");W(200)
    J("submitRental();0");W(600)
    sid=ids()[-1];b2=J(BK,sid)
    chk(sid!=nid and 'payMethod' not in b2 and all('payMethod' not in e for e in b2['extras']),'Alta sin elegir método: no se escribe ningún campo nuevo (sin método = sin IVA)',[b2.get('payMethod'),b2['extras']])
    print('── 2. Ficha del alquiler ──')
    J("([id])=>{try{closeSheet()}catch(e){};openV('v1');showBooking(id)}",[nid]);W(500)
    t=J("document.getElementById('SC').innerText")
    chk('Método de pago' in t and 'Alquiler' in t and 'Llevan IVA: bizum, transferencia y tarjeta' in t,'La ficha tiene la sección «Método de pago» con el alquiler y la nota de qué métodos llevan IVA',t[:0])
    rows=J("[...document.querySelectorAll('#SC .iva-r')].map(r=>[r.querySelector('label span').textContent.trim(),r.querySelector('select').value])")
    chk(len(rows)==2 and rows[0]==['Alquiler','bizum'] and rows[1][1]=='bizum','Una fila por el alquiler y una por cada extra, con su método',rows)
    if H.CAPTURAS:
        J("document.querySelector('#SC .iva-r').scrollIntoView({block:'center'});0");W(200);pg.screenshot(path=os.path.join(H.CAPTURAS,'iva-ficha-movil-oscuro.png'))
    J("()=>{const s=document.querySelectorAll('#SC .iva-r select')[1];s.value='efectivo';s.dispatchEvent(new Event('change',{bubbles:true}));}");W(200)
    b=J(BK,nid);chk(b['extras'][0].get('payMethod')=='efectivo' and b.get('payMethod')=='bizum','Cambiar el método del extra lo guarda solo en ese extra',[b['payMethod'],b['extras']])
    J("()=>{const s=document.querySelectorAll('#SC .iva-r select')[1];s.value='';s.dispatchEvent(new Event('change',{bubbles:true}));}");W(200)
    b=J(BK,nid);chk('payMethod' not in b['extras'][0],'«Sin indicar» quita el campo (no queda vacío ni inventado)',b['extras'])
    J("()=>{const s=document.querySelectorAll('#SC .iva-r select')[1];s.value='tarjeta';s.dispatchEvent(new Event('change',{bubbles:true}));}");W(200)
    print('── 3. Ampliar ──')
    J("([id])=>{try{closeSheet()}catch(e){};openV('v1');openExtendBooking(id)}",[nid]);W(500)
    chk(J("document.getElementById('extPay')&&document.getElementById('extPay').value")=='bizum','«Ampliar» pregunta el método de la ampliación y empieza con el del alquiler (bizum)')
    J("([e])=>{const g=id=>document.getElementById(id);g('extNewEnd').value=e;_extUpdateCalc();g('extDiff').value='45';window._extLast='diff';_extUpdateCalc();g('extPay').value='transferencia';}",[H.d(65)])
    J("_confirmExtend();0");W(600)
    b=J(BK,nid);am=[f for f in b['finance'] if str(f.get('concept','')).startswith('Ampliaci')]
    chk(len(am)==1 and am[0]['amount']==45 and am[0].get('payMethod')=='transferencia','La ampliación (45 €) se guarda con su método elegido (transferencia), distinto del alquiler',am)
    J("closeSheet();0")
    print('── 4. Edición ──')
    J("([id])=>{try{closeSheet()}catch(e){};openV('v1');editBooking(id)}",[nid]);W(500)
    chk(J("document.getElementById('rPay').value")=='bizum','El formulario de edición muestra el método guardado (bizum)')
    J("document.getElementById('rPay').value='transferencia';0")
    J("([id])=>{submitEditBooking(id)}",[nid]);W(600)
    b=J(BK,nid);am=[f for f in b['finance'] if str(f.get('concept','')).startswith('Ampliaci')]
    chk(b.get('payMethod')=='transferencia','Editar cambia el método del alquiler (transferencia)',[b.get('payMethod'),J("window.__AL")])
    chk([e.get('payMethod') for e in b['extras']]==['tarjeta'],'El extra conserva el suyo (tarjeta) aunque cambie el del alquiler',b['extras'])
    chk(len(am)==1 and am[0].get('payMethod')=='transferencia','La ampliación conserva su método',am)
    print('── 5. Copia de seguridad v4 ──')
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    bb=[x for v in bo['vehicles'] for x in v['bookings'] if x['id']==nid][0]
    chk(bb.get('payMethod')=='transferencia' and bb['extras'][0].get('payMethod')=='tarjeta' and any(f.get('payMethod')=='transferencia' for f in bb['finance']),'La copia exporta el método del alquiler, del extra y de la ampliación',[bb.get('payMethod'),bb['extras'],[f.get('payMethod') for f in bb['finance']]])
    chk(','.join(bo)=='version,exportedAt,vehicles,bizFinances,owners,clients,recurring,quotes,settings,fines,ownerClosings,company,photos','La copia mantiene sus claves de siempre',','.join(bo))
    chk(J("_validateBackup(_backupObject())")=='','La copia con método es válida')
    antes=J(BK,nid)
    J(IMP,bo);W(1800)
    chk(J(BK,nid)==antes,'Importar la copia devuelve el alquiler idéntico, con sus métodos',J("window.__AL"))
    old=copy.deepcopy(bo)
    for v in old['vehicles']:
        for x in v['bookings']:
            x.pop('payMethod',None)
            for e in x.get('extras',[]):e.pop('payMethod',None)
            for f in x.get('finance',[]):f.pop('payMethod',None)
    J("o=>{window.__OLD=o}",old)
    chk(J("_validateBackup(__OLD)")=='','Una copia antigua sin el campo es válida')
    J(IMP,old);W(1800)
    chk(J("window.__AL.length")==0 and 'payMethod' not in J(BK,nid) and len(ids())>=1,'Importar una copia antigua funciona: los alquileres quedan sin método (sin IVA)',J("window.__AL"))
    mal=copy.deepcopy(bo);[x for v in mal['vehicles'] for x in v['bookings'] if x['id']==nid][0]['payMethod']=5
    J("o=>{window.__MAL=o}",mal)
    chk('método de pago' in J("_validateBackup(__MAL)"),'Un método que no es texto se rechaza con su aviso',J("_validateBackup(__MAL)"))
    J("()=>{const b=V.find(v=>v.id==='v1').bookings[0];b.payMethod='xyz';(b.extras=b.extras||[]).push({id:'z',label:'z',amount:1,payMethod:'qq'});_normBooking(b)}")
    chk(J("(()=>{const b=V.find(v=>v.id==='v1').bookings[0];return [b.payMethod,b.extras.slice(-1)[0].payMethod]})()")==['',''],'Un método desconocido se normaliza a «sin indicar»')
    br.close()
H.fin()
