import "server-only";
import type { LanguageModel } from "ai";
import type { z } from "zod";
import { demandeAnalyse, demandeJeu, reglesDe, type Cadrage, type DemandeJeu } from "./consignes";
import type { Contexte } from "./controles";
import { analyseFausse, jeuFaux } from "./faux";
import { lireReglagesIA, type ReglagesIA } from "./reglages";
import { SORTIE_ANALYSE, SORTIE_JEU, type SortieAnalyse, type SortieJeu } from "./schemas";

// Le seul fichier qui parle à un fournisseur d'IA. Une demande, une réponse dans un schéma : ni outil, ni conversation, ni recherche.

export interface Jetons {
  entree: number;
  sortie: number;
}
export type CodeIA = "reponse" | "delai" | "refus" | "surcharge" | "service";
/** Le message d'un fournisseur peut contenir le cours : il n'est ni gardé, ni journalisé. Seul un code sort d'ici. */
export class ErreurIA extends Error {
  constructor(
    readonly code: CodeIA,
    /** Un appel raté peut avoir coûté. */
    readonly jetons: Jetons | null = null,
  ) {
    super(code);
    this.name = "ErreurIA";
  }
}
export interface Demande {
  ctx: Contexte;
  cadrage: Cadrage;
}
export interface Modele {
  reglages: ReglagesIA;
  analyser(d: Demande): Promise<{ sortie: SortieAnalyse; jetons: Jetons }>;
  proposer(d: Demande & { jeu: DemandeJeu }): Promise<{ sortie: SortieJeu; jetons: Jetons }>;
}
export const SORTIE_MAX = 6000;
const DELAI = 60_000;
/** Un jeton vaut environ trois caractères en français. Compté large : sert à réserver le budget, pas à facturer. */
export const jetonsEstimes = (texte: string): number => Math.ceil(texte.length / 2.5) + 400;

async function fournisseur(r: ReglagesIA): Promise<LanguageModel> {
  switch (r.fournisseur) {
    case "anthropic":
      return (await import("@ai-sdk/anthropic")).createAnthropic({ apiKey: r.cle })(r.modele);
    case "openai":
      return (await import("@ai-sdk/openai")).createOpenAI({ apiKey: r.cle })(r.modele);
    case "google":
      return (await import("@ai-sdk/google")).createGoogle({ apiKey: r.cle })(r.modele);
    case "essai":
      throw new Error("Le faux modèle n'a pas de fournisseur");
  }
}

/** Branché sur l'AI SDK. `charger` se remplace dans les tests par le modèle simulé de l'AI SDK. */
export function modeleReel(reglages: ReglagesIA, charger: () => Promise<LanguageModel> = () => fournisseur(reglages)): Modele {
  const appeler = async <S extends z.ZodType>(schema: S, cadrage: Cadrage, prompt: string): Promise<{ sortie: z.output<S>; jetons: Jetons }> => {
    const { generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output, APICallError, RetryError } = await import("ai");
    try {
      const r = await generateText({
        model: await charger(),
        instructions: reglesDe(cadrage),
        prompt,
        output: Output.object({ schema }),
        maxOutputTokens: SORTIE_MAX,
        maxRetries: 1,
        timeout: DELAI,
        telemetry: { isEnabled: false, recordInputs: false, recordOutputs: false },
      });
      return { sortie: r.output as z.output<S>, jetons: { entree: r.usage.inputTokens ?? jetonsEstimes(prompt), sortie: r.usage.outputTokens ?? SORTIE_MAX } };
    } catch (e) {
      if (NoObjectGeneratedError.isInstance(e)) throw new ErreurIA("reponse", { entree: e.usage?.inputTokens ?? jetonsEstimes(prompt), sortie: e.usage?.outputTokens ?? SORTIE_MAX });
      if (NoOutputGeneratedError.isInstance(e)) throw new ErreurIA("reponse", { entree: jetonsEstimes(prompt), sortie: SORTIE_MAX });
      if (e instanceof Error && /abort|timeout/i.test(e.name)) throw new ErreurIA("delai", { entree: jetonsEstimes(prompt), sortie: SORTIE_MAX });
      const cause = RetryError.isInstance(e) ? e.lastError : e;
      const statut = APICallError.isInstance(cause) ? cause.statusCode : undefined;
      throw new ErreurIA(statut === 429 || statut === 529 ? "surcharge" : statut === 401 || statut === 403 || statut === 400 ? "refus" : "service");
    }
  };
  return {
    reglages,
    analyser: ({ ctx, cadrage }) => appeler(SORTIE_ANALYSE, cadrage, demandeAnalyse(ctx)),
    proposer: ({ ctx, cadrage, jeu }) => appeler(SORTIE_JEU, cadrage, demandeJeu(jeu, ctx)),
  };
}

/** Le faux modèle local. Ses réponses passent par les mêmes schémas et les mêmes contrôles que les vraies. */
export function modeleFaux(reglages: ReglagesIA): Modele {
  if (reglages.fournisseur !== "essai") throw new Error("Faux modèle demandé avec un vrai fournisseur");
  const jetons = (prompt: string, sortie: unknown): Jetons => ({ entree: jetonsEstimes(prompt), sortie: jetonsEstimes(JSON.stringify(sortie)) });
  return {
    reglages,
    analyser: ({ ctx }) => Promise.resolve(SORTIE_ANALYSE.parse(analyseFausse(ctx))).then((sortie) => ({ sortie, jetons: jetons(demandeAnalyse(ctx), sortie) })),
    proposer: ({ ctx, jeu }) => Promise.resolve(SORTIE_JEU.parse(jeuFaux(jeu, ctx))).then((sortie) => ({ sortie, jetons: jetons(demandeJeu(jeu, ctx), sortie) })),
  };
}

/** `null` : l'IA est fermée. En ligne sans clé, il n'y a pas de faux modèle : `lireReglagesIA` ne le rend que sur un ordinateur local. */
export function modeleCourant(env?: Readonly<Record<string, string | undefined>>): Modele | null {
  const l = lireReglagesIA(env);
  return l.etat === "ferme" ? null : l.etat === "essai" ? modeleFaux(l.reglages) : modeleReel(l.reglages);
}
