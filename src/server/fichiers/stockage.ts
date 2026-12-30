import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { modeLocal } from "@/server/securite/env";

// Le stockage privé des fichiers (cours déposés, exports). Une clé est un nom au hasard : jamais un titre, jamais un nom.
// En local, un double garde les fichiers dans `.fichiers/`, hors Git. En ligne, l'agent `ia` branche le vrai stockage ici, et nulle part ailleurs.

export interface Stockage {
  deposer(cle: string, contenu: Uint8Array): Promise<void>;
  /** `null` : le fichier n'existe pas. */
  lire(cle: string): Promise<Buffer | null>;
  /** Effacer un fichier déjà effacé réussit. Une panne lève une erreur : l'appelant garde alors la ligne et recommence plus tard. */
  effacer(cle: string): Promise<void>;
}

const CLE = /^[A-Za-z0-9][\w-]*(?:\/[A-Za-z0-9][\w-]*)*(?:\.[A-Za-z0-9]{1,5})?$/;
const chemin = (cle: string): string => {
  if (!CLE.test(cle)) throw new Error("Clé de fichier refusée");
  return join(/*turbopackIgnore: true*/ process.cwd(), ".fichiers", ...cle.split("/"));
};
const local: Stockage = {
  async deposer(cle, contenu) {
    const f = chemin(cle);
    await mkdir(join(f, ".."), { recursive: true, mode: 0o700 });
    await writeFile(f, contenu, { mode: 0o600 });
  },
  lire: (cle) => readFile(chemin(cle)).catch((e: NodeJS.ErrnoException) => (e.code === "ENOENT" ? null : Promise.reject(new Error("Fichier illisible")))),
  effacer: (cle) => rm(chemin(cle), { force: true }),
};

export function stockage(): Stockage {
  if (modeLocal()) return local;
  throw new Error("Stockage des fichiers non branché");
}
