import { ElvRecherche } from "@/ecrans/eleve/ElvRecherche/ElvRecherche";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireEleve } from "@/server/eleve/commun";

export const metadata = titre("eleve", "ElvRecherche");

export default definirPage({ nom: "eleve.ElvRecherche", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvRecherche eleve={await lireEleve(tx, qui)} />} />);
