import { createTranslator } from "next-intl";
import { EtatSuppr } from "@/ecrans/sys/EtatSuppr/EtatSuppr";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { messages } from "@/messages";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { supprimerEnfant } from "@/server/actions/fam";
import { cadreEnfant, estMonEnfant } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamSuppr");
const t = createTranslator({ locale: "fr-CA", messages, namespace: "fam.FamSuppr" });

/** Le même écran que la suppression d'un compte d'adulte, pour un seul enfant. */
export default definirPage({ nom: "fam.FamSuppr", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, async ({ qui, params, lire }) => {
  const { enfant } = await lire((tx) => cadreEnfant(tx, qui, params.id!));
  return (
    <Textes lots={["sys", "cpt"]}>
      <EtatSuppr abonnement={false} retour={route("FamDonnees", { id: enfant.id })} enfant={{ id: enfant.id, titre: t("titre", { prenom: enfant.prenom }), supprimer: supprimerEnfant }} />
    </Textes>
  );
});
