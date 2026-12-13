# A11 (auditoría 13/12/2026): borrar un cliente es una supresión real. Además de lo de siempre (nombre, DNI y teléfono del alquiler,
# conductor adicional y nombre del presupuesto), sus datos (nombre, DNI/NIE, teléfono, email y domicilio) desaparecen de:
#  · las notas, el lugar de entrega y el de devolución (su domicilio → «Lugar anonimizado») y el motivo de la fianza de sus alquileres;
#  · los movimientos del alquiler (descripción, referencia y notas) en el coche, en el alquiler y en Negocio;
#  · las notas de sus presupuestos;
#  · las actas de entrega y devolución en Firestore (lugar, nota y notas de las fotos), sin tocar sus fotos;
#  · las copias locales de cambios sin subir (deiros_pend_v1_demo y _ant), que conservan su fecha.
# Sin conexión se avisa de que las actas que no se pueden leer conservan sus datos. Importes, fechas, otros clientes y otras actas no cambian;
# la ficha no reaparece. Datos de PRUEBA inventados (Firebase falso del arnés).
# Uso: python3 tests/test_supresion_cliente.py
import sys,os,json,copy,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d
KEY='deiros_pend_v1_demo'
NOM='Sofía Supresión Prueba';DNI='00000021X';TEL='600 000 021';MAIL='sofia@ejemplo.es';DOM='C/ Privada 7, 28320 Pinto'
# Restos que no pueden quedar en ningún sitio (sin mayúsculas ni acentos): nombre, apellido raro, DNI, teléfono (con y sin espacios), email y calle
RESTOS=['sofia supresion','supresion prueba','00000021x','600 000 021','600000021','600.000.021','sofia@ejemplo.es','privada 7','privada, 7']
def datos():
    D=H.datos()
    D['clients'].append({'id':'cs','name':NOM,'dni':DNI,'phone':TEL,'email':MAIL,'address':DOM,'birthdate':'1985-03-02','nationality':'Española','license':'B-21','licenseExp':d(500),'rating':3,'bookingIds':['bs1'],'notes':'Ficha de prueba'})
    for v in D['vehicles']:
        if v['id']=='v4':
            v['bookings'].append({'id':'bs1','startDate':d(-30),'startTime':'10:00','endDate':d(-25),'endTime':'10:00','platform':'sinapp','amount':150,
              'clientName':NOM,'clientPhone':TEL,'clientDni':DNI,'fianza':200,'delivered':True,'returned':True,'fianzaStatus':'partial','fianzaRetainedAmount':50,
              'fianzaRetainedReason':'Daños; avisado a Sofía Supresión Prueba (tel. 600000021)',
              'notes':'Llamar a SOFIA SUPRESION PRUEBA al +34 600 000 021 · DNI 00000021-X · sofia@ejemplo.es · vive en C/Privada 7 28320 Pinto',
              'deliveryPlace':DOM,'returnPlace':'c/ privada 7','extras':[{'id':'exLimpieza','label':'Limpieza','amount':20}],
              'finance':[{'id':'sf1','type':'income','concept':'Limpieza','amount':20,'date':d(-30),'notes':'Extra contratado · '+NOM}],
              'financeIds':['sp1'],'financeId':'sp1'})
            v['finances'].append({'id':'sp1','type':'income','date':d(-30),'category':'Alquiler','amount':150,'description':'Sin app · '+NOM+' · Llamar 600 000 021','_bookingId':'bs1'})
            v['finances'].append({'id':'sp2','type':'income','date':d(-30),'category':'Limpieza','amount':20,'description':'Limpieza · '+NOM+' · 3333DDD','_bookingId':'bs1','_autoExtra':True})
        if v['id']=='v1':  # es la conductora adicional de un alquiler de otra persona
            v['bookings'].append({'id':'bs2','startDate':d(30),'startTime':'10:00','endDate':d(33),'endTime':'10:00','platform':'sinapp','amount':90,
              'clientName':'Tomás Titular Ejemplo','clientPhone':'600 000 099','clientDni':'00000099Y','hasExtraDriver':True,
              'extraDriverName':NOM,'extraDriverDni':DNI,'extraDriverId':'cs','extraDriverLicense':'B-21','extraDriverBirth':'1985-03-02',
              'notes':'Conduce también Sofía Supresión Prueba','deliveryPlace':'Estación de Pinto','returnPlace':'Estación de Pinto','finance':[],'extras':[]})
    D['bizFinances'].append({'id':'sbf','type':'income','amount':10,'date':d(-30),'category':'Otros','desc':'x','description':'Ajuste '+NOM,'_bookingId':'bs1'})
    D['quotes'].append({'id':'qs1','num':'PRE-2026-0077','vehicleId':'v4','clientName':NOM,'clientId':'cs','createdAt':d(-40)+'T10:00:00','startDate':d(-30),'startTime':'10:00','endDate':d(-25),'endTime':'10:00','dur':5,'baseAmount':150,'extras':[],'discount':0,'fianza':200,'status':'convertido','bookingId':'bs1','total':150,'totalAmount':150,
                        'notes':'Pide entrega en su casa (C/ Privada 7, 28320 Pinto); tel 600-000-021'})
    return D
