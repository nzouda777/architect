"use server";

import { z } from "zod";
import { ARTICLES } from "@/ecrans/site/SitAide/articles";
import { ELEVES_MAX, PROVINCES_CODES } from "@/ecrans/site/licence";
import { route } from "@/routes";
import { definirAction, versPage } from "@/server/acces/cadre";
import { ACCUEILS, CHEMINS } from "@/server/acces/chemins";
import { adulteCourant } from "@/server/acces/identite";
import { demanderLien, lireTemoinLien } from "@/server/acces/liens";
import type { Visite } from "@/server/acces/visite";
import { nettoyerCourriel, verifierCourriel } from "@/server/securite/courriel";
import { journaliser } from "@/server/securite/journal";
import { CHAMP_PIEGE } from "@/server/securite/robots";
import { enregistrerAvis, enregistrerContact, enregistrerSoumission } from "@/server/site/demandes";
import { garderCourriel, garderSoumission } from "@/server/site/saisie";

// Actions du site public. Personne n'est connecté : chacune a sa limite, et rien n'y révèle si un compte existe.

const publique = (raison: string) => ({ genre: "public", raison }) as const;
const piege = z.string().max(500).optional();
const courriel = z.string().max(320);
/** Un nom ne contient ni balise, ni adresse, ni retour à la ligne. */
const nom = z.string().trim().min(2).max(120).regex(/^[^<>@\p{Cc}]+$/u);
/** Un texte libre : les retours à la ligne et les tabulations passent, les autres caractères de contrôle non. */
const texteLibre = (max: number) => z.string().trim().min(2).max(max).regex(/^(?:[\n\r\t]|[^\p{Cc}])+$/u);

const limiteFormulaire = { action: "formulaire.public", cles: ({ entree, visite }: { entree: { courriel: string }; visite: Visite }) => ({ reseau: visite.reseau.cle, courriel: nettoyerCourriel(entree.courriel)?.courriel ?? "" }) } as const;
const limiteVisite = { action: "ecriture", cles: ({ visite }: { visite: Visite }) => ({ session: visite.reseau.cle }) } as const;

/** Un robot voit la même page qu'une personne. L'essai est noté. */
async function pieger(v: Visite, champ: string | undefined): Promise<boolean> {
  if (!champ) return false;
  await journaliser({ raison: "robot", espace: "public", reseau: v.reseau, appareil: v.appareil, requete: v.requete });
  return true;
}
const REFUS = { invalide: "courriel", temporaire: "temporaire", sans_serveur: "sansServeur" } as const;

/** Accueil : le courriel tapé suit dans un témoin, jamais dans l'adresse. */
export const commencerEssai = definirAction({
  nom: "site.commencerEssai",
  acces: publique("Bouton « Créer mon premier jeu » de l'accueil"),
  entree: z.object({ courriel: courriel.optional() }),
  limite: limiteVisite,
  operation: async ({ entree }) => {
    await garderCourriel(entree.courriel ?? "");
    return versPage(CHEMINS.inscription);
  },
});

/** Première étape : le lien part, et la personne continue sans quitter la page. */
export const demanderInscription = definirAction({
  nom: "site.demanderInscription",
  acces: publique("Création d'un compte enseignant"),
  entree: z.object({ courriel, [CHAMP_PIEGE]: piege }),
  limite: { interne: "compte.inscription" },
  operation: async ({ entree, visite, ensuite }) => {
    if (await pieger(visite, entree[CHAMP_PIEGE])) return { etat: "envoye" as const };
    // La page relit cette adresse : après un refus ou un rechargement, elle sait de quel essai il s'agit.
    await garderCourriel(entree.courriel);
    // Le nom n'est pas demandé ici : la personne l'écrit dans son compte.
    const r = await demanderLien(visite, { courriel: entree.courriel, voulu: "enseignant", inscription: { nom: "", espace: "enseignant" } });
    if (r.etat === "bloque") return versPage(CHEMINS.pause);
    if (r.etat === "arrete" || r.etat === "sans_courriel") return r;
    // Adresse temporaire ou sans serveur : CptMail l'explique, à la même adresse.
    if (r.etat === "refuse") return r.raison === "invalide" ? { etat: "invalide" as const } : versPage(CHEMINS.inscription);
    ensuite(r.finir);
    return { etat: "envoye" as const };
  },
});

