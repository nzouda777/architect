import { CptBloque } from "@/ecrans/cpt/CptBloque/CptBloque";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { CHEMINS } from "@/server/acces/chemins";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptBloque");

export default definirPage({ nom: "cpt.CptBloque", acces: { genre: "public", raison: "La durée vient du témoin de ce navigateur" }, entretien: "Dit à l'équipe combien de temps attendre" }, ({ visite }) => {
  // Le témoin sert à l'affichage seulement : la vraie limite est dans la base.
  const fin = Number(visite.lire("pause"));
  const secondes = Number.isFinite(fin) ? Math.min(86_400, Math.max(0, Math.ceil((fin - Date.now()) / 1000))) : 0;
  return (
    <Textes lots={["cpt"]}>
      <CptBloque secondes={secondes} retour={visite.lire("classe") ? CHEMINS.classe : CHEMINS.connexion} />
    </Textes>
  );
});
