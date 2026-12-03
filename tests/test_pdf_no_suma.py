# F4: «(no suma)» no se corta en los PDF aunque la descripción sea larga.
# Uso: python3 tests/test_pdf_no_suma.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
M=H.MES
LONG='Pago de fianza retenida del alquiler de prueba con una descripción muy larga que antes empujaba la marca fuera de las dos líneas del PDF y la hacía desaparecer por completo'
with H.playwright() as p:
    br=H.launch(p)
    data=H.datos()
    # Ingreso Depósito de prueba en el coche gestionado (v2, propietaria o1), mes actual
    for v in data['vehicles']:
        if v['id']=='v2':
            v['finances']=list(v.get('finances') or [])+[{
                'id':'T_dep_nosuma','type':'income','amount':200,'date':M+'-12',
                'category':'Depósito','description':LONG}]
    ctx,pg=H.open_app(br,data=data)
    J=lambda js,a=None:pg.evaluate(js,a)
    J(H.PDFTEXT)
    # La construcción de la línea pone la marca justo después de la categoría
    built=J("""()=>{const e={category:'Depósito',description:%s,type:'income'};
      const desc=(e.category+_depNoSuma(e)+(e.description?' · '+e.description:''));
      return desc;}"""%repr(LONG))
    chk(isinstance(built,str) and built.startswith('Depósito (no suma)'),
        'La línea del concepto empieza por «Depósito (no suma)»',built[:80] if isinstance(built,str) else built)
    L=J("""async()=>{const L=await __pdfText(()=>dlOwnerReport('o1','%s'),true);
      return L.map(t=>String(t).replace(/[\u00a0\u202f]/g,' '));}"""%M)
    joined=' '.join(L)
    chk(not any(str(t).startswith('ERROR') for t in L),'La liquidación se genera sin error',[t for t in L if str(t).startswith('ERROR')])
    chk('(no suma)' in joined,'«(no suma)» aparece en el PDF de liquidación aunque la descripción sea larga')
    # También en el informe del coche (misma _pdfTableRows)
    L2=J("""async()=>{const L=await __pdfText(()=>dlReport('v2','%s'),true);
      return L.map(t=>String(t).replace(/[\u00a0\u202f]/g,' '));}"""%M)
    joined2=' '.join(L2)
    chk(not any(str(t).startswith('ERROR') for t in L2),'El informe del coche se genera sin error',[t for t in L2 if str(t).startswith('ERROR')])
    chk('(no suma)' in joined2,'«(no suma)» aparece en el informe del coche')
    ctx.close()
H.fin()
