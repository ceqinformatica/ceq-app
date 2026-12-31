import { useSyncExternalStore } from 'react';
import { alCambiarCuenta, cuentaAbierta } from '../lib/cuenta-abierta';

/**
 * La cuenta con la que se dibujó esta pantalla: va en cada guardado. Un guardado de varios pasos sigue con la
 * que tenía al empezar, aunque en el medio se abra otra, y entonces la barrera de `supabase.ts` lo rechaza.
 */
export const useCuenta = () => useSyncExternalStore(alCambiarCuenta, cuentaAbierta, cuentaAbierta);
