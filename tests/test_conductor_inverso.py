# PR 24 · Conductor adicional: escala inversa (29,98 €/día → 14,99 €/día desde 15 días).
# Alquileres y presupuestos nuevos: adV:2. Los antiguos, sin ese campo, conservan la escala y los importes guardados.
# Datos de PRUEBA, Firebase simulado. Uso: python3 tests/test_conductor_inverso.py
import sys,os,json,base64,tempfile,copy,math
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
import pdfplumber
chk=H.chk;d=H.d
TMP=tempfile.mkdtemp(prefix='conductor_')
# Precio por día redondeado a céntimos × días, igual que antes.
REF={1:29.98,5:128.50,7:164.92,10:203.40,14:224.84,15:224.85,20:299.80}
APROX={1:29.98,5:128.48,7:164.88,10:203.48,20:299.80}
OLD5=96.35;OLD10=246.30
def dr(a):return {'id':'exConductorAdicional','label':'Conductor adicional','amount':a}

D=H.datos()
D['vehicles']=D['vehicles'][:1]
v=D['vehicles'][0];v['name']='PRUEBA Ford';v['bookings']=[];v['finances']=[]
D['clients']=[{'id':'c90','name':'Cliente PRUEBA Conductor','dni':'00000022C','phone':'600 000 090','email':'','notes':'PRUEBA','rating':0,'birthdate':'1985-01-01','bookingIds':[]}]
D['owners']=[];D['bizFinances']=[];D['recurring']=[];D['quotes']=[]
def bk(i,s,n,amount,**kw):
 return H._bk(i,s,s+n,'Cliente PRUEBA Conductor',300,'sinapp',clientId='c90',clientDni='00000022C',notes='PRUEBA',fianza=200,extras=[dr(amount)],**kw)
v['bookings']=[bk(101,2,5,OLD5,abonoReserva=300+OLD5),bk(102,20,5,90.12),bk(103,40,5,OLD5)]
def qt(i,s,**kw):
 q={'id':i,'num':'PRE-2026-'+i.upper(),'vehicleId':'v1','clientName':'Cliente PRUEBA Conductor','clientId':'c90','createdAt':d(-3)+'T10:00:00',
    'startDate':d(s),'startTime':'10:00','endDate':d(s+5),'endTime':'10:00','dur':5,'baseAmount':300,'basePriceBreakdown':'','customRate':None,
    'extras':[dr(OLD5)],'extrasAmount':OLD5,'discount':0,'fianza':200,'status':'pendiente','totalAmount':round(300+OLD5,2),'notes':'PRUEBA'}
 q.update(kw);return q
D['quotes']=[qt('qold',60),qt('qconv',80)]

def pdf(pg,kind,a,b=''):
 r=pg.evaluate("""async ([k,a,b])=>{await ensureLib('jspdf');let out=null;const s=window._savePDF;window._savePDF=doc=>{out=doc.output('datauristring');};
   try{if(k==='q')await generateQuotePDF(a);else await generateContractPDF(a,b);}finally{window._savePDF=s;}return out;}""",[kind,a,b])
 if not r:return ''
 p=os.path.join(TMP,'p%d.pdf'%len(os.listdir(TMP)));open(p,'wb').write(base64.b64decode(r.split(',',1)[1]))
 with pdfplumber.open(p) as f:return H.N(' '.join((x.extract_text() or '') for x in f.pages))

