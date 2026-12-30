import { AdmDomaines } from "@/ecrans/admin/AdmDomaines/AdmDomaines";
import { initiales } from "@/i18n/initiales";
import { lireDomaines } from "@/server/securite/equipe";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("admin", "AdmDomaines");

export default definirPage({ nom: "admin.AdmDomaines", acces: { genre: "equipe", roles: ["administration"] } }, async ({ qui, lire }) => {
  const d = await lire(lireDomaines);
  return (
    <Textes lots={["admin", "cpt"]}>
      <AdmDomaines utilisateur={{ nom: qui.nom, initiales: initiales(qui.nom), detail: "Administration" }} {...d} />
    </Textes>
  );
});
