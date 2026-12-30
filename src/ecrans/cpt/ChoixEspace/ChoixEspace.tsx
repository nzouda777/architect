import { useTranslations } from "next-intl";
import { ajouterEspace, quitter } from "@/server/actions/cpt";
import { Aller, CarteCentree, RondIcone, Texte, Titre } from "@/ui";
import { cx } from "@/ui/cx";
import profils from "../CptProfils/CptProfils.module.css";
import { FormAction } from "../FormAction";

export type EspaceOuvert = "enseignant" | "famille" | "ecole" | "equipe";
const VUES = {
  enseignant: { href: "/enseignant", icone: "groupe", fond: profils.jaune },
  famille: { href: "/famille", icone: "maison", fond: profils.bleu },
  ecole: { href: "/ecole", icone: "ecole", fond: profils.vert },
  equipe: { href: "/admin", icone: "bouclier", fond: undefined },
} as const;

/** Écran sans maquette : une personne qui a plusieurs rôles choisit son espace. Composants de CptProfils. */
export function ChoixEspace({ espaces }: { espaces: EspaceOuvert[] }) {
  const t = useTranslations("cpt.ChoixEspace");
  return (
    <CarteCentree largeur={640}>
      <Titre>{t(espaces.length ? "titre" : "aucunTitre")}</Titre>
      {espaces.length ? (
        <div className={profils.profils}>
          {espaces.map((e) => (
            <Aller key={e} href={VUES[e].href} className={cx(profils.profil, VUES[e].fond)}>
              <RondIcone icone={VUES[e].icone} ton="cielBleu" taille={86} />
              {t(e)}
              <span className={profils.detail}>{t(`${e}Detail`)}</span>
            </Aller>
          ))}
        </div>
      ) : (
        <>
          <Texte taille={18}>{t("aucunTexte")}</Texte>
          <FormAction action={ajouterEspace} champs={{ espace: "enseignant" }} variante="y" bloc>
            {t("enseignant")}
          </FormAction>
          <FormAction action={ajouterEspace} champs={{ espace: "famille" }} variante="s" bloc>
            {t("famille")}
          </FormAction>
        </>
      )}
      <FormAction action={quitter} variante="s" bloc>
        {t("quitter")}
      </FormAction>
    </CarteCentree>
  );
}
