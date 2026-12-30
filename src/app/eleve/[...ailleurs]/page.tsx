import { ElvPanne } from "@/ecrans/eleve/ElvPanne/ElvPanne";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cheminInterne } from "@/server/acces/chemins";

export const metadata = titre("eleve", "ElvAbsente");

/**
 * Toute autre adresse de l'espace élève. Sans elle, un enfant verrait la page absente du site public, avec ses liens vers les offres.
 * Une route prévue dans `src/routes.ts` et pas encore construite le dit. Une vraie page passe toujours avant celle-ci.
 */
export default definirPage({ nom: "eleve.Ailleurs", acces: { genre: "eleve" } }, ({ qui, lire, visite }) => (
  <PageEleve qui={qui} lire={lire} ecran={async () => <ElvPanne bientot={cheminInterne(visite.entetes.get("x-chemin")) !== null} />} />
));