def actas():
    ft=lambda i,nota:{'id':i,'tipo':'dano','n':1,'at':H.iso(-30),'nota':nota,'kb':12,'th':''}
    return {'users/demo/actas/bs1__entrega':{'v':1,'bid':'bs1','vid':'v4','fase':'entrega','at':H.iso(-30),'km':48000,'combustible':'Lleno (100%)','lugar':DOM,'nota':'Entregado a Sofía Supresión Prueba, tel 600000021','keep':False,'kb':12,'fotos':[ft('fs1','Rayón visto con Sofía Supresión Prueba')]},
            'users/demo/actas/bs1__entrega/fotos/fs1':{'id':'fs1','d':'data:image/jpeg;base64,AAAA'},
            'users/demo/actas/bs1__devolucion':{'v':1,'bid':'bs1','vid':'v4','fase':'devolucion','at':H.iso(-25),'km':48600,'combustible':'1/2','lugar':'','nota':'Devuelve SOFÍA SUPRESIÓN PRUEBA','keep':False,'kb':0,'fotos':[]},
            'users/demo/actas/b3__entrega':{'v':1,'bid':'b3','vid':'v3','fase':'entrega','at':H.iso(-32),'km':140100,'combustible':'Lleno (100%)','lugar':'C/ Ejemplo 1, 28320 Pinto','nota':'Entregado a Alejandro','keep':False,'kb':0,'fotos':[]}}
def pend_copy(D,nombre):
    p=copy.deepcopy(D);p['vehicles'][0]['name']=nombre;p['rev']=D['rev']+1
    return {'uid':'demo','baseRev':D['rev'],'at':'2026-11-19T18:30:00.000Z','payload':p}
def restos(s):
    s=s.lower()
    import unicodedata
    s=''.join(c for c in unicodedata.normalize('NFD',s) if unicodedata.category(c)!='Mn')
    return [r for r in RESTOS if r in s]
