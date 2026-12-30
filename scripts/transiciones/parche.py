"""Solo para grabar: el emulador no tiene placa de video y casi no muestra cuadros, así que la copia que se graba
corre cuatro veces más lento y el video después se acelera cuatro veces. Queda a velocidad normal, con los cuadros que ve un celular."""
import sys, re
app, modo = sys.argv[1], sys.argv[2]
def cambiar(ruta, *pares):
    p = f'{app}/{ruta}'; t = open(p).read()
    for a, b in pares:
        assert a in t, (ruta, a); t = t.replace(a, b, 1)
    open(p, 'w').write(t)
P = 'plugins/entrar-materia.js'
if modo.startswith('acerca'):
    # La otra variante: en vez de subir, se acerca apenas (y al volver se aleja).
    cambiar(P, ('<translate android:fromYDelta="4%" android:toYDelta="0"', '<scale android:fromXScale="0.94" android:toXScale="1" android:fromYScale="0.94" android:toYScale="1" android:pivotX="50%" android:pivotY="50%"'),
            ('<translate android:fromYDelta="0" android:toYDelta="4%"', '<scale android:fromXScale="1" android:toXScale="0.94" android:fromYScale="1" android:toYScale="0.94" android:pivotX="50%" android:pivotY="50%"'))
if modo.endswith('lento'):
    p = f'{app}/{P}'; t = open(p).read()
    for a, b in (('ENTRAR = 260', 'ENTRAR = 1040'), ('VOLVER = 180', 'VOLVER = 720'), ('duration="130"', 'duration="520"'), ('startOffset="50"', 'startOffset="200"')):
        assert a in t, a; t = t.replace(a, b)
    open(p, 'w').write(t)
if modo.endswith('lento') or modo == 'acceso':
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
