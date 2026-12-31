import { Linking, Share } from 'react-native';

/** Abre una dirección de afuera (WhatsApp, el correo, una página) que se consiguió recién después del toque. */
export const abrirEnlace = (url: string): Promise<unknown> => Linking.openURL(url);

/** Abre el menú de compartir del teléfono. */
export const compartirTexto = (texto: string): Promise<unknown> => Share.share({ message: texto });
