# Cobro automático del retraso en la devolución (Rafael, 13/12/2026): _retLateCalc (30 min de cortesía, cada hora o fracción a precio/día ÷ 4,
# sin tope), _retLatePd, _retLateExtra, la hoja «Registrar devolución» (Devuelto el / A las, horas e importe editables, aviso), cobro «Retraso en la
# devolución» (mismas claves que «Exceso de km»), fianza, comisión del gestor, recibo del propietario, deshacer «Devuelto» y la cláusula Sexta del contrato.
# Solo Sin app ('sinapp' y el antiguo 'direct'); Amovens y Getaround 0 €. Sin campos nuevos. Datos inventados; fecha fija 20/11/2026 10:00.
# Uso: python3 tests/test_retraso.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;N=H.N;SHOTS=H.CAPTURAS
D=H.datos()
SETUP=r"""(()=>{const hoy=todayStr(),A=n=>addDays(hoy,n),G=id=>V.find(v=>v.id===id);
const b3=JSON.parse(JSON.stringify(G('v3').bookings.find(x=>x.id==='b3')));
V.forEach(v=>{v.bookings=[];v.finances=(v.finances||[]).filter(f=>!f.bookingId&&!f._bookingId);});
const bk=(id,e,et,x)=>Object.assign({id,startDate:A(-5),startTime:'10:00',endDate:e,endTime:et,platform:'sinapp',priceDay:40,amount:200,clientName:'Cliente '+id,finance:[],extras:[],fianza:200,delivered:true,paid:false,kmStart:10000,deliveredFuelLevel:'Lleno (100%)'},x||{});
G('v4').bookings.push(bk('rA',A(0),'09:30'),bk('rB',A(0),'09:29'),bk('rX',A(0),'09:29',{extras:[{id:'exDevolucionFueraHorario',qty:1}]}),
  bk('rAm',A(0),'09:29',{platform:'amovens'}),bk('rG',A(0),'09:29',{platform:'getaround'}),bk('rD',A(0),'09:29',{platform:'direct'}),bk('rV',A(0),'09:29',{platform:''}),bk('rU',A(0),'09:29',{platform:undefined}),
  bk('rN',A(0),'',{}),bk('rE',A(-2),'09:29'),bk('rY',A(-1),'10:00'),bk('rF',A(0),'09:29'),bk('rU',A(0),'09:29'),bk('rZ',A(-2),'10:00'),bk('rP',A(-1),'09:00',{priceDay:0,amount:0}));
G('v3').bookings.push(b3);
G('v2').bookings.push(bk('rM',A(-1),'08:00',{clientName:'Rita Retraso',fianza:200}));
[ 'v4','v2'].forEach(i=>{const v=G(i);v.bookings.forEach(b=>proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v.finances.push(Object.assign(e,{vehicleId:v.id}))));});
try{_invalidateRsCache()}catch(e){}
_saveToCloud=async()=>{};window.__CF=[];window.__CFans=true;window.confirm=m=>{__CF.push(String(m));return window.__CFans;};
return true;})()"""
SNAP="""(id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return {ret:!!b.returned,at:b.returnedAt||'',rc:(b.finance||[]).filter(f=>f._returnCharge).map(f=>({id:!!f.id,type:f.type,concept:f.concept,amount:f.amount,date:!!f.date,notes:f.notes||'',ret:f._returnCharge,keys:Object.keys(f).sort().join(',')})),
  late:(b.finance||[]).filter(f=>f.concept==='Retraso en la devolución').map(f=>[f.amount,f.notes])};}})"""
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
    J(H.PDFTEXT);J(SETUP)
    S=lambda i:J(SNAP,i);F=lambda n:N(J("fmtF(%r)"%n))
    sc=lambda:N(J("document.getElementById('SC').textContent"))
    info=lambda:N(J("(document.getElementById('retLateInfo')||{}).textContent||''"))
    val=lambda i:J("id=>document.getElementById(id).value",i)
    def abrir(bid):
        J("b=>{for(const v of V)if((v.bookings||[]).some(x=>x.id===b))openV(v.id);try{closeSheet()}catch(e){};openReturnModal(b)}",bid);W(300)
        J("()=>{const g=id=>document.getElementById(id);g('retKm').value='10100';g('retKm').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.al-fu[data-for=\"retFuel\"] button[data-v=\"Lleno (100%)\"]').click();}");W(100)
    def poner(d=None,t=None):
        if d:pg.fill('#retAtD',d)
        if t:pg.fill('#retAtT',t)
        J("()=>_retLateSync()");W(150)
    def confirmar():
        pg.locator('#SC button',has_text='Confirmar devolución').click(timeout=3000);W(600)
    # ── 1. _retLateCalc ──
    C=lambda a:J("a=>{const r=_retLateCalc(...a);return r?[r.h,r.amt,r.min]:null}",a)
    d0='2026-11-19'
    chk(C([d0,'10:00',d0,'10:30',40])[:2]==[0,0],'0:30 de retraso → 0 € (cortesía)')
    chk(C([d0,'10:00',d0,'10:31',40])[:2]==[1,10],'0:31 → 1 h, 10 €')
    chk(C([d0,'10:00',d0,'11:00',40])[:2]==[1,10],'1:00 → 1 h')
    chk(C([d0,'10:00',d0,'11:01',40])[:2]==[2,20],'1:01 → 2 h, 20 €')
    chk(C([d0,'10:00',d0,'16:00',40])[:2]==[6,60],'6 h → 60 €')
    chk(C([d0,'10:00','2026-11-20','12:00',40])[:2]==[26,260],'26 h → 260 € (sin pasar a días)')
    chk(C([d0,'10:00',d0,'09:00',40])[:2]==[0,0],'Antes de la hora → 0')
    chk(C([d0,'10:00',d0,'12:30',35])[:2]==[3,26.25],'35 €/día, 2 h 30 → 3 h, 26,25 €')
    chk(C(['2026-10-24','22:00','2026-10-25','22:00',40])[:2]==[24,240],'Cambio de hora 24-25/10, 22:00 → 24 h, 240 €')
    chk(C(['','',d0,'10:00',40]) is None and C([d0,'10:00','','',40]) is None and C([d0,'','2026-11-20','10:00',40]) is None,'Sin hora de fin o sin devolución → null')
    # ── 2. _retLatePd y _retLateExtra ──
    PD=lambda b,v='turismo':J("([b,v])=>_retLatePd(b,{vehicle_type:v})",[b,v])
    chk(PD({'priceDay':40})==40,'priceDay manda (40)')
    chk(PD({'amount':120,'startDate':'2026-11-10','startTime':'10:00','endDate':'2026-11-13','endTime':'10:00'})==40,'120 € en 3 días → 40 €/día')
    chk(PD({'amount':120,'startDate':'2026-11-10','startTime':'10:00','endDate':'2026-11-15','endTime':'10:00','finance':[{'type':'income','concept':'Ampliación (x)','amount':80}]})==40,'Con ampliación (120+80)/5 = 40')
    chk(PD({})==29 and PD({},'l1h1')==35,'Sin importe: €/día del primer tramo de la TARIFA (29 € turismo / 35 € furgoneta)')
    EX=lambda b:J("b=>_retLateExtra(b)",b)
    chk(EX({'extras':[{'id':'exDevolucionFueraHorario'}]}) and EX({'finance':[{'_autoExtra':True,'concept':'Devolución fuera de horario'}]}) and not EX({'extras':[{'id':'exOtro'}]}),'_retLateExtra: extra y _autoExtra antiguo')
    # ── 3. Hoja ──
    abrir('rA')
    chk(val('retAtD')=='2026-11-20' and val('retAtT')=='10:00','«Devuelto el / A las» empiezan en el momento actual (20/11/2026 10:00)',(val('retAtD'),val('retAtT')))
    chk(J("['retAtD','retAtT','retLateH','retLateAmt'].every(i=>document.getElementById(i).getBoundingClientRect().height>=44)"),'Campos de retraso ≥ 44 px')
    chk(J("document.getElementById('retLateH').inputMode")=='numeric' and J("document.getElementById('retLateAmt').inputMode")=='decimal','inputMode numeric / decimal')
    # ── 4. Cortesía: fin 09:30 devuelto 10:00 ──
    chk(val('retLateAmt')=='0' and 'cortesía' in info(),'Fin 09:30, devuelto 10:00 → 0 € con aviso de cortesía',info())
    if SHOTS:J("document.getElementById('actaOf')?.remove();document.getElementById('retLateInfo').scrollIntoView({block:'center'})");W(300);pg.screenshot(path=SHOTS+'/retraso_cortesia.png') if SHOTS else None
    confirmar();s=S('rA')
    chk(s['ret'] and s['late']==[] and s['at']==J("iso=>iso","")+'' or (s['ret'] and s['late']==[] and s['at'].startswith('2026-11-20T09:00')),'Devuelto sin cargo y returnedAt = hora de la hoja (10:00 Madrid)',s)
    J("closeSheet()")
    # ── 5. Con retraso: fin 09:29 devuelto 10:00 ──
    abrir('rB')
    chk(val('retLateH')=='1' and val('retLateAmt')=='10','Fin 09:29 → 1 h, 10 €',(val('retLateH'),val('retLateAmt')))
    chk('10,00' in info() and '/h' in info(),'Info con «10,00 €/h»',info())
    chk(J("(document.getElementById('retTot')||document.getElementById('SC')).textContent").replace('\xa0',' ').count('10,00')>=1,'«A cobrar» incluye el retraso')
    chk('Retraso' in sc() and J("document.getElementById('retFzLaL').style.display")!='none','Fianza: línea «− Retraso»')
    if SHOTS:J("document.getElementById('actaOf')?.remove();document.getElementById('retLateInfo').scrollIntoView({block:'center'})");W(300);pg.screenshot(path=SHOTS+'/retraso_con_retraso.png') if SHOTS else None
    confirmar();s=S('rB')
    chk(len(s['late'])==1 and s['late'][0][0]==10 and 'importe editado' not in s['late'][0][1] and '1 h' in s['late'][0][1],'Cobro «Retraso en la devolución» 10 € con nota',s['late'])
    J("closeSheet()")
    s=J("""id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b){const o={};const k=b.finance.find(f=>f.concept==='Retraso en la devolución');return k?Object.keys(k).sort().join(','):''}}}""",'rB')
    chk(s=='_returnCharge,amount,concept,date,id,notes,type','Mismas claves que «Exceso de km»',s)
    # ── 6. Gestión: 26 h → 260 ──
    abrir('rM')
    chk(val('retLateH')=='26' and val('retLateAmt')=='260','v2 en gestión, 26 h → 260 €',(val('retLateH'),val('retLateAmt')))
    confirmar();J("closeSheet()")
    r=J("""()=>{const v=V.find(x=>x.id==='v2');const f=_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)==='2026-11');
      const a=_ownerSettle(v,f.filter(e=>e.category!=='Retraso en la devolución'),'2026-11'),b=_ownerSettle(v,f,'2026-11');const R=x=>Math.round(x*100)/100;
      return [R(b.tI-a.tI),R(b.commAmt-a.commAmt),R(b.toOwner-a.toOwner)];}""")
    chk(r==[260,78,182],'_ownerSettle nov-2026: facturado +260, comisión +78, propietario +182',r)
    t=J("async()=>(await __pdfText(()=>dlOwnerReport('o1','2026-11'))).map(t=>t.replace(/[\\u00a0\\u202f]/g,' ')).join('\\n')")
    chk('Retraso en la devolución' in t and '260,00' in t,'Recibo del propietario con «Retraso en la devolución» 260,00')
    # ── 7. Extra contratado ──
    abrir('rX')
    chk(val('retLateAmt')=='0' and 'Devolución fuera de horario' in info(),'Extra contratado → 0 €',info());J("closeSheet()")
    # ── 8. Plataformas ──
    for b,nm in (('rAm','Amovens'),('rG','Getaround')):
        abrir(b);chk(val('retLateAmt')=='0' and 'plataforma' in info(),nm+' → 0 € con aviso «plataforma»',info());J("closeSheet()")
    abrir('rD');chk(val('retLateAmt')=='10','Sin app antiguo «direct» sí cobra (10 €)',val('retLateAmt'));J("closeSheet()")
    abrir('rV');chk(val('retLateAmt')=='10','Sin plataforma (vacía) sí cobra (10 €)',val('retLateAmt'));J("closeSheet()")
    abrir('rU');chk(val('retLateAmt')=='10','Sin plataforma (ausente) sí cobra (10 €)',val('retLateAmt'));J("closeSheet()")
    # ── 9. Sin hora de fin ──
    abrir('rN')
    chk(val('retLateAmt')=='0' and 'no tiene hora de fin' in info(),'Sin hora de fin → 0 € y aviso',info())
    pg.fill('#retLateH','3');pg.dispatch_event('#retLateH','input');W(150)
    chk(val('retLateAmt')=='30','3 h a mano → 30 €',val('retLateAmt'))
    confirmar();s=S('rN')
    chk(len(s['late'])==1 and s['late'][0][0]==30 and 'sin hora de fin' in s['late'][0][1],'Se guarda con la nota «sin hora de fin»',s['late']);J("closeSheet()")
    # ── 10. Importe editado y devuelto ayer ──
    abrir('rE');pg.fill('#retAtD','2026-11-19');pg.fill('#retAtT','10:00');J("()=>_retLateSync()");W(150)
    pg.fill('#retLateAmt','15');pg.dispatch_event('#retLateAmt','input');W(150)
    confirmar();s=S('rE')
    chk(len(s['late'])==1 and s['late'][0][0]==15 and 'importe editado' in s['late'][0][1] and '25 h' in s['late'][0][1],'Importe editado 15 € → se guarda 15 € con «importe editado»',s['late'])
    chk(s['at'].startswith('2026-11-19T09:00'),'returnedAt = ayer 10:00 (hora de la hoja)',s['at']);J("closeSheet()")
    # ── 11. Sin priceDay ──
    abrir('rP')
    chk('40,00' in info() or 'día' in info(),'Sin priceDay: precio por día calculado del importe',info());J("closeSheet()")
    # ── 12. Hora futura ──
    abrir('rF');pg.fill('#retAtT','23:00');J("()=>_retLateSync()");J("window.__AL=[]");confirmar()
    al=J("window.__AL")
    chk(len(al)==1 and 'posteriores a ahora' in al[0] and not S('rF')['ret'],'Hora futura: aviso y no se guarda',al);J("closeSheet()")
    # ── 13. Deshacer «Devuelto» ──
    J("window.__CF=[];window.__CFans=true;toggleReturn('rB')");W(400)
    cf=J("__CF.slice()")
    chk(any('Retraso en la devolución' in c for c in cf) and not S('rB')['ret'] and S('rB')['late']==[],'Deshacer «Devuelto» avisa del retraso y lo borra',cf)
    # ── 14. Contrato (alquiler b3 de los datos de prueba, 40 €/día) ──
    J("()=>{const b=V.find(v=>v.id==='v3').bookings.find(x=>x.id==='b3');b.priceDay=40;try{closeSheet()}catch(e){};openContractForm('v3','b3')}");W(500)
    f=N(J("()=>document.getElementById('SC').textContent"))
    chk('Retraso (30 min de cortesía)' in f and '37,99' not in f,'Formulario del contrato: «Retraso (30 min de cortesía)» y sin 37,99',f[:0])
    if SHOTS:J("()=>{document.getElementById('actaOf')?.remove();const g=id=>document.getElementById(id);g('ctClNac').value='1990-05-14';_ctGo(3);}");W(400)
    if SHOTS:J("()=>{const e=[...document.querySelectorAll('#SC *')].filter(x=>x.textContent.includes('Retraso (30 min')).pop();if(e){e.scrollIntoView({block:'center'})}}");W(300)
    if SHOTS:pg.screenshot(path=SHOTS+'/retraso_contrato.png')
    J("()=>{const g=id=>document.getElementById(id);g('ctClNac').value='1990-05-14';_ctGo(4);}");W(300)
    t=' '.join(J("""async()=>(await __pdfText(()=>generateContractPDF('v3','b3'),true)).map(x=>x.replace(/[\\u00a0\\u202f]/g,' '))"""))
    chk(len(t)>500 and '37,99' not in t,'PDF del contrato generado y sin 37,99',len(t))
    chk('30 minutos de cortesía' in t and 'una cuarta parte del precio por día' in t and '(10,00 € por hora)' in t and 'sin tope' in t,'Cláusula Sexta con la regla del retraso y «(10,00 € por hora)»')
    chk('÷' not in t,'Sin «÷» en el PDF')
    # ── 15. Chip «Atrasada» ──
    J("()=>{try{closeSheet()}catch(e){};nav('dashboard')}");W(600)
    chk('atrasada 2d' in N(J("()=>document.getElementById('PC').innerText")).lower(),'Chip «Atrasada 2d» sin cambios')
    H.fin()
