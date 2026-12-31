import "server-only";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { modeLocal, reglages } from "@/server/securite/env";
import { enHabit } from "./habits";

export interface Piece {
  nom: string;
  type: "application/pdf";
  contenu: Buffer;
}
export interface Courriel {
  a: string;
  sujet: string;
  texte: string;
  /** Absent : l'habit commun est ajouté à l'envoi, si ce courriel en a un. */
  html?: string;
  /** Fichiers joints, écrits par le serveur. */
  pieces?: Piece[];
  /** Même clé, même courriel : un nouvel essai ne l'envoie pas deux fois. */
  cle?: string;
}

/** Dossier du double local, hors Git. Les tests y lisent les courriels. */
export const DOSSIER_LOCAL = ".courriels";

const enBase64 = (c: Courriel) => c.pieces?.map((p) => ({ ...p, contenu: p.contenu.toString("base64") }));

async function ecrireEnLocal(c: Courriel): Promise<void> {
  // Deuxième contrôle : ce double contient des liens de connexion en clair.
  if (!modeLocal()) throw new Error("Double de courriel interdit en ligne");
  const dossier = join(/*turbopackIgnore: true*/ process.cwd(), DOSSIER_LOCAL);
  await mkdir(dossier, { recursive: true, mode: 0o700 });
  const nom = join(dossier, `${Date.now()}-${randomUUID()}`);
  // Écrit puis renommé : un test ne lit jamais un fichier à moitié écrit.
  await writeFile(`${nom}.tmp`, JSON.stringify({ ...c, pieces: enBase64(c), le: new Date().toISOString() }, null, 2), { mode: 0o600 });
  await rename(`${nom}.tmp`, `${nom}.json`);
}

async function envoyerParResend(c: Courriel): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM } = reglages();
  if (!RESEND_API_KEY || !EMAIL_FROM) throw new Error("Envoi de courriel non configuré");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${RESEND_API_KEY}`, "content-type": "application/json", ...(c.cle ? { "idempotency-key": c.cle } : {}) },
    body: JSON.stringify({ from: EMAIL_FROM, to: [c.a], subject: c.sujet, text: c.texte, ...(c.html ? { html: c.html } : {}), ...(c.pieces?.length ? { attachments: enBase64(c)!.map((p) => ({ filename: p.nom, content: p.contenu, content_type: p.type })) } : {}) }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Envoi de courriel refusé (${r.status})`);
}

/** Sans clé, aucun écran ne doit dire « courriel envoyé ». */
export function courrierPret(): boolean {
  const { RESEND_API_KEY, EMAIL_FROM } = reglages();
  return modeLocal() || Boolean(RESEND_API_KEY && EMAIL_FROM);
}

/** Envoie un courriel. L'erreur ne contient ni adresse ni texte. */
export async function envoyer(c: Courriel): Promise<void> {
  const pret = c.html ? c : { ...c, ...enHabit(c.sujet, c.texte) };
  return modeLocal() && !reglages().RESEND_API_KEY ? ecrireEnLocal(pret) : envoyerParResend(pret);
}

/**
 * Le service d'envoi répond-il ? Sans envoyer de courriel. Une clé limitée à l'envoi n'a pas le droit de lire les domaines :
 * Resend la reconnaît alors avec le code `restricted_api_key`, ce qui prouve aussi qu'il répond et que la clé est bonne.
 */
export async function verifierCourrier(): Promise<void> {
  const { RESEND_API_KEY } = reglages();
  if (modeLocal() && !RESEND_API_KEY) {
    await mkdir(join(/*turbopackIgnore: true*/ process.cwd(), DOSSIER_LOCAL), { recursive: true, mode: 0o700 });
    return access(join(/*turbopackIgnore: true*/ process.cwd(), DOSSIER_LOCAL), constants.W_OK);
  }
  const r = await fetch("https://api.resend.com/domains", { headers: { authorization: `Bearer ${RESEND_API_KEY}` }, signal: AbortSignal.timeout(4_000), cache: "no-store" });
  if (r.ok) return;
  const corps: unknown = await r.json().catch(() => null);
  if (r.status === 401 && corps && typeof corps === "object" && "name" in corps && corps.name === "restricted_api_key") return;
  throw new Error(`Service de courriel en panne (${r.status})`);
}
