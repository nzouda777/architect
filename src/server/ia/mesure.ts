import "server-only";
import { BORNES_IA, TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import { batir, controler, estSource, impossible, type Contexte } from "./controles";
import { chercherNoms } from "./noms";
import { consignes, decouper } from "./phrases";
import { ErreurIA, type Modele } from "./modele";
import { coutDe } from "./reglages";
import { trier } from "./taches";

// La mesure du moteur sur un jeu de cours. Le même calcul sert au faux modèle (tests) et, plus tard, à un vrai (`scripts/ia-mesure.ts`).

export interface CoursMesure {
  cle: string;
  matiere: string;
  annee: number;
  titre: string;
  texte: string;
}
export interface LigneMesure {
  cle: string;
  arrete: boolean;
  ecartees: number[];
  notions: { proposees: number; gardees: number };
  jeux: { type: TypeJeu; proposees: number; sourcesExactes: number; acceptees: number; douteuses: number; refus: string[]; pret: boolean; cout: number }[];
  sansInformation: TypeJeu[];
  /** Codes d'échec d'un appel. */
  echecs: string[];
}
export async function mesurerCours(modele: Modele, c: CoursMesure, prenoms: readonly string[]): Promise<LigneMesure> {
  const phrases = decouper(c.texte);
  const r: LigneMesure = { cle: c.cle, arrete: false, ecartees: consignes(phrases), notions: { proposees: 0, gardees: 0 }, jeux: [], sansInformation: [], echecs: [] };
  if (chercherNoms([c.titre, ...phrases], { prenoms }).length) return { ...r, arrete: true };
  const ctx: Contexte = { phrases, ecartees: r.ecartees, annee: c.annee, prenoms, liberte: "fidele" };
  const demande = { ctx, cadrage: { matiere: c.matiere, annee: c.annee, programme: "QC", liberte: "fidele" } } as const;
  const essayer = async <T>(f: () => Promise<T>): Promise<T | null> => {
    try {
      return await f();
    } catch (e) {
      r.echecs.push(e instanceof ErreurIA ? e.code : "service");
      return null;
    }
  };
  const a = await essayer(() => modele.analyser(demande));
  if (!a) return r;
  const analyse = trier(a.sortie, ctx);
  r.notions = { proposees: a.sortie.notions.length, gardees: analyse.notions.length };
  for (const type of TYPES) {
    if ((analyse.types[type]?.fit ?? 0) === 0 || impossible(type, ctx)) {
      r.sansInformation.push(type);
      continue;
    }
    const p = await essayer(() => modele.proposer({ ...demande, jeu: { type, notions: analyse.notions.map((n) => n.titre), minutes: 20 } }));
    if (!p) continue;
    let rang = 0;
    const v = controler(type, p.sortie, ctx, () => `l${rang++}`);
    const toutes = { ...v, lignes: v.lignes.map((l) => ({ ...l, reserve: false })) };
    r.jeux.push({
      type,
      proposees: p.sortie.lignes.length,
      sourcesExactes: p.sortie.lignes.filter((l) => phrases[l.phrase - 1] !== undefined && !r.ecartees.includes(l.phrase) && estSource(l.citation, phrases[l.phrase - 1]!)).length,
      acceptees: v.lignes.length,
      douteuses: v.lignes.filter((l) => l.doute !== null).length,
      refus: v.refus,
      pret: v.lignes.length >= BORNES_IA[type].min && batir(type, toutes.lignes, toutes, ctx, c.cle).ok,
      cout: coutDe(modele.reglages, p.jetons.entree, p.jetons.sortie),
    });
  }
  return r;
}
export function bilan(l: readonly LigneMesure[]) {
  const jeux = l.flatMap((x) => x.jeux);
  const s = (f: (x: (typeof jeux)[number]) => number) => jeux.reduce((n, x) => n + f(x), 0);
  const p = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : null);
  const refus: Record<string, number> = {};
  for (const x of jeux) for (const c of x.refus) refus[c] = (refus[c] ?? 0) + 1;
  return {
    cours: l.length,
    arretes: l.filter((x) => x.arrete).length,
    jeuxDemandes: jeux.length,
    jeuxPrets: jeux.filter((x) => x.pret).length,
    lignes: s((x) => x.proposees),
    accepteesPourcent: p(s((x) => x.acceptees), s((x) => x.proposees)),
    sansDoutePourcent: p(s((x) => x.acceptees - x.douteuses), s((x) => x.proposees)),
    sourcesExactesPourcent: p(s((x) => x.sourcesExactes), s((x) => x.proposees)),
    refus,
    coutMoyenMillicents: jeux.length ? Math.round(s((x) => x.cout) / jeux.length) : null,
    echecs: l.flatMap((x) => x.echecs).length,
  };
}
