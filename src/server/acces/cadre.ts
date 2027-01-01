import "server-only";
import { timingSafeEqual } from "node:crypto";
import { after, connection } from "next/server";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { createElement, type ReactNode } from "react";
import { z } from "zod";
import { avecAdulte, avecEleve, avecEquipe, t, type EspaceAdulte, type Tx } from "@/server/db";
import { noterRefus } from "@/server/securite/alertes";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";
import { enEntretien } from "@/server/securite/drapeaux";
import { connexionPrete, modeLocal, reglages } from "@/server/securite/env";
import { limiter, type ActionLimitee, type Cles } from "@/server/securite/limiter";
import { CHEMINS, cheminInterne } from "./chemins";
import { adulteCourant, confirmationRecente, eleveCourant, type Adulte, type Eleve, type RoleEquipe } from "./identite";
import { visiteCourante, type Visite } from "./visite";

// Le seul moyen d'écrire une action, une route ou une page. Ordre fixe :
// 1. session, 2. droit sur la ligne, 3. validation, 4. limite, 5. opération, 6. journal.
// `tests/base/recensement.test.ts` refuse toute action ou route écrite autrement, ou sans ses trois cas d'attaque.

export type Acces =
  /** Ouvert à tous : dire pourquoi. */
  | { genre: "public"; raison: string }
  | { genre: "eleve" }
  /** `choisi` : l'espace vient du champ ou du paramètre `espace`, puis il est contrôlé. */
  | { genre: "adulte"; espace: EspaceAdulte | "choisi" }
  /** Toute personne adulte connectée, dans n'importe quel espace : son propre compte seulement. */
  | { genre: "connecte" }
  /** `recente` : code à six chiffres entré depuis moins de dix minutes (remboursement, droit, suppression). */
  | { genre: "equipe"; roles: readonly RoleEquipe[]; recente?: boolean }
  /** Membre de l'équipe avant sa double vérification : CptDouble seulement. */
  | { genre: "verification" };

export type QuiAdulte = Adulte & { espace: EspaceAdulte };
export type Qui<A extends Acces> = A extends { genre: "eleve" } ? Eleve : A extends { genre: "adulte" } ? QuiAdulte : A extends { genre: "equipe" | "verification" | "connecte" } ? Adulte : null;
type TxDe<A extends Acces> = A extends { genre: "eleve" | "adulte" | "equipe" | "connecte" } ? Tx : null;

export type Refus = { etat: "session" | "refuse" | "verification" | "confirmation" };
export type Reponse<R> = { etat: "ok"; donnees: R } | Refus | { etat: "invalide"; champs: Record<string, string> } | { etat: "bloque"; attendreSecondes: number } | { etat: "entretien" } | { etat: "erreur"; numero: string };

export interface Ligne<A extends Acces> {
  /** Champ ou paramètre qui porte l'identifiant. */
  champ: string;
  /** Forme de l'identifiant. `slug` : clé courte d'une table de référence, comme `mots` pour un modèle de jeu. Par défaut, un UUID. */
  cle?: "uuid" | "slug";
  /** Lu sous l'identité de la personne. `false` : l'objet n'existe pas pour elle. */
  droit: (tx: Tx, id: string, qui: Qui<A>) => Promise<boolean>;
}

const FORMES_CLE = { uuid: z.uuid(), slug: z.string().max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) } as const;
const lireCle = (l: { cle?: "uuid" | "slug" }, v: unknown) => FORMES_CLE[l.cle ?? "uuid"].safeParse(v);

export const RECENSEMENT = Symbol.for("architect.acces");
export interface Fiche {
  sorte: "action" | "route" | "page";
  nom: string;
  acces: Acces;
  ligne: boolean;
  limite: string | null;
  /** Route appelée par une machine : tâche planifiée ou message signé. */
  machine?: "tache" | "signature";
  /** Reste ouverte pendant l'entretien : pourquoi. */
  entretien?: string;
  /** Aucune connexion de base gardée pendant l'opération. */
  horsTransaction?: boolean;
}
const recenser = <F extends object>(f: F, fiche: Fiche): F => Object.defineProperty(f, RECENSEMENT, { value: fiche });

