import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { baseApp, type Tx } from "./connexion";
import { auditLog } from "./schema";

// Une opération = une transaction = une identité. `set_config(…, true)` vaut SET LOCAL : tout disparaît à la fin,
// la connexion retourne vide dans le pool. Les valeurs sont des paramètres, jamais du texte collé dans la requête.

const uuid = z.uuid();
const motif = z.string().trim().min(3).max(300);
const DELAI = "15s";

interface Contexte {
  acteur: "" | "eleve" | "adulte" | "equipe" | "systeme";
  identite?: string;
  espace?: string;
  motif?: string;
  dossier?: string;
}

function dans<T>(c: Contexte, faire: (tx: Tx) => Promise<T>): Promise<T> {
  return baseApp().transaction(async (tx) => {
    await tx.execute(sql`select
      set_config('app.acteur', ${c.acteur}, true),
      set_config('app.identite', ${c.identite ?? ""}, true),
      set_config('app.espace', ${c.espace ?? ""}, true),
      set_config('app.motif', ${c.motif ?? ""}, true),
      set_config('app.dossier', ${c.dossier ?? ""}, true),
      set_config('statement_timeout', ${DELAI}, true)`);
    return faire(tx);
  });
}

/** L'élève connecté. `eleveId` vient de `connexion.session_eleve()`, jamais du navigateur. */
export const avecEleve = async <T>(eleveId: string, faire: (tx: Tx) => Promise<T>) => dans({ acteur: "eleve", identite: uuid.parse(eleveId) }, faire);

export type EspaceAdulte = "enseignant" | "famille" | "ecole";

/**
 * Un adulte dans un espace. L'espace limite les droits : une enseignante qui est aussi parent ne voit pas
 * son enfant depuis l'espace enseignant. `userId` vient de la session Better Auth.
 */
export const avecAdulte = async <T>(adulte: { userId: string; espace: EspaceAdulte }, faire: (tx: Tx) => Promise<T>) =>
  dans({ acteur: "adulte", identite: uuid.parse(adulte.userId), espace: z.enum(["enseignant", "famille", "ecole"]).parse(adulte.espace) }, faire);

/** L'équipe Architect. La base vérifie le rôle dans `staff_roles`. Aucun élève n'est visible ici. */
export const avecEquipe = async <T>(membre: { userId: string }, faire: (tx: Tx) => Promise<T>) => dans({ acteur: "equipe", identite: uuid.parse(membre.userId) }, faire);

/** L'équipe ouvre le dossier d'un élève, d'un seul, avec un motif. L'accès est écrit au journal avant toute lecture. */
export const avecDossier = async <T>(acces: { userId: string; eleveId: string; motif: string }, faire: (tx: Tx) => Promise<T>) => {
  const identite = uuid.parse(acces.userId);
  const dossier = uuid.parse(acces.eleveId);
  const raison = motif.parse(acces.motif);
  return dans({ acteur: "equipe", identite, dossier, motif: raison }, async (tx) => {
    await tx.insert(auditLog).values({ actorKind: "equipe", actorId: identite, action: "dossier_eleve_consulte", reason: raison, targetKind: "eleve", targetId: dossier });
    return faire(tx);
  });
};

/** Tâche planifiée, message de Stripe, formulaire public. `tache` nomme la raison. Jamais pour répondre à une page. */
export const avecSysteme = async <T>(tache: string, faire: (tx: Tx) => Promise<T>) => dans({ acteur: "systeme", motif: motif.parse(tache) }, faire);

/** Visiteur : tables de référence et bandeau en cours seulement. */
export const sansIdentite = async <T>(faire: (tx: Tx) => Promise<T>) => dans({ acteur: "" }, faire);
