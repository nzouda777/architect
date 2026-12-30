import { ElvDefi } from "@/ecrans/eleve/ElvDefi/ElvDefi";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireDefi, monDefi } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvDefi");

export default definirPage({ nom: "eleve.ElvDefi", acces: { genre: "eleve" }, ligne: { champ: "id", droit: monDefi } }, ({ qui, params, lire }) => (
  <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvDefi key={params.id} {...(await lireDefi(tx, qui, params.id!))} />} />
));