/** Troisième étape : la leçon est gardée par le navigateur. Le serveur dit seulement où aller. */
export const finirInscription = definirAction({
  nom: "site.finirInscription",
  acces: publique("Dernière étape, avant l'ouverture du lien"),
  entree: z.object({}),
  limite: limiteVisite,
  operation: async ({ visite }) => {
    if (lireTemoinLien(visite)?.courriel) return versPage(CHEMINS.lienEnvoye);
    // Le lien vient d'être ouvert dans un autre onglet.
    if ((await adulteCourant()).etat === "ouverte") return versPage(ACCUEILS.enseignant);
    return { etat: "recommencer" as const };
  },
});

export const ecrireContact = definirAction({
  nom: "site.ecrireContact",
  acces: publique("Formulaire de contact"),
  entree: z.object({ role: z.enum(["enseignant", "direction", "parent"]), nom, courriel, message: texteLibre(4000), [CHAMP_PIEGE]: piege }),
  limite: limiteFormulaire,
  operation: async ({ entree, visite }) => {
    if (await pieger(visite, entree[CHAMP_PIEGE])) return { etat: "recu" as const };
    const verdict = await verifierCourriel(entree.courriel);
    if (!verdict.accepte) return { etat: "courriel" as const, raison: REFUS[verdict.raison] };
    await enregistrerContact({ nom: entree.nom, courriel: verdict.courriel, role: entree.role, message: entree.message });
    return { etat: "recu" as const };
  },
});

export const demanderSoumission = definirAction({
  nom: "site.demanderSoumission",
  acces: publique("Demande de soumission d'une école"),
  entree: z.object({
    ecole: nom,
    province: z.enum(PROVINCES_CODES),
    nom,
    courriel,
    eleves: z.string().trim().max(12).transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{1,6}$/)).transform(Number).pipe(z.number().int().min(1).max(ELEVES_MAX)),
    demo: z.enum(["oui", "non"]).default("non"),
    [CHAMP_PIEGE]: piege,
  }),
  limite: limiteFormulaire,
  operation: async ({ entree, visite, ensuite }) => {
    const { ecole, province, eleves } = entree;
    const demo = entree.demo === "oui";
    if (await pieger(visite, entree[CHAMP_PIEGE])) {
      await garderSoumission({ courriel: nettoyerCourriel(entree.courriel)?.courriel ?? "", demo });
      return versPage(route("EcoDevisOk"));
    }
    const verdict = await verifierCourriel(entree.courriel);
    if (!verdict.accepte) return { etat: "courriel" as const, raison: REFUS[verdict.raison] };
    ensuite(await enregistrerSoumission({ ecole, province, nom: entree.nom, courriel: verdict.courriel, eleves, demo }));
    await garderSoumission({ courriel: verdict.courriel, demo });
    return versPage(route("EcoDevisOk"));
  },
});

/** Un avis sans nom. Son compteur est à part : des avis ne ferment jamais le formulaire de contact. */
export const donnerAvis = definirAction({
  nom: "site.donnerAvis",
  acces: publique("Avis sur une page d'aide, sans identité"),
  entree: z.object({ article: z.enum(ARTICLES), utile: z.boolean() }),
  limite: { action: "recherche", cles: ({ visite }) => ({ session: `avis:${visite.reseau.cle}` }) },
  operation: async ({ entree }) => {
    await enregistrerAvis(entree.article, entree.utile);
    return { etat: "recu" as const };
  },
});
