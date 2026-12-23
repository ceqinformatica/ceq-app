/** Deja el nombre del archivo limpio: sin tildes, sin símbolos raros y sin espacios. */
export function nombreArchivoPdf(titulo: string): string {
  const base = titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'documento'}.pdf`;
}
