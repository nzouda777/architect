import { Garder } from "@/ecrans/eleve/ElvHors/Garder";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireEleve } from "@/server/eleve/commun";
import { cleAppareil } from "@/server/jeux/hors-ligne";

export const metadata = titre("eleve", "ElvHors");

/** Avec Internet : garder des jeux, envoyer ce qui a été joué. Sans Internet, l'appareil montre `/hors-ligne` à la place. */
export default definirPage({ nom: "eleve.ElvHors", acces: { genre: "eleve" } }, ({ qui, lire }) => (
  <PageEleve qui={qui} lire={lire} lots={["jeux"]} ecran={async (tx) => <Garder eleve={await lireEleve(tx, qui)} cle={cleAppareil(qui.eleveId)} />} />
));
