import { redirect } from "next/navigation";
import { ElvPause } from "@/ecrans/eleve/ElvPause/ElvPause";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lirePause } from "@/server/eleve/accueil";

export const metadata = titre("eleve", "ElvPause");

/** Les jeux envoient ici un élève dont le temps est fini. S'il peut jouer, il retourne aux îles. */
export default definirPage({ nom: "eleve.ElvPause", acces: { genre: "eleve" } }, async ({ qui, lire }) => {
  const pause = await lire((tx) => lirePause(tx, qui));
  if (!pause) redirect(route("Monde"));
  return <PageEleve qui={qui} lire={lire} ecran={async () => <ElvPause {...pause} />} />;
});
