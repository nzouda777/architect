import "server-only";
import { isIP } from "node:net";
import { empreinte } from "./empreintes";

export interface Reseau {
  /** Empreinte du réseau, pour compter et comparer. */
  cle: string;
  /** « 203.0.113.x » : ce que l'équipe voit. */
  prefixe: string;
  pays: string | null;
  region: string | null;
  ville: string | null;
}

/** Les huit groupes d'une IPv6, ou `null`. */
function groupes(ip: string): number[] | null {
  if (isIP(ip) !== 6) return null;
  let texte = ip.split("%")[0]!.toLowerCase();
  const v4 = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(texte);
  if (v4) texte = `${v4[1]}${((+v4[2]! << 8) | +v4[3]!).toString(16)}:${((+v4[4]! << 8) | +v4[5]!).toString(16)}`;
  const [debut = "", fin] = texte.split("::");
  const a = debut ? debut.split(":") : [];
  const b = fin ? fin.split(":") : [];
  const trou = fin === undefined ? 0 : 8 - a.length - b.length;
  return [...a, ...Array<string>(trou).fill("0"), ...b].map((g) => parseInt(g, 16));
}

/** Le réseau d'une adresse : IPv4 entière, IPv6 par /64, car une seule maison reçoit tout un /64. */
export function normaliserAdresse(brute: string): { reseau: string; prefixe: string } | null {
  const ip = brute.trim();
  if (isIP(ip) === 4) return { reseau: ip, prefixe: ip.replace(/\d+$/, "x") };
  const g = groupes(ip);
  if (!g) return null;
  // IPv4 écrite en IPv6 (::ffff:203.0.113.7) : c'est la même personne que 203.0.113.7.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return normaliserAdresse([g[6]! >> 8, g[6]! & 255, g[7]! >> 8, g[7]! & 255].join("."));
  const tete = g.slice(0, 4).map((x) => x.toString(16)).join(":");
  return { reseau: `${tete}::/64`, prefixe: `${tete}::x` };
}

type Entetes = Pick<Headers, "get">;
const lieu = (h: Entetes, nom: string): string | null => {
  const v = h.get(nom);
  if (!v) return null;
  try {
    return decodeURIComponent(v).replace(/[^\p{L}\p{N} .'’-]/gu, "").slice(0, 80) || null;
  } catch {
    return null;
  }
};

/**
 * Le réseau du visiteur. `x-vercel-forwarded-for` est écrit par Vercel, qui efface toute valeur envoyée par le visiteur.
 * Hors de Vercel, aucun en-tête n'est cru : tout le monde partage le réseau « local ». `x-forwarded-for` n'est jamais lu.
 */
export function lireReseau(entetes: Entetes, env: Readonly<Record<string, string | undefined>> = process.env): Reseau {
  const surVercel = env.VERCEL === "1";
  const adresse = surVercel ? normaliserAdresse(entetes.get("x-vercel-forwarded-for") ?? "") : { reseau: "local", prefixe: "local" };
  const { reseau, prefixe } = adresse ?? { reseau: "inconnu", prefixe: "inconnu" };
  return {
    // Calculée seulement si on s'en sert : une page publique sans formulaire s'ouvre même sans secret.
    get cle() {
      return empreinte("reseau", reseau);
    },
    prefixe,
    pays: surVercel ? lieu(entetes, "x-vercel-ip-country") : null,
    region: surVercel ? lieu(entetes, "x-vercel-ip-country-region") : null,
    ville: surVercel ? lieu(entetes, "x-vercel-ip-city") : null,
  };
}
