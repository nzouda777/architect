import { ElvProfil } from "@/ecrans/eleve/ElvProfil/ElvProfil";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireProfil } from "@/server/eleve/lectures";

export const metadata = titre("eleve", "ElvProfil");

export default definirPage({ nom: "eleve.ElvProfil", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvProfil {...(await lireProfil(tx, qui))} />} />);
