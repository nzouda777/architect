import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { CHEMINS } from "@/server/acces/chemins";
import { finirFournisseur, noterRefusFournisseur, raisonFournisseur } from "@/server/acces/fournisseurs";
import { lireTemoinLien } from "@/server/acces/liens";
import { reglages } from "@/server/securite/env";

/** Seulement des chemins écrits dans le code : jamais une adresse reçue. */
const aller = (chemin: string) => new Response(null, { status: 303, headers: { location: `${reglages().APP_URL}${chemin}`, "cache-control": "no-store" } });

/** Retour de Google ou Microsoft : la session est déjà ouverte par `/api/auth/callback/…`, ou refusée avec un code. */
export const GET = definirRoute({
  nom: "cpt.suiteFournisseur",
  acces: { genre: "public", raison: "Ne fait que terminer une connexion commencée dans ce navigateur" },
  entree: z.object({ error: z.string().max(100).optional() }),
  limite: { action: "ecriture", cles: ({ visite }) => ({ session: visite.lire("appareil") ?? visite.reseau.cle }) },
  operation: async ({ entree, visite, ensuite }) => {
    const debut = lireTemoinLien(visite);
    if (entree.error) {
      const raison = raisonFournisseur(entree.error);
      ensuite(() => noterRefusFournisseur(visite, raison));
      return aller(`${CHEMINS.connexion}?refus=${raison}`);
    }
    // Sans témoin, personne n'a commencé ici : rien à terminer.
    if (!debut || debut.courriel) return aller(CHEMINS.choixEspace);
    const r = await finirFournisseur(visite, debut.voulu, debut.suite);
    if (r.etat !== "entre") return aller(`${CHEMINS.connexion}?refus=panne`);
    ensuite(r.finir);
    return aller(r.chemin);
  },
});
