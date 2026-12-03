# Contrato de gestión: el % se rellena con el del coche (vacío = 30 %) y se puede editar. Si se cambia, hay que confirmar
# que se actualice el del coche; si no, no se genera el PDF y el campo vuelve al % del coche. La fórmula de liquidación
# no cambia: max(0, facturación − gastos 5.3) × %, vacío = 30 %. Datos de prueba inventados (PRUEBA).
# Uso: python3 tests/test_contrato_comision.py
import sys,os,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
D=H.datos()
# Segundo coche en gestión del mismo propietario, a otro %, para el desplegable
D['vehicles'].append({'id':'vC2','name':'PRUEBA Comision','plate':'9999CCC','vtype':'managed','commission':40,'ownerId':'o1','color':H.MAN,'vehicle_type':'turismo','fuel':'Gasolina','km':1000,'finances':[],'bookings':[]})
# Coche en gestión sin % guardado (debe tratarse como 30)
D['vehicles'].append({'id':'vC3','name':'PRUEBA SinPct','plate':'8888DDD','vtype':'managed','ownerId':'o1','color':H.MAN,'vehicle_type':'turismo','fuel':'Gasolina','km':2000,'finances':[],'bookings':[]})
EXTRA=("window.__CF=[];window.__CFR=true;"
       "window.confirm=m=>{__CF.push(String(m));return window.__CFR};"
       "window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};")
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra=EXTRA)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)
    # ── _mgPct: misma regla que la liquidación (vacío = 30, acotado 0–100) ──
    chk(J("[_mgPct(null),_mgPct(undefined),_mgPct(''),_mgPct(25),_mgPct('25'),_mgPct(0),_mgPct(100),_mgPct(-5),_mgPct(150),_mgPct('x')]")
        ==[30,30,30,25,25,0,100,0,100,30],'_mgPct: vacío=30, 0 y 100 válidos, fuera de rango se acota, no numérico=30')
    # ── Prefill desde un coche concreto ──
    J("V.find(v=>v.id=='v2').commission=25;openMgmtContractForm('o1','v2')");W(300)
    chk(J("document.getElementById('mgComision').value")=='25','Desde el coche: el campo sale con su 25 %')
    J("closeSheet()")
    J("delete V.find(v=>v.id=='vC3').commission;openMgmtContractForm('o1','vC3')");W(300)
    chk(J("document.getElementById('mgComision').value")=='30','Coche sin %: el campo sale a 30')
    J("closeSheet()")
    # ── Desde el propietario: primer coche del desplegable, y al cambiar de coche se actualiza ──
    J("V.find(v=>v.id=='v2').commission=25;openMgmtContractForm('o1')");W(300)
    sel=J("(()=>{const s=document.getElementById('mgVehSel');return {id:s&&s.value,opts:[...s.options].map(o=>o.value),pct:document.getElementById('mgComision').value};})()")
    chk(sel['id']=='v2' and sel['opts'][:3]==['v2','vC2','vC3'] and sel['pct']=='25','Desde el propietario: el campo sale con el % del primer coche (25), no un 30 fijo',sel)
    J("document.getElementById('mgVehSel').value='vC2';_mgFillComm()")
    chk(J("document.getElementById('mgComision').value")=='40','Al elegir el coche al 40 %, el campo pasa a 40')
    J("document.getElementById('mgVehSel').value='vC3';_mgFillComm()")
    chk(J("document.getElementById('mgComision').value")=='30','Al elegir el coche sin %, el campo pasa a 30')
    J("closeSheet()")
    # ── Mismo %: se genera sin preguntar y no se toca el dato del coche ──
    J("V.find(v=>v.id=='v2').commission=30;window.__CF=[];window.__CFR=false;openMgmtContractForm('o1','v2')");W(300)
    t=J("async()=>{const L=await __pdfText(()=>generateMgmtContractPDF('o1','v2'));return L.map(x=>String(x).replace(/[  ]/g,' '));}")
    chk(not J("window.__CF"),'Si el % del formulario coincide con el del coche, no se pregunta',J("window.__CF"))
    chk(J("V.find(v=>v.id=='v2').commission")==30,'Si coinciden, no se reescribe v.commission')
    chk(any('comisión del 30%' in x for x in t) and not any(x.startswith('ERROR') for x in t),'El PDF del contrato lleva «comisión del 30 %»',t[:8] if any(x.startswith('ERROR') for x in t) else [x for x in t if 'comisión' in x.lower() or '5.4' in x][:4])
    # ── «No» en la confirmación: no se genera, el campo vuelve al % del coche, el coche no cambia ──
    J("V.find(v=>v.id=='v2').commission=30;window.__CF=[];window.__CFR=false;openMgmtContractForm('o1','v2')");W(300)
    J("document.getElementById('mgComision').value='25'")
    r=J("""async()=>{const n0=(window.__pdfN=window.__pdfN||0);await generateMgmtContractPDF('o1','v2');
      const sh=document.getElementById('SH');
      return {cf:window.__CF.slice(),pct:document.getElementById('mgComision')&&document.getElementById('mgComision').value,
              open:!!(sh&&sh.classList.contains('open')),comm:V.find(v=>v.id=='v2').commission};}""")
    chk(len(r['cf'])==1 and '30 %' in r['cf'][0] and '25 %' in r['cf'][0],'Si el % cambia, se pregunta con el del coche (30) y el nuevo (25)',r['cf'])
    chk(r['open'] and r['pct']=='30' and r['comm']==30,'Si se cancela: no se genera, la hoja sigue abierta, el campo vuelve a 30 y el coche no cambia',r)
    J("closeSheet()")
    # ── «Sí»: se actualiza el coche, el contrato y la liquidación usan el mismo % ──
    J("""(()=>{const v=V.find(x=>x.id=='v2');v.commission=30;v.bookings=[];
      v.finances=[{id:'c1',type:'income',date:'2026-11-03',amount:1000,category:'Alquiler',description:'PRUEBA nov'},
                  {id:'c2',type:'expense',date:'2026-11-10',amount:100,category:'Limpieza',description:'PRUEBA limpieza'}];
      window.__CF=[];window.__CFR=true;openMgmtContractForm('o1','v2');})()""");W(300)
    J("document.getElementById('mgComision').value='25'")
    ct=J("async()=>{const L=await __pdfText(()=>generateMgmtContractPDF('o1','v2'));return L.map(x=>String(x).replace(/[  ]/g,' '));}")
    chk(J("V.find(v=>v.id=='v2').commission")==25,'Al confirmar, el % del coche pasa a 25')
    chk(any('comisión del 25%' in x for x in ct) and not any('comisión del 30%' in x for x in ct),'El PDF del contrato queda al 25 %, no al 30 %',[x for x in ct if 'comisión' in x.lower() or '5.4' in x][:6])
    st=J("(()=>{const v=V.find(x=>x.id=='v2');return _ownerSettle(v,_getVehicleAllFinances(v).filter(e=>e.date.slice(0,7)=='2026-11'),'2026-11');})()")
    chk(st['comm']==25 and abs(st['commAmt']-225)<1e-9 and abs(st['toOwner']-675)<1e-9 and st['net53'] is True,
        'La liquidación (nov-2026) usa el 25 %: max(0, 1000−100)×25 % = 225, al propietario 675',st)
    lq=J("async()=>{const L=await __pdfText(()=>dlOwnerReport('o1','2026-11'));return L.map(x=>String(x).replace(/[  ]/g,' '));}")
    chk(any('25%' in x for x in lq) and any('225,00 €' in x for x in lq) and any('675,00 €' in x for x in lq),
        'El PDF de liquidación usa el mismo 25 % (225 € al negocio, 675 € al propietario)',
        [x for x in lq if '25' in x or '225' in x or '675' in x or 'COMIS' in x.upper()][:8])
    # ── Campo vacío en el formulario = 30; si el coche está a 25, hay que confirmar ──
    J("V.find(v=>v.id=='v2').commission=25;window.__CF=[];window.__CFR=false;openMgmtContractForm('o1','v2')");W(300)
    J("document.getElementById('mgComision').value=''")
    r=J("""async()=>{await generateMgmtContractPDF('o1','v2');
      return {cf:window.__CF.slice(),pct:document.getElementById('mgComision')&&document.getElementById('mgComision').value,
              comm:V.find(v=>v.id=='v2').commission};}""")
    chk(len(r['cf'])==1 and '25 %' in r['cf'][0] and '30 %' in r['cf'][0] and r['pct']=='25' and r['comm']==25,
        'Campo vacío = 30 %: si no se confirma, el campo vuelve a 25 y el coche no cambia',r)
    J("closeSheet()")
    # ── Coche sin % (vacío = 30) y formulario a 30: se genera sin escribir el dato ──
    J("const v=V.find(x=>x.id=='vC3');delete v.commission;window.__CF=[];window.__CFR=false;openMgmtContractForm('o1','vC3')");W(300)
    t=J("async()=>{return (await __pdfText(()=>generateMgmtContractPDF('o1','vC3'))).map(x=>String(x).replace(/[  ]/g,' '));}")
    has=J("'commission' in (V.find(v=>v.id=='vC3')||{})")
    chk(not J("window.__CF") and not has and any('comisión del 30%' in x for x in t),
        'Coche sin % y formulario a 30: se genera al 30 % sin preguntar y sin crear el campo',{'cf':J('window.__CF'),'has':has})
    # ── Fórmula de liquidación intacta (vacío = 30) ──
    f=J("""(()=>{const v={vtype:'managed',ownerId:'o1'},fins=[
      {type:'income',date:'2026-11-03',amount:1000,category:'Alquiler'},
      {type:'expense',date:'2026-11-10',amount:50,category:'Limpieza'},
      {type:'expense',date:'2026-11-20',amount:50,category:'Plataforma'}];
      const a=_ownerSettle({...v,commission:''},fins,'2026-11');
      const b=_ownerSettle({...v,commission:30},fins,'2026-11');
      return {a,b};})()""")
    chk(f['a']['comm']==30 and abs(f['a']['commAmt']-270)<1e-9 and f['a']['commAmt']==f['b']['commAmt'],
        'Fórmula sin cambios: vacío = 30 %, max(0, 1000−100)×30 % = 270',f['a'])
    br.close()
H.fin()
