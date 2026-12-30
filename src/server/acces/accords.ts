import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { avecAdulte, baseAuth, sansIdentite, t, uuidV7, type Tx } from "@/server/db";
import { empreinteJeton, estJeton, nouveauJeton } from "@/server/securite/empreintes";
import { limiter } from "@/server/securite/limiter";
import { adressePage, ecrire } from "./courriels";
import { lireAdulte, type Adulte } from "./identite";
import { entrerParPreuve, refuserEssai, type Bloque, type LienOuvert } from "./liens";
import { texteAccord } from "./textes-accord";
import type { Visite } from "./visite";

export interface DemandeAccord {
  prenom: string;
  classe: string | null;
  ecole: string | null;
  enseignant: string | null;
  version: number;
  statut: "envoyee" | "acceptee" | "refusee";
  /** Texte exact de la version signée, tel que gardé dans `consent_versions`, avec le nom de sa classe. */
  textes: { compte: string; tournois: string; partage: string };
}

const empreinteAccord = (v: Visite): string | null => {
  const j = v.lire("accord");
  return j && estJeton(j) ? empreinteJeton(j) : null;
};

/** Sort le jeton du fragment de l'adresse et le garde dans un témoin illisible par la page. */
export async function ouvrirDemande(v: Visite, jeton: string): Promise<{ etat: "ouverte" } | { etat: "morte" } | Bloque> {
  const empreinte = estJeton(jeton) ? empreinteJeton(jeton) : "invalide";
  const l = await limiter("accord.reponse", { jeton: empreinte, reseau: v.reseau.cle });
  if (!l.autorise) return refuserEssai(v, l, { espace: "famille" });
  v.poser("accord", jeton.slice(0, 100));
  if (await lireDemande(v)) return { etat: "ouverte" };
  v.effacer("accord");
  return { etat: "morte" };
}

export async function lireDemande(v: Visite): Promise<DemandeAccord | null> {
  const e = empreinteAccord(v);
  if (!e) return null;
  const r = await baseAuth().execute<Omit<DemandeAccord, "textes">>(sql`select prenom, classe, ecole, enseignant, version, statut from connexion.accord_par_jeton(${e})`);
  const d = r.rows[0];
  if (!d) return null;
  const [version] = await sansIdentite((tx) => tx.select({ textes: t.consentVersions.texts }).from(t.consentVersions).where(eq(t.consentVersions.version, d.version)));
  return version ? { ...d, textes: { compte: texteAccord(version.textes.compte, d.classe), tournois: texteAccord(version.textes.tournois, d.classe), partage: texteAccord(version.textes.partage, d.classe) } } : null;
}

export interface ReponseAccord {
  compte: boolean;
  tournois: boolean;
  partage: boolean;
  signataire: string;
}

const versionSignee = (d: DemandeAccord, r: ReponseAccord) => (["compte", "tournois", "partage"] as const).map((p) => `${r[p] ? "Accepté" : "Refusé"} : ${d.textes[p]}`).join("\n");

/** Donne l'accord, point par point. Une demande ne sert qu'une fois, même envoyée deux fois en même temps. */
export async function donnerAccord(v: Visite, r: ReponseAccord): Promise<{ etat: "donne"; finir: () => Promise<void> } | { etat: "deja" } | { etat: "compte_requis" }> {
  const e = empreinteAccord(v);
  const d = await lireDemande(v);
  if (!e || !d) return { etat: "deja" };
  if (!r.compte) return { etat: "compte_requis" };
  const courriel = await courrielAccord(e);
  const qui = await parentConnecte(v, courriel);
  const fait = (await baseAuth().execute<{ ok: boolean }>(sql`select connexion.repondre_accord(${e}, ${r.signataire}, true, ${r.tournois}, ${r.partage}, ${qui?.userId ?? null}::uuid) as ok`)).rows[0]?.ok;
  if (!fait) return { etat: "deja" };
  return {
    etat: "donne",
    finir: async () => {
      const date = new Intl.DateTimeFormat("fr-CA", { dateStyle: "long", timeZone: "America/Toronto" }).format(new Date());
      if (courriel) await ecrire("accord", courriel, { date, version: d.version, points: versionSignee(d, r), signataire: r.signataire, adresse: adressePage("/famille") }, `accord-${e}`);
    },
  };
}

/** Refus : les renseignements saisis et le courriel sont effacés, l'enseignant est prévenu sans explication. */
export async function refuserAccord(v: Visite): Promise<boolean> {
  const e = empreinteAccord(v);
  if (!e) return false;
  return Boolean((await baseAuth().execute<{ ok: boolean }>(sql`select connexion.refuser_accord(${e}) as ok`)).rows[0]?.ok);
}
export async function rouvrirAccord(v: Visite): Promise<boolean> {
  const e = empreinteAccord(v);
  return e ? Boolean((await baseAuth().execute<{ ok: boolean }>(sql`select connexion.rouvrir_accord(${e}) as ok`)).rows[0]?.ok) : false;
}