// ---------------------------------------------------------------- Mode entretien

/**
 * Le service est-il en pause pour cette demande ? Jamais pour :
 * - une porte de l'équipe (`equipe`, `verification`) : c'est par là que le drapeau se retire. Son propre contrôle d'accès reste entier ;
 * - une porte qui dit pourquoi elle reste ouverte (`entretien`) : connexion, déconnexion, état du service ;
 * - un membre de l'équipe déjà entré, double vérification faite, où qu'il aille.
 * Les portes de l'équipe ne lisent même pas le drapeau : une valeur abîmée ne peut pas l'enfermer dehors.
 */
async function enPause(d: { acces: Acces; entretien?: string }): Promise<boolean> {
  if (d.acces.genre === "equipe" || d.acces.genre === "verification" || d.entretien) return false;
  if (!(await enEntretien())) return false;
  const s = await adulteCourant();
  return !(s.etat === "ouverte" && s.adulte.roles.length > 0 && s.adulte.mfaLe !== null);
}
/** Durée conseillée avant de réessayer. */
const PAUSE_SECONDES = 300;

// ---------------------------------------------------------------- 1. Session et rôle

const FORME_ESPACE = z.enum(["enseignant", "famille", "ecole"]);

async function reconnaitre(acces: Acces, brut: Record<string, unknown>): Promise<{ ok: true; qui: Eleve | Adulte | QuiAdulte | null } | (Refus & { ok: false; fermee?: boolean })> {
  if (acces.genre === "public") return { ok: true, qui: null };
  if (acces.genre === "eleve") {
    const qui = await eleveCourant();
    return qui ? { ok: true, qui } : { ok: false, etat: (await adulteCourant()).etat === "ouverte" ? "refuse" : "session" };
  }
  const s = await adulteCourant();
  if (s.etat !== "ouverte") return { ok: false, etat: (await eleveCourant()) ? "refuse" : "session", fermee: s.etat === "fermee" };
  const a = s.adulte;
  if (acces.genre === "verification") return a.roles.length ? { ok: true, qui: a } : { ok: false, etat: "refuse" };
  // L'équipe n'ouvre rien, pas même son espace enseignant, avant sa double vérification.
  if (a.roles.length && !a.mfaLe) return { ok: false, etat: "verification" };
  if (acces.genre === "connecte") return { ok: true, qui: a };
  if (acces.genre === "equipe") {
    if (!a.roles.some((r) => acces.roles.includes(r))) return { ok: false, etat: "refuse" };
    if (acces.recente && !confirmationRecente(a)) return { ok: false, etat: "confirmation" };
    return { ok: true, qui: a };
  }
  const voulu = acces.espace === "choisi" ? FORME_ESPACE.safeParse(brut.espace).data : acces.espace;
  return voulu && a.espaces.includes(voulu) ? { ok: true, qui: { ...a, espace: voulu } } : { ok: false, etat: "refuse" };
}

/** Une transaction sous l'identité de la personne : la base refait le contrôle ligne par ligne. */
function sousIdentite<T>(acces: Acces, qui: Eleve | Adulte | QuiAdulte | null, faire: (tx: Tx | null) => Promise<T>): Promise<T> {
  if (acces.genre === "eleve") return avecEleve((qui as Eleve).eleveId, faire);
  if (acces.genre === "adulte") return avecAdulte({ userId: (qui as QuiAdulte).userId, espace: (qui as QuiAdulte).espace }, faire);
  if (acces.genre === "connecte") return avecAdulte({ userId: (qui as Adulte).userId, espace: (qui as Adulte).espaces[0] ?? "famille" }, faire);
  if (acces.genre === "equipe") return avecEquipe({ userId: (qui as Adulte).userId }, faire);
  return faire(null);
}

// ---------------------------------------------------------------- 2 à 6, communs aux actions et aux routes

