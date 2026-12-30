/** En la versión web haría falta otra librería solo para esto: el tema cambia de una. */
export const sacarFotoDe = (_vista: unknown): Promise<string> => Promise.reject(new Error('Sin fotos en la web'));
export const borrarFoto = (_uri: string) => {};
