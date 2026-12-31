import "server-only";
import { createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { secretServeur } from "./env";

// Seulement les fonctions de `node:crypto`. Rien d'inventé ici.

export type Usage = "courriel" | "reseau" | "limite" | "image" | "code-2fa" | "code-courriel";
const cles = new Map<Usage, Buffer>();

/** Une clé par usage, dérivée de HMAC_SECRET : une empreinte de réseau ne se compare pas à une empreinte de courriel. */
function cle(usage: Usage): Buffer {
  let c = cles.get(usage);
  if (!c) cles.set(usage, (c = Buffer.from(hkdfSync("sha256", secretServeur("HMAC_SECRET"), "architect", usage, 32))));
  return c;
}

/** Empreinte d'une valeur courte ou devinable (courriel, réseau, image). Sans la clé du serveur, on ne peut pas la retrouver par essais. */
export const empreinte = (usage: Usage, ...parties: readonly string[]): string => createHmac("sha256", cle(usage)).update(JSON.stringify(parties)).digest("base64url");

/** Jeton de 256 bits. Le navigateur le garde, la base n'a que `empreinteJeton`. */
export const nouveauJeton = (): string => randomBytes(32).toString("base64url");
export const estJeton = (v: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(v);

/** Un jeton de 256 bits ne se devine pas : SHA-256 suffit, en base64url comme Better Auth. */
export const empreinteJeton = (jeton: string): string => createHash("sha256").update(jeton).digest("base64url");