export type LimiteAction<E, Q> =
  | { [A in ActionLimitee]: { action: A; cles: (c: { entree: E; qui: Q; visite: Visite }) => Cles<A> } }[ActionLimitee]
  /** L'opération appelle elle-même `limiter`, parce que ses clés dépendent de ce qu'elle lit. Dire laquelle. */
  | { interne: ActionLimitee };

interface Trace {
  action: string;
  motif?: string;
  cible?: { genre: string; id: string };
  avant?: Record<string, unknown>;
  apres?: Record<string, unknown>;
}

export interface Contexte<A extends Acces, E> {
  tx: TxDe<A>;
  qui: Qui<A>;
  entree: E;
  visite: Visite;
  /** La demande complète, pour une route seulement. Son corps est déjà lu : `entree` le contient. */
  demande?: Request;
  /** Après la réponse et après l'écriture en base : courriels, journal des connexions. */
  ensuite: (faire: () => Promise<void>) => void;
}

interface Commun<A extends Acces, S extends z.ZodType, R> {
  /** `lot.verbe`, unique : c'est aussi la clé de ses tests. */
  nom: string;
  acces: A;
  entree: S;
  ligne?: Ligne<A>;
  /** Sans précision : 120 écritures par minute et par session. Obligatoire pour une action publique. */
  limite?: LimiteAction<z.output<S>, Qui<A>>;
  /** La porte reste ouverte pendant l'entretien : dire pourquoi. Les portes de l'équipe et des machines le sont toujours. */
  entretien?: string;
  /**
   * L'opération appelle un service lent (Stripe) : elle ne garde aucune connexion de base pendant ce temps, et `tx` est `null`.
   * L'ordre ne change pas. Le droit sur la ligne se lit dans une transaction courte, fermée avant la validation.
   * Pour écrire sous l'identité de la personne, l'opération rend `dansTransaction(…)` : ce dernier geste et le journal sont écrits ensemble, ou pas du tout.
   */
  horsTransaction?: boolean;
  operation: (c: Contexte<A, z.output<S>>) => Promise<R | DernierGeste<A, R>>;
  /** Actions sensibles : qui, quoi, motif, avant et après. */
  journal?: (c: { entree: z.output<S>; qui: Qui<A> }, resultat: R) => Trace | null;
}

const GESTE = Symbol("geste");
interface DernierGeste<A extends Acces, R> {
  readonly [GESTE]: (tx: TxDe<A>) => Promise<R>;
}
/** À rendre par une opération `horsTransaction`. */
export const dansTransaction = <A extends Acces, R>(faire: (tx: TxDe<A>) => Promise<R>): DernierGeste<A, R> => ({ [GESTE]: faire });
const estGeste = <A extends Acces, R>(v: R | DernierGeste<A, R>): v is DernierGeste<A, R> => typeof v === "object" && v !== null && GESTE in v;

const champsFaux = (e: z.ZodError): Record<string, string> => Object.fromEntries(e.issues.map((i) => [i.path.join(".") || "_", i.message]));

/** Clé de compteur d'une personne : sa session, sinon son réseau. */
const cleSession = (qui: Eleve | Adulte | null, v: Visite) => (qui && "sessionId" in qui ? qui.sessionId : qui && "eleveId" in qui ? qui.eleveId : v.reseau.cle);

