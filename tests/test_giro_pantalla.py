# B3: al cruzar 768 px (girar o cambiar el tamaño) se remonta el diseño escritorio/móvil.
# Uso: python3 tests/test_giro_pantalla.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk

def layout(pg):
    return pg.evaluate("""()=>{
      const p=document.getElementById('mainPage'),d=document.getElementById('deskMain'),a=document.getElementById('app');
      const side=document.getElementById('deskSidebar');
      const bn=document.getElementById('BN');
      const cs=el=>el?getComputedStyle(el):null;
      return {
        parent:p&&p.parentElement&&p.parentElement.id,
        beforeBN:!!(bn&&p&&p.nextElementSibling===bn),
        isDesk:_isDesk(),
        deskMainDisplay:cs(d)&&cs(d).display,
        sidebarDisplay:cs(side)&&cs(side).display,
        bnavDisplay:cs(bn)&&cs(bn).display,
        w:innerWidth,view:typeof CV==='string'?CV:null,
        pc:!!document.getElementById('PC') && document.getElementById('PC').innerHTML.length>20
      };}""")

with H.playwright() as p:
    br=H.launch(p)
    for theme in ('dark','light'):
        # Arranque en móvil
        ctx,pg=H.open_app(br,theme=theme,viewport={'width':390,'height':844})
        L=layout(pg)
        chk(L['isDesk'] is False and L['parent']!='deskMain' and L['pc'],
            f'{theme}: en 390 px el contenido no está dentro de #deskMain',L)
        # Pasar a escritorio (como girar una tablet o ensanchar la ventana)
        pg.set_viewport_size({'width':1280,'height':800});pg.wait_for_timeout(500)
        L2=layout(pg)
        chk(L2['isDesk'] is True and L2['parent']=='deskMain' and L2['pc'],
            f'{theme}: al pasar a 1280 px #mainPage entra en #deskMain y se redibuja',L2)
        chk(L2['sidebarDisplay'] not in ('none','') and L2['deskMainDisplay'] not in ('none',''),
            f'{theme}: en escritorio se ven la barra lateral y #deskMain',L2)
        # Volver a móvil (girar a vertical)
        pg.set_viewport_size({'width':390,'height':844});pg.wait_for_timeout(500)
        L3=layout(pg)
        chk(L3['isDesk'] is False and L3['parent']!='deskMain' and L3['beforeBN'] and L3['pc'],
            f'{theme}: al volver a 390 px #mainPage regresa junto a la barra inferior',L3)
        ctx.close()
        # Arranque ya en escritorio: no se rompe
        ctx,pg=H.open_app(br,theme=theme,viewport={'width':1280,'height':800})
        L4=layout(pg)
        chk(L4['isDesk'] is True and L4['parent']=='deskMain' and L4['pc'],
            f'{theme}: arrancar a 1280 px monta el escritorio como siempre',L4)
        pg.set_viewport_size({'width':390,'height':844});pg.wait_for_timeout(500)
        L5=layout(pg)
        chk(L5['isDesk'] is False and L5['parent']!='deskMain' and L5['pc'],
            f'{theme}: desde un arranque de escritorio, al estrechar se vuelve al móvil',L5)
        ctx.close()
H.fin()
