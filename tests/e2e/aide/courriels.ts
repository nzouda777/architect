import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";

const DOSSIER = join(process.cwd(), ".courriels");
interface Courriel {
  a: string;
  sujet: string;
  texte: string;
}
/** Courriels écrits par le double local depuis `depuis` (millisecondes), du plus ancien au plus récent. */
export async function courriels(a: string, depuis = 0): Promise<Courriel[]> {
  const noms = await readdir(DOSSIER).catch(() => []);
  const recents = noms.filter((n) => n.endsWith(".json") && Number(n.split("-")[0]) >= depuis).sort();
  const lus = await Promise.all(recents.map(async (n) => JSON.parse(await readFile(join(DOSSIER, n), "utf8")) as Courriel));
  return lus.filter((c) => c.a === a);
}
/** Attend un courriel et rend l'adresse de son lien. */
export async function lienRecu(a: string, depuis: number): Promise<string> {
  const jeton = /https?:\/\/\S+#jeton=\S+/;
  let lien: string | undefined;
  await expect.poll(async () => (lien = (await courriels(a, depuis)).map((c) => jeton.exec(c.texte)?.[0]).filter(Boolean).at(-1)), { message: "courriel attendu", timeout: 10_000 }).toBeTruthy();
  return lien!;
}
