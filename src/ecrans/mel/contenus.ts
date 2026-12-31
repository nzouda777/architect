import { createTranslator } from "next-intl";
import type { Credit } from "@/ecrans/site/licence";
import { messages } from "@/messages";
import type { Bloc, Contenu } from "./rendre";

// Les courriels des maquettes, un par fonction. Rien n'est lu ici : ni base, ni réglage. Les montants et les dates arrivent déjà écrits.

const traduire = createTranslator({ locale: "fr-CA", messages, namespace: "mel" });
const t = traduire as unknown as (cle: string, v?: Record<string, string | number>) => string;

const AUCUN = "aucun";
/** « Bonjour Nadia, » avec le seul prénom d'un adulte, ou « Bonjour, ». */
export const bonjour = (nom: string | null): string => t("commun.bonjour", { prenom: nom?.trim().split(/\s+/)[0]?.slice(0, 40) || AUCUN });
/** « de l'École des Érables », « du Collège Laval », « de Saint-Jean ». */
export const deEcole = (nom: string): string => (/^(?:école|academie|académie|institut|externat|[aeiouyéèêàâîôû])/i.test(nom) ? `de l'${nom}` : /^(?:collège|centre|pensionnat|couvent)\b/i.test(nom) ? `du ${nom}` : `de ${nom}`);
/** L'objet tient sur une ligne : un nom ne peut pas y ajouter un en-tête ni le remplir. */
const objet = (s: string): string => s.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").replace(/ {2,}/g, " ").trim().slice(0, 150);
const p = (texte: string, plus: { gris?: boolean; fort?: string } = {}): Bloc => ({ genre: "texte", texte, ...plus });

/** Le vendeur sous chaque courriel. `null` : il n'est pas encore connu, et rien n'est inventé. */
export type Signature = string | null;
const faire = (c: Omit<Contenu, "pied" | "blocs"> & { blocs: (Bloc | null)[] }, signature: Signature, pied: string = t("commun.compte")): Contenu => ({ ...c, sujet: objet(c.sujet), blocs: c.blocs.filter((b) => b !== null), pied: signature ? [pied, signature] : [pied] });

type Commun = { signature: Signature; adresse: string };

export const melLien = (d: Commun & { nom: string | null }): Contenu =>
  faire({ sujet: t("MelLien.sujet"), titre: t("MelLien.titre"), blocs: [p(t("MelLien.texte", { bonjour: bonjour(d.nom) })), p(t("MelLien.ignorez"), { gris: true })], bouton: { texte: t("MelLien.bouton"), adresse: d.adresse } }, d.signature);

/** `enfant` : la maquette seulement. L'adresse a été tapée par l'enseignant et n'est pas vérifiée : le vrai courriel ne nomme pas l'enfant. */
export const melAccord = (d: Commun & { qui: string; nom: string; ecole: string | null; enfant?: { prenom: string; classe: string } }): Contenu => {
  const v = { prenom: d.enfant?.prenom ?? AUCUN, classe: d.enfant?.classe ?? "" };
  return faire(
    { sujet: t("MelAccord.sujet", { qui: d.qui }), titre: t("MelAccord.titre", v), blocs: [p(t("MelAccord.texte", v)), p(t("MelAccord.choix", v)), d.enfant ? null : p(t("MelAccord.delai"), { gris: true })], bouton: { texte: t("MelAccord.bouton"), adresse: d.adresse } },
    d.signature,
    d.ecole ? t("MelAccord.pied", { nom: d.nom, ecole: d.ecole }) : t("MelAccord.piedSeul", { nom: d.nom }),
  );
};

export const melBienvenue = (d: Commun): Contenu =>
  faire({ sujet: t("MelBienvenue.sujet"), titre: t("MelBienvenue.titre"), blocs: [{ genre: "lignes", lignes: ["a", "b", "c"].map((x) => ({ nom: t(`MelBienvenue.${x}`), detail: t(`MelBienvenue.${x}Detail`) })) }], bouton: { texte: t("MelBienvenue.bouton"), adresse: d.adresse } }, d.signature);

