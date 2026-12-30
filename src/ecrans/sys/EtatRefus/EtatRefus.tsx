import { useTranslations } from "next-intl";
import { BoutonLien, CarteCentree, Rang, RondIcone, Texte, Titre } from "@/ui";

/** `enseignant` : textes de la maquette. Un autre visiteur lit une phrase qui lui parle, et repart vers un endroit ouvert. */
export function EtatRefus({ public: qui, retour }: { public: "enseignant" | "adulte" | "eleve" | "visiteur"; retour: string }) {
  const t = useTranslations("sys.EtatRefus");
  const textes = { enseignant: ["titre", "texte", "revenirClasses"], adulte: ["titreAutre", "texteAutre", "revenir"], eleve: ["titreEleve", "texteEleve", "revenir"], visiteur: ["titreAutre", "texteAutre", "connexion"] } as const;
  const [titre, texte, bouton] = textes[qui];
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="cadenas" ton="neutre" />
      </Rang>
      <Titre>{t(titre)}</Titre>
      <Texte taille={18}>{t(texte)}</Texte>
      <BoutonLien grand bloc href={retour}>
        {t(bouton)}
      </BoutonLien>
    </CarteCentree>
  );
}