async function executer<A extends Acces, S extends z.ZodType, R>(d: Commun<A, S, R>, brut: Record<string, unknown>, v: Visite, demande?: Request, machine = false): Promise<Reponse<R>> {
  const suites: (() => Promise<void>)[] = [];
  try {
    if (!machine && (await enPause(d))) return { etat: "entretien" };
    const session = await reconnaitre(d.acces, brut);
    if (!session.ok) {
      if (session.etat === "refuse") await noterRefus();
      return { etat: session.etat };
    }
    const qui = session.qui as Qui<A>;
    // Les cinq étapes, écrites une seule fois : seule change la transaction qui les porte.
    const droit = async (tx: Tx | null): Promise<boolean> => {
      if (!d.ligne) return true;
      const id = lireCle(d.ligne, brut[d.ligne.champ]);
      return Boolean(tx && id.success && (await d.ligne.droit(tx, id.data, qui)));
    };
    const admettre = async (): Promise<{ refus: Exclude<Reponse<never>, { etat: "ok" }> } | { entree: z.output<S> }> => {
      const lu = d.entree.safeParse(brut);
      if (!lu.success) return { refus: { etat: "invalide", champs: champsFaux(lu.error) } };
      const entree = lu.data;
      if (!d.limite || "action" in d.limite) {
        const l = d.limite ? await limiter(d.limite.action, d.limite.cles({ entree, qui, visite: v }) as Cles<ActionLimitee>) : await limiter("ecriture", { session: cleSession(session.qui, v) });
        if (!l.autorise) {
          v.poser("pause", String(Date.now() + l.attendreSecondes * 1000));
          return { refus: { etat: "bloque", attendreSecondes: l.attendreSecondes } };
        }
      }
      return { entree };
    };
    const operer = (tx: Tx | null, entree: z.output<S>) => d.operation({ tx: tx as TxDe<A>, qui, entree, visite: v, demande, ensuite: (f) => void suites.push(f) });
    const noter = async (tx: Tx | null, entree: z.output<S>, donnees: R): Promise<void> => {
      const trace = d.journal?.({ entree, qui }, donnees);
      if (trace && tx && session.qui && "userId" in session.qui) {
        await tx.insert(t.auditLog).values({ actorKind: d.acces.genre === "equipe" ? "equipe" : "adulte", actorId: session.qui.userId, action: trace.action, reason: trace.motif, targetKind: trace.cible?.genre, targetId: trace.cible?.id, before: trace.avant, after: trace.apres, requestId: v.requete.slice(0, 80) });
      }
    };
    const finir = async (tx: Tx | null, entree: z.output<S>, rendu: R | DernierGeste<A, R>): Promise<Reponse<R>> => {
      const donnees = estGeste(rendu) ? await rendu[GESTE](tx as TxDe<A>) : rendu;
      await noter(tx, entree, donnees);
      return { etat: "ok", donnees };
    };
    const sous = <T>(faire: (tx: Tx | null) => Promise<T>) => sousIdentite(d.acces, session.qui, faire);
    let reponse: Reponse<R>;
    if (d.horsTransaction) {
      if (d.ligne && !(await sous(droit))) reponse = { etat: "refuse" };
      else {
        const a = await admettre();
        if ("refus" in a) reponse = a.refus;
        else {
          const rendu = await operer(null, a.entree);
          reponse = estGeste(rendu) || d.journal ? await sous((tx) => finir(tx, a.entree, rendu)) : { etat: "ok", donnees: rendu };
        }
      }
    } else {
      reponse = await sous(async (tx): Promise<Reponse<R>> => {
        if (!(await droit(tx))) return { etat: "refuse" };
        const a = await admettre();
        return "refus" in a ? a.refus : finir(tx, a.entree, await operer(tx, a.entree));
      });
    }
    if (reponse.etat === "refuse") await noterRefus();
    if (reponse.etat === "ok") for (const f of suites) plusTard(f);
    return reponse;
  } catch (e) {
    unstable_rethrow(e);
    // Droit refusé par la base : la seconde barrière a servi.
    if (codePostgres(e) === "42501") {
      await noterRefus();
      return { etat: "refuse" };
    }
    const numero = empreinteJeton(nouveauJeton()).slice(0, 8);
    // Ni message ni valeurs : une erreur de Postgres contient les données.
    console.error(`${d.nom} : erreur ${numero}`, e instanceof Error ? e.name : "", codePostgres(e) ?? "");
    return { etat: "erreur", numero };
  }
}

function codePostgres(e: unknown): string | undefined {
  for (let x = e; x && typeof x === "object"; x = "cause" in x ? x.cause : undefined) if ("code" in x && typeof x.code === "string" && /^[0-9A-Z]{5}$/.test(x.code)) return x.code;
  return undefined;
}

/** `after` n'existe que pendant une requête de Next.js. */
function plusTard(f: () => Promise<void>) {
  const protege = () => f().catch((e: unknown) => console.error("Suite d'une action : échec", e instanceof Error ? e.name : ""));
  after(protege);
}

