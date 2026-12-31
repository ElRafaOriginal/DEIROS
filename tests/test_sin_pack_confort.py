# PR 24 · Pack Confort retirado de la oferta (Rafael, 31/12/2026).
# No se ofrece en altas, ediciones, ampliaciones, contratos ni presupuestos, ni en el catálogo del PDF del presupuesto.
# Los alquileres y presupuestos antiguos que lo tienen guardado conservan su etiqueta, importe y totales, también al editarlos.
# Datos de PRUEBA, Firebase simulado. Uso: python3 tests/test_sin_pack_confort.py
import sys,os,json,base64,tempfile,copy,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
import pdfplumber
chk=H.chk;d=H.d
TMP=tempfile.mkdtemp(prefix='sin_confort_')
PACK='exPackConfort'
OLD=[{'id':PACK,'label':'Pack Confort','amount':174.99},{'id':'exPackMascota','label':'Pack Mascota','amount':19.99}]
CUSTOM=[{'id':PACK,'label':'Pack Confort','amount':160.50}]
PARES=lambda ex:[[e.get('id'),e.get('label'),e.get('amount')] for e in (ex or [])]

D=H.datos()
D['vehicles']=D['vehicles'][:2]
for v in D['vehicles']:
    v['name']='PRUEBA '+v['name'];v['bookings']=[];v['finances']=[]
v1,v2=D['vehicles']
D['clients']=[{'id':'c90','name':'Cliente PRUEBA Uno','dni':'00000022C','phone':'600 000 090','email':'','notes':'PRUEBA','rating':0,'birthdate':'1985-01-01','bookingIds':[]}]
D['owners']=[{'id':'o1','name':'Propietario PRUEBA','dni':'00000000T','phone':'600 000 002','email':'','iban':''}]
D['bizFinances']=[];D['recurring']=[];D['quotes']=[]
def booking(i,s,e,name,extras,**kw):
    return H._bk(i,s,e,'Cliente PRUEBA '+name,300,'sinapp',clientDni='00000022C' if i==91 else '',clientId='c90' if i==91 else '',notes='PRUEBA',fianza=200,extras=copy.deepcopy(extras),**kw)
v1['bookings']=[booking(91,-12,-6,'Antiguo',OLD),booking(92,2,7,'Sin pack',[{'id':'exPackMascota','label':'Pack Mascota','amount':19.99}])]
v2['bookings']=[booking(93,-10,-5,'Gestion',CUSTOM)]
v2['bookings'][0]['clientDni']='00000022C'
def quote(i,s,e,extras):
    t=round(sum(x['amount'] for x in extras),2)
    return {'id':i,'num':'PRE-2026-'+i.upper(),'vehicleId':'v1','clientName':'Cliente PRUEBA Uno','clientId':'c90','createdAt':d(-3)+'T10:00:00',
            'startDate':d(s),'startTime':'10:00','endDate':d(e),'endTime':'10:00','dur':e-s,'baseAmount':300,'customRate':None,
            'extras':copy.deepcopy(extras),'extrasAmount':t,'discount':0,'fianza':200,'status':'pendiente','totalAmount':round(300+t,2),'notes':'PRUEBA'}
D['quotes']=[quote('qold',20,25,OLD),quote('qno',30,35,[]),quote('qcustom',40,45,CUSTOM)]

def norm(t):
    return re.sub(r'\s+',' ',H.N(t or ''))
def tiene(t):
    return bool(re.search(r'pack\s*confort',t or '',re.I))

def pdf(pg,kind,arg1='',arg2=''):
    r=pg.evaluate("""async ([kind,a,b])=>{await ensureLib('jspdf');let out=null;const s=window._savePDF;window._savePDF=doc=>{out=doc.output('datauristring');};
      const f={quote:()=>generateQuotePDF(a),contract:()=>generateContractPDF(a,b),receipt:()=>generateReceiptPDF(a),ext:()=>generateExtensionPDF(a)};
      let err='';try{await f[kind]();}catch(e){err=String(e&&e.message||e);}finally{window._savePDF=s;}return {out,err};}""",[kind,arg1,arg2])
    if not r['out']:
        return None,'',r['err']
    f=os.path.join(TMP,'p%d.pdf'%len(os.listdir(TMP)))
    open(f,'wb').write(base64.b64decode(r['out'].split(',',1)[1]))
    with pdfplumber.open(f) as p:
        text='\n'.join((x.extract_text() or '') for x in p.pages)
    return f,norm(text),r['err']

