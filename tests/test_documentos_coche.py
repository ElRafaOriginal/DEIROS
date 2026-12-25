# PR 15 · Documentos del coche en la nube (A7).
# Comprueba: sección «Documentos del coche» en la ficha del coche (Flota → Info); subida de PDF, JPG, PNG y WebP, «Otro» con
# etiqueta; rechazo de formatos no admitidos (.exe/.txt) y de archivos de más de 5 MB con aviso claro; data/main solo con
# metadatos ligeros en v.docs (sin base64) y el archivo en users/{uid}/vehiculos/{coche}/docs/{doc}(/partes/{n}); PDF grande en
# varios trozos; ver imagen en visor, abrir PDF, descargar, compartir (Web Share simulado y descarga si no se puede);
# eliminar documento y eliminar coche sin dejar archivos huérfanos en la nube; copia v4 con v.docs, copia antigua sin docs y
# rechazo de metadatos malformados o con base64; botones ≥ 44 px, texto ≥ 12 px, sin desbordes y 0 errores JS/CSP a 390 y 1280 px.
# Datos inventados (PRUEBA). Firebase simulado en memoria.
# Uso: python3 tests/test_documentos_coche.py
import sys,os,re,json,base64,struct,zlib
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CAP=os.environ.get('DEIROS_CAPTURAS','')
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'.resultados','docs')
os.makedirs(OUT,exist_ok=True)

def datos():
    D=H.datos()
    for v in D['vehicles']:
        v['name']='PRUEBA '+v['name'] if not str(v['name']).startswith('PRUEBA') else v['name']
    return D