const courrielAccord = async (e: string) => (await baseAuth().execute<{ c: string | null }>(sql`select connexion.courriel_accord(${e}) as c`)).rows[0]?.c ?? null;
async function parentConnecte(v: Visite, courriel: string | null): Promise<Adulte | null> {
  const s = await lireAdulte(v);
  return s.etat === "ouverte" && s.adulte.courriel === courriel ? s.adulte : null;
}

/** « Ouvrir l'espace famille » : rattache l'enfant au parent. Le jeton reçu par courriel prouve l'adresse d'un compte neuf ; un compte existant demande un lien. */
export async function ouvrirEspaceFamille(v: Visite): Promise<LienOuvert | { etat: "rattache" } | { etat: "compte_existant"; courriel: string } | { etat: "recommencer" }> {
  const e = empreinteAccord(v);
  const d = await lireDemande(v);
  const courriel = e ? await courrielAccord(e) : null;
  if (!e || !courriel || d?.statut !== "acceptee") return { etat: "recommencer" };
  const connecte = await parentConnecte(v, courriel);
  if (connecte) {
    await rattacher(connecte.userId, e);
    return { etat: "rattache" };
  }
  const signataire = (await baseAuth().execute<{ n: string | null }>(sql`select connexion.signataire_accord(${e}) as n`)).rows[0]?.n;
  const r = await entrerParPreuve(v, { courriel, nom: signataire ?? "", espaces: ["famille"], voulu: "famille", suite: null });
  if (r.etat === "compte_existant") return { etat: "compte_existant", courriel };
  if (r.etat === "entre") {
    const s = await lireAdulte(v);
    if (s.etat === "ouverte") await rattacher(s.adulte.userId, e);
  }
  return r;
}
const rattacher = (userId: string, e: string) => avecAdulte({ userId, espace: "famille" }, (tx) => tx.execute(sql`select app.rattacher_enfant(${e})`));

export interface NouvelEnfant {
  prenom: string;
  annee: number;
  code: string | null;
}
/** Un parent connecté ajoute son enfant. L'accord suit tout de suite : sans lui, l'enfant n'entre nulle part. */
export async function ajouterEnfant(tx: Tx, v: Visite, parent: Adulte, enfant: NouvelEnfant): Promise<{ etat: "ajoute" } | { etat: "code_inconnu" }> {
  const id = uuidV7();
  await tx.insert(t.students).values({ id, firstName: enfant.prenom, lastInitial: "", grade: enfant.annee, origin: "famille", createdBy: parent.userId });
  await tx.insert(t.guardianships).values({ userId: parent.userId, studentId: id, isPrimary: true });
  if (enfant.code) {
    const r = await tx.execute<{ classe: string | null }>(sql`select app.rejoindre_classe(${enfant.code}, ${id}::uuid) as classe`);
    if (!r.rows[0]?.classe) return { etat: "code_inconnu" };
  }
  const jeton = nouveauJeton();
  await tx.execute(sql`select app.demander_accord(${id}::uuid, ${empreinteJeton(jeton)})`);
  v.poser("accord", jeton);
  return { etat: "ajoute" };
}

export type Portee = "compte" | "tournois" | "partage";
/**
 * Un parent change un point de son accord, dans FamDonnees. On ajoute une ligne, on n'efface jamais l'ancienne.
 * Retirer « compte » ferme les sessions de l'enfant tout de suite : la base relit l'accord à chaque demande.
 * La version signée est la plus récente : c'est le texte que la personne a sous les yeux.
 */
export async function changerAccord(tx: Tx, parent: Adulte, eleveId: string, portee: Portee, accorde: boolean): Promise<{ etat: "change" } | { etat: "compte_requis" }> {
  const [version] = await tx.select({ id: t.consentVersions.id }).from(t.consentVersions).orderBy(desc(t.consentVersions.version)).limit(1);
  if (!version) throw new Error("Aucune version d'accord");
  if (accorde && portee !== "compte") {
    const [compte] = await tx.select({ oui: t.consents.granted }).from(t.consents).where(and(eq(t.consents.studentId, eleveId), eq(t.consents.scope, "compte"))).orderBy(desc(t.consents.signedAt), desc(t.consents.id)).limit(1);
    if (!compte?.oui) return { etat: "compte_requis" };
  }
  // Sans compte, plus rien n'est permis : les deux autres points tombent avec lui.
  const portees: Portee[] = !accorde && portee === "compte" ? ["compte", "tournois", "partage"] : [portee];
  await tx.insert(t.consents).values(portees.map((scope) => ({ studentId: eleveId, versionId: version.id, scope, granted: accorde, signerName: parent.nom, signerUserId: parent.userId })));
  return { etat: "change" };
}
