import "server-only";
import { sql } from "drizzle-orm";
import { avecAdulte, baseAuth } from "@/server/db";
import { empreinteJeton, estJeton } from "@/server/securite/empreintes";
import { limiter } from "@/server/securite/limiter";
import { CHEMINS, type Espace } from "./chemins";
import { lireAdulte } from "./identite";
import { entrerParPreuve, refuserEssai, type Bloque, type LienOuvert } from "./liens";
import type { Visite } from "./visite";

export interface Invitation {
  genre: "enseignant" | "direction" | "parent" | "equipe";
  ecole: string | null;
  invitePar: string | null;
  courriel: string;
  eleve: string | null;
}
const empreinteInvitation = (v: Visite): string | null => {
  const j = v.lire("invitation");
  return j && estJeton(j) ? empreinteJeton(j) : null;
};

export async function ouvrirInvitation(v: Visite, jeton: string): Promise<{ etat: "ouverte" } | { etat: "morte" } | Bloque> {
  const empreinte = estJeton(jeton) ? empreinteJeton(jeton) : "invalide";
  const l = await limiter("invitation.reponse", { jeton: empreinte, reseau: v.reseau.cle });
  if (!l.autorise) return refuserEssai(v, l, { espace: "public" });
  v.poser("invitation", jeton.slice(0, 100));
  if (await lireInvitation(v)) return { etat: "ouverte" };
  v.effacer("invitation");
  return { etat: "morte" };
}

export async function lireInvitation(v: Visite): Promise<Invitation | null> {
  const e = empreinteInvitation(v);
  if (!e) return null;
  const r = await baseAuth().execute<{ genre: Invitation["genre"]; ecole: string | null; invite_par: string | null; courriel: string; eleve: string | null }>(sql`select * from connexion.invitation_par_jeton(${e})`);
  const l = r.rows[0];
  return l ? { genre: l.genre, ecole: l.ecole, invitePar: l.invite_par, courriel: l.courriel, eleve: l.eleve } : null;
}

const ESPACE: Record<Invitation["genre"], Espace> = { enseignant: "enseignant", direction: "ecole", parent: "famille", equipe: "enseignant" };

/** Accepte l'invitation, une seule fois, pour l'adresse invitée seulement. Un compte déjà actif doit d'abord se connecter. */
export async function accepterInvitation(v: Visite, nom: string): Promise<LienOuvert | { etat: "compte_existant"; courriel: string; voulu: Espace } | { etat: "autre_compte" } | { etat: "morte" }> {
  const e = empreinteInvitation(v);
  const i = await lireInvitation(v);
  if (!e || !i) return { etat: "morte" };
  const voulu = ESPACE[i.genre];
  const s = await lireAdulte(v);
  let ouverte: LienOuvert | null = null;
  if (s.etat === "ouverte" && s.adulte.courriel !== i.courriel) return { etat: "autre_compte" };
  if (s.etat !== "ouverte") {
    const r = await entrerParPreuve(v, { courriel: i.courriel, nom, espaces: i.genre === "enseignant" ? ["enseignant"] : i.genre === "parent" ? ["famille"] : [], voulu, suite: null });
    if (r.etat === "compte_existant") return { etat: "compte_existant", courriel: i.courriel, voulu };
    if (r.etat !== "entre") return r;
    ouverte = r;
  }
  const moi = await lireAdulte(v);
  if (moi.etat !== "ouverte") return { etat: "morte" };
  const r = await avecAdulte({ userId: moi.adulte.userId, espace: voulu }, (tx) => tx.execute<{ genre: string }>(sql`select genre from app.accepter_invitation(${e})`));
  if (!r.rows.length) return { etat: "morte" };
  v.effacer("invitation");
  const chemin = i.genre === "equipe" ? CHEMINS.verification : `/${voulu}`;
  return { etat: "entre", chemin, finir: ouverte?.etat === "entre" ? ouverte.finir : async () => {} };
}
