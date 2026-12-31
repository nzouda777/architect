import { PrfExport } from "@/ecrans/prof-b/PrfExport/PrfExport";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { PrfLimite } from "@/ecrans/prof-b/PrfLimite/PrfLimite";
import { ecrireCents } from "@/ecrans/site/licence";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { mesClasses, monDefi, prof, suitEleve } from "@/server/prof-a/commun";
import { maintenant } from "@/server/horloge";
import { tableauBilan, tableauResultats } from "@/server/prof-b/exports";
import { jeuLisible, lireFicheJeu } from "@/server/prof-b/fiches";
import { lireOffre, PRIX_PRO_CENTS, quotaExports } from "@/server/prof-b/offre";
import { estFichier, FABRIQUES } from "@/server/exports/fabrique";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("prof-b", "PrfExport");

export default definirPage({ nom: "prof.PrfExport", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: async (tx, id, qui) => (await jeuLisible(tx, id)) || (await monDefi(tx, id, qui)) || suitEleve(tx, id, qui) } }, ({ qui, params, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfExport"
    actif="PrfBiblio"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const vue = prof(qui, classes);
        const { id = "" } = params;
        if (recherche.type === "resultats" || recherche.type === "bilan") {
          const tableau = recherche.type === "bilan" ? await tableauBilan(tx, qui, id, classes) : await tableauResultats(tx, qui, id);
          if (!tableau) notFound();
          return <PrfExport prof={vue} vue={{ id, genre: "tableau", tableau }} />;
        }
        const fiche = await lireFicheJeu(tx, id);
        if (!fiche) notFound();
        const offre = await lireOffre(tx, qui, maintenant());
        const quota = quotaExports(offre);
        // `papier=1` : la limite est atteinte, et la personne veut imprimer.
        if (quota.max !== null && quota.reste <= 0 && recherche.papier !== "1")
          return <PrfLimite prof={vue} vue={{ jeux: offre.jeux.utilises, repart: quota.repart, prix: ecrireCents(PRIX_PRO_CENTS), jeuxPro: offre.jeuxPro, bientot: await sansStripe(), exports: { faits: quota.max, imprimer: `${route("PrfExport", { id })}?papier=1` } }} />;
        return <PrfExport prof={vue} vue={{ id, genre: "jeu", fiche, offerts: Object.keys(FABRIQUES).filter(estFichier), quota }} />;
      })
    }
  />
));