type Compte = { total: string; taxes: { nom: string; montant: string }[] };
const lignesDe = (nom: string, sousTotal: string, credit: Credit | null, d: Compte): Bloc => ({
  genre: "lignes",
  lignes: [{ nom, valeur: sousTotal }, ...(credit ? [{ nom: t("MelRecu.credit", { genre: credit.genre }), valeur: credit.montant }] : []), ...d.taxes.map((x) => ({ nom: x.nom, valeur: x.montant })), { nom: t("MelRecu.total"), valeur: d.total, fort: true }],
});
/** `prochain` nul : l'arrêt est déjà demandé. */
export const melRecu = (d: Commun & Compte & { offre: "famille" | "pro"; rythme: "mois" | "an"; sousTotal: string; credit: Credit | null; prochain: string | null }): Contenu =>
  faire({ sujet: t("MelRecu.sujet", { total: d.total }), titre: t("MelRecu.titre"), blocs: [lignesDe(t("MelRecu.offre", { offre: d.offre, rythme: d.rythme }), d.sousTotal, d.credit, d), p(d.prochain ? t("MelRecu.prochain", { date: d.prochain }) : t("MelRecu.fin"))], bouton: { texte: t("MelRecu.bouton"), adresse: d.adresse } }, d.signature);
/** La facture acquittée d'une école, promise par EcoPaye. Même forme que le reçu. */
export const melLicence = (d: Commun & Compte & { numero: string; ligne: string; sousTotal: string; fin: string }): Contenu =>
  faire({ sujet: t("MelLicence.sujet", { numero: d.numero }), titre: t("MelLicence.titre"), blocs: [lignesDe(d.ligne, d.sousTotal, null, d), p(t("MelLicence.fin", { date: d.fin }))], bouton: { texte: t("MelLicence.bouton"), adresse: d.adresse } }, d.signature);

/** `enfant` : le seul enfant de cette personne, et seulement à l'adresse de son propre compte. */
type Personne = { nom: string | null; enfant: string | null };
export const melEchec = (d: Commun & Personne & { total: string; date: string; jusque: string; essais: string | null }): Contenu =>
  faire(
    {
      sujet: t("MelEchec.sujet"),
      titre: t("MelEchec.titre"),
      blocs: [p(t("MelEchec.texte", { bonjour: bonjour(d.nom), total: d.total, date: d.date, jusque: d.jusque, acces: d.enfant ? t("phrases.accesDe", { prenom: d.enfant }) : t("phrases.acces") })), d.essais ? p(t("MelEchec.essais", { essais: d.essais })) : null],
      bouton: { texte: t("MelEchec.bouton"), adresse: d.adresse },
    },
    d.signature,
  );
export const melRenouv = (d: Commun & { nom: string | null; total: string; date: string; dateLongue: string; fin4: string | null }): Contenu =>
  faire(
    { sujet: t("MelRenouv.sujet", { date: d.date }), titre: t("MelRenouv.titre"), blocs: [p(t(d.fin4 ? "MelRenouv.texte" : "MelRenouv.sansCarte", { bonjour: bonjour(d.nom), total: d.total, dateLongue: d.dateLongue, fin: d.fin4 ?? "" })), p(t("MelRenouv.arret"))], bouton: { texte: t("MelRenouv.bouton"), adresse: d.adresse } },
    d.signature,
    t("MelRenouv.pied"),
  );
/** `jusque` nul : l'arrêt est immédiat. */
export const melArret = (d: Commun & Personne & { jusque: string | null; ecole?: boolean }): Contenu => {
  const salut = bonjour(d.nom);
  const texte = d.ecole ? t("MelArret.ecole", { bonjour: salut }) : d.jusque ? t("MelArret.texte", { bonjour: salut, jusque: d.jusque, compte: d.enfant ? t("phrases.compteDe", { prenom: d.enfant }) : t("phrases.compte"), possessif: d.enfant ? "ses" : "vos" }) : t("MelArret.fini", { bonjour: salut });
  return faire({ sujet: t("MelArret.sujet"), titre: t("MelArret.titre"), blocs: [p(texte)], bouton: { texte: t("MelArret.bouton"), adresse: d.adresse } }, d.signature);
};
/** `detail` : la maquette seulement. Le vrai courriel ne donne ni prénom ni résultat (docs/decisions.md) : ils se lisent dans l'espace du parent. */
export const melBilan = (d: Commun & { arreter?: string; detail: { enfant: string; resultat: string; bien: string; resiste: string; activite: string } | null }): Contenu =>
  faire(
    {
      sujet: t("MelBilan.sujet", { prenom: d.detail?.enfant ?? AUCUN }),
      titre: d.detail?.resultat ?? t("MelBilan.titre"),
      blocs: d.detail ? [p(d.detail.bien, { fort: t("MelBilan.bien") }), p(d.detail.resiste, { fort: t("MelBilan.resiste") }), { genre: "encadre", texte: t("MelBilan.ensemble", { activite: d.detail.activite }) }] : [p(t("MelBilan.attend"))], bouton: { texte: t("MelBilan.bouton"), adresse: d.adresse } },
    d.signature,
    d.arreter ? `${t("MelBilan.pied")} ${t("MelBilan.arreter", { adresse: d.arreter })}` : t("MelBilan.pied"),
  );
