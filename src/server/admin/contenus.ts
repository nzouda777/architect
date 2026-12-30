import "server-only";
import { and, desc, eq, or } from "drizzle-orm";
import type { DonneesRelecture } from "@/ecrans/admin/AdmRelecture/AdmRelecture";
import { CONTROLES, type Avis, type Controle, type Decision } from "@/ecrans/admin/AdmRelecture/avis";
import { MATIERES } from "@/ecrans/prof-b/contrats";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { dateLongue } from "@/i18n/echeance";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { lireFicheJeu } from "@/server/prof-b/fiches";
import { nomsDe, texte } from "./commun";

// Relire un contenu partagé. Une décision vaut pour ce que la personne a lu : l'heure de la demande dit laquelle.

const b = t.libraryItems;
const l = (cle: string, v?: Record<string, string | number>) => texte(`AdmRelecture.${cle}` as never, v as never) as string;
const signalements = (tx: Tx, id: string, jeu: string) => {
  const r = t.reports;
  return tx.select({ id: r.id, raison: r.reason }).from(r).where(and(eq(r.status, "ouvert"), or(and(eq(r.targetKind, "bibliotheque"), eq(r.targetId, id)), and(eq(r.targetKind, "jeu"), eq(r.targetId, jeu))))).orderBy(r.createdAt, r.id);
};
/** À décider : une demande en attente, ou un contenu publié que quelqu'un a signalé. */
const ouvert = (etat: string, alertes: number) => etat === "en_attente" || (etat === "publie" && alertes > 0);

async function derniereDecision(tx: Tx, id: string): Promise<DonneesRelecture["decide"]> {
  const [r] = await tx.select({ decision: t.reviews.decision, par: t.reviews.reviewerId, le: t.reviews.createdAt, commentaire: t.reviews.comment }).from(t.reviews).where(eq(t.reviews.libraryItemId, id)).orderBy(desc(t.reviews.createdAt), desc(t.reviews.id)).limit(1);
  if (!r) return null;
  return { decision: r.decision, par: (r.par && (await nomsDe(tx, [r.par])).get(r.par)) || l("collegue"), le: dateLongue(r.le), commentaire: r.commentaire };
}

export async function lireRelecture(tx: Tx, qui: Adulte, id: string): Promise<DonneesRelecture> {
  const g = t.games;
  const [x] = await tx.select({ jeu: g.id, titre: g.title, modele: g.templateSlug, annee: g.grade, matiere: g.subject, auteur: b.authorLabel, but: b.purpose, etat: b.status, de: b.sharedBy, envoye: b.submittedAt }).from(b).innerJoin(g, eq(g.id, b.gameId)).where(eq(b.id, id));
  if (!x) throw new Error("Contenu introuvable après le contrôle");
  const [fiche, alertes] = [await lireFicheJeu(tx, x.jeu), await signalements(tx, id, x.jeu)];
  const matiere = MATIERES.includes(x.matiere) ? l(`matieres.${x.matiere}`) : "";
  return {
    id,
    titre: x.titre,
    partage: [l("partage", { auteur: x.auteur }), ...(x.annee ? [l("annee", { n: x.annee })] : []), matiere].filter(Boolean).join(", "),
    but: x.but,
    mots: x.modele === "mots",
    nombre: fiche?.lignes.length ?? 0,
    annee: x.annee,
    lignes: (fiche?.lignes ?? []).map((y) => ({ ...(x.modele === "mots" ? { un: y.reponse, deux: y.question } : { un: y.question, deux: y.reponse }), plus: [...(y.choix ? [l("choix", { choix: y.choix.join(" · ") })] : []), ...(y.explication ? [y.explication] : [])] })),
    commun: [...(fiche?.categories ?? []), ...(fiche?.cases ?? [])],
    jouer: cheminJeu(x.modele, { jeu: x.jeu }),
    vu: x.envoye.toISOString(),
    signalements: alertes.map((a) => a.raison),
    sienne: x.de === qui.userId,
    publie: x.etat === "publie",
    decide: ouvert(x.etat, alertes.length) ? null : ((await derniereDecision(tx, id)) ?? { decision: null, par: "", le: "", commentaire: null }),
  };
}

