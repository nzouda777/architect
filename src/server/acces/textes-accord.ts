/** Le texte d'une version d'accord, tel que le parent le lit et le signe. Un seul endroit : l'écran, la copie par courriel et le registre disent la même chose. */
export const texteAccord = (texte: string | undefined, classe: string | null | undefined): string => (texte ?? "").replace("{classe}", () => (classe ? `la classe ${classe}` : "sa classe"));
