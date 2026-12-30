import { ElvClasses } from "@/ecrans/eleve/ElvClasses/ElvClasses";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireMesClasses } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvClasses");

export default definirPage({ nom: "eleve.ElvClasses", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvClasses {...(await lireMesClasses(tx, qui))} />} />);
