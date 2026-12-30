/** Une cellule qui commence par `=`, `+`, `-`, `@`, une tabulation ou un retour serait lue comme une formule par Excel. L'apostrophe l'en empêche. */
const cellule = (v: string | number | null): string => {
  const s = String(v ?? "");
  const sure = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\r\n]/.test(sure) ? `"${sure.replaceAll('"', '""')}"` : sure;
};
/** Point-virgule et marque d'ordre des octets : Excel en français ouvre le fichier avec les accents. */
export const enCsv = (lignes: readonly (readonly (string | number | null)[])[]): string => `\uFEFF${lignes.map((l) => l.map(cellule).join(";")).join("\r\n")}\r\n`;
