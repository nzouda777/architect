import { CptMail } from "@/ecrans/cpt/CptMail/CptMail";
import { Vous } from "@/ecrans/cpt/Vous/Vous";
import { nettoyerCourriel, verifierCourriel } from "@/server/securite/courriel";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireTemoinRefus } from "@/server/acces/liens";

export const metadata = titre("cpt", "Vous");

export default definirPage({ nom: "cpt.Inscription", acces: { genre: "public", raison: "Création de compte" } }, async ({ visite }) => {
  // Une adresse refusée est corrigée ici, dans CptMail.
  const refusee = lireTemoinRefus(visite)?.courriel ?? "";
  const verdict = nettoyerCourriel(refusee) ? await verifierCourriel(refusee) : null;
  return (
    <Textes lots={["cpt"]}>
      {verdict && !verdict.accepte ? <CptMail courriel={refusee} domaine={verdict.domaine ?? ""} raison={verdict.raison === "sans_serveur" ? "sansServeur" : "temporaire"} /> : <Vous espace="enseignant" />}
    </Textes>
  );
});
