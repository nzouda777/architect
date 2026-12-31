// Noms de jeu. Le serveur n'accepte qu'un nom de cette liste : un élève ne peut ni écrire son vrai nom, ni un mot blessant.
// Des animaux, des arbres et le ciel, puis un lieu. Aucun prénom, aucun mot qui sert à se moquer.
// Ajoute à la fin des listes, sans rien retirer : un élève garde son nom.
const QUI = ["Renard", "Castor", "Étoile", "Lynx", "Hibou", "Loutre", "Caribou", "Béluga", "Harfang", "Lièvre", "Tortue", "Orignal", "Mésange", "Truite", "Écureuil", "Marmotte", "Cerf", "Phoque", "Érable", "Comète", "Bernache", "Huard", "Libellule", "Papillon",
  "Faucon", "Goéland", "Macareux", "Narval", "Chouette", "Colibri", "Pinson", "Geai", "Sittelle", "Roitelet", "Cardinal", "Pluvier", "Cygne", "Canard", "Fauvette", "Sarcelle", "Esturgeon", "Saumon",
  "Achigan", "Rainette", "Salamandre", "Coccinelle", "Abeille", "Bourdon", "Luciole", "Criquet", "Cigale", "Tamia", "Carcajou", "Wapiti", "Chevreuil", "Épinette", "Bouleau", "Sapin", "Planète", "Boussole"] as const;
const OU = ["des-neiges", "du-Nord", "des-bois", "du-lac", "des-îles", "du-matin", "du-fleuve", "des-étoiles", "des-prés", "de-la-baie",
  "du-soir", "du-ruisseau", "de-la-rivière", "de-la-forêt", "de-la-montagne", "de-la-vallée", "de-la-colline", "de-la-plaine", "de-la-plage", "de-la-mer", "de-la-lune", "du-soleil", "du-printemps", "de-la-toundra",
  "de-la-cascade", "de-la-clairière", "du-sentier", "du-jardin", "du-verger", "du-rivage", "du-phare", "du-golfe", "du-Sud", "des-champs", "des-marais", "des-vagues", "des-nuages", "des-rochers", "des-dunes", "des-sapins"] as const;
const PREMIERS = ["Renard-des-neiges", "Castor-malin", "Étoile-du-Nord"] as const;

export const PSEUDOS: readonly string[] = [...new Set([...PREMIERS, ...QUI.flatMap((q) => OU.map((o) => `${q}-${o}`))])];
export const estPseudo = (v: string): boolean => PSEUDOS.includes(v);

export const PROPOSES = 6;
/** Six noms, toujours les mêmes pour un élève, différents d'un élève à l'autre : une classe ne choisit pas tout entière les trois mêmes. */
export function proposer(id: string, actuel: string | null): string[] {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const liste = actuel ? [actuel] : [];
  // 37 et 2 401 n'ont aucun diviseur commun : la suite ne repasse pas par le même nom.
  for (let i = 0; liste.length < PROPOSES && i < PSEUDOS.length; i++) {
    const p = PSEUDOS[(n + i * 37) % PSEUDOS.length]!;
    if (!liste.includes(p)) liste.push(p);
  }
  return liste;
}
