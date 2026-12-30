import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { BarraSuperior, Boton, BotonFlotante, Campo, Cargando, Dato, EstadoVacio, Fila, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarAjustesAsistente, cargarDocumentosAsistente, cargarResumenAsistente, guardarAjustesAsistente } from '../../datos/asistente';
import { usarDatos } from '../../datos/usarDatos';
import { MAX_AVISO_ASISTENTE, validarAjustesAsistente, type FormularioAjustesAsistente } from '../../lib/asistente';
import { textoError } from '../../lib/errores';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';
import { abrirPantalla, volverA } from '../../components/Transformacion';
import { Nombre } from '../../components/toque';

const volver = () => volverA('/admin');

export default function AsistenteAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { datos, cargando, error, refrescando, recargar } = usarDatos(async () => {
    const [documentos, ajustes, resumen] = await Promise.all([cargarDocumentosAsistente(), cargarAjustesAsistente(), cargarResumenAsistente().catch(() => null)]);
    return { documentos, ajustes, resumen };
  }, []);
  const [f, setF] = useState<FormularioAjustesAsistente | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const a = datos?.ajustes;
    if (a && !f) setF({ activo: a.activo, limite_usuario: String(a.limite_usuario), limite_total: String(a.limite_total), aviso: a.aviso ?? '' });
  }, [datos, f]);

  const guardar = async () => {
    if (!f) return;
    setErrorGuardar(null);
    setOk(false);
    const r = validarAjustesAsistente(f);
    if ('error' in r) return setErrorGuardar(r.error);
    setGuardando(true);
    try {
      await guardarAjustesAsistente(miCuenta, r.ajustes);
      setOk(true);
    } catch (e) {
      setErrorGuardar(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const docs = datos?.documentos ?? [];
  return (
    <View style={{ flex: 1 }}>
      <Pantalla refrescando={refrescando} onRefrescar={recargar}>
        <BarraSuperior titulo="Asistente de reglamentos" onVolver={volver} />
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
          El asistente responde solo con los textos que cargues acá (y con la guía de trámites). Pegá el texto de cada reglamento o disposición; cuando haya uno nuevo, agregalo, y si cambia, editalo: se actualiza al instante. Ojo: los números que cambies en "Reglamento" (recuperatorio, pesos, escala) no cambian estos textos; si los modificás, editá también el documento.
        </Text>

        {datos?.resumen && (
          <Tarjeta>
            <View style={{ flexDirection: 'row', gap: espacio.m }}>
              <Dato valor={String(datos.resumen.hoy)} etiqueta="Consultas hoy" />
              <Dato valor={String(datos.resumen.semana)} etiqueta="Últimos 7 días" />
              <Dato valor={String(datos.resumen.documentos)} etiqueta="Documentos" />
            </View>
          </Tarjeta>
        )}

        <Seccion>Documentos</Seccion>
        {cargando && !datos ? (
          <Cargando />
        ) : !docs.length ? (
          <EstadoVacio
            icono="reader-outline"
            titulo={error ? 'No pudimos cargar los documentos' : 'Todavía no cargaste ningún documento'}
            texto={error ?? 'Agregá el primero con el botón +.'}
            accion={{ texto: 'Nuevo documento', onPress: () => abrirPantalla('/admin/asistente-documento') }}
          />
        ) : (
          docs.map((d) => (
            <Tarjeta key={d.id} onPress={() => abrirPantalla(`/admin/asistente-documento?id=${d.id}`)} etiqueta={`Editar ${d.titulo}`}>
              <View style={{ flexDirection: 'row', gap: espacio.s, marginBottom: espacio.s }}>
                <Insignia texto={d.categoria} />
                {!d.publicado && <Insignia texto="Oculto" color={colores.gris} fondo={fondos.grisFondo} icono="eye-off-outline" />}
              </View>
              <Nombre style={[s.filaTitulo, { color: colores.marino }]}>{d.titulo}</Nombre>
            </Tarjeta>
          ))
        )}

        <Seccion>Ajustes</Seccion>
        {f && (
          <>
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              <Fila
                icono="power-outline"
                titulo="Asistente encendido"
                detalle="Apagalo si hay un problema o querés frenar las consultas."
                derecha={<Switch value={f.activo} onValueChange={(v) => setF({ ...f, activo: v })} accessibilityLabel="Asistente encendido" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
                ultima
              />
            </Tarjeta>
            <Campo etiqueta="Consultas por persona y por día" value={f.limite_usuario} onChangeText={(t) => setF({ ...f, limite_usuario: t })} keyboardType="number-pad" maxLength={3} ayuda="Cuida el uso gratuito de la IA. De 1 a 200." />
            <Campo etiqueta="Consultas por día entre todos" value={f.limite_total} onChangeText={(t) => setF({ ...f, limite_total: t })} keyboardType="number-pad" maxLength={5} ayuda="Cuando se alcanza, nadie puede preguntar hasta mañana." />
            <Campo etiqueta="Aviso cuando está apagado (opcional)" value={f.aviso} onChangeText={(t) => setF({ ...f, aviso: t })} multiline maxLength={MAX_AVISO_ASISTENTE} placeholder="Ej.: Volvemos en la semana de exámenes." />
            <Mensaje texto={errorGuardar} />
            <Mensaje tipo="exito" texto={ok ? 'Guardado.' : null} />
            <Boton texto="Guardar ajustes" icono="checkmark" onPress={guardar} cargando={guardando} />
          </>
        )}
        <View style={{ height: 72 }} />
      </Pantalla>
      <BotonFlotante etiqueta="Nuevo documento" onPress={() => abrirPantalla('/admin/asistente-documento')} />
    </View>
  );
}
