import "server-only";
import { sql } from "drizzle-orm";
import { baseAuth } from "@/server/db";
import { empreinte, empreinteJeton, estJeton, nouveauJeton } from "@/server/securite/empreintes";
import { journaliser } from "@/server/securite/journal";
import { limiter } from "@/server/securite/limiter";
import { refuserEssai, type Bloque } from "./liens";
import { DUREES, navigateur, type Visite } from "./visite";

// Un élève n'a ni courriel ni mot de passe. Deux preuves : le code de sa classe, sa carte ou l'appareil de sa famille, puis son image.

export const IMAGES = ["sapin", "maison", "bateau", "etoile", "poisson", "fleur"] as const;
export type ImageSecrete = (typeof IMAGES)[number];
/** Empreinte liée à l'élève : deux élèves avec la même image n'ont pas la même valeur en base. */
export const empreinteImage = (eleveId: string, image: ImageSecrete): string => empreinte("image", eleveId, image);

export interface Prenom {
  id: string;
  prenom: string;
  initiale: string;
}
/** `ORIGNAL-4827`, ou `FORET-28` dans la démonstration. Tapé avec ou sans tiret, espace ou accent. */
export function nettoyerCode(brut: string): string | null {
  const c = brut.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[\s_–—-]+/g, "");
  const m = /^([A-Z]{3,12})(\d{2,4})$/.exec(c);
  return m ? `${m[1]}-${m[2]}` : null;
}

/** Carte : jeton long, seule son empreinte est en base. Le code-barres contient `ARCHITECT:` puis le jeton, pas une adresse à ouvrir. */
export const PREFIXE_CARTE = "ARCHITECT:";
export const nouvelleCarte = () => {
  const jeton = nouveauJeton();
  return { jeton, texte: `${PREFIXE_CARTE}${jeton}`, empreinte: empreinteJeton(jeton) };
};

const parCode = async (code: string): Promise<Prenom[]> => (await baseAuth().execute<{ eleve: string; prenom: string; initiale: string }>(sql`select eleve, prenom, initiale from connexion.eleves_par_code(${code})`)).rows.map((e) => ({ id: e.eleve, prenom: e.prenom, initiale: e.initiale }));

export type ClasseOuverte = { etat: "ouverte"; code: string; eleves: Prenom[] } | { etat: "inconnu" } | Bloque;

