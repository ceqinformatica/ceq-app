import { Platform } from 'react-native';

/**
 * La app armada para la web son dos cosas distintas, según con qué se arma:
 * - Sin EXPO_PUBLIC_WEB: el editor del panel del CEQ (`/admin/editor`), que publica publicar-editor.yml.
 * - Con EXPO_PUBLIC_WEB=estudiantes: Portal FCQ para estudiantes, pensada para el iPhone, sin el panel.
 * Van en direcciones de distinto origen: lo que guarda una no lo puede leer la otra.
 */
export const WEB_ESTUDIANTES = Platform.OS === 'web' && process.env.EXPO_PUBLIC_WEB === 'estudiantes';
