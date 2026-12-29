import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route, type DocumentLegal } from "@/routes";
import { Aller } from "./Aller";
import { cx } from "./cx";
import { Logo } from "./Logo";
import s from "./Public.module.css";

const MENU = [
  { ecran: "Fonctionnalites", texte: "fonctionnalites" },
  { ecran: "SitJeux", texte: "essayerJeux" },
  { ecran: "Tarifs", texte: "tarifs" },
  { ecran: "APropos", texte: "aPropos" },
] as const;

/** En-tête du site public. Le menu se replie sous 900 px. */
export function EntetePublic() {
  const t = useTranslations("commun.public");
  return (
    <header className={s.entete}>
      <div className={s.enteteLigne}>
        <Logo taille="entete" />
        <nav aria-label={t("navigation")} className={s.menu}>
          {MENU.map((m) => (
            <Aller key={m.ecran} href={route(m.ecran)}>
              {t(m.texte)}
            </Aller>
          ))}
        </nav>
        <div className={s.acces}>
          <Aller href={route("CptConnexion")} className={s.connexion}>
            {t("connexion")}
          </Aller>
          <Aller href={route("Inscription")} className={s.essai}>
            {t("essaiGratuit")}
          </Aller>
          <details className={s.repli}>
            <summary aria-label={t("menu")} className={s.bouton}>
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M3 6H19M3 11H19M3 16H19" />
              </svg>
            </summary>
            <div className={s.tiroir}>
              {MENU.map((m) => (
                <Aller key={m.ecran} href={route(m.ecran)}>
                  {t(m.texte)}
                </Aller>
              ))}
              <Aller href={route("Contact")}>{t("contact")}</Aller>
              <Aller href={route("CptConnexion")}>{t("connexion")}</Aller>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

const document = (nom: DocumentLegal) => route("Legal", { document: nom });

export function PiedPublic() {
  const t = useTranslations("commun.public");
  return (
    <footer className={s.pied}>
      <div className={s.colonnes}>
        <div className={s.marque}>
          <strong className={s.marqueNom}>{t("nom")}</strong>
          <p className={s.marqueTexte}>{t("presentation")}</p>
        </div>
        <div>
          <strong>{t("produit")}</strong>
          <Aller href={route("Fonctionnalites")}>{t("fonctionnalites")}</Aller>
          <Aller href={route("SitJeux")}>{t("essayerJeux")}</Aller>
          <Aller href={route("Tarifs")}>{t("tarifs")}</Aller>
          <Aller href={route("Inscription")}>{t("essaiGratuit")}</Aller>
        </div>
        <div>
          <strong>{t("pourVous")}</strong>
          <Aller href={route("SitEnseignants")}>{t("enseignants")}</Aller>
          <Aller href={route("SitFamilles")}>{t("familles")}</Aller>
          <Aller href={route("SitEcoles")}>{t("ecoles")}</Aller>
          <Aller href={route("SitAide")}>{t("aide")}</Aller>
        </div>
        <div>
          <strong>{t("nom")}</strong>
          <Aller href={route("APropos")}>{t("aPropos")}</Aller>
          <Aller href={route("Contact")}>{t("contact")}</Aller>
          <Aller href={document("methode")}>{t("methode")}</Aller>
          <Aller href={document("accessibilite")}>{t("accessibilite")}</Aller>
        </div>
        <div>
          <strong>{t("confiance")}</strong>
          <Aller href={document("confidentialite")}>{t("confidentialite")}</Aller>
          <Aller href={document("enfants")}>{t("protectionEnfants")}</Aller>
          <Aller href={document("ia")}>{t("usageIA")}</Aller>
          <Aller href={document("conditions")}>{t("conditions")}</Aller>
        </div>
      </div>
      <div className={s.bas}>
        {t("engagement")} <Aller href={route("SitStatut")}>{t("etatService")}</Aller>
      </div>
    </footer>
  );
}

/**
 * Écran de l'application montré en réduction, dessiné en 1280 px de large.
 * `site` : pages publiques (0,5 puis 0,4 et 0,272), non cliquable. `heros` et `grand` : page d'accueil, jouable.
 */
export function Apercu({ format = "site", hauteur = 800, className, children }: { format?: "site" | "heros" | "grand"; hauteur?: number; className?: string; children: ReactNode }) {
  return (
    <div data-apercu="" className={cx(s.apercu, s[format], className)} style={{ "--h": `${hauteur}px` }}>
      <div inert={format === "site"}>{children}</div>
    </div>
  );
}
