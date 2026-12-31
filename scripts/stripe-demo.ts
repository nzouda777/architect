// Nadia et Mélanie ont des identifiants de Stripe inventés. Le double local doit les connaître : sinon « Passer à l'année » ou « Arrêter » tombe en erreur.
// Ajoute ce qui manque à `.pgdata/stripe-essai.json`, sans toucher au reste. Ne parle jamais à Stripe.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { le, stripeDemo } from "../src/server/db/demo/outils";

type Table = Record<string, object>;
const FICHIER = join(process.cwd(), ".pgdata", "stripe-essai.json");
const [debut, fin, payeeLe] = [le("2026-12-29", "20:30").getTime(), le("2027-01-29", "20:30").getTime(), le("2026-12-29", "20:31").getTime()];
const PERSONNES = [
  { qui: "nadia", offre: "famille", courriel: "nadia@exemple.ca", codePostal: "H2X 1Y4", sousTotal: 699, tps: 35, tvq: 70, total: 804 },
  { qui: "melanie", offre: "pro", courriel: "melanie.gagnon@exemple.ca", codePostal: "", sousTotal: 899, tps: 45, tvq: 90, total: 1034 },
] as const;

export function semerStripeDemo(): void {
  const monde = (existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, "utf8")) : {}) as { clients?: Table; abonnements?: Table; factures?: Table };
  const [clients, abonnements, factures]: Table[] = [{}, {}, {}];
  for (const { qui, offre, courriel, codePostal, ...montants } of PERSONNES) {
    const [client, abonnement, facture] = [stripeDemo("cus", qui), stripeDemo("sub", qui), stripeDemo("in", qui)];
    clients![client] = { id: client, courriel, province: "QC", codePostal };
    abonnements![abonnement] = { id: abonnement, client, offre, rythme: "mois", etat: "actif", debut, fin, arretEnFin: false, finiLe: null, cree: debut, moyen: "pm_essai:accepte" };
    factures![facture] = { id: facture, client, abonnement, etat: "payee", credit: 0, tvh: 0, ...montants, debut, fin, emiseLe: debut, payeeLe, essais: 1, prochainEssai: null, fin4: "4242", remboursements: [] };
  }
  mkdirSync(join(FICHIER, ".."), { recursive: true });
  writeFileSync(`${FICHIER}.tmp`, JSON.stringify({ ...monde, clients: { ...clients, ...monde.clients }, abonnements: { ...abonnements, ...monde.abonnements }, factures: { ...factures, ...monde.factures } }), { mode: 0o600 });
  renameSync(`${FICHIER}.tmp`, FICHIER);
}
