import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Mensaje, Pantalla, s, Seccion } from '../../components/ui';
import { cargarAjustesAdmin, guardarAjustesAdmin } from '../../datos/reglamento';
import { AJUSTES_POR_DEFECTO, formularioDeAjustes, validarAjustes, type FormularioAjustes } from '../../lib/ajustes-reglamento';
import { textoError } from '../../lib/errores';
import { espacio } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

export default function ReglamentoAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const [f, setF] = useState<FormularioAjustes | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    cargarAjustesAdmin().then((a) => setF(formularioDeAjustes(a))).catch((e) => setError(textoError(e, 'No se pudo cargar.')));
  }, []);

  if (!f) return <Pantalla><BarraSuperior titulo="Reglamento" onVolver={volver} />{error ? <Mensaje texto={error} /> : <Cargando />}</Pantalla>;

  const campo = (k: keyof FormularioAjustes, etiqueta: string, ayuda: string) => (
    <Campo etiqueta={`${etiqueta} (%)`} ayuda={ayuda} value={f[k]} onChangeText={(v) => { setOk(false); setF({ ...f, [k]: v }); }} keyboardType="decimal-pad" />
  );

  const guardar = async () => {
    setError(null);
    setOk(false);
    const r = validarAjustes(f);
    if ('error' in r) return setError(r.error);
    setGuardando(true);
    try {
      await guardarAjustesAdmin(miCuenta, r.ajustes);
      setOk(true);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Pantalla>
      <BarraSuperior titulo="Reglamento" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Los números del Reglamento de Régimen Académico (Res. CSU 0108-00-2024) que usa la app para calcular firmas y finales. Si la facultad los cambia, se corrigen acá y la app se actualiza sola. Los mínimos de cada plan o materia se editan en Carreras y planes.
      </Text>
      <Seccion>Recuperatorio (Art. 46)</Seccion>
      {campo('recuperacionDesde', 'Teoría desde', 'Con la teoría entre este valor y el mínimo se puede rendir el recuperatorio.')}
      {campo('recuperacionMinimo', 'Nota mínima del recuperatorio', 'Con esta nota o más reemplaza al parcial más bajo.')}
      {campo('pgMinimoRecuperado', 'PG mínimo tras recuperar', 'Después del recuperatorio alcanza con un promedio general de este valor.')}
      <Seccion>Final (Art. 57)</Seccion>
      {campo('finalMinimo', 'Nota mínima del final', 'Con menos el final es aplazo.')}
      {campo('pesoFirma', 'Peso de la firma', 'Calificación = peso de la firma × PG + peso del final × final.')}
      {campo('pesoFinal', 'Peso del final', 'Los dos pesos tienen que sumar 100.')}
      <Seccion>Escala de notas (Art. 58)</Seccion>
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Rendimiento desde el cual se obtiene cada nota. Por debajo de la nota 2 es 1 (aplazo).</Text>
      {campo('notaDos', 'Nota 2 desde', 'Aceptable.')}
      {campo('notaTres', 'Nota 3 desde', 'Bueno.')}
      {campo('notaCuatro', 'Nota 4 desde', 'Distinguido.')}
      {campo('notaCinco', 'Nota 5 desde', 'Sobresaliente.')}
      <Mensaje texto={error} />
      {ok && <Mensaje tipo="exito" texto="Guardado. La app lo toma al abrirse o al volver a primer plano." />}
      <Boton texto="Guardar" icono="checkmark" onPress={guardar} cargando={guardando} />
      <Boton
        texto="Volver a los valores del reglamento"
        variante="fantasma"
        onPress={() => { setOk(false); setF(formularioDeAjustes(AJUSTES_POR_DEFECTO)); }}
        estilo={{ marginTop: espacio.s }}
      />
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
