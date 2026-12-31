import { CptConnexion, type Profil, type RefusFournisseur } from "@/ecrans/cpt/CptConnexion/CptConnexion";
import { cheminInterne, espaceDuChemin } from "@/server/acces/chemins";
import { fournisseursOuverts } from "@/server/acces/auth";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { courrierPret } from "@/server/courrier";
import { enEntretien } from "@/server/securite/drapeaux";

export const metadata = titre("cpt", "CptConnexion");
const REFUS: readonly RefusFournisseur[] = ["refus", "deja_un_compte", "non_verifie", "adresse", "ferme", "panne"];
const PROFILS: Record<"enseignant" | "famille" | "ecole" | "eleve", Profil> = { enseignant: "enseignant", famille: "parent", ecole: "ecole", eleve: "eleve" };

export default definirPage({ nom: "cpt.CptConnexion", acces: { genre: "public", raison: "Porte d'entrée" }, entretien: "L'équipe entre par ici" }, async ({ recherche }) => {
  const suite = cheminInterne(recherche.suite) ?? undefined;
  const espace = suite ? espaceDuChemin(suite) : null;
  const refus = REFUS.find((r) => r === recherche.refus);
  return (
    <Textes lots={["cpt"]}>
      <CptConnexion {...fournisseursOuverts()} suite={suite} refus={refus} entretien={await enEntretien()} lienOuvert={courrierPret()} profil={espace && espace !== "admin" ? PROFILS[espace] : undefined} />
    </Textes>
  );
});
