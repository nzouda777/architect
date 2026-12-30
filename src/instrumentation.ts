/** Au démarrage du serveur, avant la première requête : une configuration incomplète ou dangereuse arrête tout de suite. Pas pendant `pnpm build`. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { reglages } = await import("@/server/securite/env");
  reglages();
}
