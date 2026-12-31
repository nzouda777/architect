import type { PartieGardee, Paquet } from "./paquet";

// Le petit magasin de l'appareil (IndexedDB) : un paquet, et les parties en cours ou à envoyer.

export const NOM = "architect-hors-ligne";
const PAQUET = "paquet";
const PARTIES = "parties";

const ouvrir = () =>
  new Promise<IDBDatabase>((oui, non) => {
    const d = indexedDB.open(NOM, 1);
    d.onupgradeneeded = () => {
      d.result.createObjectStore(PAQUET);
      d.result.createObjectStore(PARTIES, { keyPath: "partie" });
    };
    d.onsuccess = () => {
      // Un autre onglet efface tout : cette connexion ne le retient pas.
      d.result.onversionchange = () => d.result.close();
      oui(d.result);
    };
    d.onerror = () => non(d.error);
  });
async function avec<T>(ou: typeof PAQUET | typeof PARTIES, mode: IDBTransactionMode, faire: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir();
  try {
    return await new Promise<T>((oui, non) => {
      const x = base.transaction(ou, mode);
      const r = faire(x.objectStore(ou));
      x.oncomplete = () => oui(r.result);
      x.onabort = x.onerror = () => non(x.error);
    });
  } finally {
    base.close();
  }
}

export const lirePaquet = async (): Promise<Paquet | null> => ((await avec(PAQUET, "readonly", (s) => s.get(PAQUET))) as Paquet | undefined) ?? null;
export const garderPaquet = (p: Paquet) => avec(PAQUET, "readwrite", (s) => s.put(p, PAQUET));
export const oterPaquet = () => avec(PAQUET, "readwrite", (s) => s.delete(PAQUET));
export const lireParties = () => avec(PARTIES, "readonly", (s) => s.getAll()) as Promise<PartieGardee[]>;
export const garderPartie = (p: PartieGardee) => avec(PARTIES, "readwrite", (s) => s.put(p));
export const oterPartie = (id: string) => avec(PARTIES, "readwrite", (s) => s.delete(id));
export const effacerMagasin = () =>
  new Promise<void>((oui) => {
    const d = indexedDB.deleteDatabase(NOM);
    d.onsuccess = d.onerror = () => oui();
  });
