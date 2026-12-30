"""Recorre la app de demostración por adb y graba cada transición por separado."""
import os, re, subprocess, time, json, sys
PARCHE = os.environ.get("PARCHE") or ""
RITMO = 4 if PARCHE else 1
P = 'com.ceqinformatica.app'
def sh(*a, t=60):
    return subprocess.run(['adb', 'shell', *a], capture_output=True, text=True, timeout=t).stdout
def pantalla():
    for _ in range(5):
        sh('uiautomator dump /sdcard/u.xml')
        x = sh('cat /sdcard/u.xml')
        if '<node' in x: return x
        time.sleep(1)
    return ''
def nodos(x):
    for m in re.finditer(r'<node [^>]*>', x):
        n = m.group(0); g = lambda k: (re.search(k + r'="([^"]*)"', n) or [None, ''])[1]
        b = list(map(int, re.findall(r'\d+', g('bounds'))))
        if len(b) == 4 and b[2] > b[0] and b[3] > b[1]: yield g('text'), g('content-desc'), b
def buscar(patron, x=None, ultimo=False):
    x = x or pantalla(); r = [n for n in nodos(x) if re.search(patron, n[0]) or re.search(patron, n[1])]
    if not r: return None
    b = r[-1 if ultimo else 0][2]; return (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
datos = []
def grabar(nombre, accion, dur=2.6):
    """Graba, ejecuta la acción a los 0,8 s y guarda video y cuadros medidos."""
    sh('dumpsys gfxinfo ' + P + ' reset')
    g = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', '--time-limit', str(6 if RITMO == 1 else 14), f'/sdcard/{nombre}.mp4'])
    time.sleep(1.5); accion(); time.sleep(dur if RITMO == 1 else 7.5)
    sh('pkill -2 screenrecord'); g.wait(timeout=20); time.sleep(.6)
    subprocess.run(['adb', 'pull', f'/sdcard/{nombre}.mp4', f'salida/{nombre}.mp4'], capture_output=True)
    i = sh('dumpsys gfxinfo ' + P); open(f'salida/{nombre}.txt', 'w').write(sh('dumpsys gfxinfo ' + P + ' framestats'))
    m = lambda k: (re.search(k + r': ([\d.]+)', i) or [None, '?'])[1]
    d = dict(nombre=nombre, cuadros=m('Total frames rendered'), lentos=m('Janky frames'), p50=m('50th percentile'), p90=m('90th percentile'), p99=m('99th percentile'))
    datos.append(d); print(d, flush=True)
def toque(p): return lambda: sh(f'input tap {p[0]} {p[1]}')
def ir(nombre, patron, dur=2.6, ultimo=False, espera=1.5, llave=False):
    p = None
    for _ in range(6):
        x = pantalla(); p = buscar(patron, x, ultimo or llave)
        # Que no quede debajo de la barra de abajo ni a medio salir.
        if p and (ultimo or 90 < p[1] < 1010): break
        p = None
        if ultimo: time.sleep(1); continue
        sh('input swipe 270 800 270 450 400'); time.sleep(1.2)
    if not p:
        print('NO ESTÁ', patron, [(a or b)[:30] for a, b, _ in nodos(x) if len(a or b) > 1][-45:], flush=True); foto('falta-' + nombre); return False
    grabar(nombre, toque(p), dur); time.sleep(espera); return True
def foto(n):
    open(f'salida/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    open(f'salida/{n}.xml', 'w').write(pantalla())
atras = lambda: sh('input keyevent 4')
sh(f'monkey -p {P} -c android.intent.category.LAUNCHER 1'); time.sleep(25)
for _ in range(4):
    p = buscar(r'^(Saltar el recorrido|Cerrar|Don.t allow|No permitir)$')
    if not p: break
    toque(p)(); time.sleep(3)
foto('inicio')
def tab(nombre, patron): return ir(nombre, patron, ultimo=True)
def volver(nombre):
    grabar(nombre, atras); time.sleep(1.5)
if PARCHE == 'acceso':
    time.sleep(6); foto('portada')
    if ir('01-acceso-entrar', r'^Iniciar sesi.n$', ultimo=True): foto('formulario'); ir('02-acceso-volver', r'^Volver$', ultimo=True)
    if ir('03-acceso-crear', r'^Crear cuenta$', ultimo=True): foto('crear'); volver('04-acceso-volver-gesto')
else:
    tab('01-tab-inicio-carrera', r'^Mi carrera$'); foto('carrera')
    if ir('02-abrir-materia', r'^Qu.mica Anal.tica I,'):
        foto('materia'); ir('03-volver-boton', r'^Volver$', ultimo=True); foto('de-vuelta')
        if ir('04-abrir-materia-otra-vez', r'^Qu.mica Anal.tica I,'):
            sh('input swipe 270 900 270 400 300'); time.sleep(1.5); volver('05-volver-desplazada'); foto('de-vuelta-2')
    tab('06-tab-carrera-mas', r'^M.s$'); foto('mas')
    tab('07-tab-mas-inicio', r'^Inicio$')
    tab('08-tab-inicio-firma', r'^Firma$')
    tab('09-tab-firma-agenda', r'^Agenda$')
    grabar('10-deslizar', lambda: sh('input swipe 90 600 460 600 %d' % (450 * RITMO))); time.sleep(2); foto('tras-deslizar')
    grabar('11-deslizar-y-soltar', lambda: sh('input swipe 300 600 260 600 600')); time.sleep(1); foto('final')
json.dump(datos, open('salida/datos.json', 'w'), indent=1, ensure_ascii=False)
open('salida/log.txt', 'w').write(sh('logcat -d -s ReactNativeJS AndroidRuntime'))
print(open('salida/log.txt').read()[-1500:])
