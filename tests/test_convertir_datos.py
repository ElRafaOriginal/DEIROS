# Convertir presupuesto en alquiler: si falta la fecha de nacimiento o el DNI/NIE, un diálogo de la app (no alert)
# pide solo lo que falta; al confirmar se guarda en la ficha y se crea el alquiler. Obligatorio: nacimiento y
# DNI/NIE (y el nombre si no hay ficha ni nombre). Opcionales: teléfono, domicilio, nº y caducidad del permiso.
# Si ya está lo obligatorio, no sale el diálogo. Cancelar: no se crea nada. Menor de 26: aviso con confirmación (#193);
# con «Cancelar» no se crea nada (el caso «Continuar» está en test_avisos_edad.py).
# Datos de prueba marcados PRUEBA. Uso: python3 tests/test_convertir_datos.py
import sys,os,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d

def datos():
    D=H.datos()
    D['clients']+=[
        {'id':'cfull','name':'Ana PRUEBA Completa','dni':'00000011B','phone':'600 000 011','email':'ana.prueba@ejemplo.es',
         'address':'C/ PRUEBA 11, Pinto','birthdate':'1980-01-15','nationality':'Española','license':'B11111111','licenseExp':d(400),'rating':0,'bookingIds':[]},
        {'id':'csin','name':'Luis PRUEBA Sin fecha','dni':'00000012N','phone':'600 000 012','email':'',
         'address':'','birthdate':'','license':'','licenseExp':'','rating':0,'bookingIds':[]},
        {'id':'cmenor','name':'Pablo PRUEBA Menor','dni':'00000013J','phone':'600 000 013',
         'birthdate':'2002-01-01','rating':0,'bookingIds':[]},
        {'id':'csin2','name':'Marta PRUEBA Cancelar','dni':'','phone':'','birthdate':'','rating':0,'bookingIds':[]},
        {'id':'csindni','name':'Elena PRUEBA Sin DNI','dni':'','phone':'600 000 015',
         'birthdate':'1982-04-18','address':'C/ PRUEBA 15, Pinto','rating':0,'bookingIds':[]},
    ]
    def qt(i,clid,cname,start=20,**k):
        q={'id':i,'num':'PRE-2026-%s'%i.upper(),'vehicleId':'v1','clientName':cname,'clientId':clid,
           'createdAt':d(-2)+'T10:00:00','startDate':d(start),'startTime':'10:00','endDate':d(start+2),'endTime':'10:00',
           'dur':2,'baseAmount':80,'extras':[],'discount':0,'fianza':100,'status':'pendiente','totalAmount':80,'notes':'PRUEBA'}
        q.update(k);return q
    D['quotes']+=[
        qt('qfull','cfull','Ana PRUEBA Completa',20),
        qt('qsin','csin','Luis PRUEBA Sin fecha',24),
        qt('qmenor','cmenor','Pablo PRUEBA Menor',28),
        qt('qsin2','csin2','Marta PRUEBA Cancelar',32),
        qt('qsolo','','Walter PRUEBA Solo nombre',36),
        qt('qdni','csindni','Elena PRUEBA Sin DNI',40),
    ]
    return D

EXTRA=("window.__AL=[];window.__CF=[];"
       "window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};"
       "window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return true;};")
MAIN="users/demo/data/main"
NW="window.__FSOPS.filter(p=>p==='%s').length"%MAIN
NB="V.reduce((s,v)=>s+(v.bookings||[]).length,0)"
Q=lambda i:"QT.find(q=>q.id==='%s')"%i
CL=lambda i:"CL.find(c=>c.id==='%s')"%i

def ficha(pg,i):
    pg.evaluate("closeSheet();nav('quotes');_quoteEditId='%s';showQuoteDetail(document.getElementById('PC'))"%i)
    pg.wait_for_timeout(300)

def sizes(pg):
    return pg.evaluate("""()=>{
      const d=document.getElementById('qtConvDlg');if(!d)return null;
      const ok=d.querySelector('#qtConvOk'),c=d.querySelector('#qtConvCancel');
      const r=d.querySelector(':scope>div').getBoundingClientRect();
      return {ok:ok&&ok.offsetHeight,cancel:c&&c.offsetHeight,
              visible:!!(d.offsetHeight&&getComputedStyle(d).display!=='none'),
              overflow:r.right-1>innerWidth||r.bottom-1>innerHeight||r.left<-1||r.top<-1,
              w:innerWidth,theme:document.documentElement.classList.contains('light')?'light':'dark',
              fields:[...d.querySelectorAll('input')].map(i=>i.id.replace('qtConv_',''))};
    }""")

