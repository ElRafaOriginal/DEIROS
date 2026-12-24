# IVA en Negocio (Rafael, 09/12/2026). Los precios nunca suman IVA: lo cobrado ya es el total. IVA incluido = importe × 21/121.
# Cada cobro tiene un método opcional (payMethod) en el alquiler, en cada extra y en cada ampliación; sin método = sin IVA. Llevan IVA los métodos de
# IVA_CON_IVA (Bizum, transferencia y tarjeta); efectivo y plataforma, no. Solo cuenta lo COBRADO, repartido entre los conceptos del alquiler en
# proporción a su importe; las fianzas (también la retenida) no llevan IVA; un cancelado, solo si cobró la penalización. Coches en gestión: IVA sobre el
# alquiler completo (IVA_GESTION) y se resta entero del beneficio. La tarjeta «IVA» de Negocio sigue el mes de la cabecera: beneficio total,
# «si todo llevara IVA», beneficio mixto y IVA a declarar. Las dos constantes se cambian en un sitio: se prueban también otros valores en una copia de la app.
# La copia de seguridad v4 conserva el campo; las copias antiguas sin él valen. Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid).
# Uso: python3 tests/test_iva_negocio.py
import sys,os,re,json,tempfile
from fractions import Fraction
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2','v3'].includes(v.id));
V.forEach(v=>{v.bookings=[];v.finances=[];});BF.length=0;
const v1=V.find(v=>v.id==='v1'),v2=V.find(v=>v.id==='v2');
v1.vtype='own';v2.vtype='managed';v2.ownerId='o1';v2.commission=30;
const bk=(id,s,e,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:300,clientName:'PRUEBA '+id,finance:[],extras:[],
  fianza:0,abonoReserva:300,cobrado:true,paid:true},x||{});
const add=(v,b)=>{v.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v.finances.push(e));return b;};
const ex=(b,list)=>{b.extras=list;list.forEach(x=>{b.finance.push({id:'x'+x.id,type:'income',concept:x.label,amount:x.amount,date:b.startDate,notes:'Extra contratado',_autoExtra:true});
  v1.finances.push({id:'vx'+b.id+x.id,type:'income',date:b.startDate.slice(0,7)+'-01',category:x.label,amount:x.amount,description:x.label,_bookingId:b.id,_autoExtra:true});});};