export const melInvite = (d: Commun & { par: string; nom: string | null; ecole: string; role: "enseignant" | "direction"; jours?: number }): Contenu =>
  faire({ sujet: t("MelInvite.sujet", { nom: d.par }), titre: t("MelInvite.titre"), blocs: [p(t("MelInvite.texte", { bonjour: bonjour(d.nom), deEcole: deEcole(d.ecole), role: d.role })), d.jours ? p(t("MelInvite.delai", { jours: d.jours }), { gris: true }) : null], bouton: { texte: t("MelInvite.bouton"), adresse: d.adresse } }, d.signature);
export const melFacture = (d: Commun & { nom: string | null; numero: string; ecole: string; total: string; annee: string; eleves: number; avant: string }): Contenu =>
  faire({ sujet: t("MelFacture.sujet", { numero: d.numero, ecole: d.ecole }), titre: t("MelFacture.titre", { total: d.total }), blocs: [p(t("MelFacture.texte", { bonjour: bonjour(d.nom), annee: d.annee, eleves: d.eleves, date: d.avant }))], bouton: { texte: t("MelFacture.bouton"), adresse: d.adresse } }, d.signature);
/** `suite` : ce qui arrive à l'accès. `gratuit` : tout est rendu. */
export const melRemb = (d: Commun & Personne & { montant: string; fin4: string | null; suite: "gratuit" | "garde" | "licence" | null }): Contenu => {
  const suite = d.suite === "gratuit" ? t("MelRemb.gratuit", { compte: d.enfant ? t("phrases.CompteDe", { prenom: d.enfant }) : t("phrases.Compte") }) : d.suite ? t(`MelRemb.${d.suite}`) : "";
  return faire({ sujet: t("MelRemb.sujet", { montant: d.montant }), titre: t("MelRemb.titre"), blocs: [p([t(d.fin4 ? "MelRemb.texte" : "MelRemb.sansCarte", { bonjour: bonjour(d.nom), montant: d.montant, fin: d.fin4 ?? "" }), suite].filter(Boolean).join(" "))], bouton: { texte: t("MelRemb.bouton"), adresse: d.adresse } }, d.signature);
};
/** Absent des maquettes : la demande est refusée, avec la raison écrite par l'équipe pour la personne. */
export const melRembRefus = (d: Commun & { nom: string | null; montant: string; date: string; raison: string }): Contenu =>
  faire({ sujet: t("MelRembRefus.sujet"), titre: t("MelRembRefus.titre"), blocs: [p(t("MelRembRefus.texte", { bonjour: bonjour(d.nom), montant: d.montant, date: d.date })), p(d.raison, { fort: t("MelRembRefus.raison") }), p(t("MelRembRefus.suite"))], bouton: { texte: t("MelRembRefus.bouton"), adresse: d.adresse } }, d.signature);
export const melSoumission = (d: Commun & Compte & { numero: string; nombre: string; sousTotal: string; date: string; jointe: boolean }): Contenu =>
  faire(
    { sujet: t("MelSoumission.sujet"), titre: t("MelSoumission.titre", { total: d.total }), blocs: [p(t(d.jointe ? "MelSoumission.texte" : "MelSoumission.sansPdf", { numero: d.numero, date: d.date })), lignesDe(t("MelSoumission.eleves", { nombre: d.nombre }), d.sousTotal, null, d), p(t("MelSoumission.inclus")), p(t("MelSoumission.ignorez"), { gris: true })], bouton: { texte: t("MelSoumission.bouton"), adresse: d.adresse } },
    d.signature,
  );

/** Un courriel sans maquette : son texte, avec le même habit. Une ligne qui est exactement une adresse du site devient le bouton. */
export function habiller(d: { sujet: string; texte: string; titre: string; bouton: string; site: string; signature: Signature }): Contenu {
  const blocs: Bloc[] = [];
  let adresse: string | null = null;
  for (const bout of d.texte.split(/\n{2,}/)) {
    const lignes = bout.split("\n").filter((l) => {
      if (!d.bouton || adresse || !(l === d.site || l.startsWith(`${d.site}/`)) || /\s/.test(l)) return true;
      adresse = l;
      return false;
    });
    const texte = lignes.join("\n").trim();
    if (texte && texte !== messages.courriels.signature) blocs.push(p(texte));
  }
  return faire({ sujet: d.sujet, titre: d.titre, blocs, ...(adresse ? { bouton: { texte: d.bouton, adresse } } : {}) }, d.signature);
}