with H.playwright() as p:
    br=H.launch(p)
    D=datos()
    ctx,pg=H.open_app(br,data=D,extra=EXTRA,wait=2500)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)

    print('── 1. Falta la fecha: el diálogo la pide, se guarda y se convierte ──')
    n0=J(NB);w0=J(NW);J("window.__CF=[];window.__AL=[]")
    ficha(pg,'qsin')
    pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(500)
    dlg=J("!!document.getElementById('qtConvDlg')")
    chk(dlg,'Al convertir sin fecha de nacimiento sale el diálogo de la app (no un alert)',J("window.__AL"))
    chk(not J("window.__AL"),'No se usa alert() del navegador',J("window.__AL"))
    fields=J("[...document.querySelectorAll('#qtConvDlg input')].map(i=>i.id.replace('qtConv_',''))")
    chk('birthdate' in fields,'El diálogo pide la fecha de nacimiento',fields)
    chk('name' not in fields,'No pide el nombre: el presupuesto ya lo tiene y hay ficha',fields)
    for k in ('address','license','licenseExp'):
        chk(k in fields,'Pide como opcional el campo de contrato que falta: '+k,fields)
    chk('dni' not in fields and 'phone' not in fields,'No pide DNI ni teléfono: la ficha ya los tiene',fields)
    tit=J("document.getElementById('qtConvTit')&&document.getElementById('qtConvTit').textContent")
    chk(tit=='Faltan datos del cliente','Título del diálogo',tit)
    hok=J("document.getElementById('qtConvOk').offsetHeight")
    hca=J("document.getElementById('qtConvCancel').offsetHeight")
    chk(hok>=44 and hca>=44,'Botones Convertir y Cancelar de al menos 44 px',[hok,hca])
    # Confirmar vacío: aviso, no convierte
    pg.locator('#qtConvOk').click();W(200)
    err=J("document.getElementById('qtConvErr')&&document.getElementById('qtConvErr').textContent")
    chk('obligatoria' in (err or '') and J(NB)==n0 and not J(Q('qsin')+".bookingId"),
        'Sin fecha, Convertir avisa en el diálogo y no crea el alquiler',err)
    # Fecha válida + un opcional
    J("document.getElementById('qtConv_birthdate').value='1985-06-10'")
    J("document.getElementById('qtConv_address').value='C/ PRUEBA 12, Pinto'")
    pg.locator('#qtConvOk').click();W(1400)
    chk(not J("!!document.getElementById('qtConvDlg')"),'Tras confirmar, el diálogo se cierra')
    chk(not J("window.__CF.length"),'No pide un segundo confirm: el diálogo basta',J("window.__CF"))
    bid=J(Q('qsin')+".bookingId")
    chk(J(NB)==n0+1 and bid and J(Q('qsin')+".status")=='convertido','Se crea UN alquiler y el presupuesto queda convertido',[J(NB)-n0,bid])
    cl=J(CL('csin'))
    chk(cl and cl.get('birthdate')=='1985-06-10','La fecha se guarda en la ficha del cliente (mismo campo y formato AAAA-MM-DD)',cl.get('birthdate') if cl else None)
    chk(cl and cl.get('address')=='C/ PRUEBA 12, Pinto','El domicilio opcional también se guarda en la ficha',cl.get('address') if cl else None)
    chk(cl and cl.get('dni')=='00000012N' and cl.get('phone')=='600 000 012','Los datos que ya tenía la ficha no se tocan',[cl.get('dni'),cl.get('phone')] if cl else None)
    chk(bid in (cl.get('bookingIds') or []),'El alquiler queda enlazado a la ficha',cl.get('bookingIds') if cl else None)
    chk(J("V.find(v=>v.id==='v1').bookings.some(b=>b.id==='%s'&&b.clientName==='Luis PRUEBA Sin fecha')"%bid),'El alquiler lleva el nombre del cliente')
    chk(J(NW)==w0+1,'Se guarda en la nube (data/main) por el camino de siempre',J(NW)-w0)

    print('── 2. Falta solo el DNI: sale el diálogo y no deja confirmar vacío ──')
    n0=J(NB);w0=J(NW);J("window.__CF=[];window.__AL=[]")
    ficha(pg,'qdni')
    pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(500)
    fields=J("[...document.querySelectorAll('#qtConvDlg input')].map(i=>i.id.replace('qtConv_',''))")
    chk(J("!!document.getElementById('qtConvDlg')") and not J("window.__AL"),
        'Con fecha pero sin DNI/NIE sale el diálogo (no un alert)',fields)
    chk('dni' in fields and 'birthdate' not in fields,'Pide el DNI y no la fecha: la ficha ya la tiene',fields)
    chk('name' not in fields,'No pide el nombre: el presupuesto ya lo tiene',fields)
    pg.locator('#qtConvOk').click();W(200)
    err=J("document.getElementById('qtConvErr')&&document.getElementById('qtConvErr').textContent")
    chk(err and 'DNI/NIE' in err and 'obligatorio' in err.lower() and J(NB)==n0 and not J(Q('qdni')+".bookingId"),
        'Con el DNI vacío, Convertir avisa en el diálogo y no crea el alquiler',err)
    chk(J("!!document.getElementById('qtConvDlg')") and (J(CL('csindni')+".dni||''") or '')=='',
        'El diálogo sigue abierto y no se escribe un DNI vacío en la ficha')
    J("document.getElementById('qtConv_dni').value='00000015S'")
    pg.locator('#qtConvOk').click();W(1400)
    bid=J(Q('qdni')+".bookingId")
    chk(not J("!!document.getElementById('qtConvDlg')") and not J("window.__CF.length"),
        'Al escribir el DNI se cierra el diálogo y no pide un segundo confirm')
    chk(J(NB)==n0+1 and bid and J(Q('qdni')+".status")=='convertido','Se crea el alquiler una vez relleno el DNI',bid)
    cl=J(CL('csindni'))
    chk(cl and cl.get('dni')=='00000015S' and cl.get('birthdate')=='1982-04-18',
        'El DNI se guarda en la ficha (mayúsculas, como en la ficha) y la fecha no se toca',[cl.get('dni'),cl.get('birthdate')] if cl else None)
    chk(J(NW)==w0+1,'Se guarda en la nube por el camino de siempre',J(NW)-w0)

    print('── 3. Ya tiene todo: no sale el diálogo ──')
    n0=J(NB);J("window.__CF=[];window.__AL=[]")
    ficha(pg,'qfull')
    pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(1400)
    chk(not J("!!document.getElementById('qtConvDlg')") and not J("!!document.getElementById('qtConvMsg')"),
        'Con la ficha completa (fecha y DNI) no sale el diálogo ni el aviso')
    chk(any('Convertir este presupuesto' in m for m in J("window.__CF")),'Sí pide el confirm de siempre',J("window.__CF"))
    bid=J(Q('qfull')+".bookingId")
    chk(J(NB)==n0+1 and bid and J(Q('qfull')+".status")=='convertido','Se convierte el presupuesto de la ficha completa',bid)
    chk(J(CL('cfull')+".birthdate")=='1980-01-15','No se altera la fecha que ya tenía')

    print('── 4. Menor de 26: aviso con confirmación; con «Cancelar» no se crea el alquiler (#193) ──')
    # 4a. La ficha ya tiene una fecha que da menos de 26
    n0=J(NB);J("window.__CF=[];window.__AL=[];window.__CF0=window.confirm;window.confirm=m=>{window.__CF.push(String(m));return false;};0")
    ficha(pg,'qmenor');pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(500)
    chk(not J("!!document.getElementById('qtConvDlg')"),'Si ya tiene fecha (menor de 26) no pide datos: no falta nada obligatorio')
    cf=J("window.__CF")
    chk(len(cf)==1 and '(menos de 26)' in cf[0] and '¿Continuar igualmente?' in cf[0] and not J("!!document.getElementById('qtConvMsg')"),
        'Pregunta una sola vez «¿Continuar igualmente?» (sin el «¿Convertir…?» aparte ni el mensaje de bloqueo)',cf)
    chk(J(NB)==n0 and not J(Q('qmenor')+".bookingId"),'Con «Cancelar» no crea el alquiler')
    # 4b. La fecha se escribe en el diálogo y da menos de 26
    n0=J(NB);birth0=J(CL('csin2')+".birthdate||''");J("window.__CF=[]")
    ficha(pg,'qsin2');pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(400)
    chk(J("!!document.getElementById('qtConvDlg')"),'Sin fecha, vuelve a salir el diálogo')
    J("document.getElementById('qtConv_birthdate').value='2005-01-01'")
    J("document.getElementById('qtConv_dni').value='00000016Q'")
    pg.locator('#qtConvOk').click();W(300)
    cf=J("window.__CF")
    chk(len(cf)==1 and '(menos de 26)' in cf[0],'La fecha del diálogo que da menos de 26 pide confirmación',cf)
    chk(J("!!document.getElementById('qtConvDlg')") and J(NB)==n0 and not J(Q('qsin2')+".bookingId"),
        'Con «Cancelar» el diálogo sigue abierto y no se ha creado el alquiler')
    chk(J(CL('csin2')+".birthdate||''")==birth0,'Con «Cancelar» no se guarda la fecha en la ficha',J(CL('csin2')+".birthdate"))
    J("window.confirm=window.__CF0;0")

    print('── 5. Cancelar no crea nada ──')
    n0=J(NB);w0=J(NW);J("window.__CF=[]")
    # el diálogo de qsin2 sigue abierto
    pg.locator('#qtConvCancel').click();W(300)
    chk(not J("!!document.getElementById('qtConvDlg')"),'Cancelar cierra el diálogo')
    chk(J(NB)==n0 and not J(Q('qsin2')+".bookingId") and J(Q('qsin2')+".status")=='pendiente',
        'Cancelar no crea el alquiler ni cambia el presupuesto')
    chk((J(CL('csin2')+".birthdate||''") or '')=='','Cancelar no escribe la fecha en la ficha')
    chk(J(NW)==w0 and not J("window.__CF.length"),'Cancelar no guarda ni pide confirm')

    print('── 6. Presupuesto solo con nombre: crea la ficha y convierte ──')
    n0=J(NB);nc0=J("CL.length")
    ficha(pg,'qsolo');pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(400)
    fields=J("[...document.querySelectorAll('#qtConvDlg input')].map(i=>i.id.replace('qtConv_',''))")
    chk(J("!!document.getElementById('qtConvDlg')") and 'birthdate' in fields and 'dni' in fields,
        'Sin ficha (solo el nombre del presupuesto) el diálogo pide la fecha y el DNI',fields)
    J("document.getElementById('qtConv_birthdate').value='1978-03-20'")
    J("document.getElementById('qtConv_dni').value='00000014Z'")
    pg.locator('#qtConvOk').click();W(1400)
    bid=J(Q('qsolo')+".bookingId")
    chk(J(NB)==n0+1 and bid and J(Q('qsolo')+".status")=='convertido','Se convierte el presupuesto que solo tenía nombre',bid)
    cl=J("CL.find(c=>_clName(c.name)===_clName('Walter PRUEBA Solo nombre'))")
    chk(cl and cl.get('birthdate')=='1978-03-20' and cl.get('dni')=='00000014Z' and J("CL.length")==nc0+1,
        'Se crea la ficha con la fecha y el DNI (mismos campos que la ficha)',cl)
    chk(cl and bid in (cl.get('bookingIds') or []),'El alquiler queda enlazado a la ficha nueva')

    print('── 7. Móvil 390 px y escritorio 1280 px, claro y oscuro; botones de 44 px ──')
    ctx.close()
    # Cliente sin fecha, presupuesto nuevo en cada apertura, solo para ver el diálogo
    for theme,w,h,tag in (('dark',390,844,'móvil oscuro'),('light',390,844,'móvil claro'),
                          ('dark',1280,800,'escritorio oscuro'),('light',1280,800,'escritorio claro')):
        D2=datos()
        ctx,pg=H.open_app(br,data=D2,extra=EXTRA,theme=theme,viewport={'width':w,'height':h},wait=2200)
        J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
        ficha(pg,'qsin')
        pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(500)
        s=sizes(pg)
        chk(s and s['visible'],f'{tag}: el diálogo es visible',s)
        chk(s and s['ok']>=44 and s['cancel']>=44,f'{tag}: botones de al menos 44 px',s)
        chk(s and not s['overflow'],f'{tag}: el diálogo no se sale de la pantalla',s)
        chk(s and s['theme']=='dark' and s['w']==w,f'{tag}: un solo tema (la preferencia «claro» guardada se ignora) y ancho correcto',s)
        chk(s and 'birthdate' in s['fields'],f'{tag}: pide la fecha de nacimiento',s)
        # contraste básico: el texto y el fondo del diálogo no son el mismo
        col=J("""()=>{
          const box=document.querySelector('#qtConvDlg>div'),t=document.getElementById('qtConvTit');
          if(!box||!t)return null;
          const a=getComputedStyle(box),b=getComputedStyle(t);
          return {bg:a.backgroundColor,fg:b.color,same:a.backgroundColor===b.color};
        }""")
        chk(col and not col['same'] and col['bg'] not in ('rgba(0, 0, 0, 0)','transparent'),
            f'{tag}: título y fondo del diálogo se distinguen',col)
        ctx.close()

    H.fin()
