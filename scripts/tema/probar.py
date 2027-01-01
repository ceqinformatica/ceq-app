import os, re, subprocess, sys, time, glob
from PIL import Image, ImageDraw
API = int(sys.argv[1]); P = 'com.ceqinformatica.app'
def sh(*a, t=90): return subprocess.run(['adb', 'shell', *a], capture_output=True, text=True, timeout=t).stdout
def pantalla():
    for _ in range(6):
        sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
        if '<node' in x: return x
        time.sleep(1)
    return ''
def nodos(x):
    for m in re.finditer(r'<node [^>]*>', x):
        g = lambda k: (re.search(' ' + k + r'="([^"]*)"', m[0]) or [0, ''])[1]
        b = list(map(int, re.findall(r'\d+', g('bounds'))))
        if len(b) == 4 and b[2] > b[0] and b[3] > b[1]: yield g('text'), g('content-desc'), b
def buscar(p, x=None, ultimo=False):
    for t, d, b in (list(nodos(x or pantalla()))[::-1] if ultimo else nodos(x or pantalla())):
        if re.search(p, t) or re.search(p, d): return (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
def tap(p):
    if not p: return print('SIN DÓNDE TOCAR', flush=True)
    sh(f'input tap {p[0]} {p[1]}')
def tocar(patron, bajar=0, espera=2.5, obligatorio=True, ultimo=False):
    for i in range(bajar + 2):
        x = pantalla(); p = buscar(patron, x, ultimo)
        if p and 60 < p[1] < 1090: tap(p); time.sleep(espera); return True
        if bajar: sh('input swipe 270 850 270 400 500'); time.sleep(1.3)
        else: time.sleep(1.5)
    if obligatorio: print('NO ESTÁ', patron, [(a or b)[:28] for a, b, _ in nodos(x) if a or b][:40], flush=True); foto('falta-' + re.sub(r'\W', '', patron)[:20])
    return False
def foto(n):
    open(f'salida/{API}-{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def celular(m): sh(f'cmd uimode night {"yes" if m == "oscuro" else "no"}'); time.sleep(2.5)
def cerrar(): sh('input keyevent 3'); time.sleep(1.5); sh(f'am force-stop {P}'); time.sleep(1.5)
def lanzar(): sh(f'monkey -p {P} -c android.intent.category.LAUNCHER 1')
def luz(im, caja):
    r = im.crop(caja).resize((1, 1)).convert('RGB').getpixel((0, 0)); return '#%02X%02X%02X' % r
def grabar(nombre, accion, dur=9):
    """Graba, mira cada cuadro distinto y arma una hoja: color del fondo, de arriba a la izquierda y del medio."""
    g = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', '--time-limit', '20', '/sdcard/v.mp4'])
    time.sleep(1.5); accion(); time.sleep(dur); sh('pkill -2 screenrecord'); g.wait(timeout=30); time.sleep(.6)
    subprocess.run(['adb', 'pull', '/sdcard/v.mp4', '/tmp/v.mp4'], capture_output=True)
    for f in glob.glob('/tmp/c/*'): os.remove(f)
    os.makedirs('/tmp/c', exist_ok=True)
    i = subprocess.run(['ffmpeg', '-y', '-i', '/tmp/v.mp4', '-vsync', '0', '-vf', 'scale=270:-1,showinfo', '/tmp/c/%04d.png'], capture_output=True, text=True).stderr
    ts = [float(t) for t in re.findall(r'pts_time:([\d.]+)', i)]
    filas, previo, hoja, horas = [], None, [], []
    for f, t in zip(sorted(glob.glob('/tmp/c/*')), ts):
        im = Image.open(f).convert('RGB'); w, h = im.size
        c = (luz(im, (4, h * 12 // 100, 16, h * 16 // 100)), luz(im, (4, h * 82 // 100, 16, h * 86 // 100)))
        if c != previo: filas.append((t, c)); previo = c
        h1 = im.crop((8, h * 2 // 100, w * 9 // 10, h * 7 // 100)).convert('L'); e1 = h1.getextrema(); fo = luz(im, (4, h * 8 // 100, 16, h * 9 // 100)); g1 = int(fo[1:3], 16) * .3 + int(fo[3:5], 16) * .59 + int(fo[5:7], 16) * .11
        ic = 'oscuros' if g1 - e1[0] > e1[1] - g1 else 'claros'
        if not horas or horas[-1][1:] != (ic, fo[:2] and ('fondo claro' if g1 > 128 else 'fondo oscuro')): horas.append((round(t, 2), ic, 'fondo claro' if g1 > 128 else 'fondo oscuro'))
        chica = im.resize((90, h * 90 // w)); 
        if not hoja or sum(abs(a - b) for a, b in zip(hoja[-1][1].resize((9, 20)).tobytes(), chica.resize((9, 20)).tobytes())) > 900: hoja.append((t, chica))
    print(f'== {nombre}: {len(ts)} cuadros'); t0 = filas[0][0] if filas else 0
    print('   ' + ' | '.join(f'{t:.2f}s {a} {b}' for t, (a, b) in filas[:60]), flush=True)
    print('   HORA', horas[:14], flush=True)
    if len(hoja) > 48: hoja = hoja[:48]
    if hoja:
        cw, ch = 94, hoja[0][1].size[1] + 16; s = Image.new('RGB', (cw * 12, ch * ((len(hoja) + 11) // 12)), '#888')
        for k, (t, im) in enumerate(hoja):
            x, y = k % 12 * cw + 2, k // 12 * ch; s.paste(im, (x, y + 14)); ImageDraw.Draw(s).text((x, y + 1), f'{t:.2f}', fill='white')
        s.save(f'salida/{API}-{nombre}.png')
    c = sh('logcat -b crash -d | head -12').strip(); k = sh("logcat -d | grep -E 'Force finishing|am_kill|lowmemorykiller|Process com.ceq.* has died|ANR in|TemaAlAbrir' | tail -4").strip(); sh('logcat -b all -c')
    if c or k: print('   REGISTRO', (c + ' // ' + k)[:900], flush=True)
    subprocess.run(['cp', '/tmp/v.mp4', f'salida/{API}-{nombre}.mp4'])
def avisos():
    for _ in range(3):
        if not tocar(r'^(Saltar el recorrido|Saltar|Cerrar|Don.t allow|No permitir)$', obligatorio=False, espera=2): break
def perfil(): tocar(r'(?i)perfil'); time.sleep(1)
def escribir(d='2580', ok=False):
    x = pantalla(); ps = [buscar(f'^{c}$', x) for c in d]; l = buscar('^Listo$', x)
    if None in ps: print('SIN TECLADO', flush=True); return foto('sin-teclado')
    for p in ps: tap(p); time.sleep(.25)
    if ok: tap(l)
    time.sleep(1.5)
def instalar(apk, *m): print('instalar', apk, subprocess.run(['adb', 'install', *m, apk], capture_output=True, text=True).stdout.strip()[-40:], flush=True)
def errores(): print('ERRORES', sh("logcat -d | grep -E 'FATAL EXCEPTION|AndroidRuntime: |TemaAlAbrir|ReactNativeJS.*rror' | head -12"), flush=True)
def abrir_desde_cajon():
    """Como lo hace una persona: desde la lista de apps del celular."""
    sh('input keyevent 3'); time.sleep(1); sh('input swipe 270 1000 270 200 300'); time.sleep(2)
    p = buscar(r'^Portal FCQ$')
    if not p: print('no aparece en el cajón', flush=True); return lanzar
    return lambda: tap(p)

N, V = 'apk/despues/demo.apk', 'apk/antes/demo.apk'
if os.environ.get('PARTE') == 'antes':
    # Lo que pasaba, y lo que le pasa a quien ya la tenía y la actualiza.
    celular('oscuro'); instalar(V); grabar('antes-1-recien-instalada', lanzar); tocar('Continuar con Google|Iniciar sesi'); tocar('Continuar con Google', obligatorio=False); time.sleep(4); avisos()
    cerrar(); grabar('antes-2-celular-oscuro', lanzar)
    cerrar(); instalar(N, '-r'); grabar('actualiza-1-sin-elegir-primera-vez', lanzar); cerrar(); grabar('actualiza-2-sin-elegir-segunda', lanzar)
    sh(f'pm uninstall {P}'); celular('claro'); instalar(V); lanzar(); time.sleep(8); tocar('Iniciar sesi'); tocar('Continuar con Google'); time.sleep(4); avisos(); perfil(); tocar('^Modo oscuro$', 8, ultimo=True)
    cerrar(); grabar('antes-3-eligio-oscuro', lanzar)
    cerrar(); instalar(N, '-r'); grabar('actualiza-3-oscuro-primera-vez', lanzar); cerrar(); grabar('actualiza-4-oscuro-segunda', lanzar); errores(); sys.exit()

sh('settings put global navigation_mode 0; cmd overlay enable com.android.internal.systemui.navbar.threebutton')
if os.environ.get('PARTE') == 'anterior': N = 'apk/anterior/demo.apk'; API = '34-anterior'
celular('oscuro'); instalar(N); grabar('01-recien-instalada-celular-oscuro', lanzar); foto('login')
tocar('^Iniciar sesi.n$'); foto('login-formulario'); p = buscar('Continuar con Google')
grabar('02-del-login-al-inicio-claro', lambda: tap(p), 6); avisos(); foto('inicio-claro')
cerrar(); grabar('03-claro-celular-oscuro', lanzar); celular('claro'); cerrar(); grabar('04-claro-celular-claro', lanzar)
perfil(); foto('perfil-claro'); tocar('^Modo oscuro$', 8, ultimo=True); foto('perfil-oscuro')
cerrar(); grabar('05-oscuro-celular-claro', abrir_desde_cajon()); celular('oscuro'); cerrar(); grabar('06-oscuro-celular-oscuro', lanzar); celular('claro')
perfil(); tocar('^PIN de la app$', 8, ultimo=True); escribir(ok=True); escribir(); time.sleep(2)
cerrar(); grabar('07-bloqueo-oscuro', lanzar); foto('bloqueo-oscuro')
x = pantalla(); ps = [buscar(f'^{c}$', x) for c in '2580']
grabar('08-desbloquear-oscuro', lambda: [tap(q) for q in ps], 5); avisos()
perfil(); tocar('Pol.tica de privacidad', 10); time.sleep(1); foto('privacidad-oscuro-arriba'); tocar('Art.culo 12'); [sh('input swipe 270 950 270 150 300') for _ in range(2)]; time.sleep(1.5); foto('privacidad-oscuro')
sh('input keyevent 4'); time.sleep(2); tocar('T.rminos y condiciones', 4); [sh('input swipe 270 950 270 100 80') for _ in range(25)]; time.sleep(2); foto('terminos-oscuro'); sh('input keyevent 4'); time.sleep(2)
tocar('^Cerrar sesi.n$', 4); x = [b for t, d, b in nodos(pantalla()) if re.search('^Cerrar sesi.n$', t or d)]
b = x[-1] if x else [0, 0, 9, 9]; grabar('09-cerrar-sesion-oscuro', lambda: tap(((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)), 6); foto('login-con-oscuro-elegido')
cerrar(); grabar('10-sin-sesion-con-oscuro-elegido', lanzar)
tocar('^Iniciar sesi.n$'); p = buscar('Continuar con Google'); grabar('11-del-login-al-bloqueo-oscuro', lambda: tap(p), 3); x = pantalla(); ps = [buscar(f'^{c}$', x) for c in '2580']
grabar('17-bloqueo-con-el-perfil-demorado-oscuro', lambda: [tap(q) for q in ps], 14); avisos()
perfil(); tocar('^PIN de la app$', 8, ultimo=True); escribir(); time.sleep(2); tocar('^Cerrar sesi.n$', 10); x = [b for t, d, b in nodos(pantalla()) if re.search('^Cerrar sesi.n$', t or d)]
if x: b = x[-1]; tap(((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)); time.sleep(5)
tocar('^Iniciar sesi.n$'); p = buscar('Continuar con Google'); grabar('12-del-login-al-inicio-oscuro', lambda: tap(p), 6); avisos()
perfil(); tocar('^Usar el modo del celular$', 8); foto('perfil-sistema'); cerrar(); grabar('13-sistema-celular-claro', lanzar); celular('oscuro'); grabar('14-sistema-cambia-abierta', lambda: None, 3); cerrar(); grabar('15-sistema-celular-oscuro', lanzar)
perfil(); tocar('^PIN de la app$', 8, ultimo=True); escribir(ok=True); escribir(); time.sleep(1.5); tocar('^Modo oscuro$', 4, ultimo=True); foto('perfil-de-nuevo-claro'); cerrar(); grabar('16-bloqueo-claro-celular-oscuro', lanzar); foto('bloqueo-claro')
escribir(); time.sleep(3); perfil(); tocar('Pol.tica de privacidad', 10); tocar('Art.culo 12'); [sh('input swipe 270 950 270 150 300') for _ in range(2)]; time.sleep(1.5); foto('privacidad-claro'); sh('input keyevent 4'); time.sleep(2); tocar('T.rminos y condiciones', 4); [sh('input swipe 270 950 270 100 80') for _ in range(25)]; time.sleep(2); foto('terminos-claro')
errores()
