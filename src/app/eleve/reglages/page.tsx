import { ElvReglages } from "@/ecrans/eleve/ElvReglages/ElvReglages";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireEleve } from "@/server/eleve/commun";

export const metadata = titre("eleve", "ElvReglages");

export default definirPage({ nom: "eleve.ElvReglages", acces: { genre: "eleve" } }, ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvReglages eleve={await lireEleve(tx, qui)} horsLigne={route("ElvHors")} />} />);
