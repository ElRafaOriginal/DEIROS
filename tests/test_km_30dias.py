# Km incluidos: cada 30 días = 3.000 km (Rafael, 14/12/2026). La curva diaria (200, 172, 156…) vuelve a empezar el día 31, 61, 91…;
# el día 30 de cada bloque ajusta el redondeo para que cada bloque sume exactamente total30. Lo usan calcKmInc y calcKmIncExacto
# (alquiler, contrato, devolución, acta, pastilla, presupuesto).
# Uso: python3 tests/test_km_30dias.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br)
    J=lambda js,a=None:pg.evaluate(js,a)
    K=lambda n,f=False:J("a=>calcKmInc(a[0],a[1])",[n,f])
    for n,e in ((1,200),(5,807),(29,2938),(30,3000),(31,3200),(35,3807),(60,6000),(65,6807),(90,9000),(95,9807)):
        chk(K(n)==e,'Turismo %d días: %s km'%(n,'{:,}'.format(e).replace(',','.')),K(n))
    chk(K(65,True)==6807,'Furgoneta 65 días: 6.807 km (misma regla)',K(65,True))
    chk(J("_kmDia(30,KM_RATE_CFG.turismo)")==62 and J("_kmDia(31,KM_RATE_CFG.turismo)")==200 and J("_kmDia(61,KM_RATE_CFG.turismo)")==200,'Día 30 = 62 (ajuste: 63 → 62); días 31 y 61 vuelven a 200')
    # Con horas (criterio 24 h / 6 h): 16/10 21:00 → 20/12 20:00 = 64 días + 23 h → 65 días = 6.807 km (captura de Rafael: antes 4.590)
    chk(J("calcKmIncExacto('2026-10-16','21:00','2026-12-20','20:00',false)")==6807,'16/10 21:00 → 20/12 20:00 (65 días): 6.807 km (antes 4.590)')
    # 60 días + 3 h: 6.000 + 200/6 × 3 = 6.100
    chk(J("calcKmIncExacto('2026-01-01','10:00','2026-03-02','13:00',false)")==6100,'60 días + 3 h: 6.000 + 100 = 6.100 km')
    chk(J("Math.round(calcKmInc(30,false))")==J("KM_RATE_CFG.turismo.total30"),'calcKmInc(30) = total30 (3.000) — presupuesto «km/mes»')
    br.close()
H.fin()
