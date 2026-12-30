// Noms de jeu. Le serveur n'accepte qu'un nom de cette liste : un élève ne peut ni écrire son vrai nom, ni un mot blessant.
const QUI = ["Renard", "Castor", "Étoile", "Lynx", "Hibou", "Loutre", "Caribou", "Béluga", "Harfang", "Lièvre", "Tortue", "Orignal", "Mésange", "Truite", "Écureuil", "Marmotte", "Cerf", "Phoque", "Érable", "Comète", "Bernache", "Huard", "Libellule", "Papillon"] as const;
const OU = ["des-neiges", "du-Nord", "des-bois", "du-lac", "des-îles", "du-matin", "du-fleuve", "des-étoiles", "des-prés", "de-la-baie"] as const;
const PREMIERS = ["Renard-des-neiges", "Castor-malin", "Étoile-du-Nord"] as const;

export const PSEUDOS: readonly string[] = [...new Set([...PREMIERS, ...QUI.flatMap((q) => OU.map((o) => `${q}-${o}`))])];
export const estPseudo = (v: string): boolean => PSEUDOS.includes(v);

export const PROPOSES = 6;
/** Six noms, toujours les mêmes pour un élève, différents d'un élève à l'autre : une classe ne choisit pas tout entière les trois mêmes. */
export function proposer(id: string, actuel: string | null): string[] {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const liste = actuel ? [actuel] : [];
  // 37 et 243 n'ont aucun diviseur commun : la suite ne repasse pas par le même nom.
  for (let i = 0; liste.length < PROPOSES && i < PSEUDOS.length; i++) {
    const p = PSEUDOS[(n + i * 37) % PSEUDOS.length]!;
    if (!liste.includes(p)) liste.push(p);
  }
  return liste;
}
