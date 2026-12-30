import { ElvLecon } from "@/ecrans/eleve/ElvLecon/ElvLecon";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireLecon, maLecon } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvLecon");

export default definirPage({ nom: "eleve.ElvLecon", acces: { genre: "eleve" }, ligne: { champ: "id", droit: maLecon } }, ({ qui, params, lire }) => (
  <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvLecon key={params.id} {...(await lireLecon(tx, qui, params.id!))} />} />
));
