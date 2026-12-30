import { messages } from "@/messages";
import { route } from "@/routes";

/** Les douze articles, par carte du centre d'aide. */
export const GROUPES = {
  commencer: ["creer-une-classe", "accord-des-parents", "imprimer-les-cartes"],
  jeux: ["cours-en-jeu", "corriger-une-proposition", "jouer-sans-appareil"],
  compte: ["changer-de-carte", "arreter-un-abonnement", "obtenir-un-recu"],
  vie: ["supprimer-un-compte-eleve", "recevoir-les-donnees", "signaler-un-contenu"],
} as const;
export type Article = (typeof GROUPES)[keyof typeof GROUPES][number];
export const ARTICLES = Object.values(GROUPES).flat() as [Article, ...Article[]];
export const estArticle = (v: string): v is Article => (ARTICLES as string[]).includes(v);

/** Où mène le bouton de chaque article. Une page privée demande d'abord la connexion, puis y revient. */
export const ACTIONS: Record<Article, string> = {
  "creer-une-classe": route("PrfNouvelle"),
  "accord-des-parents": route("PrfAccueil"),
  "imprimer-les-cartes": route("PrfAccueil"),
  "cours-en-jeu": route("StudioIA"),
  "corriger-une-proposition": route("CoursIA"),
  "jouer-sans-appareil": route("PrfMateriel"),
  "changer-de-carte": route("AboGestion"),
  "arreter-un-abonnement": route("AboGestion"),
  "obtenir-un-recu": route("AboGestion"),
  "supprimer-un-compte-eleve": route("FamAccueil"),
  "recevoir-les-donnees": route("FamAccueil"),
  "signaler-un-contenu": route("Contact"),
};

export interface Fiche {
  cle: Article;
  titre: string;
  /** Tout ce qui se cherche : titre, introduction, mots proches. */
  texte: string;
}
/** Lu par le serveur. Le navigateur ne reçoit que ce qu'il faut pour chercher. */
export const fichesAide = (): Fiche[] =>
  ARTICLES.map((cle) => {
    const a = messages.site.articles[cle];
    return { cle, titre: a.titre, texte: `${a.titre} ${a.intro} ${a.mots}` };
  });
