import { EtatRefus } from "@/ecrans/sys/EtatRefus/EtatRefus";
import { ACCUEILS, CHEMINS } from "@/server/acces/chemins";
import { adulteCourant, eleveCourant } from "@/server/acces/identite";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("sys", "EtatRefus");

export default definirPage({ nom: "sys.EtatRefus", acces: { genre: "public", raison: "Dit seulement où repartir" }, entretien: "Un refus se dit même pendant l'entretien" }, async () => {
  const s = await adulteCourant();
  const premier = s.etat === "ouverte" ? s.adulte.espaces[0] : undefined;
  const public_ = s.etat === "ouverte" ? (premier === "enseignant" ? "enseignant" : "adulte") : (await eleveCourant()) ? "eleve" : "visiteur";
  const retour = public_ === "visiteur" ? CHEMINS.connexion : public_ === "eleve" ? CHEMINS.eleve : premier ? ACCUEILS[premier] : CHEMINS.choixEspace;
  return (
    <Textes lots={["sys"]}>
      <EtatRefus public={public_} retour={retour} />
    </Textes>
  );
});
