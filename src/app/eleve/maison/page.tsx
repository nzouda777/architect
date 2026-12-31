import { ElvMaison } from "@/ecrans/eleve/ElvMaison/ElvMaison";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireMaison } from "@/server/eleve/maison";

export const metadata = titre("eleve", "ElvMaison");

export default definirPage({ nom: "eleve.ElvMaison", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvMaison {...(await lireMaison(tx, qui))} />} />);
