# Fianza cerrada desde la ficha con cargos de la devolución (fix1: A1 + A8 + A10, Rafael 13/12/2026).
# A1: cerrar la fianza desde la ficha («Devuelta», «Retenida», «Retener parte», «Pendiente») ajusta lo recibido con el MISMO cálculo que
#     «Registrar devolución» (_fzCalc / _fzCambio), con la confirmación de siempre (_bkSetRec): una fianza devuelta ya no paga km ni combustible
#     (sale en «Por cobrar») y una retenida paga los cargos sin cubrir (no se piden dos veces).
# A8: «Fianza retenida» = retenido − solo los cargos que NO estaban ya pagados con lo recibido.
# A10: el recibo de una fianza devuelta que no consta en lo recibido dice «no consta cobrada» (no «recibida 200 €» ni «Devuelta al cliente: 200 €»).
# fix1b (QA de #209): una fianza cerrada desde la ficha con la versión anterior (lo recibido = solo alquiler) se reabre bien, y cambiar el importe de
# la fianza ya retenida conserva A8. Sin campos nuevos. Datos inventados; fecha fija 20/11/2026. Uso: python3 tests/test_fianza_ficha.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2'].includes(v.id));V.forEach(v=>{v.bookings=[];v.finances=[];});
const v1=V.find(v=>v.id==='v1');v1.vtype='own';v1.tankL=50;
const bk=(id,rec,x)=>Object.assign({id,startDate:'2026-11-10',startTime:'10:00',endDate:'2026-11-13',endTime:'10:00',platform:'sinapp',amount:90,clientName:'Cliente '+id,
  finance:[],extras:[],fianza:200,delivered:true,returned:true,kmStart:10000,kmEnd:11500,deliveredFuelLevel:'Lleno (100%)',returnedFuelLevel:'Lleno (100%)',abonoReserva:rec,cobrado:rec>=90,paid:rec>=90},x||{});
const km=(b,a)=>{b.finance.push({id:'k'+b.id,type:'income',concept:'Exceso de km',amount:a,date:'2026-11-13',notes:'x',_returnCharge:true});return b;};
let n=0;const add=b=>{b.startDate='2026-11-0'+(++n);b.endDate='2026-11-'+String(10+n);v1.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,'sinapp','',b.id).forEach(e=>v1.finances.push(e));};
add(km(bk('D',290),184.68));             // «Todo» (90 + 200) y 184,68 de km con la fianza «Más tarde» → Devuelta desde la ficha
add(km(bk('R',90),184.68));              // solo alquiler (la fianza se cobró aparte) → Retenida desde la ficha
add(km(bk('E',140),50));                 // km pagados en efectivo (90 + 50) → Retenida: «Fianza retenida» 200 (A8)
add(km(bk('P',290),50));                 // «Todo» y 50 de km → Retenida → Devuelta → Pendiente (deshacer el cierre)
add(bk('N',90));                         // sin cargos y fianza no cobrada → Devuelta (recibo «no consta cobrada»)
add(bk('X',290));                        // sin cargos y fianza cobrada con «Todo» → Devuelta (recibo «Devuelta al cliente: 200»)
add(km(bk('C',290),50));                 // confirmación cancelada: nada cambia
add(km(bk('O',90,{fianzaStatus:'retained',fianzaRetainedAmount:200,fianzaRetainedReason:'x',fianzaReturnedAt:'2026-11-15T10:00:00.000Z'}),50));  // fix1b: retenida desde la ficha con la versión anterior
v1.bookings.find(b=>b.id==='O').finance.push({id:'fzr_O',type:'income',concept:'Fianza retenida',amount:150,date:'2026-11-15',notes:''}); // (lo recibido = solo alquiler, sin ajustar)
_invalidateRsCache();_saveToCloud=async()=>{};
window.__CF=[];window.__CFans=true;window.confirm=m=>{__CF.push(String(m));return __CFans;};window.alert=()=>{};
window.__B=id=>V.find(v=>v.id==='v1').bookings.find(b=>b.id===id);
window.__S=id=>{const b=__B(id),c=_bkCobro(b);return {st:_fianzaStatus(b),rec:b.abonoReserva,cob:!!b.cobrado,falta:c.falta,cst:c.st,pc:_porCobrar().rows.filter(r=>r.b.id===id).map(r=>r.c.falta),
  fzr:(b.finance||[]).filter(f=>f.type==='income'&&f.concept==='Fianza retenida').map(f=>f.amount),keys:Object.keys(b).sort().join(',')};};
