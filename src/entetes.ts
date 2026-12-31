// En-têtes de sécurité du navigateur. Fonctions simples, partagées par `proxy.ts`, `Aller` et les tests.

/** Pages avec un champ de carte : seules à parler à Stripe. */
export const PAGES_STRIPE = ["/famille/abonnement/paiement", "/famille/abonnement/carte", "/famille/abonnement/regler", "/enseignant/abonnement/paiement", "/enseignant/abonnement/carte", "/ecole/licence/paiement"] as const;
export const estPageStripe = (chemin: string): boolean => (PAGES_STRIPE as readonly string[]).includes(chemin.split(/[?#]/)[0]!);

/** La carte de l'élève se lit ici. `/connexion`, `/eleve` et `/profils` y mènent sans recharger la page, et la règle d'une page dure jusqu'au prochain chargement. */
const estPageCamera = (chemin: string) => /^\/(?:classe|connexion|eleve|profils)(?:\/|$)/.test(chemin);

/** Le petit style que `scripts/fidelite.mjs` ajoute pour figer les animations. Son empreinte exacte, sur `/ref` seulement, qui n'existe pas en production. */
const STYLE_FIDELITE = "'sha256-0NDQppnZ9S6GWxL56fExu+YJRNOILiqJzCH5ANysrnY='";

/**
 * Aucun script en ligne sans le nonce de cette réponse. Les styles en ligne ne sont permis que dans l'attribut `style`, pour les largeurs calculées.
 * En développement seulement, React a besoin de `eval` et Next.js ajoute des balises `<style>`.
 */
export function politique(nonce: string, chemin: string, o: { developpement: boolean; https: boolean; ref?: boolean }): string {
  const stripe = estPageStripe(chemin);
  const regles: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(o.developpement ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", ...(o.developpement ? ["'unsafe-inline'"] : [`'nonce-${nonce}'`, ...(o.ref ? [STYLE_FIDELITE] : [])])],
    "style-src-attr": ["'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...(stripe ? ["https://*.stripe.com"] : [])],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(o.developpement ? ["ws:"] : []), ...(stripe ? ["https://api.stripe.com"] : [])],
    "frame-src": stripe ? ["https://js.stripe.com", "https://hooks.stripe.com"] : ["'none'"],
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return [...Object.entries(regles).map(([nom, v]) => `${nom} ${v.join(" ")}`), ...(o.https ? ["upgrade-insecure-requests"] : [])].join("; ");
}

export function autresEntetes(chemin: string, https: boolean): Record<string, string> {
  const permissions = ["accelerometer", "autoplay", "bluetooth", "display-capture", "geolocation", "gyroscope", "hid", "magnetometer", "microphone", "midi", "serial", "usb", "browsing-topics"].map((p) => `${p}=()`);
  return {
    "permissions-policy": [`camera=${estPageCamera(chemin) ? "(self)" : "()"}`, `payment=${estPageStripe(chemin) ? '(self "https://js.stripe.com")' : "()"}`, ...permissions].join(", "),
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "cross-origin-opener-policy": "same-origin",
    "x-dns-prefetch-control": "off",
    ...(https ? { "strict-transport-security": "max-age=63072000; includeSubDomains; preload" } : {}),
  };
}
