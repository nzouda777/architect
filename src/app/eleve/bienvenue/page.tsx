import { ElvBienvenue } from "@/ecrans/eleve/ElvBienvenue/ElvBienvenue";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireBienvenue } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvBienvenue");

export default definirPage({ nom: "eleve.ElvBienvenue", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvBienvenue {...(await lireBienvenue(tx, qui))} />} />);
