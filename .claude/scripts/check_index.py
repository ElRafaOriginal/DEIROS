import re,sys,subprocess,tempfile,os
p=sys.argv[1]; raw=open(p,'rb').read()
lf=raw.count(b'\n'); crlf=raw.count(b'\r\n')
print(f"Líneas: {lf} · CRLF: {crlf} · LF sueltos: {lf-crlf}")
html=raw.decode('utf-8')
blocks=re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>',html,re.S)
ok=True
for i,b in enumerate(blocks):
    with tempfile.NamedTemporaryFile('w',suffix='.js',delete=False) as f: f.write(b); n=f.name
    r=subprocess.run(['node','--check',n],capture_output=True,text=True); os.unlink(n)
    if r.returncode: ok=False; print(f"Bloque <script> {i}: ERROR\n{r.stderr[:800]}")
print(f"{len(blocks)} bloques <script> revisados:", "OK" if ok else "CON ERRORES")
# PR 3 de la división: los ficheros js/*.js que carga index.html (rutas relativas) junto a él: existen, sintaxis correcta y CRLF como index.html
base=os.path.dirname(os.path.abspath(p))
for src in re.findall(r'<script src="(js/[^"?]+)(?:\?[^"]*)?"',html):
    f=os.path.join(base,src)
    if not os.path.isfile(f): ok=False; print(f"{src}: NO EXISTE junto a index.html"); continue
    jb=open(f,'rb').read(); jlf=jb.count(b'\n'); jcrlf=jb.count(b'\r\n')
    r=subprocess.run(['node','--check',f],capture_output=True,text=True)
    if r.returncode or jlf!=jcrlf: ok=False
    print(f"{src}: {jlf} líneas · CRLF {jcrlf} · LF sueltos {jlf-jcrlf} · sintaxis {'OK' if r.returncode==0 else 'ERROR'}")
    if r.returncode: print(r.stderr[:800])
sys.exit(0 if ok and lf==crlf else 1)
