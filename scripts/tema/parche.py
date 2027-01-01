"""Solo para la prueba: la demostración aprende a cerrar y abrir sesión (Google entra sin red) y a recordarlo."""
import sys
app = sys.argv[1]
def cambiar(ruta, *pares):
    p = f'{app}/{ruta}'; t = open(p).read()
    for a, b in pares:
        assert t.count(a) >= 1, (ruta, a); t = t.replace(a, b, 1)
    open(p, 'w').write(t)
cambiar('src/context/SesionProvider.tsx',
  ("import { AppState } from 'react-native';", "import { AppState } from 'react-native';\nimport AsyncStorage from '@react-native-async-storage/async-storage';"),
  ("""      setSesion({ user: { id: UID_DEMO, email: demo.correo } } as Session);
      setPerfil(demo.perfil);
      hayBloqueo().then((b) => {
        setBloqueado(b);
        setCargando(false);
      });
      return;""", """      const falsa = { user: { id: UID_DEMO, email: demo.correo } } as Session;
      (globalThis as any).__sesion = async (entra: boolean) => {
        await AsyncStorage.setItem('demo.entro', entra ? '1' : '0');
        if (!entra) { setSesion(null); setPerfil(null); setBloqueado(false); return; }
        const b = await hayBloqueo();
        setBloqueado(b); setCuentaPendiente(UID_DEMO); setSesion(falsa);
        // Con PIN, el perfil tarda a propósito: como con una red lenta, llega después de desbloquear.
        setTimeout(() => { setPerfil(demo.perfil); setCuentaPendiente(null); }, b ? 20000 : 1500);
      };
      AsyncStorage.getItem('demo.entro').then(async (v) => {
        if (v === '1') { setSesion(falsa); setPerfil(demo.perfil); setBloqueado(await hayBloqueo()); await new Promise((r) => setTimeout(r, 500)); }
        setCargando(false);
      });
      return;"""))
cambiar('src/lib/auth.ts',
  ("export async function entrarConGoogle(): Promise<string | null> {", "export async function entrarConGoogle(): Promise<string | null> {\n  await (globalThis as any).__sesion(true); return null;"),
  ("export async function salir(miCuenta: Cuenta, { desdeElBloqueo = false } = {}): Promise<string | null> {", "export async function salir(miCuenta: Cuenta, { desdeElBloqueo = false } = {}): Promise<string | null> {\n  await (globalThis as any).__sesion(false); return null;"))
print('listo')