/** Next.js laisse passer une demande sans en-tête `Origin`. Ici, elle est obligatoire et doit être ce site. */
export function origineSure(h: Headers): boolean {
  const origine = h.get("origin");
  if (!origine || !URL.canParse(origine)) return false;
  if (new URL(origine).origin === reglages().APP_URL) return true;
  return modeLocal() && new URL(origine).hostname === "localhost" && new URL(origine).host === h.get("host");
}

// ---------------------------------------------------------------- Actions

const PAGE = Symbol("page");
/** À rendre par une opération pour envoyer la personne ailleurs. */
export const versPage = (chemin: string) => ({ [PAGE]: chemin }) as { readonly [PAGE]: string };
type VersPage = ReturnType<typeof versPage>;
const chemin = (v: unknown): string | null => (v && typeof v === "object" && PAGE in v ? String((v as VersPage)[PAGE]) : null);

interface DefinitionAction<A extends Acces, S extends z.ZodType, R> extends Commun<A, S, R> {
  /** Les refus ouvrent leur écran (EtatSession, CptBloque, EtatRefus) au lieu de revenir au composant. */
  ecrans?: boolean;
}
const ECRANS: Partial<Record<Reponse<unknown>["etat"], string>> = { session: CHEMINS.sessionFermee, bloque: CHEMINS.pause, refuse: CHEMINS.refus, verification: CHEMINS.verification, confirmation: `${CHEMINS.verification}?confirmer=1` };
/**
 * L'écran d'un refus. Après son code, la personne revient à la page d'où elle vient : `x-chemin`, écrit par `proxy.ts`
 * (une action est envoyée à l'adresse de sa page), et seulement si c'est un chemin de `src/routes.ts`. Rien n'est rejoué : elle refait son geste.
 */
function ecranDe(etat: Reponse<unknown>["etat"], v: Visite): string | null {
  const ecran = ECRANS[etat] ?? null;
  if (!ecran || (etat !== "verification" && etat !== "confirmation")) return ecran;
  const suite = cheminInterne(v.entetes.get("x-chemin"));
  return suite && suite !== CHEMINS.verification ? `${ecran}${ecran.includes("?") ? "&" : "?"}suite=${encodeURIComponent(suite)}` : ecran;
}

/** `D` : ce que l'opération peut rendre au composant, sans les départs vers une autre page. */
export type ActionServeur<D> = (...args: unknown[]) => Promise<Reponse<D>>;

/**
 * Une action serveur. S'appelle avec un objet, ou comme `action` d'un formulaire (`useActionState` compris).
 * Les champs `$ACTION…` de React sont écartés.
 */
export function definirAction<A extends Acces, S extends z.ZodType, R>(d: DefinitionAction<A, S, R>): ActionServeur<Exclude<R, VersPage>> {
  if (d.acces.genre === "public" && !d.limite) throw new Error(`${d.nom} : une action publique dit sa limite`);
  const action = async (...args: unknown[]) => {
    const v = await visiteCourante();
    if (!origineSure(v.entetes)) {
      // Sans cette ligne, la personne lit « pas possible avec ce compte » et cherche du mauvais côté.
      console.warn(`Formulaire refusé : le site est ouvert à une autre adresse que APP_URL (${reglages().APP_URL}).`);
      return { etat: "refuse" } as const;
    }
    const r = await executer(d, enObjet(args.at(-1)), v);
    const but = r.etat === "ok" ? chemin(r.donnees) : d.ecrans ? ecranDe(r.etat, v) : null;
    if (but) redirect(but);
    return r as Reponse<Exclude<R, VersPage>>;
  };
  return recenser(action, fiche("action", d));
}

function enObjet(v: unknown): Record<string, unknown> {
  if (v instanceof FormData) {
    const o: Record<string, unknown> = {};
    for (const cle of new Set(v.keys())) if (!cle.startsWith("$ACTION")) o[cle] = v.getAll(cle).length > 1 ? v.getAll(cle) : v.get(cle);
    return o;
  }
  return v && typeof v === "object" && !Array.isArray(v) ? { ...v } : {};
}

