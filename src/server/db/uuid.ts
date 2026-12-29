import { randomBytes } from "node:crypto";

/**
 * UUID v7 créé par l'application. À utiliser quand l'acteur a le droit d'ajouter une ligne sans pouvoir la relire
 * (créer un élève, un rattachement) : `RETURNING` échouerait à cause de la RLS.
 */
export function uuidV7(maintenant = Date.now()): string {
  const o = randomBytes(16);
  o.writeUIntBE(maintenant, 0, 6);
  o[6] = (o[6]! & 0x0f) | 0x70;
  o[8] = (o[8]! & 0x3f) | 0x80;
  const h = o.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
