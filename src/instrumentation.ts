/** Au démarrage du serveur, avant la première requête : une configuration dangereuse arrête tout de suite, une clé qui manque est seulement signalée. Pas pendant `pnpm build`. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { soucisDeReglages } = await import("@/server/securite/env");
  const soucis = soucisDeReglages();
  if (soucis.length) console.warn(`Configuration incomplète, le reste du site marche. ${soucis.map((s) => `${s.nom} : ${s.probleme}`).join(" ; ")}`);
  // Sans attendre : une base lente ne retarde pas la première page.
  if (!soucis.some((s) => s.nom.startsWith("DATABASE_URL"))) {
    const { examinerBase } = await import("@/server/db/diagnostic");
    void examinerBase().then((l) => l.length && console.error(`Base inutilisable. ${l.join(" ; ")}`));
  }
}
