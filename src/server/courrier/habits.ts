import "server-only";
import { habiller, melLien, type Signature } from "@/ecrans/mel/contenus";
import { enHtml, enTexte, type Contenu } from "@/ecrans/mel/rendre";
import { messages } from "@/messages";
import { recuPermis, vendeur } from "@/server/paiement/recus";
import { reglages } from "@/server/securite/env";

/** Le vendeur, sous chaque courriel. En ligne sans vendeur complet, la ligne manque : un repère entre crochets ne sort jamais. */
export function signature(): Signature {
  const v = vendeur();
  return recuPermis(v) ? `${v.nom}, ${v.adresse}` : null;
}
export const ecrits = (c: Contenu): { sujet: string; texte: string; html: string } => ({ sujet: c.sujet, texte: enTexte(c), html: enHtml(c, reglages().APP_URL) });

/** Objet fixe d'un courriel de `courriels.json` → son titre et son bouton. */
const HABITS = new Map(Object.entries(messages.mel.habillage).map(([g, h]) => [(messages.courriels[g as keyof typeof messages.mel.habillage] as { sujet: string }).sujet, h]));

/**
 * Donne l'habit des maquettes à un courriel écrit en texte simple. Le texte reste celui d'origine ; un courriel inconnu, comme une alerte à l'équipe, part tel quel.
 * MelLien a sa propre maquette. Il faudrait le prénom de la personne : seul l'agent `acces` le connaît à cet endroit.
 */
export function enHabit(sujet: string, texte: string): { texte: string; html?: string } {
  const site = reglages().APP_URL;
  if (sujet === messages.courriels.lien.sujet) {
    const adresse = texte.split("\n").find((l) => l.startsWith(`${site}/`));
    if (adresse) return ecrits(melLien({ signature: signature(), adresse, nom: null }));
  }
  const h = HABITS.get(sujet);
  return h ? { texte, html: enHtml(habiller({ sujet, texte, titre: h.titre, bouton: h.bouton, site, signature: signature() }), site) } : { texte };
}
