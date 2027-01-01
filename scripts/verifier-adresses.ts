// pnpm db:ou          Neon, lu dans `.env`
// pnpm db:ou --dev    la base de cet ordinateur
// Dit quelle base les commandes utilisent et ce qu'elle contient, puis vérifie les trois adresses. N'écrit rien, n'affiche jamais une adresse complète, un mot de passe ou un message brut.
import { Client } from "pg";
import { choisirBase, direEchec, nommerBase, resumerBase } from "./terminal";

const REGLES = [
  { nom: "DATABASE_URL_DIRECT", role: null, pool: false, table: "users" },
  { nom: "DATABASE_URL", role: "architect_app", pool: true, table: "platform_settings" },
  { nom: "DATABASE_URL_AUTH", role: "architect_auth", pool: true, table: "verifications" },
] as const;
const LOCAUX = ["localhost", "127.0.0.1", "[::1]"];
const sansPool = (hote: string) => hote.replace("-pooler.", ".");

if (process.argv.includes("--dev")) {
  try {
    const { direct } = choisirBase(process.argv.slice(2));
    console.log(`Avec --dev, les commandes écrivent dans : ${nommerBase(direct)}\nElle contient : ${await resumerBase(direct)}`);
  } catch (e) {
    direEchec(e);
  }
  process.exit();
}

const lues = new Map<string, URL>();
let fautes = 0;
const dire = (nom: string, probleme: string) => {
  fautes++;
  console.log(`À corriger  ${nom} : ${probleme}`);
};

for (const { nom, role, pool } of REGLES) {
  const valeur = process.env[nom]?.trim();
  if (!valeur) {
    dire(nom, "vide ou absente.");
    continue;
  }
  if (!/^postgres(ql)?:\/\//.test(valeur) || !URL.canParse(valeur)) {
    dire(nom, "doit commencer par postgresql:// et être une adresse complète, sans « psql » ni texte autour.");
    continue;
  }
  const u = new URL(valeur);
  lues.set(nom, u);
  const avant = fautes;
  if (LOCAUX.includes(u.hostname)) dire(nom, "vise votre ordinateur, pas la base en ligne.");
  else {
    if (pool && !u.hostname.includes("-pooler.")) dire(nom, "il manque « -pooler » dans l'hôte.");
    if (!pool && u.hostname.includes("-pooler.")) dire(nom, "retirez « -pooler » de l'hôte.");
    if (!["require", "verify-full"].includes(u.searchParams.get("sslmode") ?? "")) dire(nom, "il manque « ?sslmode=require » à la fin.");
  }
  if (role && u.username !== role) dire(nom, `le rôle doit être ${role}.`);
  if (!role && ["architect_app", "architect_auth"].includes(u.username)) dire(nom, "utilisez le rôle propriétaire de Neon.");
  if (!u.password) dire(nom, "il manque le mot de passe.");
  else if (role && u.password.length < 16) dire(nom, "mot de passe de 16 caractères au moins.");
  if (u.pathname.length < 2) dire(nom, "il manque le nom de la base après l'hôte.");
  if (fautes === avant) console.log(`Forme juste ${nom}`);
}

const visee = lues.get("DATABASE_URL_DIRECT");
if (visee) {
  console.log(`\nSans --dev, admin:creer, demo:creer et demo:retirer écrivent dans : ${nommerBase(visee.href)}`);
  await resumerBase(visee.href).then(
    (r) => console.log(`Elle contient : ${r}\n`),
    (e: unknown) => console.log(e instanceof Error && "code" in e && e.code === "42P01" ? "Elle est vide : aucune table.\n" : "Je n'arrive pas à la lire.\n"),
  );
} else console.log("\nSans DATABASE_URL_DIRECT dans .env, les commandes refusent d'écrire. Pour la base de cet ordinateur : --dev.\n");

const [direct, app, auth] = REGLES.map((r) => lues.get(r.nom));
for (const [nom, u] of [["DATABASE_URL", app], ["DATABASE_URL_AUTH", auth]] as const)
  if (direct && u && (sansPool(u.hostname) !== sansPool(direct.hostname) || u.pathname !== direct.pathname)) dire(nom, "ne vise pas la même base que DATABASE_URL_DIRECT.");
if (app?.password && app.password === auth?.password) dire("DATABASE_URL_AUTH", "choisissez un autre mot de passe que celui de DATABASE_URL.");

if (fautes) {
  console.log(`\n${fautes} point(s) à corriger. Aucune connexion essayée.`);
  process.exitCode = 1;
} else {
  for (const { nom, role, table } of REGLES) {
    const c = new Client({ connectionString: lues.get(nom)!.href, connectionTimeoutMillis: 15_000 });
    try {
      await c.connect();
      // Lire une table prouve aussi que la migration est passée et que le rôle a ses droits.
      await c.query(`select 1 from ${table} limit 1`);
      console.log(`Connexion et tables bonnes ${nom}`);
    } catch (e) {
      const code = e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "inconnu";
      process.exitCode = 1;
      if (code === "42P01") console.log(`Connexion réussie, mais les tables manquent ${nom} : lancez la migration avec --roles.`);
      else console.log(`Connexion refusée ${nom} (code ${code})${role ? " : normal tant que la migration avec --roles n'a pas été lancée." : " : vérifiez le mot de passe et l'hôte dans Neon."}`);
    } finally {
      await c.end().catch(() => undefined);
    }
  }
}
