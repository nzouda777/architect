import "server-only";
import { createTranslator } from "next-intl";
import { calculerLicence, detaillerTaxes, ecrireCents, ecrireNombre, ecrireTaxe, PROVINCES_NOMS, type Province } from "@/ecrans/site/licence";
import { dateLongue } from "@/i18n/echeance";
import { messages } from "@/messages";
import { facturePdf } from "@/server/fichiers/facture-ecole";
import { ecrirePdf } from "@/server/fichiers/pdf";
import { recuPermis, vendeur } from "@/server/paiement/recus";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "site.soumissionPdf" });
/** En ligne sans vendeur complet, aucun document commercial ne sort : les pages n'en promettent alors aucun. */
export const documentsPrets = (): boolean => recuPermis(vendeur());
export const EXEMPLE_FACTURE = "/ecoles/soumission/exemple";

export const comptesSoumission = (eleves: number, province: Province) => {
  const { sousTotal, total } = calculerLicence(eleves, province);
  return { sousTotal: ecrireCents(sousTotal), taxes: detaillerTaxes(sousTotal, province).map((x) => ({ nom: ecrireTaxe(x), montant: ecrireCents(x.cents) })), total: ecrireCents(total) };
};

/**
 * Deux pages : le prix, puis ce qui est compris. Le nom de l'école est une ligne à remplir : c'est un texte libre tapé par un inconnu,
 * et ce document part à l'adresse qu'il a donnée.
 */
export function soumissionPdf(d: { numero: string; eleves: number; province: Province; date: string; fin: string }): Buffer {
  const v = vendeur();
  const m = comptesSoumission(d.eleves, d.province);
  const titre = t("titre", { numero: d.numero });
  return ecrirePdf({
    titre,
    pied: `Architect, ${titre}`,
    blocs: [
      { genre: "titre", texte: titre },
      { genre: "gris", texte: t("dates", { date: d.date, fin: d.fin }) },
      { genre: "espace" },
      { genre: "champ", nom: t("ecole"), lignes: 1 },
      { genre: "texte", texte: t("province", { province: PROVINCES_NOMS[d.province] }) },
      { genre: "sous", texte: t("vendeur") },
      { genre: "texte", texte: [v.nom, v.adresse, v.taxes].join("\n") },
      { genre: "espace" },
      { genre: "ligne", nom: t("ligne", { nombre: ecrireNombre(d.eleves) }), valeur: m.sousTotal },
      ...m.taxes.map((x) => ({ genre: "ligne" as const, nom: x.nom, valeur: x.montant })),
      { genre: "ligne", nom: t("total"), valeur: m.total, fort: true },
      { genre: "espace" },
      { genre: "texte", texte: t("engage") },
      { genre: "page" },
      ...(["inclus", "payer", "enfants", "suite"] as const).flatMap((x) => [{ genre: "sous" as const, texte: t(`${x}.titre`) }, { genre: "texte" as const, texte: t(`${x}.texte`) }]),
      { genre: "espace" },
      { genre: "champ", nom: t("signature"), lignes: 2 },
    ],
  });
}

export function exempleFacture(): Buffer | null {
  if (!documentsPrets()) return null;
  const v = vendeur();
  const eleves = 340;
  const ici = new Date();
  return facturePdf(
    {
      numero: "",
      date: dateLongue(ici),
      statut: "ouverte",
      echeance: dateLongue(new Date(ici.getTime() + 30 * 86_400_000)),
      payeeLe: null,
      client: { nom: t("exempleEcole"), adresse: t("exempleAdresse"), bon: null },
      vendeur: { nom: v.nom, adresse: v.adresse, taxes: v.taxes },
      ligne: t("ligne", { nombre: ecrireNombre(eleves) }),
      ...comptesSoumission(eleves, "QC"),
    },
    true,
  );
}
