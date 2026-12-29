// pnpm db:local            démarre la base locale (.pgdata) et la crée au besoin
// pnpm db:local arret      l'arrête
// pnpm db:local neuf       l'efface et recommence
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { binaires, motDePasse, preparerGrappe, url, type Adresses } from "./postgres-local";

const PORT = Number(process.env.PORT_BASE_LOCALE ?? 54329);
const racine = join(process.cwd(), ".pgdata");
const grappe = join(racine, "grappe");
const bin = await binaires();
const action = process.argv[2] ?? "marche";

const pgCtl = (...args: string[]) => execFileSync(bin.pg_ctl, ["-D", grappe, "-w", ...args], { stdio: ["ignore", "ignore", "inherit"] });
const enMarche = () => {
  try {
    pgCtl("status");
    return true;
  } catch {
    return false;
  }
};
const arreter = () => {
  if (existsSync(grappe) && enMarche()) pgCtl("stop", "-m", "fast");
};
const demarrer = () => pgCtl("start", "-l", join(racine, "postgres.log"), "-o", `-p ${PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c shared_buffers=64MB -c max_connections=40`);

if (action === "arret") {
  arreter();
  console.log("Base locale arrêtée.");
} else if (action === "marche" || action === "neuf") {
  if (action === "neuf") {
    arreter();
    rmSync(racine, { recursive: true, force: true });
  }
  if (!existsSync(join(racine, "acces.json"))) {
    // Une création interrompue laisse une grappe sans adresses : on repart de zéro.
    arreter();
    rmSync(racine, { recursive: true, force: true });
    mkdirSync(racine, { recursive: true, mode: 0o700 });
    const passes = { admin: motDePasse(), migration: motDePasse(), app: motDePasse(), auth: motDePasse() };
    const fichierPasse = join(racine, "passe");
    writeFileSync(fichierPasse, passes.admin, { mode: 0o600 });
    execFileSync(bin.initdb, ["-D", grappe, "-U", "postgres", "-A", "scram-sha-256", `--pwfile=${fichierPasse}`, "-E", "UTF8", "--locale=C"], { stdio: ["ignore", "ignore", "inherit"] });
    rmSync(fichierPasse);
    demarrer();
    await preparerGrappe(url("postgres", passes.admin, PORT, "postgres"), "architect", passes.migration);
    const adresses: Adresses = {
      DATABASE_URL: url("architect_app", passes.app, PORT, "architect"),
      DATABASE_URL_AUTH: url("architect_auth", passes.auth, PORT, "architect"),
      DATABASE_URL_DIRECT: url("architect_migration", passes.migration, PORT, "architect"),
    };
    writeFileSync(join(racine, "acces.json"), JSON.stringify(adresses, null, 2), { mode: 0o600 });
    console.log("Base locale créée.");
  } else if (!enMarche()) {
    demarrer();
  }
  console.log(`Base locale prête sur 127.0.0.1:${PORT}. Ensuite : pnpm db:migrate, puis pnpm db:seed.`);
} else {
  console.error("Actions : marche, arret, neuf");
  process.exitCode = 1;
}