const fiche = (sorte: Fiche["sorte"], d: { nom: string; horsTransaction?: boolean; acces: Acces; ligne?: unknown; entretien?: string; limite?: { action: string } | { interne: string } }): Fiche => ({
  sorte,
  nom: d.nom,
  acces: d.acces,
  ligne: Boolean(d.ligne),
  entretien: d.entretien,
  horsTransaction: d.horsTransaction ?? false,
  limite: d.limite ? ("action" in d.limite ? d.limite.action : d.limite.interne) : "ecriture",
});

// ---------------------------------------------------------------- Routes

interface DefinitionRoute<A extends Acces, S extends z.ZodType, R> extends Commun<A, S, R> {
  /** Taille du corps en octets. 1 Mo par défaut. */
  tailleMax?: number;
  /** Tâche planifiée de Vercel : `Authorization: Bearer CRON_SECRET`. À utiliser avec un accès public. */
  tache?: boolean;
  /** Message signé d'un service (Stripe) : pas d'en-tête Origin. Contrôler la signature sur `texte` avant tout. */
  signature?: (demande: Request, texte: string) => Promise<boolean>;
}
const CODES: Record<Reponse<unknown>["etat"], number> = { ok: 200, session: 401, verification: 401, confirmation: 401, refuse: 404, invalide: 400, bloque: 429, entretien: 503, erreur: 500 };
const json = (corps: unknown, status: number, plus: Record<string, string> = {}) => Response.json(corps, { status, headers: { "cache-control": "no-store", ...plus } });

/** Une route. L'opération rend des données (JSON) ou une `Response` complète. Objet interdit et objet absent : même 404. */
export function definirRoute<A extends Acces, S extends z.ZodType, R>(d: DefinitionRoute<A, S, R>) {
  if (d.acces.genre === "public" && !d.limite && !d.tache && !d.signature) throw new Error(`${d.nom} : une route publique dit sa limite`);
  const route = async (demande: Request, ctx: { params: Promise<Record<string, string | string[] | undefined>> }): Promise<Response> => {
    const v = await visiteCourante();
    if (d.tache && !porteCleTache(demande.headers)) return json({ etat: "refuse" }, 401);
    const lit = demande.method === "GET" || demande.method === "HEAD";
    let corps: Record<string, unknown> = {};
    if (!lit) {
      if (!d.tache && !d.signature && !origineSure(v.entetes)) return json({ etat: "refuse" }, 403);
      const lu = await lireCorps(demande, d.tailleMax ?? 1_000_000);
      if (lu === null) return json({ etat: "invalide" }, 413);
      if (d.signature) {
        if (!(await d.signature(demande, lu))) return json({ etat: "refuse" }, 400);
        corps = { texte: lu };
      } else {
        const objet = enJson(lu);
        if (!objet) return json({ etat: "invalide" }, 400);
        corps = objet;
      }
    }
    const brut = { ...Object.fromEntries(new URL(demande.url).searchParams), ...corps, ...(await ctx.params) };
    const r = await executer(d, brut, v, demande, Boolean(d.tache || d.signature));
    if (r.etat === "ok") return r.donnees instanceof Response ? r.donnees : json(r.donnees ?? null, 200);
    return json(r.etat === "invalide" ? { etat: r.etat, champs: r.champs } : r, CODES[r.etat], r.etat === "bloque" ? { "retry-after": String(r.attendreSecondes) } : r.etat === "entretien" ? { "retry-after": String(PAUSE_SECONDES) } : {});
  };
  return recenser(route, { ...fiche("route", d), machine: d.tache ? "tache" : d.signature ? "signature" : undefined });
}

function porteCleTache(h: Headers): boolean {
  const cle = reglages().CRON_SECRET;
  if (!cle) return false;
  const [a, b] = [Buffer.from(empreinteJeton(h.get("authorization") ?? "")), Buffer.from(empreinteJeton(`Bearer ${cle}`))];
  return timingSafeEqual(a, b);
}

