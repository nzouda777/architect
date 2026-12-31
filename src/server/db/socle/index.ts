// Les données sans lesquelles l'application ne marche pas : modèles de jeu, notions, textes d'accord, décors, badges, phrases d'équipe, réglages de départ
// et jeux d'Architect. Aucune personne, aucune école. Appliqué par `pnpm db:migrate`, en production aussi.
// Rejouable : on ajoute ce qui manque, on n'écrase jamais une ligne présente, car l'équipe peut l'avoir changée.
// Pour changer une ligne déjà livrée : une migration. Pour un nouveau texte d'accord : une nouvelle version.
import { inArray } from "drizzle-orm";
import * as t from "../schema";
import { ajouter, idStable, type BaseSemis } from "../semis";
import { VERSIONS_ACCORD } from "./accords";
import { JEUX_ARCHITECT, MODELES, NOTIONS, type Jeu } from "./jeux";

export * from "./accords";
export * from "./jeux";

export const socleId = (nom: string): string => idStable("architect-socle", nom);
export const versionModele = (slug: string): string => socleId(`modele:${slug}:1`);
export const versionAccord = (version: number): string => socleId(`accord:${version}`);
const midi = (jour: string) => new Date(`${jour}T12:00:00-05:00`);
/** Date des contenus livrés. */
const LIVRAISON = midi("2026-12-01");

const DECORS = [["erable", "Un érable", 20], ["cloture", "Une clôture", 15], ["drapeau", "Un drapeau", 10], ["chat", "Un chat", 30], ["serre", "Une serre", 60]] as const;
const BADGES = [["premiere-maison", "Première maison"], ["dix-lecons", "10 leçons lues"], ["bon-coequipier", "Bon coéquipier"], ["champion-mots", "Champion des mots"], ["cinq-defis", "5 défis de suite"], ["un-mois", "Un mois entier"]] as const;
/** Les seules phrases qu'un élève peut envoyer à son équipe. */
const PHRASES = [["on-y-va", "On y va !"], ["bien-joue", "Bien joué !"], ["attends-moi", "Attends-moi"], ["idee", "J'ai une idée"]] as const;
/** Les réglages de départ. Protéger d'abord : relecture obligatoire, source affichée, noms bloqués. L'équipe les change ensuite dans l'administration. */
export const REGLAGES: Record<string, unknown> = {
  "ia.liberte": "fidele",
  "ia.programme": "QC",
  "ia.quota_gratuit": 5,
  "ia.quota_pro": 60,
  "ia.alerte_budget": 80,
  // 50 $ par mois : la même valeur prudente que `BUDGET_DEFAUT_CENTS`. L'équipe la règle dans AdminIAReglages.
  "ia.budget_cents": 5000,
  "ia.relecture_obligatoire": true,
  "ia.source_affichee": true,
  "ia.noms_bloques": true,
  "ia.photos": true,
  "courriel.refuser_temporaires": true,
  "courriel.refuser_sans_serveur": true,
  "courriel.unifier_etiquettes": true,
  "arret.inscription": false,
  "arret.ia": false,
  "arret.paiement": false,
  "arret.tournois": false,
};

/** Un jeu, sa première version validée et ses questions. Sert aussi à la démonstration. */
export function lignesJeux(jeux: readonly Jeu[], ids: { jeu: (cle: string) => string; version: (cle: string) => string; ligne: (cle: string, n: number) => string; modele: (slug: string) => string }) {
  return {
    jeux: jeux.map((x) => ({ id: ids.jeu(x.cle), templateSlug: x.modele, title: x.titre, subject: x.matiere, grade: x.annee ?? null, skillSlug: x.notion ?? null, minutes: x.minutes ?? null, origin: x.origine ?? ("manuel" as const), status: "pret" as const, createdAt: LIVRAISON })),
    versions: jeux.map((x) => ({ id: ids.version(x.cle), gameId: ids.jeu(x.cle), version: 1, templateVersionId: ids.modele(x.modele), content: x.contenu ?? {}, validatedAt: LIVRAISON, createdAt: LIVRAISON })),
    lignes: jeux.flatMap((x) => x.lignes.map(([prompt, answer, explanation, choices, teacherTip], i) => ({ id: ids.ligne(x.cle, i), gameVersionId: ids.version(x.cle), position: i + 1, prompt, answer, explanation, choices, teacherTip, validatedAt: LIVRAISON }))),
  };
}
const IDS = { jeu: (cle: string) => socleId(`jeu:${cle}`), version: (cle: string) => socleId(`jeu-version:${cle}`), ligne: (cle: string, n: number) => socleId(`jeu-ligne:${cle}:${n}`), modele: versionModele };

/** Un texte signé ne change pas. Mieux vaut arrêter la mise en ligne que laisser croire à l'équipe que son nouveau texte est publié. */
async function verifierAccords(db: BaseSemis, versions: typeof VERSIONS_ACCORD): Promise<void> {
  const v = t.consentVersions;
  const la = await db.select({ version: v.version, textes: v.texts }).from(v).where(inArray(v.version, versions.map((x) => x.version)));
  for (const x of versions) {
    const publie = la.find((l) => l.version === x.version)?.textes;
    if (!publie || t.PORTEES_ACCORD.some((p) => publie[p] !== x.textes[p])) throw new Error(`Accord : le texte de la version ${x.version} est déjà publié. Ajoutez une version au lieu de le changer.`);
  }
}

/** À appeler dans une transaction, avec le rôle de migration. */
export async function semerSocle(db: BaseSemis, accords: typeof VERSIONS_ACCORD = VERSIONS_ACCORD): Promise<void> {
  await ajouter(db, t.skills, NOTIONS.map(([slug, name, subject], position) => ({ slug, name, subject, position })));
  await ajouter(db, t.gameTemplates, MODELES.map(([slug, name, islandName, subjectsLabel, archipelago, aiNeed, aiLimits], position) => ({ slug, name, islandName, subjectsLabel, archipelago, position, aiNeed, aiLimits, offeredToTeachers: true })));
  await ajouter(db, t.gameTemplateVersions, MODELES.map(([slug]) => ({ id: versionModele(slug), templateSlug: slug, version: 1, status: "en_service" as const, ...(slug === "mots" ? { settings: { lettres: "4 à 8", mots: 8, diagonales: false, indice: true, voix: true } } : {}), publishedAt: LIVRAISON })));
  await ajouter(db, t.consentVersions, accords.map((x) => ({ id: versionAccord(x.version), version: x.version, texts: x.textes, publishedAt: midi(x.publieLe) })));
  await verifierAccords(db, accords);
  await ajouter(db, t.houseCatalog, DECORS.map(([slug, name, bricks], position) => ({ slug, name, bricks, position })));
  await ajouter(db, t.badges, BADGES.map(([slug, name], position) => ({ slug, name, position })));
  await ajouter(db, t.teamPhrases, PHRASES.map(([slug, body], position) => ({ slug, body, position })));
  await ajouter(db, t.platformSettings, Object.entries(REGLAGES).map(([key, value]) => ({ key, value })));
  const j = lignesJeux(JEUX_ARCHITECT, IDS);
  await ajouter(db, t.games, j.jeux);
  await ajouter(db, t.gameVersions, j.versions);
  await ajouter(db, t.gameItems, j.lignes);
}
