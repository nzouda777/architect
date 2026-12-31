import "server-only";
import { archiver, xmlSur } from "@/server/fichiers/tableur";

// Ce que Word et PowerPoint ont en commun : l'enveloppe du fichier. Écrit à la main, comme les tableaux Excel, sans dépendance :
// on sait exactement ce que le fichier contient. Ni auteur, ni date, ni note, ni commentaire.

export const TETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const NS = "http://schemas.openxmlformats.org";
export const REL = `${NS}/officeDocument/2006/relationships`;
export const TYPE = "application/vnd.openxmlformats-officedocument";

export interface Partie {
  nom: string;
  /** Vide pour une liste de liens (`.rels`). */
  type: string;
  xml: string;
}
export const liens = (de: string, l: readonly [id: string, sorte: string, cible: string][]): Partie => ({
  nom: de,
  type: "",
  xml: `<Relationships xmlns="${NS}/package/2006/relationships">${l.map(([id, sorte, cible]) => `<Relationship Id="${id}" Type="${sorte.startsWith("http") ? sorte : `${REL}/${sorte}`}" Target="${cible}"/>`).join("")}</Relationships>`,
});

export function empaqueter(principal: string, titre: string, parties: readonly Partie[]): Uint8Array<ArrayBuffer> {
  const toutes: Partie[] = [
    liens("_rels/.rels", [["rId1", "officeDocument", principal], ["rId2", `${NS}/package/2006/relationships/metadata/core-properties`, "docProps/core.xml"], ["rId3", "extended-properties", "docProps/app.xml"]]),
    { nom: "docProps/core.xml", type: "application/vnd.openxmlformats-package.core-properties+xml", xml: `<cp:coreProperties xmlns:cp="${NS}/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlSur(titre)}</dc:title><dc:language>fr-CA</dc:language></cp:coreProperties>` },
    { nom: "docProps/app.xml", type: `${TYPE}.extended-properties+xml`, xml: `<Properties xmlns="${NS}/officeDocument/2006/extended-properties"><Application>Architect</Application></Properties>` },
    ...parties,
  ];
  const types = `<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${toutes.filter((p) => p.type).map((p) => `<Override PartName="/${p.nom}" ContentType="${p.type}"/>`).join("")}</Types>`;
  return new Uint8Array(archiver([{ nom: "[Content_Types].xml", xml: types }, ...toutes].map((p) => ({ nom: p.nom, octets: Buffer.from(TETE + p.xml, "utf8") }))));
}
