import "server-only";
import { createTranslator } from "next-intl";
import { melSoumission } from "@/ecrans/mel/contenus";
import { calculerLicence, ecrireCents, ecrireNombre, PROVINCES_NOMS, type Province } from "@/ecrans/site/licence";
import { dateLongue } from "@/i18n/echeance";
import { messages } from "@/messages";
import { route } from "@/routes";
import { adressePage } from "@/server/acces/courriels";
import type { Piece } from "@/server/courrier";
import { signature } from "@/server/courrier/habits";
import { poster } from "@/server/courrier/poster";
import { avecSysteme, t, uuidV7 } from "@/server/db";
import { comptesSoumission, documentsPrets, soumissionPdf } from "./soumission";

// Contact et soumission : un dossier dans le support, lu par l'équipe seulement.

export type RoleContact = "enseignant" | "direction" | "parent";
type Dossier = { nom: string; courriel: string; role: RoleContact; sujet: string; source: "contact" | "soumission"; texte: string };
type Tx = Parameters<Parameters<typeof avecSysteme>[1]>[0];

async function ouvrirDossier(tx: Tx, d: Dossier): Promise<void> {
  const id = uuidV7();
  await tx.insert(t.supportTickets).values({ id, contactName: d.nom, contactEmail: d.courriel, contactRole: d.role, subject: d.sujet, source: d.source });
  await tx.insert(t.supportMessages).values({ ticketId: id, body: d.texte });
}

const traduire = createTranslator({ locale: "fr-CA", messages, namespace: "courriels" });

export const enregistrerContact = (d: { nom: string; courriel: string; role: RoleContact; message: string }): Promise<void> =>
  avecSysteme("message du site", (tx) => ouvrirDossier(tx, { nom: d.nom, courriel: d.courriel, role: d.role, sujet: traduire("contactSujet", { role: d.role }), source: "contact", texte: d.message }));

const VALIDITE_JOURS = 60;
export interface DemandeSoumission {
  ecole: string;
  province: Province;
  nom: string;
  courriel: string;
  eleves: number;
  demo: boolean;
}
/** Le prix est calculé ici, jamais lu dans la demande. Rend l'envoi du courriel, à faire après la réponse. */
export async function enregistrerSoumission(d: DemandeSoumission): Promise<() => Promise<void>> {
  const { sousTotal, taxes, total } = calculerLicence(d.eleves, d.province);
  const id = uuidV7();
  const fin = new Date(Date.now() + VALIDITE_JOURS * 86_400_000);
  const valeurs = { nombre: ecrireNombre(d.eleves), province: PROVINCES_NOMS[d.province], sousTotal: ecrireCents(sousTotal), taxes: ecrireCents(taxes), total: ecrireCents(total) };
  await avecSysteme("demande de soumission", async (tx) => {
    await tx.insert(t.quotes).values({ id, schoolName: d.ecole, province: d.province, contactName: d.nom, contactEmail: d.courriel, seats: d.eleves, subtotalCents: sousTotal, taxCents: taxes, totalCents: total, wantsDemo: d.demo, validUntil: fin });
    await ouvrirDossier(tx, { nom: d.nom, courriel: d.courriel, role: "direction", sujet: traduire("soumissionSujetDossier", { nombre: valeurs.nombre }), source: "soumission", texte: traduire("soumissionDossier", { ...valeurs, ecole: d.ecole, demo: d.demo ? "oui" : "non" }) });
  });
  return async () => {
    // Le courriel ne reprend aucun texte libre : un inconnu ne peut pas s'en servir pour écrire à quelqu'un d'autre.
    const numero = id.slice(-8).toUpperCase();
    const date = dateLongue(fin);
    const pieces: Piece[] = documentsPrets() ? [{ nom: `soumission-${numero}.pdf`, type: "application/pdf", contenu: soumissionPdf({ numero, eleves: d.eleves, province: d.province, date: dateLongue(new Date()), fin: date }) }] : [];
    const contenu = melSoumission({ numero, nombre: valeurs.nombre, date, jointe: pieces.length > 0, ...comptesSoumission(d.eleves, d.province), signature: signature(), adresse: adressePage(route("SitEcoles")) });
    await poster("soumission", d.courriel, contenu, `soumission-${id}`, pieces);
  };
}

export const enregistrerAvis = (article: string, utile: boolean): Promise<void> =>
  avecSysteme("avis sur une page d'aide", async (tx) => {
    await tx.insert(t.helpVotes).values({ article, helpful: utile });
  });
