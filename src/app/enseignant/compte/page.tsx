import { PrfCompte } from "@/ecrans/prof-b/PrfCompte/PrfCompte";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { maintenant } from "@/server/horloge";
import { lireCompte } from "@/server/prof-b/compte";

export const metadata = titre("prof-b", "PrfCompte");

export default definirPage({ nom: "prof.PrfCompte", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfCompte"
    actif={null}
    quoi="compte"
    contenu={() =>
      lire(async (tx) => {
        return <PrfCompte prof={prof(qui, await mesClasses(tx, qui))} vue={await lireCompte(tx, qui, maintenant())} />;
      })
    }
  />
));