with H.playwright() as p:
 br=H.launch(p)
 ctx,pg=H.open_app(br,data=D,extra="window.__AL=[];window.alert=m=>__AL.push(String(m));window.confirm=()=>true;window.uiAlert=m=>{__AL.push(String(m));return Promise.resolve();};",tag='conductor')
 J=pg.evaluate;W=pg.wait_for_timeout
 close=lambda:(J("closeSheet()"),W(150))
 B=lambda i:J("id=>JSON.parse(JSON.stringify(V[0].bookings.find(b=>b.id===id)||null))",i)
 Q=lambda i:J("id=>JSON.parse(JSON.stringify(QT.find(q=>q.id===id)||null))",i)
 amt=lambda o:next((e['amount'] for e in (o or {}).get('extras',[]) if e.get('id')=='exConductorAdicional'),None)
 amps=lambda o:[f for f in (o or {}).get('finance',[]) if str(f.get('concept','')).startswith('Ampliaci')]
 J("""()=>{V.forEach(v=>v.bookings.forEach(b=>{_syncBookingToVFinances(v,b);b.extras.forEach((e,i)=>{
   b.finance.push({id:'f'+b.id,type:'income',concept:e.label,amount:e.amount,date:b.startDate,notes:'Extra contratado',_autoExtra:true});
   v.finances.push({id:'v'+b.id,type:'income',date:b.startDate.slice(0,7)+'-01',category:e.label,amount:e.amount,description:e.label,_bookingId:b.id,_autoExtra:true});});}));_invalidateRsCache();save();}""")

 def new_rental(s,n):
   close()
   J("""([s,e])=>{openV('v1');openNewRental();selPlat('sinapp');const g=id=>document.getElementById(id);
     g('rSD').value=s;g('rST').value='10:00';g('rED').value=e;g('rET').value='10:00';
     _clPickerSelect('rClientPicker','c90');_recalcRentalExtras();
     if(!g('ex_exConductorAdicional').checked)_toggleExtra('exConductorAdicional',_rentDaysU(_rentDays(s,'10:00',e,'10:00')),false);
     g('rAmt').value='300';g('rNotes').value='PRUEBA nuevo';}""",[d(s),d(s+n)])
   W(300)

 # 1. Alquiler nuevo y totales
 new_rental(100,5)
 label=J("document.getElementById('row_ex_exConductorAdicional').textContent")
 chk('29,98€/día' in label and '14,99€/día desde 15 días' in label and 'escala ×2' not in label,'Alta: etiqueta nueva del conductor adicional',label)
 vals=J("""()=>Array.from({length:60},(_,i)=>{const n=i+1;return [_calcExtrasTotal(n,false).items.exConductorAdicional.amt,_exDiaAmt('exConductorAdicional',n,false,2)]})""")
 for n,e in REF.items():
   chk(vals[n-1]==[e,e],'Nuevo: %d días = %.2f €'%(n,e),vals[n-1])
 chk(all(abs(vals[n-1][0]-e)<=0.10 for n,e in APROX.items()),'Los totales coinciden con las referencias aproximadas (diferencia de céntimos por el redondeo)',{n:vals[n-1][0] for n in APROX})
 chk(all(vals[i][0]>=vals[i-1][0] and vals[i][0]==vals[i][1] for i in range(1,60)),'Nuevo: el total nunca baja de 1 a 60 días',[x[0] for x in vals])
 fr=J("""()=>Array.from({length:60*12+1},(_,i)=>i/12).slice(1).map(n=>_exDiaAmt('exConductorAdicional',n,false,2))""")
 chk(all(fr[i]>=fr[i-1] for i in range(1,len(fr))),'Nuevo: el total tampoco baja con horas sueltas',[(i+1,fr[i-1],fr[i]) for i in range(1,len(fr)) if fr[i]<fr[i-1]])

 J("submitRental()");W(700)
 nb=J("V[0].bookings.filter(b=>b.notes==='PRUEBA nuevo').map(b=>JSON.parse(JSON.stringify(b)))")
 chk(len(nb)==1 and nb[0].get('adV')==2 and amt(nb[0])==128.50,'Alquiler nuevo guardado con adV 2 y conductor adicional 128,50 €',[nb,J('__AL')])
 nid=nb[0]['id'] if nb else 'none'

 def extend(bid,end):
   close()
   J("""([id,e])=>{openV('v1');openExtendBooking(id);const g=i=>document.getElementById(i);g('extNewEnd').value=e;g('extNewTime').value='10:00';
      g('extPd').value='30';window._extLast='pd';_extUpdateCalc();}""",[bid,end]);W(250)
   x=J("window._extEx")
   J("_confirmExtend()");W(500)
   return x,B(bid)

 # 2. Ampliación nueva 5 -> 10
 x,b=extend(nid,d(110))
 diff=round(REF[10]-REF[5],2)
 chk(x and x['items'] and x['items'][0]['amt']==diff,'Nuevo ampliado de 5 a 10 días: conductor adicional +%.2f € (%.2f − %.2f)'%(diff,REF[10],REF[5]),x)
 chk(amt(b)==128.50 and b.get('adV')==2 and len(amps(b))==1 and abs(amps(b)[0]['amount']-(150+diff))<.005,'…y se guarda sin cambiar el importe inicial',b)

 # 3. Antiguo
 close();J("openV('v1');editBooking('b102')");W(400)
 t=J("_calcExtrasTotal(5,false).items.exConductorAdicional.amt")
 chk(t==90.12,'Antiguo: editar sin cambiar fechas mantiene el importe guardado (90,12 €)',t)
 J("submitEditBooking('b102')");W(600)
 b=B('b102');chk(amt(b)==90.12 and 'adV' not in b,'Antiguo: guardar mantiene importe y no añade adV',b)

 before=B('b101');before_f=J("JSON.parse(JSON.stringify(V[0].finances.filter(f=>f._bookingId==='b101'&&f._autoExtra)))")
 x,b=extend('b101',d(12))
 chk(x and all(i['amt']>=0 for i in x['items']) and x['tot']==round(OLD10-OLD5,2),'Antiguo ampliado de 5 a 10 días: usa la escala antigua y cobra 149,95 € más',x)
 chk(amt(b)==OLD5 and 'adV' not in b and b.get('abonoReserva')==before.get('abonoReserva') and b['finance'][0]==before['finance'][0],
     'Antiguo: conserva el importe guardado, el cobro y no añade adV',b)
 after_f=J("JSON.parse(JSON.stringify(V[0].finances.filter(f=>f._bookingId==='b101'&&f._autoExtra)))")
 chk(before_f==after_f,'Antiguo: no cambia el movimiento financiero del extra',[before_f,after_f])
 chk(len(amps(b))==1 and amps(b)[0]['amount']>=0 and J("id=>_bookingClientTotal(V[0].bookings.find(b=>b.id===id))",'b101')>=300+OLD5,'Antiguo: la ampliación guardada no es negativa',amps(b))

 # 4. Recalcular al cambiar fechas
 def edit_end(bid,end):
   close();J("id=>{openV('v1');editBooking(id)}",bid);W(350)
   J("e=>{document.getElementById('rED').value=e;_recalcRentalExtras()}",end);W(150)
   live=J("_calcExtrasTotal(_rentDaysU(_rentDays(document.getElementById('rSD').value,'10:00',document.getElementById('rED').value,'10:00')),false).items.exConductorAdicional.amt")
   J("id=>submitEditBooking(id)",bid);W(600)
   return live,B(bid)
 live,b=edit_end('b103',d(50))
 chk(live==OLD10 and amt(b)==OLD10 and 'adV' not in b,'Antiguo: al cambiar fechas recalcula con la escala antigua',[live,amt(b),b.get('adV')])

 # 5. Contrato
 for bid,expected,new in [('b103',OLD10,False),(nid,128.50,True)]:
   close();J("id=>{openV('v1');openContractForm('v1',id)}",bid);W(450)
   c=J("(()=>{const cb=document.getElementById('ex_exConductorAdicional');return {checked:cb&&cb.checked,label:document.getElementById('row_ex_exConductorAdicional')?.textContent,a7:((()=>{const k=window._exKeep;window._exKeep=null;try{return (_calcExtrasTotal(7,false).items.exConductorAdicional||{}).amt;}finally{window._exKeep=k;_calcExtrasTotal(5,false);}})())}})()")
   want=164.92 if new else 149.87
   chk(c['checked'] and c['a7']==want and (('29,98€/día' in (c['label'] or ''))==new),'Contrato %s: escala y etiqueta de su versión'%('nuevo' if new else 'antiguo'),c)
   J("document.getElementById('ctClNac').value='1985-02-03';_ctGo(4)");W(300)
   t=pdf(pg,'c','v1',bid)
   chk('Conductor adicional' in t and ('%.2f'%expected).replace('.',',') in t,'PDF del contrato %s: conserva %.2f €'%('nuevo' if new else 'antiguo',expected),[e for e in [t[:0],J('__AL')]])

 # 6. Otros extras mantienen su escala
 close();new_rental(130,5)
 others=J("""()=>{['exFueraComunidad','exFueraNacional'].forEach(id=>{if(!document.getElementById('ex_'+id))document.body.insertAdjacentHTML('beforeend','<input type="checkbox" id="ex_'+id+'">');document.getElementById('ex_'+id).checked=true;});
   const e=_calcExtrasTotal(15,false).items;return [e.exFueraComunidad.amt,e.exFueraNacional.amt];}""")
 chk(others==[19.98,138.0],'Los demás extras conservan su escala anterior',[others])
 J("['exFueraComunidad','exFueraNacional'].forEach(id=>document.getElementById('ex_'+id).remove())")

 # 7. Presupuesto nuevo
 close()
 J("""([s,e])=>{nav('quotes');openNewQuote();const g=id=>document.getElementById(id);g('qVehicle').value='v1';g('qStart').value=s;g('qStartT').value='10:00';g('qEnd').value=e;g('qEndT').value='10:00';
   g('qBaseMan').value='300';_clPickerSelect('qClient','c90');_toggleQExtra(document.querySelector('._qex[data-qexid="exConductorAdicional"]'));_calcQuoteTotal();}""",[d(150),d(155)]);W(300)
 label=J("document.querySelector('._qex[data-qexid=\"exConductorAdicional\"]').textContent")
 chk('29,98€/día' in label and '14,99€/día desde 15 días' in label,'Presupuesto nuevo: etiqueta nueva',label)
 qv=J("""([s])=>{const out={};for(const n of [1,5,7,10,14,15,20]){const t=new Date(s+'T12:00:00');t.setDate(t.getDate()+n);document.getElementById('qEnd').value=t.toISOString().slice(0,10);_calcQuoteTotal();
   out[n]=window._qCalc.extrasSelected.find(e=>e.id==='exConductorAdicional').amount;}return out;}""",[d(150)])
 chk(all(qv[str(n)]==e for n,e in REF.items()),'Presupuesto nuevo: mismos totales de referencia',qv)
 J("e=>{document.getElementById('qEnd').value=e;_calcQuoteTotal();_saveQuote()}",d(155));W(500)
 nqs=J("QT.filter(q=>q.startDate==='%s').map(q=>JSON.parse(JSON.stringify(q)))"%d(150))
 nq=nqs[0] if nqs else {}
 chk(nq.get('adV')==2 and amt(nq)==128.50,'Presupuesto nuevo guardado con adV 2 y 128,50 €',[nq,J('__AL')])
 close()
 t=pdf(pg,'q',nq.get('id',''))
 chk('Conductor adicional' in t and '128,50' in t,'PDF del presupuesto nuevo: conductor adicional 128,50 €')

 # 8. Presupuesto antiguo
 close();J("nav('quotes');openEditQuote('qold')");W(400)
 J("_saveQuote()");W(400)
 q=Q('qold');chk(amt(q)==OLD5 and 'adV' not in q,'Presupuesto antiguo: guardar sin cambiar fechas mantiene el importe',[q and q.get('extras'),q and q.get('adV')])
 close();J("nav('quotes');openEditQuote('qold')");W(400)
 J("e=>{document.getElementById('qEnd').value=e;_calcQuoteTotal();_saveQuote()}",d(70));W(400)
 q=Q('qold');chk(amt(q)==OLD10 and 'adV' not in q,'Presupuesto antiguo: cambiar fechas recalcula con la escala antigua',[q and q.get('extras'),q and q.get('adV')])
 close();t=pdf(pg,'q','qold')
 chk('Conductor adicional' in t and '246,30' in t,'PDF del presupuesto antiguo: conserva 246,30 €')

 # 9. Conversión
 for qid,ver,expected in [('qconv',None,OLD5),(nq.get('id'),2,128.50)]:
   close();J("id=>convertQuoteToBooking(id)",qid);W(900)
   J("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/convertir|aceptar|continuar/i.test(b.textContent)&&b.getClientRects().length&&b.closest('.ui-dlg,#uiDlg,.dlg'));if(b)b.click();})()");W(700)
   cb=J("id=>{const q=QT.find(q=>q.id===id);const b=V[0].bookings.find(b=>b.id===q.bookingId||String(b.notes||'').includes(q.num));return b||null}",qid)
   chk(cb and cb.get('adV')==ver and (('adV' in cb)==(ver==2)) and amt(cb)==expected,'Convertir presupuesto %s conserva la versión y el importe'%('nuevo' if ver else 'antiguo'),[cb,J('__AL')])

 # 10. Copias v4
 close()
 res=J("""()=>{const o=_backupObject();const bad=m=>{const c=JSON.parse(JSON.stringify(o));m(c);return _validateBackup(c);};
   const vs=o.vehicles||o.data?.vehicles;return {valid:_validateBackup(o),keys:Object.keys(o),
    bads:[bad(c=>{(c.vehicles||c.data.vehicles)[0].bookings[0].adV=3;}),bad(c=>{(c.vehicles||c.data.vehicles)[0].bookings[0].adV='2';}),bad(c=>{(c.quotes||c.data.quotes)[0].adV=0;})]};}""")
 chk(res['valid']=='','Copia v4 con alquileres y presupuestos antiguos y nuevos: válida',res)
 chk(all(res['bads']) and 'adV' not in res['keys'],'Copia v4: rechaza valores adV no válidos y no añade claves de nivel superior',res)
 br.close()
 H.fin()
