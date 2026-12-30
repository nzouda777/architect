import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route } from "@/routes";
import { Aller } from "./Aller";
import { cx } from "./cx";
import { Icone, type NomIcone } from "./Icone";
import { Logo } from "./Logo";
import { Avatar } from "./Personnes";
import { Texte, Titre } from "./Texte";
import s from "./CoqueEspace.module.css";

/** Entrées de menu, nommées par l'écran où elles mènent. */
export type EntreeEnseignant = "PrfAccueil" | "Classe" | "PrfDefis" | "CoursIA" | "Studio" | "Suivi" | "PrfBiblio" | "PrfPlan" | "PrfMessages";
export type EntreeFamille = "FamAccueil" | "FamBilan" | "FamTemps" | "FamMessages" | "FamDonnees" | "AboGestion";
export type EntreeEcole = "EcoAccueil" | "EcoEnseignants" | "EcoClasses" | "EcoRapport" | "EcoLicence" | "EcoDonnees";
export type EntreeAdministration =
  | "Admin" | "AdminUsers" | "AdminEcoles" | "AdminJeux" | "AdminContenus" | "AdminIA"
  | "AdminTournois" | "AdminPaiements" | "AdmSupport" | "AdmAnnonces" | "AdmEquipe" | "AdminJournal";

/** `detail` remplace « Mon compte » sous le nom : « Directeur », « Administratrice ». */
export type Utilisateur = { nom: string; initiales: string; detail?: string };

type Espace =
  /** Sans `classe`, « Mes classes » mène à la création d'une classe. */
  | { espace: "enseignant"; actif?: EntreeEnseignant; classe?: string }
  /** Sans `enfant`, les trois entrées qui parlent de l'enfant sont retirées. */
  | { espace: "famille"; actif?: EntreeFamille; enfant?: { id: string; prenom: string } }
  | { espace: "ecole"; actif?: EntreeEcole }
  /** `visibles` : entrées permises à ce rôle. Sans elle, tout le menu. */
  | { espace: "administration"; actif?: EntreeAdministration; visibles?: readonly EntreeAdministration[] };

type Entree = { cle: string; href: string; icone: NomIcone; texte: string };