/** Les prénoms n'apparaissent qu'après un code valide. Chaque code tapé compte, juste ou non. */
export async function ouvrirClasse(v: Visite, brut: string): Promise<ClasseOuverte> {
  const limite = await limiter("classe.code", { appareil: navigateur(v), reseau: v.reseau.cle });
  if (!limite.autorise) return refuserEssai(v, limite, { espace: "eleve" });
  const code = nettoyerCode(brut);
  const eleves = code ? await parCode(code) : [];
  if (!code || eleves.length === 0) {
    v.effacer("classe");
    await journaliser({ raison: "code_faux", espace: "eleve", reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "inconnu" };
  }
  v.poser("classe", code);
  v.effacer("carte");
  v.effacer("choix");
  return { etat: "ouverte", code, eleves };
}

/** La classe déjà ouverte sur ce navigateur. Le code est revérifié : un code renouvelé ferme la liste. */
export async function classeOuverte(v: Visite): Promise<{ code: string; eleves: Prenom[] } | null> {
  const code = v.lire("classe");
  if (!code || nettoyerCode(code) !== code) return null;
  const eleves = await parCode(code);
  return eleves.length ? { code, eleves } : null;
}

const empreinteTemoin = (v: Visite, t: "carte" | "famille"): string | null => {
  const jeton = v.lire(t);
  return jeton && estJeton(jeton) ? empreinteJeton(jeton) : null;
};

export type EtatImage = "aucune" | "fermee" | "prete";
export interface Choisi {
  id: string;
  prenom: string;
  /** `null` : le code de classe seul ne dit pas si l'image existe. */
  image: EtatImage | null;
  /** Carte ou appareil familial : permet de choisir une image. */
  preuveForte: boolean;
}

export async function profilsFamille(v: Visite): Promise<{ id: string; prenom: string; annee: number; image: EtatImage }[]> {
  const f = empreinteTemoin(v, "famille");
  if (!f) return [];
  const r = await baseAuth().execute<{ eleve: string; prenom: string; annee: number; image: EtatImage }>(sql`select * from connexion.profils_famille(${f})`);
  return r.rows.map((e) => ({ id: e.eleve, prenom: e.prenom, annee: e.annee, image: e.image }));
}

const parCarte = async (carte: string) => (await baseAuth().execute<{ eleve: string; prenom: string; image: EtatImage }>(sql`select eleve, prenom, image from connexion.etat_carte(${carte})`)).rows[0];

/** Lit une carte : elle dit qui est l'élève, l'image reste à toucher. */
export async function lireCarte(v: Visite, texte: string): Promise<{ etat: "lue" } | { etat: "inconnue" } | Bloque> {
  const limite = await limiter("classe.code", { appareil: navigateur(v), reseau: v.reseau.cle });
  if (!limite.autorise) return refuserEssai(v, limite, { espace: "eleve" });
  const jeton = texte.trim().replace(PREFIXE_CARTE, "");
  const eleve = estJeton(jeton) ? await parCarte(empreinteJeton(jeton)) : undefined;
  if (!eleve) {
    await journaliser({ raison: "code_faux", espace: "eleve", sujet: "Carte", reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "inconnue" };
  }
  v.poser("carte", jeton);
  v.poser("choix", eleve.eleve);
  return { etat: "lue" };
}

/** L'élève touché dans la liste. La preuve est relue : un identifiant inventé ne rend rien. */
export async function eleveChoisi(v: Visite, id = v.lire("choix")): Promise<Choisi | null> {
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const carte = empreinteTemoin(v, "carte");
  const c = carte ? await parCarte(carte) : undefined;
  if (c?.eleve === id) return { id, prenom: c.prenom, image: c.image, preuveForte: true };
  const f = (await profilsFamille(v)).find((e) => e.id === id);
  if (f) return { id, prenom: f.prenom, image: f.image, preuveForte: true };
  const e = (await classeOuverte(v))?.eleves.find((x) => x.id === id);
  return e ? { id, prenom: e.prenom, image: null, preuveForte: false } : null;
}

export async function choisirEleve(v: Visite, id: string): Promise<boolean> {
  if (!(await eleveChoisi(v, id))) return false;
  v.poser("choix", id);
  return true;
}

export type ResultatImage = { etat: "ouvert"; premiereFois: boolean } | { etat: "faux"; restants: number } | { etat: "ferme" } | { etat: "sans_image" } | { etat: "recommencer" };

const poserSession = (v: Visite, jeton: string) => {
  v.poser("eleve", jeton);
  // L'appareil d'une classe passe de main en main : la carte et le choix ne restent pas.
  v.effacer("carte");
  v.effacer("choix");
};
const finSession = () => new Date(Date.now() + DUREES.eleve * 1000).toISOString();

/** Trois erreurs ferment l'image jusqu'à la carte ou l'accord de l'enseignant. Le compteur est sur la ligne de l'élève, pas sur l'appareil. */
export async function toucherImage(v: Visite, image: ImageSecrete): Promise<ResultatImage> {
  const eleve = await eleveChoisi(v);
  if (!eleve) return { etat: "recommencer" };
  const code = v.lire("classe") ?? null;
  const essai = { espace: "eleve", studentId: eleve.id, sujet: code, reseau: v.reseau, appareil: v.appareil, requete: v.requete } as const;
  const jeton = nouveauJeton();
  if (eleve.preuveForte && (eleve.image === "aucune" || eleve.image === "fermee")) {
    const r = await baseAuth().execute<{ fait: boolean }>(sql`select connexion.choisir_image(${eleve.id}::uuid, ${empreinteTemoin(v, "carte")}, ${empreinteTemoin(v, "famille")}, ${empreinteImage(eleve.id, image)}, ${empreinteJeton(jeton)}, ${finSession()}::timestamptz) as fait`);
    if (!r.rows[0]?.fait) return { etat: "recommencer" };
    poserSession(v, jeton);
    await journaliser({ ...essai, raison: "reussi" });
    return { etat: "ouvert", premiereFois: eleve.image === "aucune" };
  }
  const r = await baseAuth().execute<{ resultat: string; essais_restants: number }>(
    sql`select * from connexion.entrer_par_image(${eleve.id}::uuid, ${code}, ${empreinteTemoin(v, "carte")}, ${empreinteImage(eleve.id, image)}, ${empreinteJeton(jeton)}, ${finSession()}::timestamptz, ${empreinteTemoin(v, "famille")})`,
  );
  const l = r.rows[0];
  switch (l?.resultat) {
    case "ouvert":
      poserSession(v, jeton);
      await journaliser({ ...essai, raison: "reussi" });
      return { etat: "ouvert", premiereFois: false };
    case "faux":
      await journaliser({ ...essai, raison: "image_fausse", sujet: code ? `${code}, ${3 - l.essais_restants} essais` : null });
      return { etat: "faux", restants: l.essais_restants };
    case "bloque":
      await journaliser({ ...essai, raison: "image_fausse", bloque: true, sujet: code ? `${code}, 3 essais` : null });
      return { etat: "ferme" };
    case "sans_image":
      return { etat: "sans_image" };
    default:
      return { etat: "recommencer" };
  }
}

export async function deconnecterEleve(v: Visite): Promise<void> {
  const jeton = v.lire("eleve");
  if (jeton && estJeton(jeton)) await baseAuth().execute(sql`select connexion.fermer_session_eleve(${empreinteJeton(jeton)})`);
  v.effacer("eleve");
  v.effacer("choix");
  v.effacer("carte");
}

/** Un parent connecté ouvre cet appareil à ses enfants : CptProfils marche ensuite sans lui, avec l'image de chacun. */
export async function ouvrirAppareilFamille(v: Visite, parentId: string): Promise<boolean> {
  const jeton = nouveauJeton();
  const r = await baseAuth().execute<{ fait: boolean }>(sql`select connexion.ouvrir_famille(${parentId}::uuid, ${empreinteJeton(jeton)}) as fait`);
  if (r.rows[0]?.fait) v.poser("famille", jeton);
  return Boolean(r.rows[0]?.fait);
}
