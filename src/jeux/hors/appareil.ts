import { envoyerHors, preparerHors } from "@/server/actions/hors-ligne";
import { effacerMagasin, garderPaquet, lirePaquet, lireParties, NOM, oterPaquet, oterPartie } from "./magasin";
import { perime } from "./paquet";
import { TEMOIN } from "./temoin";

// L'appareil de l'élève : garder des jeux, envoyer ce qui a été joué, tout effacer. Téléchargé seulement quand on s'en sert.

/** La page sans réseau. Elle ne contient aucune donnée d'élève : elle peut rester dans l'appareil. */
export const COQUE = "/hors-ligne";
const FICHIER = /static\/(?:chunks|media|css)\/[\w.~%/-]+?\.(?:js|css|woff2)\b/g;
const DANS_STYLE = /url\(\s*["']?([^"')]+)/g;

/** Garde la coque et tous ses fichiers, jeux compris : aucun ne se télécharge plus tard. Les anciens s'effacent. */
async function garderCoque(): Promise<void> {
  const c = await caches.open(NOM);
  const page = await fetch(COQUE, { cache: "no-store" });
  if (!page.ok || page.redirected) throw new Error("Coque absente");
  const vus = new Set<string>();
  let file = [...(await page.clone().text()).matchAll(FICHIER)].map((x) => `/_next/${x[0]}`);
  while (file.length) {
    const lot = [...new Set(file)].filter((x) => !vus.has(x));
    file = [];
    for (let i = 0; i < lot.length; i += 6) {
      const trouves = await Promise.all(
        lot.slice(i, i + 6).map(async (chemin) => {
          vus.add(chemin);
          let r = await c.match(chemin);
          if (!r) {
            r = await fetch(chemin);
            // Un nom cité dans un fichier sans exister : rien à garder.
            if (r.status === 404) return [];
            if (!r.ok) throw new Error("Fichier absent");
            await c.put(chemin, r.clone());
          }
          if (chemin.endsWith(".css")) return [...(await r.text()).matchAll(DANS_STYLE)].filter((x) => !x[1]!.startsWith("data:")).map((x) => new URL(x[1]!, new URL(chemin, location.origin)).pathname);
          return chemin.endsWith(".js") ? [...(await r.text()).matchAll(FICHIER)].map((x) => `/_next/${x[0]}`) : [];
        }),
      );
      file.push(...trouves.flat());
    }
  }
  await c.put(COQUE, page);
  for (const r of await c.keys()) if (!vus.has(new URL(r.url).pathname) && new URL(r.url).pathname !== COQUE) await c.delete(r);
}

export const possible = () => "serviceWorker" in navigator && "caches" in window && "indexedDB" in window;

/** Garde les jeux du jour. Rend combien, ou pourquoi rien n'est gardé. */
export async function garder(): Promise<{ etat: "garde"; jeux: number } | { etat: "vide" | "impossible" | "echec" }> {
  if (!possible()) return { etat: "impossible" };
  try {
    const r = await preparerHors({});
    if (r.etat !== "ok") return { etat: "echec" };
    if (!r.donnees.jeux.length) return { etat: "vide" };
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    await garderCoque();
    localStorage.setItem(TEMOIN, r.donnees.cle);
    await garderPaquet(r.donnees);
    return { etat: "garde", jeux: r.donnees.jeux.length };
  } catch {
    return { etat: "echec" };
  }
}

export interface Bilan {
  comptees: number;
  briques: number;
  refusees: number;
  /** Encore dans l'appareil : pas de réseau, ou le serveur demande d'attendre. */
  restent: number;
}
/** Les parties finies de cet élève, et d'aucun autre. Le serveur revérifie le billet : une clé trafiquée ici ne sert à rien. */
async function toutEnvoyer(cle: string): Promise<Bilan> {
  const b: Bilan = { comptees: 0, briques: 0, refusees: 0, restent: 0 };
  const file = (await lireParties()).filter((p) => p.cle === cle && p.finie);
  for (const [i, p] of file.entries()) {
    const r = await envoyerHors({ billet: p.billet, signature: p.signature, debut: p.debut, gestes: p.gestes }).catch(() => null);
    if (r?.etat === "ok" || r?.etat === "invalide") {
      if (r.etat === "ok" && r.donnees.etat !== "refusee") {
        b.comptees++;
        b.briques += r.donnees.briques;
      } else b.refusees++;
      await oterPartie(p.partie);
      const q = await lirePaquet();
      if (q) await garderPaquet({ ...q, jeux: q.jeux.filter((x) => x.partie !== p.partie) });
    } else {
      b.restent = file.length - i;
      break;
    }
  }
  return b;
}
let enRoute: Promise<Bilan> | null = null;
export const envoyer = (cle: string): Promise<Bilan> => (enRoute ??= toutEnvoyer(cle).finally(() => (enRoute = null)));

async function oublierPage(): Promise<void> {
  if ("caches" in window) await caches.delete(NOM);
  if ("serviceWorker" in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) if (r.active?.scriptURL.endsWith("/sw.js") || r.waiting || r.installing) await r.unregister();
}
/** Efface tout : jeux, prénom, parties, page. */
export async function toutEffacer(): Promise<void> {
  localStorage.removeItem(TEMOIN);
  await effacerMagasin();
  await oublierPage();
}

/**
 * Un élève ouvre son espace sur cet appareil. Les jeux d'un autre s'effacent, avec son prénom. Ses parties finies l'attendent,
 * sans nom, jusqu'à ce que leur billet se périme : elles ne partent jamais sous le nom de celui qui est là.
 */
export async function ranger(cle: string): Promise<void> {
  const ici = Date.now();
  const paquet = await lirePaquet();
  const vieux = paquet !== null && perime(paquet.emis, ici);
  if (paquet && (paquet.cle !== cle || vieux)) {
    await oterPaquet();
    await oublierPage();
  }
  let restent = 0;
  for (const p of await lireParties()) {
    if ((!p.finie && (p.cle !== cle || vieux)) || perime(p.debut, ici)) await oterPartie(p.partie);
    else restent++;
  }
  if (!restent && (!paquet || paquet.cle !== cle || vieux)) await toutEffacer();
}

/** Avant la déconnexion : envoyer, puis tout effacer de cet élève. Sans réseau, on ne se déconnecte pas non plus : rien n'est perdu. */
export async function partir(cle: string): Promise<void> {
  if (navigator.onLine) await Promise.race([envoyer(cle), new Promise((r) => setTimeout(r, 8000))]).catch(() => null);
  const ping = await fetch(COQUE, { method: "HEAD", cache: "no-store" }).catch(() => null);
  if (!ping) return;
  await oterPaquet();
  await oublierPage();
  const parties = await lireParties();
  for (const p of parties) if (p.cle === cle) await oterPartie(p.partie);
  if (parties.every((p) => p.cle === cle)) await toutEffacer();
}
