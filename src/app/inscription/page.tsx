import { CptMail } from "@/ecrans/cpt/CptMail/CptMail";
import { Inscription } from "@/ecrans/site/Inscription/Inscription";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { Textes } from "@/i18n/Textes";
import { route } from "@/routes";
import { fournisseursOuverts } from "@/server/acces/auth";
import { definirPage } from "@/server/acces/cadre";
import { courrierPret } from "@/server/courrier";
import { lireTemoinLien, lireTemoinRefus } from "@/server/acces/liens";
import { verifierCourriel } from "@/server/securite/courriel";
import { lireCourrielGarde } from "@/server/site/saisie";

export const generateMetadata = () => metaSite("Inscription", route("Inscription"));

export default definirPage({ nom: "site.Inscription", acces: { genre: "public", raison: "Création de compte" } }, async ({ visite }) => {
  const garde = await lireCourrielGarde();
  // Une adresse refusée est corrigée ici, dans CptMail, sauf si une autre vient d'être tapée sur l'accueil.
  const refusee = lireTemoinRefus(visite)?.courriel ?? "";
  if (refusee && (!garde || garde === refusee)) {
    const verdict = await verifierCourriel(refusee);
    if (!verdict.accepte && verdict.raison !== "invalide") {
      return (
        <Textes lots={["cpt"]}>
          <CptMail courriel={refusee} domaine={verdict.domaine ?? ""} raison={verdict.raison === "sans_serveur" ? "sansServeur" : "temporaire"} />
        </Textes>
      );
    }
  }
  // Le lien est déjà parti : après un rechargement, on reprend à la deuxième étape.
  const lien = lireTemoinLien(visite);
  const parti = lien?.inscription?.espace === "enseignant" && (!garde || garde === lien.courriel) ? lien.courriel : null;
  return (
    <TextesSite ecrans={["Inscription"]} jeux formulaire>
      <Inscription {...fournisseursOuverts()} courrielOuvert={courrierPret()} etape={parti ? 2 : 1} courriel={parti ?? garde} />
    </TextesSite>
  );
});
