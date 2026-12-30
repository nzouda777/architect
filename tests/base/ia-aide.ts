// Un cours et ses propositions, faits par le vrai moteur et le faux modèle.
import type { TypeJeu } from "@/ecrans/ia/contrats";
import { avecSysteme } from "@/server/db";
import { deposer, preparer, valider } from "@/server/ia/cours";
import { mener } from "@/server/ia/taches";

export const EAU = [
  "L'eau existe sous trois états : solide, liquide et gazeux.",
  "La glace est de l'eau solide.",
  "La pluie est de l'eau liquide.",
  "La vapeur est de l'eau gazeuse.",
  "La neige est faite de petits cristaux de glace.",
  "La grêle est une bille de glace qui tombe du ciel.",
  "Quand il fait très froid, l'eau liquide gèle et devient de la glace.",
  "Chauffée, l'eau se transforme en vapeur.",
].join("\n");

export async function coursDe(userId: string, texte = EAU, titre = "Les états de l'eau"): Promise<string> {
  const r = await avecSysteme("essai", (tx) => deposer(tx, { userId, equipe: true }, { titre, texte, matiere: "sciences", annee: 4 }, () => "Cours"));
  if (r.etat !== "depose") throw new Error(`Dépôt : ${r.etat}`);
  await mener(r.tache);
  return r.cours;
}
export async function tacheDe(userId: string, type: TypeJeu = "mots", cours?: string): Promise<{ cours: string; tache: string }> {
  const id = cours ?? (await coursDe(userId));
  const r = await avecSysteme("essai", (tx) => preparer(tx, { userId, equipe: true }, { cours: id, type, minutes: 10 }));
  if (r.etat !== "lance") throw new Error(`Demande : ${r.etat}`);
  await mener(r.tache);
  return { cours: id, tache: r.tache };
}
export async function validee(userId: string, type?: TypeJeu) {
  const x = await tacheDe(userId, type);
  const r = await avecSysteme("essai", (tx) => valider(tx, { userId, equipe: true }, x.tache, (_, c) => c));
  if (r.etat !== "valide") throw new Error(`Validation : ${JSON.stringify(r)}`);
  return { ...x, jeu: r.jeu };
}
