import "server-only";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { resumerAppareil } from "@/server/securite/appareil";
import { empreinteJeton, estJeton, nouveauJeton } from "@/server/securite/empreintes";
import { lireReseau, type Reseau } from "@/server/securite/reseau";

// Tout ce que le serveur sait du navigateur qui parle : adresse, appareil, témoins. Rien de cela n'est une identité.

/** Témoins de l'application. `__Host-` : ce site seulement, en HTTPS, illisibles par un script. */
export const TEMOINS = {
  /** Session d'un adulte, écrite et signée par Better Auth. */
  adulte: "__Host-architect.session_token",
  eleve: "__Host-eleve",
  /** Ce navigateur, pour compter ses essais et reconnaître un nouvel appareil. */
  appareil: "__Host-appareil",
  /** Lien demandé depuis ce navigateur : adresse et empreinte du jeton. */
  lien: "__Host-lien",
  pause: "__Host-pause",
  /** Adresse refusée, à corriger dans CptMail. */
  refus: "__Host-refus",
  classe: "__Host-classe",
  carte: "__Host-carte",
  choix: "__Host-choix",
  famille: "__Host-famille",
  /** Jeton d'une demande d'accord ou d'une invitation, sorti du fragment de l'adresse. */
  accord: "__Host-accord",
  invitation: "__Host-invitation",
  /** Date d'effacement, pour EtatSupprOk. */
  ferme: "__Host-ferme",
} as const;
export type Temoin = keyof typeof TEMOINS;

export const DUREES = { lien: 15 * 60, pause: 24 * 3600, refus: 10 * 60, classe: 12 * 3600, carte: 10 * 60, choix: 10 * 60, eleve: 12 * 3600, famille: 180 * 86_400, appareil: 400 * 86_400, adulte: 30 * 86_400, accord: 2 * 3600, invitation: 2 * 3600, ferme: 3600 } as const satisfies Record<Temoin, number>;

export interface OptionsCookie {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "strict";
  path: string;
  maxAge: number;
}

export interface Visite {
  /** En-têtes de la demande, avec les témoins changés depuis. */
  entetes: Headers;
  reseau: Reseau;
  appareil: string;
  requete: string;
  lire(t: Temoin): string | undefined;
  poser(t: Temoin, valeur: string): void;
  effacer(t: Temoin): void;
  /** Recopie les témoins écrits par Better Auth. */
  appliquer(reponse: Headers): void;
}

/** Ce que Next.js ou un test fournit. */
export interface Porteur {
  lireTous(): { name: string; value: string }[];
  ecrire(nom: string, valeur: string, options: OptionsCookie): void;
}

const NOM_COOKIE = /^__Host-[A-Za-z0-9._-]+$/;
const decoder = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

export function creerVisite(entetesRecus: Headers, porteur: Porteur): Visite {
  const entetes = new Headers(entetesRecus);
  const temoins = new Map(porteur.lireTous().map((c) => [c.name, c.value]));
  const refaire = () => {
    if (temoins.size) entetes.set("cookie", [...temoins].map(([n, v]) => `${n}=${encodeURIComponent(v)}`).join("; "));
    else entetes.delete("cookie");
  };
  refaire();
  const ecrire = (nom: string, valeur: string, maxAge: number) => {
    porteur.ecrire(nom, valeur, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge });
    if (maxAge > 0) temoins.set(nom, valeur);
    else temoins.delete(nom);
    refaire();
  };
  return {
    entetes,
    reseau: lireReseau(entetes),
    appareil: resumerAppareil(entetes.get("user-agent")),
    // `x-vercel-id` est écrit par Vercel. Ailleurs, un numéro tiré ici : la valeur du visiteur n'est pas crue.
    requete: (process.env.VERCEL === "1" && entetes.get("x-vercel-id")) || randomUUID(),
    lire: (t) => temoins.get(TEMOINS[t]),
    poser: (t, valeur) => ecrire(TEMOINS[t], valeur, DUREES[t]),
    effacer: (t) => ecrire(TEMOINS[t], "", 0),
    appliquer(reponse) {
      for (const ligne of reponse.getSetCookie()) {
        const [paire = "", ...attributs] = ligne.split(";");
        const i = paire.indexOf("=");
        const nom = paire.slice(0, i).trim();
        if (!NOM_COOKIE.test(nom)) continue;
        const age = attributs.map((a) => /^\s*max-age=(-?\d+)\s*$/i.exec(a)?.[1]).find(Boolean);
        ecrire(nom, decoder(paire.slice(i + 1)), age === undefined ? DUREES.adulte : Number(age));
      }
    },
  };
}

/** La visite en cours. Une seule par requête. Les témoins ne s'écrivent que dans une action ou une route. */
export const visiteCourante = cache(async (): Promise<Visite> => {
  const [h, c] = await Promise.all([headers(), cookies()]);
  return creerVisite(new Headers(h), { lireTous: () => c.getAll(), ecrire: (nom, valeur, options) => void c.set(nom, valeur, options) });
});

/** Empreinte de ce navigateur. `poser` : lui donner un témoin s'il n'en a pas (action ou route seulement). */
export function navigateur(v: Visite, poser = true): string {
  const actuel = v.lire("appareil");
  if (actuel && estJeton(actuel)) return empreinteJeton(actuel);
  const jeton = nouveauJeton();
  if (poser) v.poser("appareil", jeton);
  return empreinteJeton(jeton);
}
