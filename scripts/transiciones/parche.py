"""Solo para grabar: el emulador no tiene placa de video y casi no muestra cuadros, así que la copia que se graba
corre cuatro veces más lento y el video después se acelera cuatro veces. Queda a velocidad normal, con los cuadros que ve un celular."""
import sys, re
app, modo = sys.argv[1], sys.argv[2]
def cambiar(ruta, *pares):
    p = f'{app}/{ruta}'; t = open(p).read()
    for a, b in pares:
        assert a in t, (ruta, a); t = t.replace(a, b, 1)
    open(p, 'w').write(t)
if modo in ('lento', 'acceso'):
    N = 'node_modules/react-native/Libraries/Animated/animations/'
    cambiar(N + 'TimingAnimation.js', ('config.duration ?? 500;', '(config.duration ?? 500) * 4;'), ('config.delay ?? 0;', '(config.delay ?? 0) * 4;'))
    p = f'{app}/{N}SpringAnimation.js'; t = open(p).read()
    t, n = re.subn(r'(    invariant\(\s*this\._stiffness > 0)', '    this._stiffness /= 16; this._damping /= 4;\n\\1', t, count=1); assert n == 1, 'resorte'
    open(p, 'w').write(t)
    cambiar('src/components/Transformacion.tsx', ('e.relojes.push(setTimeout(f, ms));', 'e.relojes.push(setTimeout(f, ms * 4));'), ('}, 700);', '}, 2800);'))
    cambiar('src/components/movimiento.tsx', ('durante = DURACION_PANTALLA + 100', 'durante = (DURACION_PANTALLA + 100) * 4'))
if modo == 'acceso':
    cambiar('src/context/SesionProvider.tsx', ('setSesion({ user: { id: UID_DEMO, email: demo.correo } } as Session);\n      setPerfil(demo.perfil);', 'setSesion(null);\n      setPerfil(null);'))
print('listo', modo)
