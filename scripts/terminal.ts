// Questions posées dans le terminal. Une valeur secrète ne s'affiche pas et ne reste pas dans l'historique.
import { createInterface, type Interface } from "node:readline";
import { Client } from "pg";
import { adresse, hoteLocal } from "../src/server/db/adresses";

export interface Terminal {
  lire: (question: string) => Promise<string>;
  lireSecret: (question: string) => Promise<string>;
  fermer: () => void;
}
export function ouvrirTerminal(): Terminal {
  const clavier: Interface & { _writeToOutput?: (texte: string) => void } = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const lignes = clavier[Symbol.asyncIterator]();
  const normal = clavier._writeToOutput?.bind(clavier);
  let muet = false;
  clavier._writeToOutput = (texte) => {
    if (!muet) normal?.(texte);
  };
  const lire = async (question: string) => {
    process.stdout.write(question);
    return String((await lignes.next()).value ?? "");
  };
  return {
    lire,
    async lireSecret(question) {
      process.stdout.write(question);
      muet = true;
      const lu = String((await lignes.next()).value ?? "");
      muet = false;
      process.stdout.write("\n");
      return lu;
    },
    fermer: () => clavier.close(),
  };
}

const NOMS = ["DATABASE_URL_DIRECT", "DATABASE_URL", "DATABASE_URL_AUTH"] as const;
/**
 * La base d'une commande. Sans option : Neon, lu dans `.env`. Avec `--dev` : la base de cet ordinateur.
 * Jamais l'une à la place de l'autre : une adresse qui manque arrête la commande.
 */
export function choisirBase(options: readonly string[]): { direct: string; dev: boolean; reste: string[] } {
  const dev = options.includes("--dev");
  const reste = options.filter((x) => x !== "--dev");
  if (dev) {
    // `.env` peut contenir Neon et l'adresse du site en ligne : ils ne servent pas ici.
    for (const nom of NOMS) if (process.env[nom] && !(URL.canParse(process.env[nom]) && hoteLocal(process.env[nom]))) delete process.env[nom];
    if (process.env.APP_URL && !(URL.canParse(process.env.APP_URL) && hoteLocal(process.env.APP_URL))) delete process.env.APP_URL;
    return { direct: adresse("DATABASE_URL_DIRECT"), dev, reste };
  }
  const direct = process.env.DATABASE_URL_DIRECT?.trim();
  if (!direct) throw new Error("Refusé : DATABASE_URL_DIRECT manque dans .env. Cette commande écrit dans Neon. Pour la base de cet ordinateur, ajoutez --dev.");
  if (!URL.canParse(direct) || hoteLocal(direct)) throw new Error("Refusé : DATABASE_URL_DIRECT ne vise pas Neon. Pour la base de cet ordinateur, ajoutez --dev.");
  return { direct, dev, reste };
}

/** Quelle base la commande va toucher, sans montrer l'adresse complète. */
export const nommerBase = (direct: string): string => (hoteLocal(direct) ? "cet ordinateur" : `EN LIGNE (Neon ${new URL(direct).hostname.split(".")[0]!.replace("-pooler", "")}, base « ${new URL(direct).pathname.slice(1)} »)`);

/** Un message de Postgres peut contenir l'adresse de la base ou des données : seulement son code. */
export function direEchec(e: unknown): void {
  const code = (x: unknown): string | null => (x && typeof x === "object" ? ("code" in x && typeof x.code === "string" ? x.code : "cause" in x ? code(x.cause) : null) : null);
  const c = code(e);
  const aide: Record<string, string> = { "42P01": " Les tables manquent : lancez d'abord « pnpm db:migrate:neon ».", "42703": " La base est en retard : lancez d'abord « pnpm db:migrate:neon ».", ECONNREFUSED: " La base ne répond pas.", "28P01": " Le mot de passe de DATABASE_URL_DIRECT est refusé." };
  console.error(c ? `Échec, rien n'est écrit. Code ${c}.${aide[c] ?? ""}` : e instanceof Error && /^Refusé|manque/.test(e.message) ? e.message : "Échec, rien n'est écrit.");
  process.exitCode = 1;
}

/** Ce que contient vraiment une base, relu après coup. Des nombres seulement. */
export async function resumerBase(direct: string): Promise<string> {
  const c = new Client({ connectionString: direct, connectionTimeoutMillis: 15_000 });
  await c.connect();
  try {
    const [n] = (await c.query<{ vrais: number; essai: number; admins: number; eleves: number; ecoles: number }>(`select (select count(*)::int from users where email not like '%@exemple.ca') as vrais, (select count(*)::int from users where email like '%@exemple.ca') as essai,
      (select count(distinct r.user_id)::int from staff_roles r join users u on u.id = r.user_id join accounts a on a.user_id = u.id and a.provider_id = 'credential' where r.role = 'administration' and r.revoked_at is null and u.email not like '%@exemple.ca') as admins,
      (select count(*)::int from students) as eleves, (select count(*)::int from schools) as ecoles`)).rows;
    return `${n!.vrais} vrais comptes, dont ${n!.admins} admin avec mot de passe ; ${n!.essai} comptes inventés ; ${n!.eleves} élèves ; ${n!.ecoles} écoles.`;
  } finally {
    await c.end();
  }
}
