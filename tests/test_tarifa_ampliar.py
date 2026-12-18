# Ampliar con la tarifa (#tarifa PR 2, regla de Rafael 18/12/2026), solo Sin app: los días y horas añadidos (horas ÷ 6, #199) se cobran a
# min(€/día del contrato, €/día de la TARIFA de la duración total nueva × 1,10). €/día del contrato = priceDay escrito a mano o, si no, el del propio
# alquiler (importe + ampliaciones ÷ días: con la tarifa, el del tramo). Más los extras por día. Escribir precio/día o diferencia manda (#153). Redondeo solo del total.
# Uso: python3 tests/test_tarifa_ampliar.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk,N=H.chk,H.N
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=200:pg.wait_for_timeout(ms)
    val=lambda i:J("i=>document.getElementById(i).value",i)
    calc=lambda i:J("i=>document.getElementById(i).classList.contains('ex-calc')",i)
    def setv(i,v):pg.fill('#'+i,v);W()
    def bk(vid,bid,s,e,amt,et='10:00',**k):
        b={'id':bid,'startDate':H.d(s),'startTime':'10:00','endDate':H.d(e),'endTime':et,'platform':'sinapp','amount':amt,'clientName':'Tarifa '+bid,'finance':[],'extras':[],'financeIds':[]};b.update(k)
        J("([v,b])=>{V.find(x=>x.id===v).bookings.push(b)}",[vid,b])
    def amp(vid,bid,e,t='10:00'):
        J("([v,b])=>{try{closeSheet()}catch(x){};openV(v);openExtendBooking(b)}",[vid,bid]);W(500)
        setv('extNewTime',t);setv('extNewEnd',H.d(e))
    TOT=lambda vid,bid:J("([v,b])=>Math.round(_bookingClientTotal(V.find(x=>x.id===v).bookings.find(x=>x.id===b))*100)/100",[vid,bid])
    # ── Ejemplo de Rafael: coche 7 días (175) ampliado semana a semana ──
    bk('v4','bt',100,107,175)
    pasos=[(114,'22,00','154,00',329),(121,'18,70','130,90',459.9),(128,'18,70','130,90',590.8),(130,'16,50','33,00',623.8)]
    for e,pd,df,tot in pasos:
        amp('v4','bt',e)
        chk(val('extPd')==pd and val('extDiff')==df and calc('extPd') and calc('extDiff'),'Ampliar hasta el día %d: %s €/día → %s (calculados)'%(e-100,pd,df),(val('extPd'),val('extDiff')))
        J("_confirmExtend()");W(400)
        chk(TOT('v4','bt')==tot,'Total del alquiler tras ampliar: %s'%tot,TOT('v4','bt'))
    chk(TOT('v4','bt')==623.8,'Ejemplo completo: 175 + 154 + 130,90 + 130,90 + 33 = 623,80 €')
    # ── Al abrir: el €/día del contrato ──
    bk('v4','bo',140,147,175)
    J("closeSheet();openV('v4');openExtendBooking('bo')");W(500)
    chk(val('extPd')=='25,00' and val('extDiff')=='','Al abrir: 25,00 €/día del contrato y diferencia vacía',(val('extPd'),val('extDiff')))
    # Horas añadidas: 7 días → 14 días + 3 h (u = 7,5; tarifa 14 d 3 h = 290 ÷ 14,5 = 20 × 1,10 = 22) = 165
    amp('v4','bo',154,'13:00')
    chk(val('extPd')=='22,00' and val('extDiff')=='165,00','+7 días y 3 h: 7,5 × 22 = 165,00',(val('extPd'),val('extDiff')))
    # Lo escrito manda (#153)
    setv('extPd','30');chk(val('extDiff')=='225,00' and not calc('extPd'),'Precio/día escrito (30): 7 × 30 + 3 h × 5 = 225,00',val('extDiff'))
    setv('extDiff','100');chk(val('extPd')=='13,33' and not calc('extDiff'),'Diferencia escrita (100): 100 ÷ 7,5 = 13,33 €/día',val('extPd'))
    J("closeSheet()");W()
    # ── Precio/día escrito a mano en el alquiler: min(19, 22) = 19 ──
    bk('v4','bp',160,167,133,priceDay=19)
    amp('v4','bp',174)
    chk(val('extPd')=='19,00' and val('extDiff')=='133,00','Con precio/día a mano 19: min(19, 22) × 7 = 133,00',(val('extPd'),val('extDiff')))
    # Precio/día a mano más alto que la tarifa: manda el tramo × 1,10
    bk('v4','bq',180,187,245,priceDay=35)
    amp('v4','bq',194)
    chk(val('extPd')=='22,00' and val('extDiff')=='154,00','Con precio/día a mano 35: min(35, 22) × 7 = 154,00',(val('extPd'),val('extDiff')))
    # ── Furgoneta: 7 días (200) + 7 → min(28,57, 24 × 1,10 = 26,40) × 7 = 184,80 ──
    bk('v2','bf',100,107,200)
    amp('v2','bf',114)
    chk(val('extPd')=='26,40' and val('extDiff')=='184,80','Furgoneta +7 días: 26,40 × 7 = 184,80',(val('extPd'),val('extDiff')))
    # Furgoneta 3 días (105) + 4 → 7 días: min(35, 200/7 × 1,10 = 31,43) × 4 = 125,71 (redondeo solo del total)
    bk('v2','bg',120,123,105)
    amp('v2','bg',127)
    chk(val('extPd')=='31,43' and val('extDiff')=='125,71','Furgoneta 3 → 7 días: 4 × 31,428… = 125,71 (redondeo solo del total)',(val('extPd'),val('extDiff')))
    # ── Amovens: como siempre (precio/día vacío, sin tarifa) ──
    bk('v4','ba',200,207,150,platform='amovens')
    amp('v4','ba',209)
    chk(val('extPd')=='' and val('extDiff')=='','Amovens: precio/día vacío y sin diferencia (se escribe lo que paga la plataforma)',(val('extPd'),val('extDiff')))
    J("closeSheet()");W()
    br.close()
H.fin()
