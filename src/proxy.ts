import { NextResponse, type NextRequest } from "next/server";
import { autresEntetes, politique } from "./entetes";
import { refActive } from "./ref/active";
import { TEMOINS } from "./temoins";

// Redirige et pose les en-têtes. Ce n'est pas un contrôle d'accès : un témoin inventé passe ici, et s'arrête dans `src/server/acces/cadre.ts`.

/** Un visiteur sans aucun témoin va tout de suite à la bonne porte. */
function porte(chemin: string, aTemoin: (nom: string) => boolean): string | null {
  if (/^\/(?:enseignant|famille|ecole|admin)(?:\/|$)/.test(chemin) || chemin === "/compte/supprimer") return aTemoin(TEMOINS.adulte) ? null : `/connexion?suite=${encodeURIComponent(chemin)}`;
  if (/^\/eleve(?:\/|$)/.test(chemin)) return aTemoin(TEMOINS.eleve) || aTemoin(TEMOINS.adulte) ? null : "/classe";
  return null;
}

export function proxy(demande: NextRequest) {
  const chemin = demande.nextUrl.pathname;
  const https = demande.nextUrl.protocol === "https:" || process.env.VERCEL === "1";
  const nonce = btoa(crypto.randomUUID() + crypto.randomUUID());
  const csp = politique(nonce, chemin, { developpement: process.env.NODE_ENV === "development", https, ref: chemin.startsWith("/ref/") && refActive() });
  const lecture = demande.method === "GET" || demande.method === "HEAD";
  const vers = lecture ? porte(chemin, (nom) => demande.cookies.has(nom)) : null;

  // Écrits ici à chaque demande : une valeur envoyée par le visiteur est remplacée.
  const entetes = new Headers(demande.headers);
  entetes.set("x-nonce", nonce);
  entetes.set("x-chemin", chemin);
  entetes.set("content-security-policy", csp);
  const reponse = vers ? NextResponse.redirect(new URL(vers, demande.nextUrl.origin), 307) : NextResponse.next({ request: { headers: entetes } });
  reponse.headers.set("content-security-policy", csp);
  for (const [nom, valeur] of Object.entries(autresEntetes(chemin, https))) reponse.headers.set(nom, valeur);
  if (!chemin.startsWith("/api/") && /^\/(?:enseignant|famille|ecole|admin|eleve|compte|connexion|classe|profils|accord|invitation|inscription|magicboard)(?:\/|$)/.test(chemin)) reponse.headers.set("cache-control", "private, no-store");
  return reponse;
}

export const config = {
  // Tout, sauf les fichiers de Next.js : leurs en-têtes sont dans `next.config.ts`.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
