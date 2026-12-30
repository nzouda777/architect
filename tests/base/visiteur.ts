// Un navigateur inventé qui parle aux vraies actions, routes et pages. Next.js est remplacé par `tests/base/next.ts` ; tout le reste est le vrai code.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes, randomInt } from "node:crypto";
import { isValidElement, type ReactNode } from "react";
import type { ActionServeur, PropsPage, Reponse } from "@/server/acces/cadre";
import type { Courriel } from "@/server/courrier";

interface Passage {
  entetes: Headers;
  pot: Map<string, string>;
  suites: (() => Promise<void> | void)[];
}
export const passage = new AsyncLocalStorage<Passage>();
export const courant = (): Passage => {
  const p = passage.getStore();
  if (!p) throw new Error("Aucune visite en cours");
  return p;
};
/** Courriels envoyés pendant ce fichier de tests. */
export const boite: Courriel[] = [];
export const courrielsDe = (a: string) => boite.filter((c) => c.a === a);
export const jetonDe = (c: Courriel | undefined) => /#jeton=([\w-]+)/.exec(c?.texte ?? "")?.[1] ?? "";

export type Effet<D> = { vers: string | null; reponse: Reponse<D> | null; introuvable: boolean };
const cibleDe = (e: unknown): string | null => {
  const d = e && typeof e === "object" && "digest" in e ? String(e.digest) : "";
  return d.startsWith("NEXT_REDIRECT") ? d.split(";").slice(2, -2).join(";") : null;
};

export const ORIGINE = "http://localhost:3000";
export class Visiteur {
  pot = new Map<string, string>();
  adresse = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  entetes: Record<string, string> = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36", origin: ORIGINE, host: "localhost:3000" };
  marque = randomBytes(4).toString("hex");

  copie(): Visiteur {
    const v = new Visiteur();
    v.pot = new Map(this.pot);
    v.adresse = this.adresse;
    return v;
  }
  private async visiter<T>(faire: () => Promise<T>, plus: Record<string, string> = {}): Promise<T> {
    const p: Passage = { entetes: new Headers({ ...this.entetes, "x-vercel-forwarded-for": this.adresse, "x-vercel-ip-country": "CA", ...plus }), pot: this.pot, suites: [] };
    return passage.run(p, async () => {
      try {
        return await faire();
      } finally {
        // Comme `after` de Next.js : après la réponse.
        for (const s of p.suites) await s();
      }
    });
  }
  async action<D>(action: ActionServeur<D>, donnees: object = {}, plus?: Record<string, string>): Promise<Effet<D>> {
    return this.visiter(async () => {
      try {
        return { vers: null, reponse: await action(donnees), introuvable: false };
      } catch (e) {
        const vers = cibleDe(e);
        if (vers === null) throw e;
        return { vers, reponse: null, introuvable: false };
      }
    }, plus);
  }
  async page(page: (p: PropsPage) => Promise<ReactNode>, params: Record<string, string> = {}, recherche: Record<string, string> = {}, plus?: Record<string, string>): Promise<{ vers: string | null; introuvable: boolean; rendu: ReactNode }> {
    return this.visiter(async () => {
      try {
        return { vers: null, introuvable: false, rendu: await page({ params: Promise.resolve(params), searchParams: Promise.resolve(recherche) }) };
      } catch (e) {
        const vers = cibleDe(e);
        if (vers !== null) return { vers, introuvable: false, rendu: null };
        if (e && typeof e === "object" && "digest" in e && String(e.digest).includes("404")) return { vers: null, introuvable: true, rendu: null };
        throw e;
      }
    }, plus);
  }
  async route(route: (d: Request, c: { params: Promise<Record<string, string | string[] | undefined>> }) => Promise<Response>, demande: { methode?: string; adresse?: string; corps?: unknown; params?: Record<string, string | string[]>; entetes?: Record<string, string> } = {}): Promise<Response> {
    const h = { ...this.entetes, ...demande.entetes };
    const d = new Request(`${ORIGINE}${demande.adresse ?? "/"}`, { method: demande.methode ?? "GET", headers: h, ...(demande.corps === undefined ? {} : { body: JSON.stringify(demande.corps) }) });
    return this.visiter(() => route(d, { params: Promise.resolve(demande.params ?? {}) }), demande.entetes);
  }
  /** Lance une lecture du serveur comme si une page la faisait. */
  lire = <T,>(faire: () => Promise<T>): Promise<T> => this.visiter(faire);
}

/** Propriétés du premier composant rendu : ce que la page donne à l'écran. */
export function proprietes(n: ReactNode): Record<string, unknown> {
  if (!isValidElement<{ children?: ReactNode }>(n)) return {};
  const { children, ...reste } = n.props;
  return Object.keys(reste).some((k) => k !== "lots") || !children ? reste : proprietes(children);
}