/** Lit au plus `max` octets, sans croire `Content-Length`. */
async function lireCorps(demande: Request, max: number): Promise<string | null> {
  if (!demande.body) return "";
  const morceaux: Uint8Array[] = [];
  let total = 0;
  const lecteur = demande.body.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) return Buffer.concat(morceaux).toString("utf8");
    total += value.byteLength;
    if (total > max) {
      await lecteur.cancel();
      return null;
    }
    morceaux.push(value);
  }
}
function enJson(texte: string): Record<string, unknown> | null {
  if (!texte) return {};
  try {
    const v: unknown = JSON.parse(texte);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Pages

export interface PropsPage {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}
interface DefinitionPage<A extends Acces> {
  nom: string;
  acces: A;
  /** La page reste ouverte pendant l'entretien : dire pourquoi. */
  entretien?: string;
  /** Page publique sans aucune donnée de la base : elle s'ouvre même si la base est en panne ou absente. Dire pourquoi c'est sans danger. */
  sansBase?: A extends { genre: "public" } ? string : never;
  /** Objet de l'adresse. Interdit ou absent : page introuvable. */
  ligne?: Ligne<A>;
}
export interface ContextePage<A extends Acces> {
  qui: Qui<A>;
  params: Record<string, string>;
  recherche: Record<string, string>;
  visite: Visite;
  /** Lit la base sous l'identité de la personne. */
  lire: <T>(faire: (tx: TxDe<A>) => Promise<T>) => Promise<T>;
}
const simples = (o: Record<string, string | string[] | undefined>) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));

/** Chargés seulement ici : ces écrans n'ont rien à faire dans une action. */
async function ecranPause(eleve: boolean): Promise<ReactNode> {
  if (eleve) return createElement((await import("@/ecrans/eleve/ElvPanne/ElvPanne")).ElvPanne, { pause: true });
  return createElement((await import("@/ecrans/sys/SitPanne/SitPanne")).SitPanne);
}

/** Une page. Le contrôle se fait ici, pas dans `proxy.ts`. */
export function definirPage<A extends Acces>(d: DefinitionPage<A>, rendu: (c: ContextePage<A>) => Promise<ReactNode> | ReactNode) {
  const page = async (props: PropsPage): Promise<ReactNode> => {
    await connection();
    // Un secret ou la base manque : personne ne peut être reconnu, donc rien de privé ne s'ouvre. L'écran de pause, pas une panne.
    if (!d.sansBase && !connexionPrete()) return ecranPause(d.acces.genre === "eleve");
    const [visite, params, recherche] = [await visiteCourante(), simples(await props.params), simples(await props.searchParams)];
    if (d.sansBase ? await enPause(d).catch(() => false) : await enPause(d)) return ecranPause(d.acces.genre === "eleve");
    const s = await reconnaitre(d.acces, params);
    if (!s.ok) {
      if (s.etat === "refuse") await noterRefus();
      if (s.etat === "session" && !s.fermee) {
        if (d.acces.genre === "eleve") redirect(CHEMINS.classe);
        const suite = cheminInterne(visite.entetes.get("x-chemin"));
        redirect(suite ? `${CHEMINS.connexion}?suite=${encodeURIComponent(suite)}` : CHEMINS.connexion);
      }
      redirect(ecranDe(s.etat, visite) ?? CHEMINS.connexion);
    }
    const lire = <T,>(faire: (tx: TxDe<A>) => Promise<T>) => sousIdentite(d.acces, s.qui, (tx) => faire(tx as TxDe<A>));
    if (d.ligne) {
      const { champ, droit } = d.ligne;
      const id = lireCle(d.ligne, params[champ]);
      if (!id.success || !(await sousIdentite(d.acces, s.qui, async (tx) => tx !== null && droit(tx, id.data, s.qui as Qui<A>)))) {
        await noterRefus();
        notFound();
      }
    }
    return rendu({ qui: s.qui as Qui<A>, params, recherche, visite, lire });
  };
  return recenser(page, { ...fiche("page", { ...d, limite: undefined }), limite: null });
}
