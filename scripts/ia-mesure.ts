import { bilan, mesurerCours } from "@/server/ia/mesure";
import { modeleFaux, modeleReel } from "@/server/ia/modele";
import { lireReglagesIA } from "@/server/ia/reglages";
import { COURS_ESSAI, PRENOMS_ESSAI } from "../tests/ia/cours";

// Mesure les vingt cours d'essai.
//   pnpm ia:mesure          faux modèle, gratuit : prouve les contrôles, pas la qualité.
//   pnpm ia:mesure --reel   vrai modèle, payant : demande AI_PROVIDER, AI_MODEL, AI_API_KEY, AI_PRIX_ENTREE et AI_PRIX_SORTIE dans l'environnement.
// Pour comparer deux modèles, relancer avec un autre AI_MODEL. Rien n'est écrit en base ; aucun texte de cours n'est affiché.

const reel = process.argv.includes("--reel");
const l = lireReglagesIA(reel ? process.env : {});
if (reel && l.etat !== "pret") {
  console.error(l.etat === "ferme" ? `Variables manquantes ou invalides : ${l.manque.join(", ")}` : "AI_API_KEY manque : rien n'a été appelé.");
  process.exit(1);
}
if (l.etat === "ferme") throw new Error("Le faux modèle ne tourne que sur un ordinateur local");
const modele = l.etat === "pret" ? modeleReel(l.reglages) : modeleFaux(l.reglages);
if (l.etat === "pret") console.log("Appels payants : 1 analyse par cours, puis un appel par type de jeu possible.");
const lignes = [];
for (const c of COURS_ESSAI) lignes.push(await mesurerCours(modele, c, PRENOMS_ESSAI));
console.table(
  lignes.map((x) => ({
    cours: x.cle,
    arrete: x.arrete ? "oui" : "",
    ecartees: x.ecartees.join(" "),
    jeux: `${x.jeux.filter((g) => g.pret).length}/${x.jeux.length}`,
    lignes: `${x.jeux.reduce((n, g) => n + g.acceptees, 0)}/${x.jeux.reduce((n, g) => n + g.proposees, 0)}`,
    douteuses: x.jeux.reduce((n, g) => n + g.douteuses, 0),
    refus: [...new Set(x.jeux.flatMap((g) => g.refus))].join(" "),
    echecs: x.echecs.join(" "),
  })),
);
console.log(JSON.stringify({ modele: l.reglages.modele, ...bilan(lignes) }, null, 2));
if (!reel) console.log("Faux modèle : ces chiffres ne disent rien de la qualité d'un vrai modèle. Son coût est inventé.");