TOASTS="(()=>{const o=_saveToast;window.__TS=[];_saveToast=function(t){__TS.push(String(t));return o.apply(this,arguments);};return 1;})()"
CAP="window.__CF=[];window.confirm=m=>{__CF.push(String(m));return true};window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};"
NUM=r"""(()=>{const o={};V.forEach(v=>{(v.bookings||[]).forEach(b=>{o[b.id]=[b.amount,b.fianza,b.startDate,b.endDate,b.fianzaRetainedAmount,(b.finance||[]).map(f=>[f.amount,f.date,f.type])];});(v.finances||[]).forEach(f=>{o['f'+f.id]=[f.amount,f.date,f.type];});});BF.forEach(f=>{o['bf'+f.id]=[f.amount,f.date];});QT.forEach(q=>{o['q'+q.id]=[q.baseAmount,q.status,q.startDate];});return JSON.stringify(o);})()"""
with H.playwright() as p:
    br=H.launch(p)
    D=datos();A0=actas()
    # Copias locales: una «_ant» de otra sesión aún sin decidir (hoja «Hay cambios sin subir») y la actual
    ex=CAP+"localStorage.setItem('%s_ant',%s);"%(KEY,json.dumps(json.dumps(pend_copy(D,'PRUEBA copia vieja'))))
    ctx,pg=H.open_app(br,data=D,actas=A0,extra=ex,tag='online');J=pg.evaluate;W=pg.wait_for_timeout
    chk('Hay cambios sin subir' in J("document.getElementById('SC').innerText"),'Arranque con una copia local sin decidir (hoja «Hay cambios sin subir»)')
    J("_shTryClose()");W(200)
    J("()=>{V.find(v=>v.id==='v5').name='PRUEBA cambio local';_pendWrite();}")  # copia actual en el móvil (como si hubiera fallado un guardado)
    chk(J("!!localStorage.getItem('%s')&&!!localStorage.getItem('%s_ant')"%(KEY,KEY)),'Hay dos copias locales (actual y _ant) con los datos del cliente',)
    chk(len(restos(J("localStorage.getItem('%s')+localStorage.getItem('%s_ant')"%(KEY,KEY))))>0,'…y llevan sus datos personales antes de borrar')
    m0=J(H.MONEY);n0=J(NUM)
    b3=J("JSON.stringify(V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3'))");q1=J("JSON.stringify(QT.find(q=>q.id==='q1'))");at0=J("localStorage.getItem('%s_ant')"%KEY)
    at0=json.loads(at0)['at']
    J(TOASTS);J("deleteClient('cs')");W(3000)
    cf=J("__CF.slice(-1)[0]||''")
    chk('notas' in cf and 'lugares de entrega y devolución' in cf and 'actas de entrega y devolución' in cf and 'Sin conexión' not in cf,'El aviso de supresión dice que también se anonimizan notas, lugares y actas',cf)
    # ── Memoria ──
    b=J("V.find(v=>v.id==='v4').bookings.find(b=>b.id==='bs1')")
    chk(b['clientName']=='Cliente anonimizado' and b['clientPhone']=='' and b['clientDni']=='','Titular: nombre, teléfono y DNI anonimizados (como siempre)',[b['clientName'],b['clientPhone'],b['clientDni']])
    chk(b['notes']=='Llamar a Cliente anonimizado al (dato anonimizado) · DNI (dato anonimizado) · (dato anonimizado) · vive en Lugar anonimizado','Notas del alquiler: nombre, teléfono +34, DNI con guion, email y domicilio fuera',b['notes'])
    chk(b['deliveryPlace']=='Lugar anonimizado' and b['returnPlace']=='Lugar anonimizado','Lugar de entrega (su domicilio) y de devolución (su calle y número) → «Lugar anonimizado»',[b['deliveryPlace'],b['returnPlace']])
    chk(b['fianzaRetainedReason']=='Daños; avisado a Cliente anonimizado (tel. (dato anonimizado))','Motivo de la fianza retenida sin sus datos',b['fianzaRetainedReason'])
    chk(b['finance'][0]['notes']=='Extra contratado · Cliente anonimizado' and b['finance'][0]['amount']==20,'Movimiento del alquiler: notas sin su nombre, mismo importe',b['finance'][0])
    vf=J("Object.fromEntries(V.find(v=>v.id==='v4').finances.filter(f=>f._bookingId==='bs1').map(f=>[f.id,f.description]))")
    chk(vf=={'sp1':'Sin app · Cliente anonimizado · Llamar (dato anonimizado)','sp2':'Limpieza · Cliente anonimizado · 3333DDD'},'Movimientos del coche (alquiler prorrateado con la nota y extra) sin sus datos',vf)
    chk(J("BF.find(f=>f.id==='sbf').description")=='Ajuste Cliente anonimizado','Movimiento de Negocio enlazado al alquiler sin su nombre')
    e=J("V.find(v=>v.id==='v1').bookings.find(b=>b.id==='bs2')")
    chk(e['extraDriverName']=='Cliente anonimizado' and e['extraDriverDni']=='' and e['extraDriverId']=='' and e['clientName']=='Tomás Titular Ejemplo' and e['clientDni']=='00000099Y','Conductora adicional anonimizada; el titular de ese alquiler no cambia',[e['extraDriverName'],e['clientName']])
    chk(e['notes']=='Conduce también Cliente anonimizado' and e['deliveryPlace']=='Estación de Pinto' and e['returnPlace']=='Estación de Pinto','…sus notas sin su nombre y los lugares que no son su domicilio se quedan',[e['notes'],e['deliveryPlace']])
    q=J("QT.find(q=>q.id==='qs1')")
    chk(q['clientName']=='Cliente anonimizado' and q['clientId']=='' and q['notes']=='Pide entrega en su casa (Lugar anonimizado); tel (dato anonimizado)','Presupuesto: nombre y notas sin sus datos',[q['clientName'],q['notes']])
    chk(J("JSON.stringify(V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3'))")==b3 and J("JSON.stringify(QT.find(q=>q.id==='q1'))")==q1,'Otros clientes: alquiler y presupuesto idénticos')
    chk(J(NUM)==n0 and J(H.MONEY)==m0,'Importes, fechas, estados, liquidación y Resumen idénticos')
    chk(J("CL.some(c=>c.id==='cs')")==False and J("CL.length")==3,'La ficha ya no está')
    J("_clientsMergeBookings();nav('clients')");W(300)
    chk(not J("CL.some(c=>c.id==='cs'||_clIsAnonName(c.name)||/sof[ií]a/i.test(c.name)||_clKey(c.dni)==='00000021X')"),'La ficha no reaparece desde los alquileres anonimizados (al fusionar fichas y en Clientes)',J("CL.map(c=>c.name)"))
    chk(not restos(J("JSON.stringify({V,QT,BF,CL})")),'En memoria no queda ningún dato suyo',restos(J("JSON.stringify({V,QT,BF,CL})")))
    # ── Nube (data/main) ──
    fs=J("JSON.stringify(__FS['users/demo/data/main'])")
    chk(not restos(fs) and 'Cliente anonimizado' in fs,'Firestore data/main: subido y sin ningún dato suyo',restos(fs))
    # ── Actas ──
    ae=J("__FS['users/demo/actas/bs1__entrega']");ad=J("__FS['users/demo/actas/bs1__devolucion']")
    chk(ae['lugar']=='Lugar anonimizado' and ae['nota']=='Entregado a Cliente anonimizado, tel (dato anonimizado)','Acta de entrega en la nube: lugar y nota anonimizados',[ae['lugar'],ae['nota']])
    chk(ae['fotos'][0]['nota']=='Rayón visto con Cliente anonimizado' and [f['id'] for f in ae['fotos']]==['fs1'] and ae['km']==48000 and ae['combustible']=='Lleno (100%)' and ae['kb']==12,'…nota de la foto anonimizada; fotos, km, combustible y tamaño iguales',ae['fotos'])
    chk(J("__FS['users/demo/actas/bs1__entrega/fotos/fs1'].d")=='data:image/jpeg;base64,AAAA','…la foto no se toca')
    chk(ad['nota']=='Devuelve Cliente anonimizado' and ad['lugar']=='','Acta de devolución: nota anonimizada (lugar vacío sigue vacío)',[ad['nota'],ad['lugar']])
    chk(J("__FS['users/demo/actas/b3__entrega']")==A0['users/demo/actas/b3__entrega'],'Acta de otro cliente idéntica')
    chk(not any('actas' in x for x in J("__TS")),'Con conexión: sin aviso de actas pendientes',J("__TS"))
    idb=J("(async()=>JSON.stringify(await _fxGet('acta','demo|bs1__entrega')))()")
    chk(idb and not restos(idb),'Copia del acta en el móvil (IndexedDB) también anonimizada',idb and restos(idb))
    # ── Copias locales sin subir ──
    cur=J("localStorage.getItem('%s')"%KEY);ant=J("localStorage.getItem('%s_ant')"%KEY)
    chk(ant and not restos(ant) and json.loads(ant)['at']==at0 and json.loads(ant)['payload']['vehicles'][0]['name']=='PRUEBA copia vieja','Copia _ant (sin decidir): anonimizada, misma fecha y con sus cambios',ant and restos(ant))
    chk(ant and not any(c['id']=='cs' for c in json.loads(ant)['payload']['clients']) and 'Cliente anonimizado' in ant,'…sin la ficha borrada')
    chk(cur is None or not restos(cur),'Copia actual: borrada al subir bien o sin sus datos',cur and restos(cur))
    chk(not restos(J("JSON.stringify(_pendCur||{})")),'La copia que ofrece la hoja (en memoria) también está anonimizada')
    J("_pendWrite()");cur=J("localStorage.getItem('%s')"%KEY)
    chk(cur and not restos(cur),'Una copia local nueva (fallo de guardado, cerrar la app) ya sale sin sus datos',cur and restos(cur))
    ctx.close()
    # ── Sin conexión: aviso al borrar y aviso después; las actas de la nube no se pueden leer y quedan como estaban ──
    ctx,pg=H.open_app(br,data=datos(),actas=actas(),extra=CAP,tag='sinred');J=pg.evaluate;W=pg.wait_for_timeout
    J(TOASTS);ctx.set_offline(True);W(200)
    J("deleteClient('cs')");W(1500)
    cf=J("__CF.slice(-1)[0]||''");ts=J("__TS.join(' | ')")
    chk('Sin conexión' in cf and 'conservarán su lugar y su nota' in cf,'Sin conexión: el aviso de supresión dice que las actas que no se puedan leer conservan sus datos',cf)
    chk('No se han podido revisar todas las actas' in ts,'…y después avisa de que no se han podido revisar',ts)
    chk(J("V.find(v=>v.id==='v4').bookings.find(b=>b.id==='bs1').deliveryPlace")=='Lugar anonimizado' and not J("CL.some(c=>c.id==='cs')"),'…el resto de la supresión se hace igual')
    ctx.set_offline(False);W(2500)
    chk(not restos(J("JSON.stringify(__FS['users/demo/data/main'])")),'Al volver la red: data/main subido sin sus datos')
    chk(J("__FS['users/demo/actas/bs1__entrega'].nota")==actas()['users/demo/actas/bs1__entrega']['nota'],'…y el acta que no se pudo leer sigue igual (es lo que se avisa)')
    ctx.close()
    br.close()
H.fin()