return true;})()"""
def run():
  with H.playwright() as p:
    br=H.launch(p);ctx,pg=H.open_app(br)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=250:pg.wait_for_timeout(ms)
    J(SETUP);J(H.PDFTEXT);S=lambda i:J("__S(%s)"%json.dumps(i))
    K0={i:S(i)['keys'] for i in 'DREPNXCO'}
    rec=lambda i:[H.N(t) for t in J("async(b)=>await __pdfText(()=>generateReceiptPDF(b),true)",i)]
    # ── 1. A1: «Todo» + km con la fianza pendiente → «Devuelta» desde la ficha ──
    s=S('D');chk(s['falta']==0 and s['pc']==[],'Antes: con la fianza pendiente, la que está en lo recibido paga el km (como siempre)',s)
    J("setBookingFianzaStatus('D','returned')");W();s=S('D')
    chk(s['st']=='returned' and s['falta']==184.68 and s['pc']==[184.68],'Devuelta desde la ficha: el km (184,68) vuelve a «Por cobrar» (antes 0)',s)
    chk(s['rec']==290 and not s['cob'],'Lo recibido no cambia (290: consta la fianza) y deja de estar «Cobrado»',s)
    L=rec('D');t=' | '.join(L)
    chk('PAGO PARCIAL' in t and 'alquiler 184,68 € por abonar' in t,'Recibo: pago parcial, 184,68 € por abonar',t[:300])
    chk('Devuelta al cliente: 200,00 €' in t and 'ESTADO DE LA FIANZA: DEVUELTA' in t,'Recibo: fianza cobrada y devuelta (200)',t[-400:])
    J("showBookingById('D')");W(400)
    fi=J("document.getElementById('SC').innerText")
    chk('Fianza: 184,68' not in H.N(fi) and 'no incluida en lo recibido' not in fi,'Ficha: ya no dice que el km «no está incluido en lo recibido»',fi[:200])
    J("closeSheet()")
    # ── 2. A1: solo alquiler + km → «Retenida» desde la ficha (la fianza paga el km) ──
    J("setBookingFianzaStatus('R','retained',null,'Km',true)");W();s=S('R')
    chk(s['fzr']==[15.32],'Retenida: «Fianza retenida» = 200 − 184,68 de km sin pagar = 15,32',s)
    chk(s['falta']==0 and s['pc']==[] and s['rec']==274.68 and s['cob'],'Retenida: el km lo paga la fianza (lo recibido 90 → 274,68, cobrado, nada en «Por cobrar»; antes se pedía otra vez)',s)
    chk(any('Quitar' in c for c in J("__CF"))==False,'Subir lo recibido no pide confirmación',J("__CF"))
    # ── 3. A8: km ya pagado en efectivo → la fianza retenida no lo paga ──
    J("setBookingFianzaStatus('E','retained',null,'Rayón',true)");W();s=S('E')
    chk(s['fzr']==[200] and s['falta']==0 and s['rec']==140,'A8: km pagado con lo recibido (90 + 50) → «Fianza retenida» 200 (antes 150); lo recibido sigue en 140',s)
    J("setBookingFianzaStatus('E','partial',30,'Rayón',true)");W();s=S('E')
    chk(s['fzr']==[30] and s['falta']==0,'A8: retener 30 con el km ya pagado → 30 (antes, nada)',s)
    # ── 4. Retenida → Devuelta → Pendiente: se deshace lo que pagó la fianza ──
    J("setBookingFianzaStatus('P','retained',null,'Daños',true)");W();s=S('P')
    chk(s['fzr']==[150] and s['rec']==140 and s['falta']==0,'«Todo» + 50 de km → Retenida: 150 de «Fianza retenida», lo recibido 290 → 140 (90 + 50 que paga la fianza)',s)
    J("__CF=[]");J("setBookingFianzaStatus('P','returned')");W();s=S('P')
    chk(s['fzr']==[] and s['rec']==290 and s['falta']==50 and s['pc']==[50],'Retenida → Devuelta: la fianza vuelve a lo recibido (290) y el km (50) sale en «Por cobrar»',s)
    J("setBookingFianzaStatus('P','pending')");W();s=S('P')
    chk(s['st']=='pending' and s['rec']==290 and s['falta']==0,'Devuelta → Pendiente: como antes de cerrarla (la fianza en lo recibido paga el km)',s)
    J("setBookingFianzaStatus('P','retained',null,'Daños',true)");W();J("setBookingFianzaStatus('P','pending')");W();s=S('P')
    chk(s['rec']==290 and s['fzr']==[] and s['falta']==0,'Retenida → Pendiente: lo recibido vuelve a 290 y se borra «Fianza retenida»',s)
    # ── 5. A10: recibo de una fianza devuelta ──
    J("setBookingFianzaStatus('N','returned')");W();t=' | '.join(rec('N'))
    chk('Fianza (no consta cobrada)' in t and 'NO CONSTA COBRADA' in t and 'Fianza: no consta como cobrada en lo recibido' in t,'A10: devuelta sin constar en lo recibido → «no consta cobrada»',t[-400:])
    chk('Devuelta al cliente' not in t and 'Fianza (no consta cobrada) | 200,00 € | — ' in t,'A10: ni «Devuelta al cliente: 200» ni 200 recibidos',t[-400:])
    J("setBookingFianzaStatus('X','returned')");W();t=' | '.join(rec('X'))
    chk('Fianza (depositada y devuelta) | 200,00 € | 200,00 €' in t and 'Devuelta al cliente: 200,00 €' in t,'A10: cobrada con «Todo» y devuelta → como siempre',t[-400:])
    chk(S('X')['falta']==0 and S('X')['rec']==290,'Sin cargos: devolverla no cambia el cobro',S('X'))
    # ── 6. Confirmación cancelada desde la ficha: no cambia nada ──
    J("__CF=[];__CFans=false");J("setBookingFianzaStatus('C','partial',20,'x',true)");W();s=S('C');cf=J("__CF")
    chk(len(cf)==1 and 'Quitar «Cobrado»' in cf[0] and s['st']=='pending' and s['rec']==290 and s['fzr']==[],'Retener 20 con 50 de km: pide la confirmación de siempre (lo recibido 290 → 110, faltan 30) y, si se cancela, la fianza no cambia',[s,cf])
    J("__CF=[];__CFans=true");J("setBookingFianzaStatus('C','partial',20,'x',true)");W();s=S('C')
    chk(s['st']=='partial' and s['rec']==110 and s['falta']==30 and s['pc']==[30] and s['fzr']==[],'Aceptada: retenidos 20 pagan parte del km; quedan 30 en «Por cobrar» y no hay «Fianza retenida»',s)
    J("__CFans=true")
    # ── 8. fix1b: cierre de la versión anterior desde la ficha (lo recibido = solo alquiler, 150 de «Fianza retenida») ──
    J("__CF=[];__CFans=true");J("setBookingFianzaStatus('O','returned')");W();s=S('O')
    chk(s['falta']==50 and s['pc']==[50] and s['fzr']==[],'Cierre antiguo → Devuelta: el km (50) sale en «Por cobrar» (sin fix1b: 0)',s)
    J("setBookingFianzaStatus('O','partial',80,'x',true)");W();s=S('O')
    chk(s['fzr']==[30] and s['falta']==0,'→ Retener 80: la fianza paga el km y «Fianza retenida» = 30 (sin fix1b: 80)',s)
    # ── 9. fix1b: cambiar el importe de la fianza ya retenida conserva A8 ──
    J("(()=>{openV('v1');editBooking('E');document.getElementById('rFianza').value='250';submitEditBooking('E');})()");W(400);s=S('E')
    chk(s['st']=='partial' and s['fzr']==[30],'Fianza 200 → 250 con 30 retenidos y el km pagado aparte: «Fianza retenida» sigue en 30',s)
    J("setBookingFianzaStatus('E','retained',null,'x',true)");W();J("(()=>{openV('v1');editBooking('E');document.getElementById('rFianza').value='300';submitEditBooking('E');})()");W(400);s=S('E')
    chk(s['fzr']==[300] and s['falta']==0,'Retenida entera y fianza 250 → 300 al editar: «Fianza retenida» 300 (el km ya estaba pagado; sin fix1b: 250)',s)
    # ── 7. Sin campos nuevos ──
    ok=all(set(S(i)['keys'].split(','))-set(K0[i].split(','))<={'fianzaStatus','fianzaReturnedAt','fianzaRetainedAmount','fianzaRetainedReason'} for i in K0 if i!='E')  # E se editó con el formulario (escribe sus campos de siempre)
    chk(ok,'Los alquileres no llevan campos nuevos',{i:S(i)['keys'] for i in K0})
    br.close()
run();H.fin()
