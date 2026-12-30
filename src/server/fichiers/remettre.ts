import "server-only";
import { TYPE_XLSX } from "./tableur";

const TYPES = { pdf: "application/pdf", xlsx: TYPE_XLSX, csv: "text/csv; charset=utf-8" } as const;
/** Un fichier toujours téléchargé, jamais affiché ni gardé en mémoire par un intermédiaire. `nom` : sans prénom ni courriel, il reste dans l'historique du navigateur. */
export const remettre = (contenu: Buffer | string, nom: string, type: keyof typeof TYPES): Response =>
  new Response(typeof contenu === "string" ? contenu : new Uint8Array(contenu), {
    headers: { "content-type": TYPES[type], "content-disposition": `attachment; filename="${nom.replace(/[^\w.-]/g, "-")}.${type}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  });
