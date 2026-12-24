# B6/F7: no quedan logos en base64 ni funciones muertas (prueba estática del index.html).
# Uso: python3 tests/test_codigo_muerto.py
import os,re,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
html=open(H.INDEX,encoding='utf-8').read()

_jsdir=os.path.join(os.path.dirname(H.INDEX),'js')  # PR 3: los PDF y el Excel están en js/pdf_excel.js
for _f in sorted(os.listdir(_jsdir)) if os.path.isdir(_jsdir) else []:
    if _f.endswith('.js'): html+='\n'+open(os.path.join(_jsdir,_f),encoding='utf-8').read()

def count(name):
    return len(re.findall(r'\b'+re.escape(name)+r'\b', html))

for name in ('LOGO_B64','PDF_LOGO_B64','PDF_LOGO_DEIROS','openOwnerProfileOLD_UNUSED','pickVPhoto'):
    n=count(name)
    chk(n==0,f'No queda ninguna mención a {name}',n)

chk(count('PDF_LOGO_GOLD')>=2,'Se conserva PDF_LOGO_GOLD (sí se usa en _pdfBrand)')
chk(count('openOwnerProfile')>=1 and 'function openOwnerProfile(' in html,
    'La ficha viva del propietario (openOwnerProfile) se conserva')
chk(count('_pickFile')>=1,'Se conserva _pickFile (lo usan otras fotos)')

defs=re.findall(r'function fmtDMY\s*\(', html)
chk(len(defs)==1,'fmtDMY está definida una sola vez',len(defs))
# Nos quedamos con la definición que normaliza a 10 caracteres y usa «—» si falta la fecha
chk("function fmtDMY(s){const t=String(s==null?'':s).slice(0,10);" in html,
    'La fmtDMY que queda es la que recorta a AAAA-MM-DD y pone «—» si falta')
H.fin()
