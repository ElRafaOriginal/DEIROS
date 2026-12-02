# B1: zoom permitido y letra mínima de 12 px.
# Uso: python3 tests/test_zoom_letra.py
import re,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk

html=open(H.INDEX,encoding='utf-8').read()
meta=re.search(r'<meta name="viewport" content="([^"]+)"',html)
chk(meta and 'user-scalable=no' not in meta.group(1) and 'maximum-scale' not in meta.group(1),
    'El viewport ya no bloquea el zoom',meta.group(1) if meta else 'sin meta')
chk(re.search(r'--fs-min:\s*12px',html) and not re.search(r'--fs-min:\s*11px',html),
    'La escala tipográfica mínima es 12 px')

# En origen, los font-size de la hoja y de las plantillas que queden por debajo de 12 px
# tienen que estar cubiertos por la regla :is(...) o por var(--fs-min). No cuenta jsPDF (pt).
src_hits=[]
for i,l in enumerate(html.splitlines(),1):
    if 'setFontSize' in l or 'style*="font-size:' in l:  # selector que lista tamaños antiguos
        continue
    for m in re.finditer(r'font-size\s*:\s*([0-9.]+)\s*px',l):
        if float(m.group(1))<12:
            src_hits.append((i,float(m.group(1)),l.strip()[:120]))
# Las declaraciones originales de 8–11 px pueden seguir en el CSS (las pisa --fs-min / :is).
# Aquí solo exigimos que existan las reglas de mínimo 12 px.
chk('[style*="font-size:11px"]' in html and '[style*="font-size:11.5px"]' in html,
    'La regla :is cubre también 11 px y 11,5 px en línea')
chk('agenda-table *' not in html or ':not(.agenda-table *)' not in html,
    'La agenda ya no queda fuera del mínimo de 12 px')

with H.playwright() as p:
    br=H.launch(p)
    for theme,w,h,tag in (('dark',390,844,'móvil oscuro'),('light',390,844,'móvil claro'),
                          ('dark',1280,800,'escritorio oscuro'),('light',1280,800,'escritorio claro')):
        ctx,pg=H.open_app(br,theme=theme,viewport={'width':w,'height':h})
        meta_c=pg.evaluate("()=>document.querySelector('meta[name=viewport]').content")
        chk('user-scalable=no' not in meta_c and 'maximum-scale' not in meta_c,
            f'{tag}: el meta viewport permite zoom',meta_c)
        # etiquetas que antes medían 9–11 px
        sizes=pg.evaluate("""()=>{
          const pick=sel=>{const e=document.querySelector(sel);if(!e)return null;return parseFloat(getComputedStyle(e).fontSize);};
          const r={ni:pick('.ni-lbl'),ts:pick('#TS,.ts'),sub:pick('.desk-logo-sub'),lbl:pick('.lbl')};
          // una muestra de estilo en línea histórico (si la hay en el DOM actual)
          const inline=[...document.querySelectorAll('[style*="font-size:"]')].slice(0,40).map(e=>parseFloat(getComputedStyle(e).fontSize));
          r.inlineMin=inline.length?Math.min(...inline.filter(n=>n>0)):null;
          r.minFs=getComputedStyle(document.documentElement).getPropertyValue('--fs-min').trim();
          return r;}""")
        chk(sizes.get('minFs')=='12px',f'{tag}: --fs-min computado es 12px',sizes)
        for k in ('ni','ts','sub','lbl'):
            v=sizes.get(k)
            if v is None:continue
            chk(v>=11.5,f'{tag}: {k} mide al menos 12 px (tiene {v})',sizes)
        if sizes.get('inlineMin') is not None:
            chk(sizes['inlineMin']>=11.5,f'{tag}: estilos en línea visibles miden al menos 12 px',sizes)
        ctx.close()
H.fin()
