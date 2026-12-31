# Extras por día al ampliar (fix2: A7, Rafael 13/12/2026). Al ampliar un alquiler, sus extras «por día» (Protección Deiros, Pack Ocio, cargador,
# conductor adicional con su escala y los de furgoneta) se cobran por los días añadidos con la regla de días de #199 (_rentDays): lo que cuestan
# del inicio al nuevo fin menos lo que costaban hasta el fin anterior. Van dentro de la misma «Ampliación» (importe y nota « · Extras por día: …»,
# sin campos nuevos), antes de la marca « · Diferencia sin cobrar» (#197). La hoja los suma a la diferencia y al total; el precio/día sugerido no
# los lleva; el recibo y el anexo los muestran en filas aparte.
# fix2b: al EDITAR el alquiler con las fechas cambiadas, b.extras = extras de todo el período − los que ya están en sus ampliaciones (no se cobran
# dos veces); sin cambiar fechas (_exKeep, #199) no cambian; no se puede acortar por debajo del fin de una ampliación (hay que borrarla antes). Datos inventados; fecha fija 20/11/2026. Uso: python3 tests/test_ampliacion_extras.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2'].includes(v.id));V.forEach(v=>{v.bookings=[];v.finances=[];});
const v1=V.find(v=>v.id==='v1');v1.vtype='own';
const X=[{id:'exProteccionDeiros',label:'Protección Deiros (franquicia 350€)',amount:29.97},{id:'exPackOcio',label:'Pack Ocio ×3d',amount:14.97},
  {id:'exConductorAdicional',label:'Conductor adicional',amount:51.39},{id:'exSillaBebe',label:'Silla de bebé suelta',amount:39}];
const bk=(id,s,e,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:90,clientName:'Cliente '+id,finance:[],extras:JSON.parse(JSON.stringify(X)),fianza:200,delivered:true},x||{});
const add=b=>{v1.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v1.finances.push(e));
  (b.extras||[]).forEach(ex=>{b.finance.push({id:'a'+ex.id+b.id,type:'income',concept:ex.label,amount:ex.amount,date:b.startDate,notes:'Extra contratado',_autoExtra:true});
  v1.finances.push({id:'v'+ex.id+b.id,type:'income',date:b.startDate.slice(0,7)+'-01',category:ex.label,amount:ex.amount,_bookingId:b.id,_autoExtra:true});});};
