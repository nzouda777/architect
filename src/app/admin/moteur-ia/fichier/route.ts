import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { definirRoute } from "@/server/acces/cadre";
import { ENTREE_FICHIER, lireEnvoi, TAILLE_ENVOI } from "@/server/ia/fichier";

export const maxDuration = 60;

export const POST = definirRoute({
  nom: "admin.iaLireFichier",
  acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminIA },
  tailleMax: TAILLE_ENVOI,
  entree: ENTREE_FICHIER,
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: ({ entree }) => lireEnvoi(entree.contenu),
});
