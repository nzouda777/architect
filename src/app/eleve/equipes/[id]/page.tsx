import { notFound } from "next/navigation";
import { ElvEquipe } from "@/ecrans/eleve/ElvEquipe/ElvEquipe";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireEleve } from "@/server/eleve/commun";
import { etatEquipe, lireEquipe, monEquipe, phrases } from "@/server/jeux/equipes";

export const metadata = titre("eleve", "ElvEquipe");

export default definirPage({ nom: "eleve.ElvEquipe", acces: { genre: "eleve" }, ligne: { champ: "id", droit: (tx, id, qui) => monEquipe(tx, id, qui) } }, ({ qui, params, lire }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    ecran={async (tx) => {
      const e = await lireEquipe(tx, params.id!, qui);
      if (!e?.modele) notFound();
      return <ElvEquipe id={e.id} eleve={await lireEleve(tx, qui)} phrases={await phrases(tx)} depart={await etatEquipe(tx, e.id)} jeu={cheminJeu(e.modele, { equipe: e.id })} />;
    }}
  />
));