function useEntrees(p: Espace): Entree[] {
  const t = useTranslations("commun.menu");
  switch (p.espace) {
    case "enseignant":
      return [
        { cle: "PrfAccueil", href: route("PrfAccueil"), icone: "maison", texte: t("accueil") },
        { cle: "Classe", href: p.classe ? route("Classe", { id: p.classe }) : route("PrfNouvelle"), icone: "groupe", texte: t("mesClasses") },
        { cle: "PrfDefis", href: route("PrfDefis"), icone: "drapeau", texte: t("defis") },
        { cle: "CoursIA", href: route("CoursIA"), icone: "etincelle", texte: t("coursIA") },
        { cle: "Studio", href: route("Studio"), icone: "manette", texte: t("studio") },
        { cle: "Suivi", href: route("Suivi"), icone: "graphique", texte: t("suivi") },
        { cle: "PrfBiblio", href: route("PrfBiblio"), icone: "livre", texte: t("bibliotheque") },
        { cle: "PrfPlan", href: route("PrfPlan"), icone: "calendrier", texte: t("planification") },
        { cle: "PrfMessages", href: route("PrfMessages"), icone: "enveloppe", texte: t("messages") },
      ];
    case "famille": {
      const { enfant } = p;
      return [
        { cle: "FamAccueil", href: route("FamAccueil"), icone: "maison", texte: t("accueil") },
        ...(enfant
          ? ([
              { cle: "FamBilan", href: route("FamBilan", { id: enfant.id }), icone: "graphique", texte: t("bilan", { prenom: enfant.prenom }) },
              { cle: "FamTemps", href: route("FamTemps", { id: enfant.id }), icone: "horloge", texte: t("temps") },
            ] as const)
          : []),
        { cle: "FamMessages", href: route("FamMessages"), icone: "enveloppe", texte: t("messages") },
        ...(enfant ? ([{ cle: "FamDonnees", href: route("FamDonnees", { id: enfant.id }), icone: "bouclier", texte: t("accordDonnees") }] as const) : []),
        { cle: "AboGestion", href: route("AboGestion"), icone: "carteBancaire", texte: t("abonnement") },
      ];
    }
    case "ecole":
      return [
        { cle: "EcoAccueil", href: route("EcoAccueil"), icone: "maison", texte: t("vueEnsemble") },
        { cle: "EcoEnseignants", href: route("EcoEnseignants"), icone: "groupe", texte: t("enseignants") },
        { cle: "EcoClasses", href: route("EcoClasses"), icone: "ecole", texte: t("classes") },
        { cle: "EcoRapport", href: route("EcoRapport"), icone: "graphique", texte: t("rapport") },
        { cle: "EcoLicence", href: route("EcoLicence"), icone: "carteBancaire", texte: t("licence") },
        { cle: "EcoDonnees", href: route("EcoDonnees"), icone: "bouclier", texte: t("renseignements") },
      ];
    case "administration": {
      const { visibles } = p;
      const tout: (Entree & { cle: EntreeAdministration })[] = [
        { cle: "Admin", href: route("Admin"), icone: "maison", texte: t("vueEnsemble") },
        { cle: "AdminUsers", href: route("AdminUsers"), icone: "groupe", texte: t("utilisateurs") },
        { cle: "AdminEcoles", href: route("AdminEcoles"), icone: "ecole", texte: t("ecoles") },
        { cle: "AdminJeux", href: route("AdminJeux"), icone: "manette", texte: t("jeuxModeles") },
        { cle: "AdminContenus", href: route("AdminContenus"), icone: "caseCochee", texte: t("aValider") },
        { cle: "AdminIA", href: route("AdminIA"), icone: "etincelle", texte: t("moteurIA") },
        { cle: "AdminTournois", href: route("AdminTournois"), icone: "trophee", texte: t("tournois") },
        { cle: "AdminPaiements", href: route("AdminPaiements"), icone: "carteBancaire", texte: t("abonnements") },
        { cle: "AdmSupport", href: route("AdmSupport"), icone: "question", texte: t("support") },
        { cle: "AdmAnnonces", href: route("AdmAnnonces"), icone: "cloche", texte: t("annonces") },
        { cle: "AdmEquipe", href: route("AdmEquipe"), icone: "engrenage", texte: t("equipe") },
        { cle: "AdminJournal", href: route("AdminJournal"), icone: "bouclier", texte: t("journal") },
      ];
      return visibles ? tout.filter((e) => visibles.includes(e.cle)) : tout;
    }
  }
}

const COMPTES = { enseignant: "PrfCompte", famille: "FamCompte", ecole: "EcoCompte", administration: "CptDouble" } as const;

type Coque = {
  utilisateur: Utilisateur;
  /** Six écrans (Classe, Ressource, CoursIA, Studio, StudioIA, Suivi) ont un autre fond, une autre hauteur ou une autre marge. */
  className?: string;
  classeContenu?: string;
  children: ReactNode;
};

/** Menu à gauche (en haut sur téléphone) et contenu. */
export function CoqueEspace(props: Espace & Coque) {
  const { espace, actif, utilisateur, className, classeContenu, children } = props;
  const t = useTranslations("commun.menu");
  return (
    <div className={cx(s.coque, className)}>
      <nav aria-label={t(`navigation.${espace}`)} className={cx(s.menu, s[espace])}>
        <div className={s.logo}>
          <Logo />
        </div>
        {useEntrees(props).map((e) => (
          <Aller key={e.cle} href={e.href} aria-current={e.cle === actif ? "page" : undefined} className={s.entree}>
            <Icone nom={e.icone} />
            <span className={s.nom}>{e.texte}</span>
          </Aller>
        ))}
        <Aller href={route(COMPTES[espace])} className={s.compte}>
          <Avatar initiales={utilisateur.initiales} />
          <span>
            <strong className={s.compteNom}>{utilisateur.nom}</strong>
            {utilisateur.detail ?? t("monCompte")}
          </span>
        </Aller>
      </nav>
      <main className={cx(s.contenu, classeContenu)}>{children}</main>
    </div>
  );
}

/** Haut de page d'un espace : lien de retour, titre, phrase, puis actions à droite. */
export function EntetePage({ retour, titre, sousTitre, children }: { retour?: ReactNode; titre: ReactNode; sousTitre?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.entete}>
      <div className={s.enteteTexte}>
        {retour}
        <Titre>{titre}</Titre>
        {sousTitre ? (
          <Texte taille={17} gris>
            {sousTitre}
          </Texte>
        ) : null}
      </div>
      {children}
    </div>
  );
}
