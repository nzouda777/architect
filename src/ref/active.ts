/**
 * /ref montre les écrans avec des données d'exemple. Elle sert au contrôle de fidélité et à rien d'autre.
 * NODE_ENV ne suffit pas : `next start` vaut « production » même sur un ordinateur. VERCEL_ENV dit où l'on est.
 */
export function refActive(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.FIDELITE === "1" && env.VERCEL_ENV !== "production";
}