export interface DecisionVoulue {
  contenu: string;
  decision: Decision;
  controles: Record<Controle, boolean>;
  avis: Record<string, Avis>;
  commentaire: string;
  vu: Date;
}
type Issue = { etat: "fait"; decision: Decision; avant: string; auteur: { courriel: string } | null; titre: string; jeu: string; texte: string | null; avis: string } | { etat: "deja"; par: string } | { etat: "change" | "sienne" | "incomplet" | "vide" };

/** Le contenu est verrouillé le temps de la décision : la seconde personne attend, puis apprend que c'est fait. */
export async function decider(tx: Tx, qui: Adulte, d: DecisionVoulue): Promise<Issue> {
  const [x] = await tx.select({ jeu: b.gameId, etat: b.status, de: b.sharedBy, envoye: b.submittedAt }).from(b).where(eq(b.id, d.contenu)).for("update");
  if (!x) throw new Error("Contenu introuvable après le contrôle");
  if (x.de === qui.userId) return { etat: "sienne" };
  const alertes = await signalements(tx, d.contenu, x.jeu);
  if (!ouvert(x.etat, alertes.length)) return { etat: "deja", par: (await derniereDecision(tx, d.contenu))?.par ?? l("collegue") };
  if (x.envoye.getTime() !== d.vu.getTime()) return { etat: "change" };
  const fiche = await lireFicheJeu(tx, x.jeu);
  const lignes = fiche?.lignes ?? [];
  const notes = Object.entries(d.avis).filter(([n]) => Number(n) <= lignes.length);
  if (d.decision === "publie") {
    if (!lignes.length) return { etat: "vide" };
    if (!CONTROLES.every((c) => d.controles[c]) || notes.some(([, a]) => a === "faux")) return { etat: "incomplet" };
  }
  // L'auteur ne lit que le commentaire : les lignes à revoir y sont écrites aussi.
  const mots = fiche?.modele === "mots";
  const aRevoir = notes.filter(([, a]) => a !== "exact").map(([n, a]) => l("ligneNotee", { ligne: (mots ? lignes[Number(n) - 1]?.reponse : lignes[Number(n) - 1]?.question) ?? n, avis: l(`avisDe.${a}`) }));
  const complet = [d.commentaire, ...aRevoir].filter(Boolean).join("\n") || null;
  const id = (await tx.insert(t.reviews).values({ libraryItemId: d.contenu, reviewerId: qui.userId, decision: d.decision, checklist: d.controles, itemNotes: Object.fromEntries(notes.map(([n, a]) => [n, l(`avisDe.${a}`)])), comment: complet }).returning({ id: t.reviews.id }))[0]!.id;
  await tx.update(b).set({ status: d.decision, ...(d.decision === "publie" ? (x.etat === "publie" ? {} : { publishedAt: new Date() }) : { publishedAt: null }) }).where(eq(b.id, d.contenu));
  for (const a of alertes) await tx.update(t.reports).set({ status: "traite", handledBy: qui.userId }).where(and(eq(t.reports.id, a.id), eq(t.reports.status, "ouvert")));
  const [auteur] = x.de ? await tx.select({ courriel: t.users.email, etat: t.users.status }).from(t.users).where(eq(t.users.id, x.de)) : [];
  // Un contenu laissé en place après un signalement ne change rien pour son auteur.
  const prevenir = auteur?.etat === "actif" && !(x.etat === "publie" && d.decision === "publie");
  return { etat: "fait", decision: d.decision, avant: x.etat, auteur: prevenir ? { courriel: auteur.courriel } : null, titre: fiche?.titre ?? "", jeu: x.jeu, texte: complet, avis: id };
}