const tot=b=>Math.round((90+b.extras.reduce((s,e)=>s+e.amount,0))*100)/100;
let b=bk('T','2026-11-01','2026-11-04');add(b);b.abonoReserva=tot(b)+200;b.cobrado=b.paid=true;    // «Todo» cobrado (alquiler + extras + fianza)
b=bk('S','2026-11-05','2026-11-08');add(b);                                                         // sin cobrar; ampliación con horas sueltas
b=bk('A','2026-11-10','2026-11-13',{platform:'amovens',fianza:0});add(b);                           // Amovens: sin extras al ampliar
b=bk('N','2026-11-14','2026-11-17',{extras:[]});add(b);                                              // sin extras: como siempre
_invalidateRsCache();_saveToCloud=async()=>{};window.alert=m=>(window.__AL=window.__AL||[]).push(String(m));window.confirm=()=>true;
window.__B=id=>v1.bookings.find(b=>b.id===id);
window.__AMP=id=>(__B(id).finance||[]).filter(f=>String(f.concept||'').startsWith('Ampliaci')).map(f=>({amount:f.amount,notes:f.notes,keys:Object.keys(f).sort().join(',')}));
return true;})()"""
def run():
  with H.playwright() as p:
    br=H.launch(p);ctx,pg=H.open_app(br)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=250:pg.wait_for_timeout(ms)
    J(SETUP);J(H.PDFTEXT)
    g=lambda i:H.N(J("document.getElementById(%s)?document.getElementById(%s).value:null"%(json.dumps(i),json.dumps(i))))
    def hoja(bid,end,tm='10:00',pd=None,diff=None):
      J("([b,e,t])=>{openV('v1');openExtendBooking(b);const g=id=>document.getElementById(id);g('extNewEnd').value=e;g('extNewTime').value=t;_extUpdateCalc();}",[bid,end,tm]);W()
      if pd is not None:J("v=>{document.getElementById('extPd').value=v;window._extLast='pd';_extUpdateCalc();}",pd)
      if diff is not None:J("v=>{document.getElementById('extDiff').value=v;window._extLast='diff';_extUpdateCalc();}",diff)
      W(100);return H.N(J("document.getElementById('extCalcBox').innerText"))
    # ── 0. Mismos importes que el alta (_calcExtrasTotal) ──
    eq=J("""(()=>{const ids=Object.keys(EX_DIA).concat(Object.keys(EX_DIA_FURG)),bad=[];
      ids.forEach(id=>[1,3,3+4/6,5,14,20,31].forEach(d=>{const f=!!EX_DIA_FURG[id];document.body.insertAdjacentHTML('beforeend','<input type=checkbox id="ex_'+id+'" checked>');
        const a=(_calcExtrasTotal(d,f).items[id]||{}).amt;document.getElementById('ex_'+id).remove();if(a!==_exDiaAmt(id,d,f,2))bad.push([id,d,a,_exDiaAmt(id,d,f)]);}));return bad;})()""")
    chk(eq==[],'Extras por día: los mismos importes que el alta (_calcExtrasTotal) para 1 a 31 días, también con horas sueltas',eq)
    # ── 1. Ampliar 2 días a 30 €/día: + Protección 19,98 + Pack Ocio 9,98 + conductor adicional 44,96 (escala 5 días) = 74,92; la silla (fija) no ──
    t=hoja('T','2026-11-06',pd='30')
    chk(g('extDiff')=='134,92','Diferencia = 60 de alquiler + 74,92 de extras por día = 134,92',g('extDiff'))
    chk('Incluye extras por día: Protección Deiros (franquicia 350€) 19,98 € · Pack Ocio 9,98 € · Conductor adicional 44,96 €' in t and 'Silla' not in t,'La hoja dice qué extras incluye (sin la silla, que es fija)',t)
    chk('360' in t and ',25' in t,'Total del alquiler = 225,33 + 134,92 = 360,25',t)
    J("_confirmExtend()");W(400);a=J("__AMP('T')")
    chk(len(a)==1 and a[0]['amount']==134.92,'Se guarda una sola «Ampliación» de 134,92 (alquiler + extras)',a)
    chk(a and H.N(a[0]['notes']).endswith('Nuevo total: 360.25€ · Extras por día: Protección Deiros (franquicia 350€) 19,98 €; Pack Ocio 9,98 €; Conductor adicional 44,96 € · Diferencia sin cobrar'),'Nota: los extras antes de « · Diferencia sin cobrar» (#197: lo recibido incluía la fianza)',a)
    chk(a and a[0]['keys']=='amount,concept,date,id,notes,type','Sin campos nuevos en la ampliación',a)
    c=J("(()=>{const c=_bkCobro(__B('T'));return [c.falta,c.ep,_porCobrar().rows.filter(r=>r.b.id==='T').map(r=>r.c.falta)]})()")
    chk(c==[134.92,134.92,[134.92]],'«Por cobrar»: 134,92 (la fianza no paga la ampliación ni sus extras)',c)
    L=' | '.join(H.N(x) for x in J("async()=>await __pdfText(()=>generateReceiptPDF('T'),true)"))
    chk('Ampliación (2 días) | 60,00 €' in L and '+ Protección Deiros (franquicia 350€) (amplia… | 19,98 €' in L and '+ Pack Ocio (ampliación) | 9,98 €' in L and '+ Conductor adicional (ampliación) | 44,96 €' in L,'Recibo: la ampliación (60) y cada extra en su fila (el rótulo largo se acorta con «…», como siempre)',L[:900])
    chk('TOTAL ALQUILER | 360,25 €' in L,'Recibo: total 360,25 (el de siempre: base + extras + ampliación)',L[:900])
    L=' | '.join(H.N(x) for x in J("async()=>await __pdfText(()=>generateExtensionPDF('T'),true)"))
    chk('Ampliación (adicional) | — | 60,00 €' in L and '+ Protección Deiros | — | 19,98 €' in L and '+ Conductor adicional | — | 44,96 €' in L and '134,92 €' in L and '360,25 €' in L,'Anexo: ampliación 60, extras en sus filas e importe 134,92',L[:1200])
    # ── 2. Otra ampliación: el precio/día sugerido no lleva los extras (sigue en 30) ──
    hoja('T','2026-11-07')
    chk(g('extPd')=='30,00','Segunda ampliación: precio/día sugerido 30 (sin los extras de la anterior)',[g('extPd'),g('extDiff')])
    chk(g('extDiff')=='70,67','Segunda ampliación (+1 día): 30 + 9,99 + 4,99 + 25,69 de conductor (122,04 a 6 días − 96,35 a 5, con su escala) = 70,67',g('extDiff'))
    J("closeSheet()")
    # ── 3. Horas sueltas (#199): +1 día y 4 h → días 3 → 4,667 ──
    hoja('S','2026-11-09','14:00',pd='30')
    x=J("window._extEx")
    chk(x and [i['amt'] for i in x['items']][:2]==[16.65,8.32],'Horas sueltas: Protección 46,62 − 29,97 = 16,65; Pack Ocio 23,29 − 14,97 = 8,32 (días + horas ÷ 6, como el precio)',x)
    # ── 4. Diferencia escrita a mano ──
    hoja('S','2026-11-10',diff='100')
    chk(g('extPd')=='12,54' and not J("document.getElementById('extOk').disabled"),'Diferencia 100 a mano: precio/día = (100 − 74,92) ÷ 2 = 12,54',g('extPd'))
    t=hoja('S','2026-11-10',diff='50')
    chk(J("document.getElementById('extOk').disabled") and 'no cubre los extras por día (74,92 €)' in t,'Diferencia menor que los extras: aviso y no se puede confirmar',t)
    J("closeSheet()")
    # ── 5. Amovens y alquiler sin extras: como siempre ──
    hoja('A','2026-11-15',diff='40');chk(J("window._extEx.tot")==0 and g('extDiff')=='40','Amovens: sin extras por día (los gestiona la plataforma)',J("window._extEx"))
    J("_confirmExtend()");W(300);a=J("__AMP('A')");chk(a and 'Extras' not in a[0]['notes'] and a[0]['amount']==40,'Amovens: nota de siempre',a)
    hoja('N','2026-11-19',pd='30');chk(g('extDiff')=='60,00' and 'Incluye' not in hoja('N','2026-11-19',pd='30'),'Sin extras: diferencia 60 como siempre',g('extDiff'))
    # ── 6. fix2b: editar después de ampliar ──
    PER=r"""(id=>{const b=__B(id),q={};(b.extras||[]).forEach(e=>{q[e.label.replace(/\s*×[\d.,]+d$/,'')]=e.amount;});(b.finance||[]).filter(f=>String(f.concept||'').startsWith('Ampliaci')).forEach(f=>_ampEx(f).items.forEach(i=>{q[i.label]=Math.round(((q[i.label]||0)+i.amt)*100)/100;}));
      const d=_rentDaysU(_rentDays(b.startDate,b.startTime,b.endDate,b.endTime)),f={};['exProteccionDeiros','exPackOcio','exConductorAdicional'].forEach(x=>{const e=b.extras.find(y=>y.id===x);if(e)f[e.label.replace(/\s*×[\d.,]+d$/,'')]=_exDiaAmt(x,d,false);});
      return {q:Object.fromEntries(Object.keys(f).map(k=>[k,q[k]])),full:f,silla:(b.extras.find(e=>e.id==='exSillaBebe')||{}).amount,ext:b.extras.map(e=>[e.id,e.amount])};})"""
    def editar(bid,**k):
      J("b=>{openV('v1');editBooking(b);}",bid);W(400)
      J("o=>{const g=id=>document.getElementById(id);for(const k in o){g(k).value=o[k];}if(Object.keys(o).length)_recalcRentalExtras();}",k);W(200)
      J("window.__AL=[]");J("b=>submitEditBooking(b)",bid);W(400);return J("window.__AL||[]")
    J("(()=>{const v=V.find(v=>v.id==='v1');v.bookings=v.bookings.filter(b=>b.id!=='S');v.finances=v.finances.filter(f=>(f.bookingId||f._bookingId)!=='S');_invalidateRsCache();})()") # S (del 05/11) ya no hace falta: así T se puede editar sin choque
    x0=J("(%s)('T')"%PER)
    editar('T')
    chk(sorted(J("(%s)('T')"%PER)['ext'])==sorted(x0['ext']),'Abrir y guardar sin tocar las fechas: los extras no cambian (_exKeep, #199)',[x0['ext'],J("(%s)('T')"%PER)['ext']])
    editar('T',rST='09:00')
    x=J("(%s)('T')"%PER)
    chk(x['q']==x['full'] and x['silla']==39,'Editar la hora de inicio (09:00): alta + ampliación = extras de todo el período (5 d 1 h), sin cobrar dos veces los días ampliados; la silla (fija) igual',x)
    chk([e for e in x['ext'] if e[0]=='exProteccionDeiros']==[['exProteccionDeiros',31.64]],'Protección del alta = 51,62 (5 d 1 h) − 19,98 ya en la ampliación = 31,64 (antes de fix2b: 51,62)',x['ext'])
    al=editar('T',rED='2026-11-05')
    chk(len(al)==1 and 'ampliación hasta el 06/11/2026' in al[0] and J("__B('T').endDate")=='2026-11-06','Acortar por debajo del fin de la ampliación: aviso y no cambia nada',al)
    # borrar la ampliación, acortar y volver a ampliar
    J("(()=>{openV('v1');const f=__B('T').finance.find(f=>String(f.concept).startsWith('Ampliaci'));delBookingFinance('T',f.id);})()");W(300)
    editar('T',rED='2026-11-05');x=J("(%s)('T')"%PER)
    chk(J("__B('T').endDate")=='2026-11-05' and x['q']==x['full'],'Sin la ampliación se puede acortar (al 05/11): los extras del alta son los de todo el período',x)
    hoja('T','2026-11-07',pd='30');J("_confirmExtend()");W(400);x=J("(%s)('T')"%PER)
    chk(x['q']==x['full'] and len(J("__AMP('T')"))==1,'Volver a ampliar (al 07/11): alta + ampliación = extras de todo el período',x)
    editar('T',rED='2026-11-08');x=J("(%s)('T')"%PER)
    chk(x['q']==x['full'],'Alargar editando (al 08/11, más allá de la ampliación): alta + ampliación = todo el período',x)
    J("closeSheet()")
    br.close()
run();H.fin()
