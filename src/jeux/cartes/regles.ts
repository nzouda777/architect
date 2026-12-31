import { z } from "zod";
import { SCHEMAS } from "../contenu/schemas";
import { dire, type Regles, type Souvenir } from "../moteur";

// Serre des souvenirs : chercher dans sa tête, retourner la carte, dire si on s'en souvenait. Toute réponse vaut 10 points : dire
// « Oublié » ne coûte rien, sinon personne ne le dirait. Le verso ne quitte pas le serveur avant que la carte soit retournée.
// Répétition espacée : à la maison, une partie ne montre que les cartes à revoir. S'il n'y en a aucune, elle les montre toutes.

const NOTES = ["oublie", "hesite", "trouve"] as const;
export type NoteCarte = (typeof NOTES)[number];
/** Jours avant de revoir la carte : ce que promettent les trois boutons. */
export const REVOIR: Record<NoteCarte, number> = { oublie: 0, hesite: 2, trouve: 7 };

interface Carte {
  id: string;
  recto: string;
  verso: string;
  exemple: string | null;
}
interface JeuCartes {
  cartes: Carte[];
  /** Vrai à la maison : les cartes reviennent vraiment au bon moment. Dans un devoir ou un essai, on ne le promet pas. */
  suivi: boolean;
}
interface EtatCartes {
  rang: number;
  retournee: boolean;
  notes: NoteCarte[];
}
export interface VueCartes {
  fait: number;
  total: number;
  recto: string | null;
  exemple: string | null;
  /** `null` tant que la carte n'est pas retournée. */
  verso: string | null;
  notes: NoteCarte[];
  suivi: boolean;
}
const geste = z.union([z.strictObject({ retourner: z.literal(true) }), z.strictObject({ note: z.enum(NOTES) })]);
const noteDe = (g: unknown): NoteCarte | null => {
  const r = geste.safeParse(g);
  return r.success && "note" in r.data ? r.data.note : null;
};

/** Les cartes à revoir aujourd'hui : les oubliées d'abord, puis les autres dans leur ordre. Aucune : toutes. */
export function aRevoir<C extends { id: string }>(cartes: readonly C[], memoire: readonly Souvenir[]): C[] {
  const notes = new Map(memoire.map((s) => [s.ligne, { note: noteDe(s.geste), jours: s.jours }]));
  const dues = cartes.filter((c) => {
    const s = notes.get(c.id);
    return !s?.note || s.jours >= REVOIR[s.note];
  });
  if (!dues.length) return [...cartes];
  const oubliee = (c: C) => notes.get(c.id)?.note === "oublie";
  return [...dues.filter(oubliee), ...dues.filter((c) => !oubliee(c))];
}

const MESSAGES = { oublie: "carteOubliee", hesite: "carteHesitee", trouve: "carteTrouvee" } as const;

export const cartes: Regles<JeuCartes, EtatCartes, z.infer<typeof geste>, VueCartes> = {
  modele: "cartes",
  memoire: true,
  lire(source) {
    const r = SCHEMAS.cartes.safeParse(source);
    if (!r.success) return null;
    const l = r.data.lignes.map((x, i) => ({ id: source.lignes[i]!.id, recto: x.prompt, verso: x.answer, exemple: x.explanation ?? null }));
    return { cartes: source.memoire ? aRevoir(l, source.memoire) : l, suivi: source.memoire !== undefined };
  },
  geste,
  delai: 250,
  humain: 900,
  debut: () => ({ rang: 0, retournee: false, notes: [] }),
  jouer(j, e, g) {
    const c = j.cartes[e.rang];
    if (!c) return null;
    if ("retourner" in g) return e.retournee ? null : { etat: { ...e, retournee: true }, trace: { genre: "aide", ligne: null, juste: null, premier: false, points: 0 }, retour: { ton: "neutre", message: dire("souvenir") } };
    if (!e.retournee) return null;
    return { etat: { rang: e.rang + 1, retournee: false, notes: [...e.notes, g.note] }, trace: { genre: "reponse", ligne: c.id, juste: g.note !== "oublie", premier: true, points: 10 }, retour: { ton: g.note === "oublie" ? "neutre" : "juste", message: dire(j.suivi ? MESSAGES[g.note] : "carteNotee") } };
  },
  finie: (j, e) => e.rang >= j.cartes.length,
  vue(j, e) {
    const c = j.cartes[e.rang];
    return { fait: e.rang, total: j.cartes.length, recto: c?.recto ?? null, exemple: c?.exemple ?? null, verso: (e.retournee && c?.verso) || null, notes: e.notes, suivi: j.suivi };
  },
  max: (j) => j.cartes.length * 10,
  questions: (j) => j.cartes.length,
  accueil: (_, e) => (e.retournee ? dire("souvenir") : null),
};
