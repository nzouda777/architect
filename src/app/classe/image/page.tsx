import { redirect } from "next/navigation";
import { CptImage } from "@/ecrans/cpt/CptImage/CptImage";
import { personnageDe } from "@/ecrans/cpt/personnages";
import { CHEMINS } from "@/server/acces/chemins";
import { eleveChoisi } from "@/server/acces/eleves";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptImage");

export default definirPage({ nom: "cpt.CptImage", acces: { genre: "public", raison: "L'élève choisi est relu avec sa preuve : code, carte ou appareil familial" } }, async ({ visite }) => {
  const e = await eleveChoisi(visite);
  if (!e) redirect(CHEMINS.classe);
  const mode = e.preuveForte && e.image !== "prete" ? "choisir" : "toucher";
  return (
    <Textes lots={["cpt"]}>
      <CptImage prenom={e.prenom} personnage={personnageDe(e.id)} mode={mode} retour={visite.lire("famille") ? "/profils" : CHEMINS.classe} />
    </Textes>
  );
});
