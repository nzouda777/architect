import type { LigneLue } from "@/server/fichiers/tableur";

// Lire et vérifier une liste d'école. Fonctions pures : ni base, ni réseau. On garde le prénom, une initiale, la classe et l'enseignant,
// jamais le reste du fichier (nom complet, code permanent, courriel).

export type Probleme = "prenom_manquant" | "classe_inconnue" | "enseignant_inconnu" | "doublon" | "eleve_connu";
export interface LigneImport {
  numero: number;
  prenom: string;
  initiale: string;
  classe: string;
  enseignant: string | null;
  /** Réponse de la direction : `NOUVEAU`, ou la place actuelle de l'élève reconnu. Vide : pas encore choisi. */
  connu?: string;
}
const cle = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

const COLONNES: Record<"prenom" | "initiale" | "classe" | "enseignant", RegExp> = {
  prenom: /^prenoms?$/,
  initiale: /^(initiales?( du nom)?|nom|nom de famille)$/,
  classe: /^(classe|groupe)$/,
  enseignant: /^(enseignante?|enseignants?|professeure?|titulaire)$/,
};
const PRENOM = /^[\p{L}\p{M}' ’-]{1,40}$/u;
/** Prénom propre, ou vide : un courriel ou un numéro tapé au mauvais endroit n'est pas gardé. */
export const nettoyerPrenom = (s: string): string => (PRENOM.test(s.trim()) && /\p{L}/u.test(s) ? s.trim().replace(/’/g, "'") : "");
/** « Keïta » et « K » donnent « K. ». « Pe. » reste « Pe. » : c'est déjà une initiale, écrite pour distinguer deux élèves. */
export function nettoyerInitiale(s: string): string {
  const lettres = [...s.normalize("NFC").replace(/[^\p{L}.]/gu, "")];
  const garde = lettres.filter((c) => c !== ".");
  if (!garde.length) return "";
  const deux = garde.length === 2 && lettres.at(-1) === ".";
  return `${garde[0]!.toUpperCase()}${deux ? garde[1]!.toLowerCase() : ""}.`;
}

/** Rend `null` s'il manque la colonne du prénom, de l'initiale ou de la classe. */
export function reconnaitreLignes(lignes: readonly LigneLue[]): LigneImport[] | null {
  for (const [rang, entete] of lignes.slice(0, 10).entries()) {
    const noms = entete.cellules.map(cle);
    const place = (c: keyof typeof COLONNES) => noms.findIndex((n) => COLONNES[c].test(n));
    const [p, c, e] = [place("prenom"), place("classe"), place("enseignant")];
    // La colonne « Initiale » passe avant « Nom », s'il y a les deux.
    const i = noms.findIndex((n) => n.startsWith("initiale")) >= 0 ? noms.findIndex((n) => n.startsWith("initiale")) : place("initiale");
    if (p < 0 || i < 0 || c < 0) continue;
    return lignes.slice(rang + 1).map((l) => ({
      numero: l.numero,
      prenom: nettoyerPrenom(l.cellules[p] ?? ""),
      initiale: nettoyerInitiale(l.cellules[i] ?? ""),
      classe: (l.cellules[c] ?? "").slice(0, 60),
      enseignant: e < 0 ? null : (l.cellules[e] ?? "").slice(0, 120) || null,
    }));
  }
  return null;
}

/** « 4e A » : l'année est lisible, la classe peut être créée. « 4A » : à corriger. */
export function anneeDeClasse(nom: string): number | null {
  const m = /^(?:(1)re|([2-6])e) [\p{L}\d]{1,10}$/u.exec(nom);
  return m ? Number(m[1] ?? m[2]) : null;
}

export interface Contexte {
  classes: readonly { nom: string; annee: number | null }[];
  enseignants: readonly string[];
}
/** L'année d'un élève : celle de sa classe, sinon le premier chiffre de son nom. */
export function anneeEleve(classe: string, contexte: Contexte): number | null {
  const connue = contexte.classes.find((c) => cle(c.nom) === cle(classe));
  return connue ? (connue.annee ?? (Number(/[1-6]/.exec(connue.nom)?.[0]) || null)) : anneeDeClasse(classe);
}
export const memeNom = (a: string, b: string) => cle(a) === cle(b);
export const identite = (l: { prenom: string; initiale: string; classe: string }) => `${cle(l.classe)}|${cle(l.prenom)}|${cle(l.initiale)}`;

/** Un problème au plus par ligne, dans l'ordre où il faut les régler. La première de deux lignes semblables reste bonne. */
export function verifierLignes(lignes: readonly LigneImport[], contexte: Contexte): Map<number, Probleme> {
  const problemes = new Map<number, Probleme>();
  const vues = new Set<string>();
  for (const l of [...lignes].sort((a, b) => a.numero - b.numero)) {
    if (!l.prenom) problemes.set(l.numero, "prenom_manquant");
    else if (anneeEleve(l.classe, contexte) === null) problemes.set(l.numero, "classe_inconnue");
    else if (l.enseignant && !contexte.enseignants.some((e) => memeNom(e, l.enseignant!))) problemes.set(l.numero, "enseignant_inconnu");
    else if (vues.has(identite(l))) problemes.set(l.numero, "doublon");
    else vues.add(identite(l));
  }
  return problemes;
}

// ---------------------------------------------------------------- Élèves déjà connus de l'école

/** « Un autre élève » : un compte neuf. */
export const NOUVEAU = "nouveau";
/** Un élève de l'école sans classe en ce moment. */
export const SANS_CLASSE = "aucune";
export interface Connu {
  id: string;
  prenom: string;
  initiale: string;
  annee: number;
  /** Sa classe actuelle, ou `null`. */
  classe: { id: string; nom: string } | null;
  /** Inscrit dans sa classe depuis la rentrée en cours. Sinon, sa classe date de l'an dernier. */
  cetteAnnee: boolean;
}
export interface Rapprochement {
  /** Lignes où la direction doit choisir. */
  aChoisir: Set<number>;
  /** Places proposées pour chaque ligne qui ressemble à un élève connu. Une place tenue par deux élèves pareils n'est pas proposée : rien ne les distingue. */
  choix: Map<number, { valeur: string; classe: string | null }[]>;
  /** Élève désigné par la direction. */
  reconnus: Map<number, Connu>;
  /** Élève déjà à sa place : rien à faire. */
  deja: Set<number>;
}
const place = (c: Connu) => c.classe?.id ?? SANS_CLASSE;
const semblable = (l: { prenom: string; initiale: string }, c: Connu) => cle(l.prenom) === cle(c.prenom) && cle(l.initiale) === cle(c.initiale);

/**
 * Compare les lignes sans problème aux élèves de l'école. Prénom, initiale et année ne suffisent pas à reconnaître un enfant :
 * on ne rapproche donc jamais seul. Seule exception, une ligne identique à une inscription de cette année, dans la même classe : c'est le même fichier relancé.
 */
export function rapprocher(lignes: readonly LigneImport[], contexte: Contexte, connus: readonly Connu[]): Rapprochement {
  const r: Rapprochement = { aChoisir: new Set(), choix: new Map(), reconnus: new Map(), deja: new Set() };
  const ordre = [...lignes].sort((a, b) => a.numero - b.numero);
  const pris = new Set<string>();
  for (const l of ordre) {
    const c = connus.find((x) => x.cetteAnnee && x.classe && cle(x.classe.nom) === cle(l.classe) && semblable(l, x) && !pris.has(x.id));
    if (!c) continue;
    pris.add(c.id);
    r.deja.add(l.numero);
  }
  for (const l of ordre) {
    if (r.deja.has(l.numero)) continue;
    const annee = anneeEleve(l.classe, contexte);
    const candidats = connus.filter((c) => !pris.has(c.id) && semblable(l, c) && annee !== null && (c.annee === annee || c.annee === annee - 1));
    if (!candidats.length) continue;
    const places = new Map<string, Connu[]>();
    for (const c of candidats) places.set(place(c), [...(places.get(place(c)) ?? []), c]);
    const seuls = [...places.values()].flatMap((x) => (x.length === 1 ? x : []));
    r.choix.set(l.numero, seuls.map((c) => ({ valeur: place(c), classe: c.classe?.nom ?? null })));
    if (l.connu === NOUVEAU) continue;
    const choisi = l.connu ? seuls.find((c) => place(c) === l.connu) : undefined;
    if (choisi) {
      r.reconnus.set(l.numero, choisi);
      pris.add(choisi.id);
    } else r.aChoisir.add(l.numero);
  }
  return r;
}
