import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

/** Foto de lo que se ve, en un archivo temporal del celular. La usa el cambio de tema para fundir una pantalla con la otra. */
export const sacarFotoDe = (vista: RefObject<ComponentRef<typeof View> | null>): Promise<string> =>
  captureRef(vista, { format: 'jpg', quality: 0.9, result: 'tmpfile' });

/** La foto puede tener datos de la persona: se borra apenas se deja de ver. */
export const borrarFoto = (uri: string) => releaseCapture(uri);
