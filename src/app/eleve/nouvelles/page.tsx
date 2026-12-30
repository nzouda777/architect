import { ElvMessages } from "@/ecrans/eleve/ElvMessages/ElvMessages";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireEleve } from "@/server/eleve/commun";
import { lireNouvelles } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvMessages");

export default definirPage({ nom: "eleve.ElvMessages", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvMessages eleve={await lireEleve(tx, qui)} nouvelles={await lireNouvelles(tx, qui)} />} />);
