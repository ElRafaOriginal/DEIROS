# B1: zoom permitido y letra mínima de 12 px.
# Uso: python3 tests/test_zoom_letra.py
import re,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk

html=open(H.INDEX,encoding='utf-8').read()
_css=os.path.join(os.path.dirname(H.INDEX),'css','estilos.css')  # PR 2: los estilos están en css/estilos.css
if os.path.isfile(_css): html+=open(_css,encoding='utf-8').read()
meta=re.search(r'<meta name="viewport" content="([^"]+)"',html)
chk(meta and 'user-scalable=no' not in meta.group(1) and 'maximum-scale' not in meta.group(1),
    'El viewport ya no bloquea el zoom',meta.group(1) if meta else 'sin meta')
chk(re.search(r'--fs-min:\s*12px',html) and not re.search(r'--fs-min:\s*11px',html),
    'La escala tipográfica mínima es 12 px')
chk('[style*="font-size:11px"]' in html and '[style*="font-size:11.5px"]' in html,
    'La regla :is cubre también 11 px y 11,5 px en línea')
chk('agenda-table *' not in html or ':not(.agenda-table *)' not in html,
    'La agenda ya no queda fuera del mínimo de 12 px')

# Recorre el DOM visible y devuelve textos propios por debajo de 12 px (no cuenta ejes SVG).
SCAN=r"""()=>{
  const bad=[];
  for(const el of document.querySelectorAll('body *')){
    if(!el||el.closest('svg,script,style,noscript'))continue;
    const st=getComputedStyle(el);
    if(st.display==='none'||st.visibility==='hidden'||parseFloat(st.opacity)===0)continue;
    const r=el.getBoundingClientRect();
    if(r.width<0.5||r.height<0.5)continue;
    let own='';
    for(const n of el.childNodes){if(n.nodeType===3)own+=n.textContent;}
    if(el.placeholder)own+=' '+el.placeholder;
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&el.value)own+=' '+el.value;
    if(!own.replace(/\s+/g,''))continue;
    const fs=parseFloat(st.fontSize);
    if(fs>0&&fs<11.5){
      const cls=(typeof el.className==='string'?el.className:'').trim().slice(0,48);
      bad.push({tag:el.tagName,id:el.id||'',cls,fs:Math.round(fs*10)/10,t:own.trim().slice(0,48)});
    }
  }
  return bad;
}"""

# Vistas donde aparece texto que antes se quedaba a 11 px (píldoras del calendario, comisión en tarjeta extendida)
# más las pantallas habituales, para no limitarnos a una lista de selectores del Resumen.
VIEWS=[
    ('Resumen','typeof nav==="function"&&nav("dashboard")'),
    ('Flota extendida','_vListMode="extended";nav("vehicles")'),
    ('Calendario de la ficha','openV("v2")'),
    ('Alquileres','nav("rentals")'),
    ('Agenda','nav("agenda")'),
]

with H.playwright() as p:
    br=H.launch(p)
    for theme,w,h,tag in (('dark',390,844,'móvil oscuro'),('light',390,844,'móvil claro'),
                          ('dark',1280,800,'escritorio oscuro'),('light',1280,800,'escritorio claro')):
        ctx,pg=H.open_app(br,theme=theme,viewport={'width':w,'height':h})
        meta_c=pg.evaluate("()=>document.querySelector('meta[name=viewport]').content")
        chk('user-scalable=no' not in meta_c and 'maximum-scale' not in meta_c,
            f'{tag}: el meta viewport permite zoom',meta_c)
        minfs=pg.evaluate("()=>getComputedStyle(document.documentElement).getPropertyValue('--fs-min').trim()")
        chk(minfs=='12px',f'{tag}: --fs-min computado es 12px',minfs)
        for name,js in VIEWS:
            pg.evaluate(js);pg.wait_for_timeout(400)
            if name=='Flota extendida':
                fs=pg.evaluate("()=>{const e=document.querySelector('.vk-ln .q');return e?parseFloat(getComputedStyle(e).fontSize):null}")
                chk(fs is not None and fs>=11.5,f'{tag}: «Comisión Deiros» (.vk-ln .q) mide al menos 12 px',fs)
            if name=='Calendario de la ficha':
                fs=pg.evaluate("()=>{const e=document.querySelector('.manpill');return e?parseFloat(getComputedStyle(e).fontSize):null}")
                chk(fs is not None and fs>=11.5,f'{tag}: «Mantenimiento»/«Bloqueado» (.manpill) mide al menos 12 px',fs)
            bad=pg.evaluate(SCAN)
            chk(not bad,f'{tag}: ningún texto visible por debajo de 12 px en {name}',bad[:8])
        ctx.close()
H.fin()
