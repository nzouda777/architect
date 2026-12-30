import { PrfExportOk } from "@/ecrans/prof-b/PrfExportOk/PrfExportOk";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { exportPret, monExport } from "@/server/prof-b/exports";

export const metadata = titre("prof-b", "PrfExportOk");

export default definirPage({ nom: "prof.PrfExportOk", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: monExport } }, ({ qui, params, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfExportOk"
    actif="PrfBiblio"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const vue = await exportPret(tx, params.id ?? "");
        if (!vue) notFound();
        return <PrfExportOk prof={prof(qui, await mesClasses(tx, qui))} vue={vue} />;
      })
    }
  />
));