def ofrecer(pg):
    return pg.evaluate("""()=>{const sh=document.getElementById('SC')||document.body;
      return {dom:!!document.querySelector('#ex_exPackConfort,#row_ex_exPackConfort,[data-exid="exPackConfort"],[data-qexid="exPackConfort"]'),
              txt:/pack\\s*confort/i.test(sh.textContent||'')};}""")

with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra="window.__AL=[];window.alert=m=>__AL.push(String(m));window.confirm=()=>true;window.uiAlert=m=>{__AL.push(String(m));return Promise.resolve();};",tag='confort')
    J=pg.evaluate;W=pg.wait_for_timeout
    J("""()=>{V.forEach(v=>v.bookings.forEach(b=>{_syncBookingToVFinances(v,b);
       (b.extras||[]).forEach((ex,i)=>{b.finance.push({id:'fx'+b.id+i,type:'income',concept:ex.label,amount:ex.amount,date:b.startDate,notes:'Extra contratado',_autoExtra:true});
        v.finances.push({id:'vx'+b.id+i,type:'income',date:b.startDate.slice(0,7)+'-01',category:ex.label,amount:ex.amount,description:ex.label+' · '+b.clientName+' · '+v.plate,_bookingId:b.id,_autoExtra:true});});}));
       _invalidateRsCache();save();}""")
    W(300)
    def close():
        J("closeSheet()");W(150)
    def screen(name,js,sel=None,go=None):
        close();J(js);W(400)
        if go:J(go);W(200)
        r=ofrecer(pg)
        rest=J("s=>s?!!document.querySelector(s):true",sel)
        chk(not r['dom'] and not r['txt'] and rest,name+': no se ofrece Pack Confort',[r,rest])
        return r

    B=lambda vid,bid:J("([v,b])=>JSON.parse(JSON.stringify(V.find(x=>x.id===v).bookings.find(x=>x.id===b)))",[vid,bid])
    Q=lambda qid:J("id=>JSON.parse(JSON.stringify(QT.find(x=>x.id===id)))",qid)

    def excel(vid):
        return J("""async vid=>{await ensureLib('xlsx');let out=null;const w=XLSX.writeFile;
          XLSX.writeFile=function(wb){out={};wb.SheetNames.forEach(n=>out[n]=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1}));};
          try{if(vid)await exportExcel(vid);else await exportGlobalExcel();}finally{XLSX.writeFile=w;}return out;}""",vid)

    def estado(fase):
        close()
        for vid,bid,ex in [('v1','b91',OLD),('v2','b93',CUSTOM)]:
            b=B(vid,bid)
            chk(sorted(PARES(b['extras']))==sorted(PARES(ex)),'%s: %s conserva los extras guardados'%(fase,vid),b['extras'])
            total=round(300+sum(e['amount'] for e in ex),2)
            got=J("([v,b])=>_bookingClientTotal(V.find(x=>x.id===v).bookings.find(x=>x.id===b))",[vid,bid])
            chk(abs(got-total)<0.005,'%s: %s total %.2f €'%(fase,vid,total),got)
            J("([v,b])=>{openV(v);showBookingById(b)}",[vid,bid]);W(350)
            t=norm(J("document.body.innerText"))+' '+norm(J("document.getElementById('PC').textContent"))
            amt=('%.2f'%ex[0]['amount']).replace('.',',')
            chk(tiene(t) and amt in t,'%s: ficha del alquiler %s muestra Pack Confort y %s €'%(fase,vid,amt),[x for x in re.findall(r'.{0,40}(?:Confort|%s).{0,40}'%re.escape(amt),t)][:8])
            close()
            J("([v,b])=>{openV(v);openContractForm(v,b)}",[vid,bid]);W(500)
            J("_ctGo(3)");W(250)
            c=J("(()=>{const r=document.getElementById('row_ex_exPackConfort');return {row:!!r,checked:!!document.getElementById('ex_exPackConfort')?.checked,total:_calcExtrasTotal(5,false).items.exPackConfort||null}})()")
            # El formulario del contrato puede recalcular según la duración; se comprueba su fila marcada.
            chk(c['row'] and c['checked'],'%s: contrato %s conserva marcado el Pack Confort antiguo'%(fase,vid),c)
            ct=J("document.getElementById('ctClNac')?1:0")
            if ct:J("document.getElementById('ctClNac').value='1985-02-03';_ctGo(4)");W(300)
            f,t,err=pdf(pg,'contract',vid,bid)
            chk(f and tiene(t) and amt in t,'%s: PDF del contrato %s con Pack Confort y %s €'%(fase,vid,amt),err or [x for x in re.findall(r'.{0,60}(?:Confort|%s).{0,60}'%re.escape(amt),t)][:8] or J('__AL'))
            close()
            J("openV('%s')"%vid);W(200)
            f,t,err=pdf(pg,'receipt',bid)
            chk(f and tiene(t) and amt in t,'%s: recibo %s con Pack Confort y %s €'%(fase,vid,amt),err or [x for x in re.findall(r'.{0,60}(?:Confort|%s).{0,60}'%re.escape(amt),t)][:8] or J('__AL'))
            close()
            x=excel(vid)
            rows=(x or {}).get('Alquileres',[])
            rr=[r for r in rows if len(r)>7 and r[7]==b['clientName']]
            chk(rr and abs(float(rr[0][6])-total)<0.005,'%s: Excel %s conserva el total %.2f €'%(fase,vid,total),rr)
            fin=(x or {}).get('Finanzas',[])
            pc=[r for r in fin if len(r)>3 and r[2]=='Pack Confort']
            chk(len(pc)==1 and abs(float(pc[0][3])-ex[0]['amount'])<0.005,'%s: Excel %s conserva la línea Pack Confort'%(fase,vid),pc)

        m=J(H.MONEY)
        inc=[m['tIncExp']['v1'][0],m['tIncExp']['v2'][0]]
        exp=[round(300+174.99+19.99+300+19.99,2),round(300+160.50,2)]
        chk(all(abs(a-b)<0.005 for a,b in zip(inc,exp)),fase+': ingresos de coche propio y en gestión incluyen el Pack Confort',[inc,exp])
        biz=J("_getBizEntriesWithMgmt().filter(e=>/Pack Confort/.test((e.category||'')+' '+(e.description||'')+' '+(e.concept||''))).map(e=>Number(e.amount))")
        chk(abs(sum(biz)-174.99)<0.005 and m['settle']['v2']['tI']==460.5,fase+': Negocio y liquidación del propietario incluyen el Pack Confort',[biz,m['settle']])
        J("nav('biz')");W(300)
        chk('Error' not in J("document.getElementById('PC').innerText"),fase+': Negocio se muestra')
        g=excel(None)
        chk(g is not None and 'Pack Confort' in json.dumps(g,ensure_ascii=False),fase+': Excel global conserva Pack Confort')

        for qid,ex in [('qold',OLD),('qcustom',CUSTOM)]:
            q=Q(qid);t_ex=round(sum(e['amount'] for e in ex),2);total=round(300+t_ex,2)
            chk(sorted(PARES(q['extras']))==sorted(PARES(ex)) and abs(q['totalAmount']-total)<0.005 and abs(q.get('extrasAmount',0)-t_ex)<0.005,
                '%s: presupuesto %s conserva extras y total %.2f €'%(fase,qid,total),[q['extras'],q.get('extrasAmount'),q.get('totalAmount')])
            close();J("id=>{nav('quotes');_quoteEditId=id;showQuoteDetail(document.getElementById('PC'))}",qid);W(300)
            t=norm(J("document.getElementById('PC').textContent+' '+document.body.innerText"))
            amt=('%.2f'%ex[0]['amount']).replace('.',',')
            chk(tiene(t) and amt in t,'%s: ficha del presupuesto %s muestra Pack Confort y %s €'%(fase,qid,amt))
            close()
            f,t,err=pdf(pg,'quote',qid)
            amt_total=('%.2f'%total).replace('.',',')
            chk(f and len(re.findall(r'Pack\s+Confort',t,re.I))==1 and amt in t and amt_total in t and 'PREMIUM' not in t,
                '%s: PDF del presupuesto %s muestra el Pack Confort contratado solo en el desglose, con su total'%(fase,qid),
                err or [x for x in re.findall(r'.{0,60}(?:Confort|PREMIUM).{0,60}',t)])
        return m

    # ── 1. No se ofrece en ninguna pantalla ──
    screen('Alta de alquiler',"openV('v1');openNewRental()",'#row_ex_exPackMascota',"_rwGo(2)")
    screen('Alta de alquiler de furgoneta',"openV('v2');openNewRental()",'#row_ex_exPackMascota',"_rwGo(2)")
    screen('Edición de alquiler sin Pack Confort',"openV('v1');editBooking('b92')",'#row_ex_exPackMascota')
    screen('Ampliación',"openV('v1');openExtendBooking('b92')",'#extNewEnd')
    screen('Ampliación de un alquiler con Pack Confort antiguo',"openV('v2');openExtendBooking('b93')",'#extNewEnd')
    screen('Contrato de alquiler sin Pack Confort',"openV('v1');openContractForm('v1','b92')",'#row_ex_exPackMascota',"_ctGo(3)")
    screen('Presupuesto nuevo',"nav('quotes');openNewQuote()",'._qex[data-qexid="exPackMascota"]',"_qwGo(2)")
    screen('Edición de presupuesto sin Pack Confort',"nav('quotes');openEditQuote('qno')",'._qex[data-qexid="exPackMascota"]',"_qwGo(2)")
    close()
    txt=J("""()=>JSON.stringify({cat:EXTRAS_CAT,ct:typeof EX_TXT_CT!=='undefined'?EX_TXT_CT:null,al:typeof EX_TXT_AL!=='undefined'?EX_TXT_AL:null})""")
    chk(not tiene(txt) and PACK not in txt,'Catálogo común de extras y textos EX_TXT_*: sin Pack Confort')
    J("nav('settings')");W(300)
    chk(not tiene(J("document.getElementById('PC').textContent")),'Ajustes: sin Pack Confort')

    # Presupuesto nuevo creado y guardado desde el formulario
    J("nav('quotes');openNewQuote()");W(400)
    J("""([s,e])=>{const set=(i,v)=>{const el=document.getElementById(i);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
      document.getElementById('qEnd').value=e;document.getElementById('qEndT').value='10:00';
      set('qVehicle','v1');set('qStart',s);set('qStartT','10:00');set('qEnd',e);set('qEndT','10:00');set('qBaseMan','300');
      document.getElementById('qClient').value='Cliente PRUEBA Nuevo';_calcQuoteTotal();}""",[d(50),d(55)])
    W(200)
    f=J("!!document.querySelector('._qex[data-qexid=\"exPackOcio\"]')")
    J("_toggleQExtra(document.querySelector('._qex[data-qexid=\"exPackOcio\"]'));_saveQuote()");W(500)
    nq=J("QT.filter(q=>q.clientName==='Cliente PRUEBA Nuevo').map(q=>({id:q.id,extras:q.extras,totalAmount:q.totalAmount}))")
    chk(len(nq)==1 and [e['id'] for e in nq[0]['extras']]==['exPackOcio'],'Presupuesto nuevo: se guarda con otro pack y sin Pack Confort',[nq,J('__AL')])
    close()
    if nq:
        f,t,err=pdf(pg,'quote',nq[0]['id'])
        chk(f and not tiene(t) and 'PREMIUM' not in t and '174,99' not in t,'PDF de presupuesto nuevo: sin Pack Confort',err)
        others=['Pack Bebe','Pack Verano','Pack Invierno','Pack Ocio','Pack Camping','Pack Mascota']
        chk(all(o.lower() in t.lower() for o in others),'PDF de presupuesto nuevo: siguen los otros seis packs')
        chk('Solicita cualquiera de estas opciones' in t,'PDF de presupuesto nuevo: sigue el texto final')
        if f:
            with pdfplumber.open(f) as pp:
                found=False
                for page in pp.pages:
                    words=page.extract_words()
                    a=[w for w in words if w['text']=='Mascota'];b=[w for w in words if w['text']=='Solicita']
                    if a and b:
                        found=True
                        gap=b[0]['top']-a[0]['bottom']
                        chk(20<gap<110,'PDF de presupuesto nuevo: el texto final queda justo debajo de los packs (sin hueco ni solape)',round(gap,1))
                chk(found,'PDF de presupuesto nuevo: packs y texto final en la misma página')

    # ── 2. Datos antiguos ──
    m0=estado('Antes de editar')

    # ── 3. Editar y guardar ──
    for vid,bid,ex in [('v1','b91',OLD),('v2','b93',CUSTOM)]:
        close();J("([v,b])=>{openV(v);editBooking(b)}",[vid,bid]);W(500)
        c=J("(()=>{const r=document.getElementById('row_ex_exPackConfort');return {row:!!r,checked:!!document.getElementById('ex_exPackConfort')?.checked,total:document.getElementById('exTotalAmt')?.textContent}})()")
        tex=round(sum(e['amount'] for e in ex),2)
        chk(c['row'] and c['checked'] and ('%.2f'%tex).replace('.',',') in norm(c['total']),'Edición del alquiler antiguo %s: mantiene el Pack Confort guardado y su total'%vid,c)
        J("([v,b])=>{document.getElementById('rNotes').value='PRUEBA editado';return submitEditBooking(b)}",[vid,bid]);W(700)
        b=B(vid,bid)
        chk(b.get('notes')=='PRUEBA editado','Edición del alquiler antiguo %s: guardada'%vid,[b.get('notes'),J('__AL')])

    for qid in ['qold','qcustom']:
        close();J("id=>{nav('quotes');openEditQuote(id)}",qid);W(500)
        c=J("(()=>{const r=document.querySelector('._qex[data-qexid=\"exPackConfort\"]');return !!r&&r.dataset.active==='1'})()")
        chk(c,'Edición del presupuesto antiguo %s: mantiene el Pack Confort guardado'%qid)
        J("document.getElementById('qNotes').value='PRUEBA editado';_saveQuote()");W(500)
        q=Q(qid)
        chk(q.get('notes')=='PRUEBA editado','Edición del presupuesto antiguo %s: guardada'%qid,[q.get('notes'),J('__AL')])
    close()
    m1=estado('Después de editar')
    chk(m0==m1,'Resumen, Negocio, ingresos y liquidación del propietario: mismas cifras antes y después de editar',[m0,m1])
    chk(J("_validateBackup(_backupObject())")=='','La copia de seguridad v4 con datos antiguos sigue siendo válida')

    # ── 4. Convertir presupuesto antiguo ──
    close();J("nav('quotes');_quoteEditId='qold';showQuoteDetail(document.getElementById('PC'))");W(300)
    J("convertQuoteToBooking('qold')");W(1000)
    J("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/convertir|aceptar|continuar/i.test(b.textContent)&&b.getClientRects().length&&b.closest('.ui-dlg,#uiDlg,.dlg'));if(b)b.click();})()");W(800)
    conv=J("""(()=>{const q=QT.find(q=>q.id==='qold');let b=null;V.forEach(v=>(v.bookings||[]).forEach(x=>{if(x.id===q.bookingId||/PRE-2026-QOLD/.test(x.notes||''))b=x;}));return b?{id:b.id,extras:b.extras,total:_bookingClientTotal(b)}:null})()""")
    chk(conv and sorted(PARES(conv['extras']))==sorted(PARES(OLD)) and abs(conv['total']-round(300+174.99+19.99,2))<0.005,
        'Conversión del presupuesto antiguo: conserva Pack Confort y total',[conv,J('__AL'),J("document.getElementById('SC')?.innerText.slice(0,600)")])

    # ── 5. Solo si se quita expresamente desaparece, y no vuelve a ofrecerse ──
    close();J("openV('v2');editBooking('b93');document.getElementById('row_ex_exPackConfort').click()");W(300)
    J("submitEditBooking('b93')");W(600)
    b=B('v2','b93')
    chk(not any(e.get('id')==PACK for e in b.get('extras',[])),'Quitar expresamente el Pack Confort antiguo funciona',b.get('extras'))
    screen('Reabrir alquiler al que se le quitó',"openV('v2');editBooking('b93')",'#row_ex_exPackMascota')

    close();br.close()
    H.fin()
