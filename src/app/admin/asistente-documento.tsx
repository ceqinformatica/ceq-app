import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { borrarDocumentoAsistente, cargarDocumentoAsistente, guardarDocumentoAsistente } from '../../datos/asistente';
import { CATEGORIAS_DOCUMENTO, MAX_TEXTO_DOCUMENTO, MAX_TITULO_DOCUMENTO, validarDocumento, type FormularioDocumento } from '../../lib/asistente';
import { textoError } from '../../lib/errores';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';
import { volverA } from '../../components/Transformacion';

const volver = () => volverA('/admin/asistente');
const VACIO: FormularioDocumento = { titulo: '', categoria: 'Reglamento', fuente_url: '', texto: '' };

export default function EditarDocumentoAsistente() {
  const miCuenta = useCuenta();
  useTema();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = Boolean(id);
  const [cargando, setCargando] = useState(editando);
  const [f, setF] = useState<FormularioDocumento>(VACIO);
  const [visible, setVisible] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noCargo, setNoCargo] = useState(false);

  useEffect(() => {
    if (!id) return;
    cargarDocumentoAsistente(id)
      .then((d) => {
        if (!d) { setNoCargo(true); return setError('Este documento ya no existe.'); }
        setF({ titulo: d.titulo, categoria: d.categoria, fuente_url: d.fuente_url ?? '', texto: d.texto });
        setVisible(d.publicado);
      })
      .catch((e) => { setNoCargo(true); setError(textoError(e, 'No se pudo cargar el documento.')); })
      .finally(() => setCargando(false));
  }, [id]);

  const cambiar = <K extends keyof FormularioDocumento>(k: K) => (v: FormularioDocumento[K]) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async () => {
    setError(null);
    const r = validarDocumento(f);
    if ('error' in r) return setError(r.error);
    setGuardando(true);
    try {
      await guardarDocumentoAsistente(miCuenta, id ?? null, r.documento, visible);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!id) return;
    if (!confirmarBorrar) return setConfirmarBorrar(true);
    setGuardando(true);
    try {
      await borrarDocumentoAsistente(miCuenta, id);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
      setGuardando(false);
    }
  };

  const titulo = editando ? 'Editar documento' : 'Nuevo documento';
  if (cargando) {
    return (
      <Pantalla>
        <BarraSuperior titulo={titulo} onVolver={volver} />
        <Cargando />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <BarraSuperior titulo={titulo} onVolver={volver} />
      <Campo etiqueta="Título" value={f.titulo} onChangeText={cambiar('titulo')} maxLength={MAX_TITULO_DOCUMENTO} placeholder="Ej.: Reglamento de Régimen Académico (Res. CSU 0108-00-2024)" ayuda="Es lo que ve el estudiante como fuente. Poné el nombre y el número de la resolución." />

      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Categoría</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {CATEGORIAS_DOCUMENTO.map((c) => <Chip key={c} texto={c} elegido={f.categoria === c} onPress={() => cambiar('categoria')(c)} />)}
        {!(CATEGORIAS_DOCUMENTO as readonly string[]).includes(f.categoria) && <Chip texto={f.categoria} elegido />}
      </View>

      <Campo etiqueta="Enlace al documento oficial (opcional)" value={f.fuente_url} onChangeText={cambiar('fuente_url')} placeholder="https://www.qui.una.py/…" autoCapitalize="none" keyboardType="url" ayuda="El estudiante lo abre desde la respuesta para confirmar." />
      <Campo
        etiqueta="Texto del documento"
        value={f.texto}
        onChangeText={cambiar('texto')}
        multiline
        autoCorrect={false}
        placeholder={'Pegá acá el texto completo.\n\nSeparar los artículos con una línea en blanco ayuda a que el asistente encuentre mejor cada uno.'}
        ayuda={`Hasta ${MAX_TEXTO_DOCUMENTO.toLocaleString('es-PY')} letras. Si es un PDF escaneado, copiá el texto ya leído. Revisalo: el asistente responde exactamente con lo que diga acá.`}
        estilo={{ minHeight: 260 }}
      />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{`${f.texto.length.toLocaleString('es-PY')} letras`}</Text>

      <Seccion>Visibilidad</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="eye-outline"
          titulo="Lo usa el asistente"
          detalle="Apagalo para dejar de usarlo sin borrarlo (por ejemplo, si quedó viejo)."
          derecha={<Switch value={visible} onValueChange={setVisible} accessibilityLabel="Lo usa el asistente" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
          ultima
        />
      </Tarjeta>

      <Mensaje texto={error} />
      <Boton texto={editando ? 'Guardar cambios' : 'Agregar documento'} icono="checkmark" onPress={guardar} cargando={guardando} deshabilitado={noCargo} />
      {editando && !noCargo && (
        <>
          {confirmarBorrar && <Mensaje texto="¿Seguro? El asistente deja de usar este documento. Si solo querés pausarlo, apagá 'Lo usa el asistente'. Tocá de nuevo para borrarlo." />}
          <Boton texto={confirmarBorrar ? 'Sí, borrar' : 'Borrar documento'} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
