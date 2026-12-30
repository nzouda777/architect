import { ElvRendu } from "@/ecrans/eleve/ElvRendu/ElvRendu";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireRendu, monTravail } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvRendu");

export default definirPage({ nom: "eleve.ElvRendu", acces: { genre: "eleve" }, ligne: { champ: "id", droit: monTravail } }, ({ qui, params, lire }) => (
  <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvRendu key={params.id} {...(await lireRendu(tx, qui, params.id!))} />} />
));