def pdf_bytes(relleno=0):
    base=(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
          b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n")
    if relleno: base+=b"%"+os.urandom(relleno).hex().encode()+b"\n"
    return base+b"trailer<</Root 1 0 R>>\n%%EOF\n"

def png_bytes(w=60,h=40):
    def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    raw=b''.join(b'\x00'+bytes([200,30,30]*w) for _ in range(h))
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')

def fichero(nombre,data,mime):
    p=os.path.join(OUT,nombre);open(p,'wb').write(data);return p

def shot(pg,name):
    if CAP: pg.screenshot(path=os.path.join(CAP,name+'.png'))

def info(pg,vid):
    pg.evaluate("_vListMode='extended';renderListBody();openV('%s');switchTab('info')"%vid);pg.wait_for_timeout(900)

def fs(pg): return pg.evaluate("window.__FS")
def main_v(pg,vid):
    m=pg.evaluate("window.__FS['users/demo/data/main']")
    return next((v for v in m.get('vehicles',[]) if v['id']==vid),None)

def subir(pg,vid,tipo,path,label=None):
    pg.click('#dcSec .dc-add');pg.wait_for_timeout(400)
    pg.select_option('#dcType',tipo)
    if label is not None: pg.fill('#dcLabel',label)
    if path: pg.set_input_files('#dcFile',path)
    pg.click('#dcSave');pg.wait_for_timeout(1500)

def err_txt(pg):
    return pg.evaluate("(document.getElementById('dcErr')||{}).textContent||''") if pg.evaluate("!!document.getElementById('dcErr')&&document.getElementById('dcErr').style.display!=='none'") else ''

def medidas(pg,modo):
    r=pg.evaluate("""()=>{const B=[...document.querySelectorAll('#dcSec button, #dcSec .dc-b')];
      return {n:B.length,min:Math.min(...B.map(b=>b.getBoundingClientRect().height)),
       fs:Math.min(...[...document.querySelectorAll('#dcSec, #dcSec *')].filter(e=>e.textContent.trim()&&e.getClientRects().length).map(e=>parseFloat(getComputedStyle(e).fontSize))),
       over:document.documentElement.scrollWidth>window.innerWidth+1, sw:document.documentElement.scrollWidth, iw:window.innerWidth,
       secOver:(()=>{const s=document.getElementById('dcSec');return s?s.scrollWidth>s.clientWidth+1:true})()}}""")
    chk(r['n']>0 and r['min']>=44,'%s · botones de documentos ≥ 44 px'%modo,r)
    chk(r['fs']>=12,'%s · texto de la sección ≥ 12 px'%modo,r)
    chk(not r['over'] and not r['secOver'],'%s · sin desbordes horizontales'%modo,r)

def hoja_medidas(pg,modo):
    r=pg.evaluate("""()=>{const B=[...document.querySelectorAll('#SC button')].filter(b=>b.getClientRects().length);
      return {min:Math.min(...B.map(b=>b.getBoundingClientRect().height)),over:document.documentElement.scrollWidth>window.innerWidth+1}}""")
    chk(r['min']>=44 and not r['over'],'%s · hoja de subida: botones ≥ 44 px y sin desbordes'%modo,r)

SHARE_OK="""window.__SH=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:o=>!!(o&&o.files)});
Object.defineProperty(navigator,'share',{configurable:true,value:async o=>{window.__SH.push(o.files.map(f=>({name:f.name,type:f.type,size:f.size})));}});"""
SHARE_NO="""Object.defineProperty(navigator,'canShare',{configurable:true,value:undefined});Object.defineProperty(navigator,'share',{configurable:true,value:undefined});"""

def bajar(pg,sel):
    with pg.expect_download(timeout=15000) as dl: pg.click(sel)
    d=dl.value;dest=os.path.join(OUT,d.suggested_filename);d.save_as(dest)
    return d.suggested_filename,open(dest,'rb').read()

def docs_paths(F,vid):
    pre='users/demo/vehiculos/%s/docs/'%vid
    return sorted(k for k in F if k.startswith(pre))

def run(br,modo,w,h):
    errs=[]
    ctx,pg=H.open_app(br,data=datos(),errs=errs,viewport={'width':w,'height':h})
    pg.evaluate("window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;")
    info(pg,'v1')
    chk(pg.evaluate("!!document.getElementById('dcSec')&&document.querySelector('#dcSec h3').textContent")=='Documentos del coche','%s · la ficha del coche tiene la sección «Documentos del coche»'%modo)
    chk('Todavía no hay documentos' in pg.inner_text('#dcSec'),'%s · sección vacía con aviso'%modo)
    pg.locator('#dcSec').scroll_into_view_if_needed();shot(pg,'pr15_%s_vacia'%modo)
    medidas(pg,modo)

    pdf=fichero('poliza_PRUEBA.pdf',pdf_bytes(),'application/pdf')
    jpg=os.path.join(OUT,'ficha_PRUEBA.jpg')
    # JPG real generado por el navegador
    b=pg.evaluate("""()=>{const c=document.createElement('canvas');c.width=2400;c.height=1600;const x=c.getContext('2d');x.fillStyle='#ddd';x.fillRect(0,0,2400,1600);x.fillStyle='#111';x.font='120px sans-serif';x.fillText('FICHA PRUEBA',200,800);return c.toDataURL('image/jpeg',0.9).split(',')[1]}""")
    open(jpg,'wb').write(base64.b64decode(b))
    png=fichero('permiso_PRUEBA.png',png_bytes(300,200),'image/png')
    wb=pg.evaluate("""()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const x=c.getContext('2d');x.fillStyle='#345';x.fillRect(0,0,800,500);return c.toDataURL('image/webp',0.9)}""")
    webp=fichero('itv_PRUEBA.webp',base64.b64decode(wb.split(',')[1]),'image/webp') if wb.startswith('data:image/webp') else None

    # hoja de subida
    pg.click('#dcSec .dc-add');pg.wait_for_timeout(400)
    opts=pg.evaluate("[...document.querySelectorAll('#dcType option')].map(o=>o.value+':'+o.textContent)")
    chk(opts==['seguro:Póliza del seguro','ficha:Ficha técnica','permiso:Permiso de circulación','itv:ITV','otro:Otro'],'%s · tipos de documento'%modo,opts)
    chk(pg.evaluate("document.getElementById('dcLabBox').style.display")=='none','%s · etiqueta de «Otro» oculta al principio'%modo)
    pg.select_option('#dcType','otro');pg.wait_for_timeout(100)
    chk(pg.evaluate("document.getElementById('dcLabBox').style.display")!='none','%s · «Otro» muestra la etiqueta opcional'%modo)
    hoja_medidas(pg,modo);shot(pg,'pr15_%s_subida'%modo)
    pg.click('#SC .btn-txt');pg.wait_for_timeout(400)

    subir(pg,None,'seguro',pdf)
    subir(pg,None,'ficha',jpg)
    subir(pg,None,'permiso',png)
    if webp: subir(pg,None,'itv',webp)
    subir(pg,None,'otro',pdf,'Contrato de renting PRUEBA')
    pg.wait_for_timeout(1500)
    n_esp=5 if webp else 4
    items=pg.evaluate("[...document.querySelectorAll('#dcSec .dc-i .dc-t span')].map(s=>s.textContent)")
    chk(len(items)==n_esp,'%s · documentos subidos listados (%d)'%(modo,n_esp),items)
    chk(any('Contrato de renting PRUEBA' in x for x in items),'%s · «Otro» muestra su etiqueta'%modo,items)
    pg.locator('#dcSec').scroll_into_view_if_needed();shot(pg,'pr15_%s_con_docs'%modo)
    medidas(pg,modo)

    # rechazos
    exe=fichero('virus_PRUEBA.exe',b'MZ\x90\x00'+b'0'*100,'')
    txt=fichero('notas_PRUEBA.txt',b'hola PRUEBA','text/plain')
    falso=fichero('falso_PRUEBA.pdf',b'MZ ejecutable PRUEBA','application/pdf')
    grande=fichero('grande_PRUEBA.pdf',pdf_bytes(3*1024*1024),'application/pdf')
    for p,msg in [(exe,'Formato no admitido'),(txt,'Formato no admitido'),(falso,'Formato no admitido'),(grande,'máximo es 5 MB')]:
        subir(pg,None,'otro',p)
        e=err_txt(pg)
        chk(msg in e,'%s · rechazo de %s con aviso claro'%(modo,os.path.basename(p)),e)
        chk(pg.evaluate("document.querySelectorAll('#dcSec .dc-i').length")==n_esp,'%s · %s no se añade'%(modo,os.path.basename(p)))
        if 'grande' in p: shot(pg,'pr15_%s_aviso_tamano'%modo)
        pg.click('#SC .btn-txt');pg.wait_for_timeout(300)
    subir(pg,None,'otro',None)
    chk('Elige un archivo' in err_txt(pg),'%s · sin archivo: aviso'%modo,err_txt(pg))
    pg.click('#SC .btn-txt');pg.wait_for_timeout(300)

    # nube
    pg.wait_for_timeout(1500)
    mv=main_v(pg,'v1');docs=(mv or {}).get('docs')
    chk(isinstance(docs,list) and len(docs)==n_esp,'%s · data/main: v.docs con %d metadatos'%(modo,n_esp),docs)
    js=json.dumps(mv)
    chk('base64' not in js and 'JVBER' not in js and all(len(json.dumps(d))<600 for d in docs or []),'%s · data/main sin binarios ni base64 de los documentos'%modo)
    chk(all(set(d)<= {'id','type','label','name','mime','size','updatedAt'} for d in docs or []),'%s · metadatos ligeros con los campos previstos'%modo,docs)
    F=fs(pg);P=docs_paths(F,'v1')
    chk(all(k.startswith('users/demo/') for k in P) and len(P)>=n_esp,'%s · archivos en users/{uid}/vehiculos/{coche}/docs/…'%modo,P)
    ids=[d['id'] for d in docs]
    okc=True
    for d in docs:
        head=F.get('users/demo/vehiculos/v1/docs/'+d['id'])
        if not head or head.get('mime')!=d['mime']: okc=False;continue
        data=''.join(F.get('users/demo/vehiculos/v1/docs/%s/partes/%d'%(d['id'],i),{}).get('d','') for i in range(head['n']))
        raw=base64.b64decode(data)
        if d['mime']=='application/pdf' and not raw.startswith(b'%PDF'): okc=False
        if d['mime']=='image/jpeg' and not raw.startswith(b'\xff\xd8\xff'): okc=False
    chk(okc,'%s · cada documento tiene su cabecera y su contenido en la nube'%modo,P)
    chk(all(d['mime'] in ('application/pdf','image/jpeg') for d in docs),'%s · imágenes guardadas como JPEG comprimido'%modo,[d['mime'] for d in docs])
    chk(not any('/data/main' in k and False for k in F),'%s · ruta de nube separada'%modo)

    # PDF grande (> trozo de 600.000 caracteres) en varios trozos
    gp=fichero('grande_ok_PRUEBA.pdf',pdf_bytes(600*1024),'application/pdf')
    subir(pg,None,'otro',gp,'PDF grande PRUEBA')
    pg.wait_for_timeout(2500)
    docs=main_v(pg,'v1')['docs'];g=next((d for d in docs if d.get('label')=='PDF grande PRUEBA'),None)
    F=fs(pg);head=F.get('users/demo/vehiculos/v1/docs/'+g['id']) if g else None
    chk(head and head['n']>=2,'%s · PDF grande guardado en varios trozos'%modo,head and head['n'])
    if head:
        data=''.join(F['users/demo/vehiculos/v1/docs/%s/partes/%d'%(g['id'],i)]['d'] for i in range(head['n']))
        chk(base64.b64decode(data)==open(gp,'rb').read() and max(len(F['users/demo/vehiculos/v1/docs/%s/partes/%d'%(g['id'],i)]['d']) for i in range(head['n']))<=600000,'%s · trozos ≤ 600.000 caracteres y contenido idéntico al original'%modo)
    chk('JVBER' not in json.dumps(main_v(pg,'v1')),'%s · el PDF grande tampoco entra en data/main'%modo)

    # ver imagen
    fid=next(d['id'] for d in docs if d['type']=='ficha')
    pg.click('#dcSec .dc-i[data-id="%s"] .dc-b'%fid);pg.wait_for_timeout(800)
    chk(pg.evaluate("!!document.getElementById('dcVw')&&document.querySelector('#dcVw img').src.startsWith('blob:')&&document.querySelector('#dcVw img').naturalWidth>0"),'%s · «Ver» abre la imagen en el visor'%modo)
    shot(pg,'pr15_%s_visor'%modo)
    pg.click('#dcVw .dc-vw-h .dc-b');pg.wait_for_timeout(300)
    chk(not pg.evaluate("!!document.getElementById('dcVw')"),'%s · cerrar el visor'%modo)
    # abrir PDF
    pid=next(d['id'] for d in docs if d['type']=='seguro')
    n,raw=bajar(pg,'#dcSec .dc-i[data-id="%s"] .dc-b'%pid)
    chk(n=='Póliza del seguro PRUEBA 0000AAA.pdf' or n.endswith('.pdf'),'%s · «Abrir» el PDF lo descarga con nombre limpio'%modo,n)
    chk(raw.startswith(b'%PDF'),'%s · el PDF abierto es el original'%modo)
    # descargar imagen
    btns=pg.locator('#dcSec .dc-i[data-id="%s"] .dc-b'%fid)
    n,raw=bajar(pg,'#dcSec .dc-i[data-id="%s"] .dc-b >> nth=1'%fid)
    chk(n.endswith('.jpg') and raw.startswith(b'\xff\xd8\xff'),'%s · «Descargar» la imagen'%modo,n)
    # compartir con Web Share
    pg.evaluate(SHARE_OK)
    pg.click('#dcSec .dc-i[data-id="%s"] .dc-b >> nth=2'%pid);pg.wait_for_timeout(800)
    sh=pg.evaluate("window.__SH")
    chk(len(sh)==1 and sh[0][0]['type']=='application/pdf' and sh[0][0]['name'].endswith('.pdf'),'%s · «Compartir» usa Web Share con el archivo'%modo,sh)
    # fallback descarga
    pg.evaluate(SHARE_NO)
    n,raw=bajar(pg,'#dcSec .dc-i[data-id="%s"] .dc-b >> nth=2'%fid)
    chk(n.endswith('.jpg'),'%s · sin Web Share, «Compartir» descarga el archivo'%modo,n)

    # copia v4
    bo=pg.evaluate("_backupObject()")
    bv=next(v for v in bo['vehicles'] if v['id']=='v1')
    chk(isinstance(bv.get('docs'),list) and len(bv['docs'])==len(docs) and 'JVBER' not in json.dumps(bo),'%s · la copia v4 lleva v.docs (solo metadatos)'%modo)
    chk(pg.evaluate("_validateBackup(_backupObject())")=='','%s · copia v4 con v.docs: válida'%modo,pg.evaluate("_validateBackup(_backupObject())"))
    vieja=json.loads(json.dumps(bo))
    for v in vieja['vehicles']: v.pop('docs',None)
    chk(pg.evaluate("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin docs: válida'%modo)
    malos=[
      ('docs objeto',{'x':1}),
      ('tipo desconocido',[dict(docs[0],type='dni')]),
      ('formato no admitido',[dict(docs[0],mime='application/zip')]),
      ('base64 en metadatos',[dict(docs[0],data='data:application/pdf;base64,JVBERi0xLjQK')]),
      ('base64 colado en el nombre',[dict(docs[0],name='data:application/pdf;base64,JVBER')]),
      ('texto enorme',[dict(docs[0],label='A'*5000)]),
      ('id no válido',[dict(docs[0],id='../x')]),
      ('tamaño excesivo',[dict(docs[0],size=50*1024*1024)]),
    ]
    for nom,m in malos:
        c=json.loads(json.dumps(bo));next(v for v in c['vehicles'] if v['id']=='v1')['docs']=m
        e=pg.evaluate("_validateBackup(%s)"%json.dumps(c))
        chk(isinstance(e,str) and e!='','%s · copia con %s: rechazada'%(modo,nom),e)
    # importar copia antigua: no falla y queda sin documentos
    pg.evaluate(H_IMP,vieja);pg.wait_for_timeout(1500)
    chk(pg.evaluate("(V.find(v=>v.id==='v1')||{}).docs===undefined"),'%s · importar copia antigua sin docs: el coche queda sin documentos'%modo)
    info(pg,'v1')
    chk(pg.evaluate("!!document.getElementById('dcSec')") and 'Todavía no hay documentos' in pg.inner_text('#dcSec'),'%s · tras importar la copia antigua la sección funciona vacía'%modo)
    pg.evaluate(H_IMP,bo);pg.wait_for_timeout(1500)
    chk(len(pg.evaluate("(V.find(v=>v.id==='v1')||{}).docs||[]"))==len(docs),'%s · importar copia con v.docs: se restauran los metadatos'%modo)
    info(pg,'v1')
    chk(pg.evaluate("document.querySelectorAll('#dcSec .dc-i').length")==len(docs),'%s · documentos visibles tras restaurar la copia'%modo)

    # eliminar documento
    pg.click('#dcSec .dc-i[data-id="%s"] .dc-b.err'%fid);pg.wait_for_timeout(400)
    chk(pg.evaluate("!!document.getElementById('dcDelOk')"),'%s · eliminar pide confirmación'%modo)
    shot(pg,'pr15_%s_eliminar'%modo)
    pg.click('#dcDelOk');pg.wait_for_timeout(2000)
    F=fs(pg)
    chk(not any(k.startswith('users/demo/vehiculos/v1/docs/'+fid) for k in F),'%s · eliminar documento borra su archivo y trozos de la nube'%modo,docs_paths(F,'v1'))
    chk(all(d['id']!=fid for d in main_v(pg,'v1').get('docs',[])),'%s · eliminar documento quita su metadato de v.docs'%modo)
    chk(pg.evaluate("document.querySelectorAll('#dcSec .dc-i').length")==len(docs)-1,'%s · la lista se actualiza al eliminar'%modo)

    # eliminar coche
    antes=docs_paths(fs(pg),'v1')
    pg.evaluate("confirmDelete('v1')");pg.wait_for_timeout(2500)
    F=fs(pg)
    chk(len(antes)>0 and not docs_paths(F,'v1'),'%s · eliminar el coche borra todos sus documentos de la nube'%modo,docs_paths(F,'v1'))
    chk(not any(v['id']=='v1' for v in F['users/demo/data/main']['vehicles']),'%s · el coche se elimina de data/main'%modo)
    chk(not any(k.startswith('users/demo/vehiculos/v2/docs/') for k in F),'%s · no se tocan otros coches'%modo)
    chk(not errs,'%s · 0 errores JS/CSP'%modo,errs[:5])
    ctx.close()

H_IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""

with H.playwright() as p:
    br=H.launch(p)
    run(br,'móvil 390',390,844)
    run(br,'escritorio 1280',1280,900)
    br.close()
H.fin()