add(v1,bk('A','2026-11-02','2026-11-05',{payMethod:'bizum'}));
add(v1,bk('B','2026-11-02','2026-11-05',{payMethod:'efectivo'}));
add(v1,bk('C','2026-11-02','2026-11-05'));                                              // sin método
add(v1,bk('T','2026-11-02','2026-11-05',{payMethod:'tarjeta'}));
const D=add(v1,bk('D','2026-11-06','2026-11-08',{payMethod:'bizum',abonoReserva:470}));  // extras con su propio método
ex(D,[{id:'exA',label:'Silla PRUEBA',amount:100,payMethod:'transferencia'},{id:'exB',label:'Km PRUEBA',amount:50,payMethod:'efectivo'},{id:'exC',label:'GPS PRUEBA',amount:20}]);
add(v1,bk('E','2026-11-09','2026-11-12',{amount:400,payMethod:'transferencia',abonoReserva:200,cobrado:false,paid:false})); // cobro parcial: la mitad
const F=add(v1,bk('F','2026-11-26','2026-11-30',{amount:100,payMethod:'bizum',abonoReserva:190}));                       // ampliación en diciembre con su método
F.endDate='2026-12-03';F.finance.push({id:'amp1',type:'income',concept:'Ampliación alquiler (2026-11-30 → 2026-12-03)',amount:90,date:'2026-11-30',notes:'x',payMethod:'transferencia'});
_syncBookingToVFinances(v1,F);
add(v1,bk('G','2026-11-10','2026-11-12',{payMethod:'bizum',fianza:200,abonoReserva:500,fianzaStatus:'partial',fianzaRetainedAmount:100})).finance.push({id:'fzr_G',type:'income',concept:'Fianza retenida',amount:100,date:'2026-11-12',notes:'x'}); // la fianza retenida no lleva IVA
const H1=bk('H','2026-11-03','2026-11-04',{payMethod:'transferencia',abonoReserva:50,cancelled:true,cancellation:{by:'client',penalty:50,date:'2026-11-01'}});
H1.finance.push({id:'pen1',type:'income',concept:'Penalización cancelación',amount:50,date:'2026-11-03',_cancellation:true});v1.bookings.push(H1);       // penalización cobrada: lleva IVA
const I1=bk('I','2026-11-03','2026-11-04',{payMethod:'transferencia',abonoReserva:0,cobrado:false,paid:false,cancelled:true,cancellation:{by:'client',penalty:40,date:'2026-11-01'}});
I1.finance.push({id:'pen2',type:'income',concept:'Penalización cancelación',amount:40,date:'2026-11-03',_cancellation:true});v1.bookings.push(I1);   // sin cobrar: nada
add(v1,bk('J','2026-11-13','2026-11-15',{platform:'amovens',payMethod:'plataforma'}));
add(v2,bk('M','2026-11-05','2026-11-08',{payMethod:'bizum'}));                          // coche en gestión
_invalidateRsCache&&_invalidateRsCache();
_saveToCloud=async()=>{};
window.__AL=[];window.alert=m=>{__AL.push(String(m));};window.confirm=()=>true;
window.__B=id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return b;}};
return true;})()"""
def iva(x):return Fraction(x)*21/121
def esperado(modo):
    # (importe cobrado, lleva IVA) por mes; E parcial = 200; D: 300 bizum + 100 transf + 50 efectivo + 20 sin método
    nov=[(300,'bizum'),(300,'efectivo'),(300,''),(300,'tarjeta'),(300,'bizum'),(100,'transferencia'),(50,'efectivo'),(20,''),(200,'transferencia'),(100,'bizum'),(300,'bizum'),(50,'transferencia'),(300,'plataforma')]
    con=['bizum','transferencia','tarjeta'] if modo['tarjeta'] else ['bizum','transferencia']
    allv=sum(iva(a) for a,m in nov);mix=sum(iva(a) for a,m in nov if m in con)
    mg=iva(300)  # coche en gestión: bizum 300 (alquiler completo)
    if modo['gestion']=='comision':
        f=Fraction(90,300);allv+=mg*f;mix+=mg*f   # solo la comisión: 90 de 300
    else:
        allv+=mg;mix+=mg
    return float(round(allv*100)/100),float(round(mix*100)/100),float(round((mg if modo['gestion']=='alquiler' else mg*Fraction(90,300))*100)/100)
CARD="""(()=>{const t=s=>[...document.querySelectorAll(s)].map(e=>e.textContent.replace(/\\s+/g,' ').trim());
  const n=s=>{const x=String(s).replace(/[^0-9,\\-]/g,'').replace(',','.');return x===''?NaN:parseFloat(x)};
  const card=document.getElementById('nbIva');if(!card)return null;
  return {rows:[...card.querySelectorAll('.nb-ivl b')].map(b=>n(b.textContent)),dec:n(card.querySelector('.dh-mg b').textContent),nota:(card.querySelector('.nb-ivn')||{}).textContent||'',
    titulo:card.querySelector('.q.ac').textContent.trim(),txt:card.innerText}})()"""
def run(indice,modo,etiqueta):
    H.INDEX=indice
    with H.playwright() as p:
        br=H.launch(p)
        errs=H.ERRS
        ctx,pg=H.open_app(br,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};",errs=errs)
        J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
        J(SETUP)
        # ── Cálculo por mes ──
        a,m,g=esperado(modo)
        r=J("(()=>{const a=_ivaMes('2026-11'),d=_ivaMes('2026-12'),o=_ivaMes('2026-10');return {a,d,o}})()")
        chk(abs(r['a']['all']-a)<0.011 and abs(r['a']['mix']-m)<0.011,etiqueta+'Noviembre: IVA de todos los cobros %.2f y IVA a declarar %.2f'%(a,m),r['a'])
        chk(abs(r['a']['gest']-g)<0.011,etiqueta+'Coches en gestión: su IVA (%.2f) está dentro del IVA a declarar'%g,r['a'])
        d_mix=float(round(iva(90)*100)/100) if modo['con']('transferencia') else 0
        chk(abs(r['d']['all']-float(round(iva(90)*100)/100))<0.011 and abs(r['d']['mix']-d_mix)<0.011,etiqueta+'Diciembre: solo la ampliación (90 €, transferencia) del alquiler F lleva IVA, en su mes',r['d'])
        chk(r['o']['all']==0 and r['o']['mix']==0,etiqueta+'Octubre, sin cobros: IVA 0',r['o'])
        if etiqueta=='':
            # reglas sueltas (por alquiler): importes del IVA incluido por mes
            P=lambda i:J("id=>{const b=__B(id),v=V.find(v=>(v.bookings||[]).includes(b));return _ivaBkParts(v,b).map(p=>[p.m,Math.round(p.amt*100)/100,p.pay])}",i)
            chk(P('A')==[['2026-11',300,'bizum']],'A · alquiler de 300 € por Bizum cobrado: 300 € con IVA',P('A'))
            chk(P('C')==[['2026-11',300,'']],'C · sin método: sin IVA (se guarda sin método)',P('C'))
            pd=sorted(P('D'),key=lambda x:(x[2],x[1]));chk(pd==[['2026-11',20,''],['2026-11',50,'efectivo'],['2026-11',300,'bizum'],['2026-11',100,'transferencia']] or sorted(pd)==sorted([['2026-11',20,''],['2026-11',50,'efectivo'],['2026-11',300,'bizum'],['2026-11',100,'transferencia']]),'D · alquiler por Bizum con extras: cada extra usa su propio método (transferencia, efectivo, sin método)',pd)
            chk(sum(x[1] for x in P('E'))==200 and all(x[2]=='transferencia' for x in P('E')),'E · alquiler de 400 € con 200 € cobrados: solo 200 € (la mitad de cada concepto)',P('E'))
            pf=P('F');chk(sorted(pf)==sorted([['2026-11',100,'bizum'],['2026-12',90,'transferencia']]),'F · ampliación a otro mes: su 90 € va a diciembre con su propio método (transferencia)',pf)
            chk(P('G')==[['2026-11',300,'bizum']],'G · la fianza (200) y la «Fianza retenida» (100) no llevan IVA: solo los 300 € del alquiler',P('G'))
            chk(P('H')==[['2026-11',50,'transferencia']] and P('I')==[],'Cancelados: la penalización cobrada (50 €) lleva IVA; la no cobrada, nada',[P('H'),P('I')])
            chk(P('J')==[['2026-11',300,'plataforma']],'J · Amovens («plataforma»): sin IVA a declarar',P('J'))
            chk(J("(()=>{const o=['A','B','C','D','E','F','G','H','I','J','M'].map(i=>__B(i).payMethod);return o.join(',')})()")=='bizum,efectivo,,bizum,transferencia,bizum,bizum,transferencia,transferencia,plataforma,bizum','Los datos de prueba están como se esperaba')
        # ── Tarjeta de Negocio ──
        J("nav('biz');setBizFM('2026-11')");W(500)
        c=J(CARD);chk(c is not None,etiqueta+'Negocio: sale la tarjeta «IVA»')
        if c:
            ben=J("(()=>{const e=_getBizEntriesWithMgmt().filter(e=>e.date.slice(0,7)==='2026-11');return Math.round((e.filter(x=>x.type==='income'&&!_isDepositInc(x)).reduce((s,x)=>s+x.amount,0)-e.filter(x=>x.type==='expense').reduce((s,x)=>s+x.amount,0))*100)/100})()")
            chk(abs(ben-3050)<0.011,etiqueta+'Beneficio de noviembre en Negocio: 2.920 € de coches propios + 40 € de penalización sin cobrar + 90 € de comisión = 3.050 €',ben)
            chk(abs(c['rows'][0]-ben)<0.011 and abs(c['rows'][1]-(ben-a))<0.011 and abs(c['rows'][2]-(ben-m))<0.011 and abs(c['dec']-m)<0.011,etiqueta+'Tarjeta: beneficio total %.2f · si todo llevara IVA %.2f · mixto %.2f · a declarar %.2f'%(ben,ben-a,ben-m,m),c['rows']+[c['dec']])
            hero=J("document.querySelector('.nb-hd .d-n').textContent.replace(/[^0-9,]/g,'')")
            chk(hero.replace(',','.')==('%.2f'%ben).rstrip('0').rstrip('.') or abs(float(hero.replace(',','.'))-ben)<0.011,etiqueta+'El beneficio total de la tarjeta es el de la cabecera de Negocio (no se resta IVA)',hero)
            if modo['gestion']=='alquiler':
                chk('alquiler completo' in c['nota'] and 'se resta entero' in c['nota'] and 'solo cuente la comisión' in c['nota'],etiqueta+'Nota de gestión: IVA sobre el alquiler completo, se resta entero aunque Negocio solo cuente la comisión',c['nota'])
                # ejemplo del informe: en gestión, 300 € por Bizum → comisión 90 (beneficio de Negocio) − IVA 52,07 (de los 300 €) = 37,93
                chk(abs((90-g)-37.93)<0.011,etiqueta+'Ejemplo en gestión: 300 € por Bizum, comisión 90 € − IVA 52,07 € = 37,93 € de beneficio mixto de ese alquiler',round(90-g,2))
            else:
                chk('solo sobre la parte que es comisión' in c['nota'],etiqueta+'Nota de gestión (modo comisión): IVA solo sobre la comisión',c['nota'])
            if H.CAPTURAS and etiqueta=='':
                J("document.getElementById('nbIva').scrollIntoView({block:'center'});0");W(200)
                pg.screenshot(path=os.path.join(H.CAPTURAS,'iva-tarjeta-movil-oscuro.png'))
        J("setBizFM('2026-10')");W(300);c=J(CARD)
        chk(c and c['rows']==[0,0,0] and c['dec']==0 and c['nota']=='',etiqueta+'Octubre sin cobros: IVA a declarar 0 y sin nota',c and c['txt'])
        J("setBizFM('2026-12')");W(300);c=J(CARD)
        chk(c and abs(c['dec']-d_mix)<0.011,etiqueta+'Diciembre: IVA a declarar = el de la ampliación',c and c['dec'])
        chk(not errs,etiqueta+'Sin errores de JavaScript',errs)
        ctx.close();br.close()
modo0={'tarjeta':True,'gestion':'alquiler','con':lambda m:m in ('bizum','transferencia','tarjeta')}
run(H.INDEX,modo0,'')
# Constantes cambiadas en un sitio: tarjeta SIN IVA y gestión solo sobre la comisión
# PR 5 de la división: las constantes están en js/datos_clientes.js (antes, en index.html). Se parchea el fichero donde estén.
a="const IVA_CON_IVA=['bizum','transferencia','tarjeta'];";b="const IVA_GESTION='alquiler';"
_dir=os.path.dirname(H.INDEX)
_cand=[H.INDEX]+[os.path.join(_dir,'js',_f) for _f in sorted(os.listdir(os.path.join(_dir,'js'))) if _f.endswith('.js')] if os.path.isdir(os.path.join(_dir,'js')) else [H.INDEX]
_hit=[_p for _p in _cand if a in open(_p,encoding='utf-8',newline='').read() and b in open(_p,encoding='utf-8',newline='').read()]
assert len(_hit)==1,_hit
tmpd=tempfile.mkdtemp(prefix='deiros_iva_')
import shutil;shutil.copy(H.INDEX,os.path.join(tmpd,'index.html'))
import shutil;shutil.copytree(os.path.join(os.path.dirname(H.INDEX),'css'),os.path.join(tmpd,'css'))  # la copia necesita css/estilos.css a su lado
if os.path.isdir(os.path.join(os.path.dirname(H.INDEX),'js')):shutil.copytree(os.path.join(os.path.dirname(H.INDEX),'js'),os.path.join(tmpd,'js'))  # y js/ (PR 3)
_rel=os.path.relpath(_hit[0],_dir);_dst=os.path.join(tmpd,_rel)
src=open(_hit[0],encoding='utf-8',newline='').read()
src2=src.replace(a,"const IVA_CON_IVA=['bizum','transferencia'];").replace(b,"const IVA_GESTION='comision';")
tmp=open(_dst,'w',encoding='utf-8',newline='');tmp.write(src2);tmp.close()
orig=H.INDEX
try:
    run(os.path.join(tmpd,'index.html'),{'tarjeta':False,'gestion':'comision','con':lambda m:m in ('bizum','transferencia')},'[tarjeta sin IVA, gestión=comisión] ')
finally:
    H.INDEX=orig;shutil.rmtree(tmpd)
H.fin()
