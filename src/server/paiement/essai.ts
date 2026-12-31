import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Stripe from "stripe";
import { calculerDevis, periodeSuivante, PRIX, type Offre, type Rythme } from "@/ecrans/pay/prix";
import { calculerLicence, detaillerTaxes, type Province } from "@/ecrans/site/licence";
import { empreinte } from "@/server/securite/empreintes";
import { modeLocal, reglages } from "@/server/securite/env";
import { PaiementRefuse, type AbonnementLu, type BoutDeSession, type CarteLue, type FactureLue, type PaiementLu, type Passerelle, type RemboursementLu, type SessionLue } from "./passerelle";
import { RELANCES_JOURS } from "./relances";
import { lireMessage } from "./stripe";

// Le double local de Stripe : il se souvient, il avance le temps, et il envoie de vrais messages signés à notre vraie route.
// Il ne reçoit jamais de numéro de carte : l'écran choisit une carte d'essai par son nom. Chaque porte vérifie `modeLocal()`.

export const CARTES_ESSAI = {
  accepte: { marque: "visa", fin4: "4242" },
  verifie: { marque: "visa", fin4: "3155" },
  refuse: { marque: "visa", fin4: "0002" },
  /** Passe aujourd'hui, refusée au renouvellement. */
  echoue_ensuite: { marque: "visa", fin4: "0341" },
} as const;
export type CarteEssai = keyof typeof CARTES_ESSAI;

const JOUR = 86_400_000;
const RABAIS = { RENTREE: 20 } as Record<string, number>;

interface Abo {
  id: string;
  client: string;
  offre: Offre;
  rythme: Rythme;
  etat: AbonnementLu["etat"];
  debut: number;
  fin: number;
  arretEnFin: boolean;
  finiLe: number | null;
  cree: number;
  moyen: string;
}
type Fac = Omit<FactureLue, "debut" | "fin" | "emiseLe" | "payeeLe" | "prochainEssai"> & { client: string; debut: number; fin: number; emiseLe: number; payeeLe: number | null; prochainEssai: number | null };
type Ses = Omit<SessionLue, "secret"> & { secret: string; offre: Offre | null; rythme: Rythme; expire: number; rabaisPourcent: number };
type Pai = Omit<PaiementLu, "le"> & { client: string; le: number };
interface Evenement {
  id: string;
  type: string;
  created: number;
  objet: Record<string, unknown>;
}
interface Monde {
  decalage: number;
  clients: Record<string, { courriel: string; province: Province; codePostal: string | null }>;
  abonnements: Record<string, Abo>;
  factures: Record<string, Fac>;
  sessions: Record<string, Ses>;
  paiements: Record<string, Pai>;
  evenements: Evenement[];
  /** Clé d'idempotence → identifiant déjà rendu. */
  cles: Record<string, string>;
  panne: boolean;
}
const vide = (): Monde => ({ decalage: 0, clients: {}, abonnements: {}, factures: {}, sessions: {}, paiements: {}, evenements: [], cles: {}, panne: false });

const FICHIER = () => join(/*turbopackIgnore: true*/ process.cwd(), ".pgdata", "stripe-essai.json");
const garde = globalThis as { __architectStripeEssai?: Monde; __architectStripeLivreur?: Livreur };
const enMemoire = () => Boolean(process.env.VITEST);
function monde(): Monde {
  if (!modeLocal()) throw new Error("Double de Stripe interdit en ligne");
  const m = lireMonde();
  if (!enMemoire()) faireEchoir(m);
  return m;
}
/**
 * Pour voir un renouvellement dans un vrai navigateur, sans attendre un mois : un fichier vide au nom du client dans `.pgdata/stripe-essai-echoir/`.
 * Son abonnement arrive à échéance à l'appel suivant, avec la vraie suite : paiement ou refus, puis messages signés.
 */
function faireEchoir(m: Monde): void {
  const dossier = join(FICHIER(), "..", "stripe-essai-echoir");
  if (!existsSync(dossier)) return;
  for (const client of readdirSync(dossier)) {
    rmSync(join(dossier, client), { force: true });
    for (const a of Object.values(m.abonnements).filter((x) => x.client === client && x.etat === "actif")) {
      a.fin = Date.now() + m.decalage;
      renouveler(a);
    }
  }
}
function lireMonde(): Monde {
  return (garde.__architectStripeEssai ??= !enMemoire() && existsSync(FICHIER()) ? { ...vide(), ...(JSON.parse(readFileSync(FICHIER(), "utf8")) as Partial<Monde>) } : vide());
}
function garder() {
  if (enMemoire()) return;
  mkdirSync(join(FICHIER(), ".."), { recursive: true });
  writeFileSync(`${FICHIER()}.tmp`, JSON.stringify(monde()), { mode: 0o600 });
  renameSync(`${FICHIER()}.tmp`, FICHIER());
}

const id = (genre: string) => `${genre}_essai_${randomBytes(9).toString("hex")}`;
const maintenant = () => Date.now() + monde().decalage;
const carteDuMoyen = (moyen: string): CarteEssai => {
  const nom = moyen.split(":")[1];
  return nom && nom in CARTES_ESSAI ? (nom as CarteEssai) : "refuse";
};
const carteLue = (moyen: string): CarteLue => ({ ...CARTES_ESSAI[carteDuMoyen(moyen)], mois: 12, annee: 2030 });

// ---------------------------------------------------------------- Messages signés

export const secretEssai = () => `whsec_essai_${empreinte("limite", "stripe-essai")}`;
export type Livreur = (texte: string, signature: string) => Promise<unknown>;
/** Par défaut, une vraie requête à notre route, comme Stripe. */
const parRequete: Livreur = (texte, signature) => fetch(`${reglages().APP_URL}/api/stripe`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": signature }, body: texte, signal: AbortSignal.timeout(10_000) });

export const ecrireMessage = (e: Evenement) => JSON.stringify({ id: e.id, object: "event", api_version: null, created: e.created, livemode: false, type: e.type, data: { object: e.objet } });
export const signer = (texte: string, secret = secretEssai(), timestamp?: number) => Stripe.webhooks.generateTestHeaderString({ payload: texte, secret, ...(timestamp ? { timestamp } : {}) });
const livrer = async (l: Evenement[]) => {
  const livreur = garde.__architectStripeLivreur ?? parRequete;
  for (const e of l) {
    const texte = ecrireMessage(e);
    // Un message perdu n'arrête rien : la tâche de rattrapage le retrouve.
    await livreur(texte, signer(texte)).catch(() => console.error("Message d'essai non livré"));
  }
};
let file = Promise.resolve();
/** Note le message, puis l'envoie sans faire attendre la personne. */
function emettre(type: string, objet: { object: string; id: string; customer: string } & Record<string, unknown>) {
  const e: Evenement = { id: id("evt"), type, created: Math.floor(maintenant() / 1000), objet };
  monde().evenements.push(e);
  garder();
  file = file.then(() => livrer([e]));
}
const emettreAbo = (genre: "created" | "updated" | "deleted", a: Abo) => emettre(`customer.subscription.${genre}`, { object: "subscription", id: a.id, customer: a.client });
const emettreFacture = (genre: "paid" | "payment_failed", f: Fac) => emettre(`invoice.${genre}`, { object: "invoice", id: f.id, customer: f.client });

// ---------------------------------------------------------------- Factures et abonnements

function facturer(client: string, abo: Abo, montants: { sousTotal: number; credit: number }, carte: string): Fac {
  const { province } = monde().clients[client]!;
  const taxes = detaillerTaxes(montants.sousTotal - montants.credit, province);
  const de = (...noms: string[]) => taxes.filter((t) => noms.includes(t.nom)).reduce((n, t) => n + t.cents, 0);
  const f: Fac = {
    id: id("in"), client, abonnement: abo.id, etat: "ouverte", ...montants, tps: de("TPS"), tvq: de("TVQ", "TVP"), tvh: de("TVH"),
    total: montants.sousTotal - montants.credit + taxes.reduce((n, t) => n + t.cents, 0), debut: abo.debut, fin: abo.fin, emiseLe: maintenant(), payeeLe: null, essais: 0, prochainEssai: null, fin4: null, remboursements: [],
  };
  monde().factures[f.id] = f;
  return tenter(f, carte);
}
/** `premier` est déjà passé : la carte « échoue ensuite » refuse. */
function tenter(f: Fac, moyen: string, premier = false): Fac {
  const c = carteDuMoyen(moyen);
  f.essais++;
  if (c === "refuse" || (c === "echoue_ensuite" && !premier)) return f;
  return Object.assign(f, { etat: "payee", payeeLe: maintenant(), prochainEssai: null, fin4: CARTES_ESSAI[c].fin4 });
}
function credit(a: Abo, le: number): number {
  return Math.round((PRIX[a.offre][a.rythme] * Math.max(0, a.fin - le)) / (a.fin - a.debut));
}

const abo = (x: string): Abo => {
  const a = monde().abonnements[x];
  if (!a) throw new Error("Abonnement inconnu du double");
  return a;
};
const lireAbo = (a: Abo): AbonnementLu => ({ id: a.id, offre: a.offre, rythme: a.rythme, prixCents: PRIX[a.offre][a.rythme], etat: a.etat, debut: new Date(a.debut), fin: new Date(a.fin), arret: a.arretEnFin ? new Date(a.fin) : null, finiLe: a.finiLe ? new Date(a.finiLe) : null, cree: new Date(a.cree), carte: carteLue(a.moyen) });
const lireFac = (f: Fac): FactureLue => ({ ...f, debut: new Date(f.debut), fin: new Date(f.fin), emiseLe: new Date(f.emiseLe), payeeLe: f.payeeLe ? new Date(f.payeeLe) : null, prochainEssai: f.prochainEssai ? new Date(f.prochainEssai) : null, remboursements: f.remboursements.map((r) => ({ ...r })) });
const lireSes = (s: Ses): SessionLue => ({ ...s, etat: s.etat === "ouverte" && s.expire < maintenant() ? "expiree" : s.etat });
const rendu = <T>(cle: string, table: Record<string, T>, creer: () => T & { id: string }): T => {
  const deja = monde().cles[cle];
  if (deja && table[deja]) return table[deja];
  const x = creer();
  table[x.id] = x;
  monde().cles[cle] = x.id;
  garder();
  return x;
};
const session = (o: { client: string; but: BoutDeSession; empreinte: string }) => {
  const s = id("cs");
  return { id: s, client: o.client, but: o.but, etat: "ouverte" as const, secret: `${s}_secret_${randomBytes(12).toString("hex")}`, empreinte: o.empreinte, moyen: null, expire: maintenant() + 3_600_000 };
};

export type Confirmation = "refus" | "verification" | "fini" | "expiree";
/** Ce que fait `checkout.confirm()` de Stripe dans le navigateur, avec la carte d'essai choisie. */
export function confirmerEssai(secret: string, carte: CarteEssai, approuve: boolean): Confirmation {
  const m = monde();
  const s = Object.values(m.sessions).find((x) => x.secret === secret);
  if (!s || s.etat !== "ouverte" || s.expire < maintenant()) return "expiree";
  if (carte === "refuse") return "refus";
  if (carte === "verifie" && !approuve) return "verification";
  s.etat = "finie";
  const moyen = `pm_essai:${carte}`;
  if (s.but === "abonner" && s.offre) {
    const debut = maintenant();
    const a: Abo = { id: id("sub"), client: s.client, offre: s.offre, rythme: s.rythme, etat: "actif", debut, fin: periodeSuivante(new Date(debut), s.rythme).getTime(), arretEnFin: false, finiLe: null, cree: debut, moyen };
    m.abonnements[a.id] = a;
    const sousTotal = PRIX[a.offre][a.rythme];
    const f = facturer(s.client, a, { sousTotal, credit: Math.round((sousTotal * s.rabaisPourcent) / 100) }, "pm_essai:accepte");
    f.fin4 = CARTES_ESSAI[carte].fin4;
    // Dans le désordre, comme Stripe se le permet.
    emettreFacture("paid", f);
    emettreAbo("created", a);
  } else if (s.but === "licence") encaisserLicence(s.client, s.empreinte, s.total!, CARTES_ESSAI[carte].fin4);
  else s.moyen = moyen;
  emettre("checkout.session.completed", { object: "checkout.session", id: s.id, customer: s.client });
  return "fini";
}

function encaisserLicence(client: string, facture: string, cents: number, fin4: string): Pai {
  const p: Pai = { id: id("pi"), client, facture, cents, le: maintenant(), fin4, remboursements: [] };
  return (monde().paiements[p.id] = p);
}

/** L'horloge de test : fait passer le temps, avec les renouvellements, les refus et les relances qui tombent en chemin. */
function avancer(jours: number): void {
  const m = monde();
  const but = maintenant() + jours * JOUR;
  for (;;) {
    const attendus = [
      ...Object.values(m.abonnements).filter((a) => a.etat === "actif").map((a) => ({ le: a.fin, faire: () => renouveler(a) })),
      ...Object.values(m.factures).filter((f) => f.etat === "ouverte" && f.prochainEssai !== null).map((f) => ({ le: f.prochainEssai!, faire: () => relancer(f) })),
    ].filter((x) => x.le <= but).sort((a, b) => a.le - b.le);
    const suivant = attendus[0];
    if (!suivant) break;
    m.decalage = Math.max(m.decalage, suivant.le - Date.now());
    suivant.faire();
  }
  m.decalage = but - Date.now();
  garder();
}
function finir(a: Abo) {
  Object.assign(a, { etat: "arrete", finiLe: maintenant() });
  emettreAbo("deleted", a);
}
function renouveler(a: Abo) {
  if (a.arretEnFin) return finir(a);
  a.debut = a.fin;
  a.fin = periodeSuivante(new Date(a.debut), a.rythme).getTime();
  const f = facturer(a.client, a, { sousTotal: PRIX[a.offre][a.rythme], credit: 0 }, a.moyen);
  suite(a, f);
}
function relancer(f: Fac) {
  const a = abo(f.abonnement!);
  suite(a, tenter(f, a.moyen));
}
function suite(a: Abo, f: Fac) {
  if (f.etat === "payee") {
    a.etat = "actif";
    emettreFacture("paid", f);
    return emettreAbo("updated", a);
  }
  const attente = RELANCES_JOURS[f.essais - 1];
  a.etat = "echec";
  f.prochainEssai = attente ? maintenant() + attente * JOUR : null;
  emettreFacture("payment_failed", f);
  if (attente) emettreAbo("updated", a);
  else finir(a);
}

export const outils = {
  avancer,
  vider: () => void (garde.__architectStripeEssai = vide()),
  livreur: (l: Livreur | undefined) => void (garde.__architectStripeLivreur = l),
  /** Attend que tous les messages en route soient arrivés. */
  attendre: async () => {
    let vue: Promise<void> | undefined;
    while (vue !== file) await (vue = file);
  },
  evenements: () => monde().evenements,
  panne: (p: boolean) => void (monde().panne = p),
  factures: (client: string) => Object.values(monde().factures).filter((f) => f.client === client),
  abonnements: (client: string) => Object.values(monde().abonnements).filter((a) => a.client === client),
  maintenant: () => new Date(maintenant()),
  /** Un litige, ou un remboursement fait à la main dans le tableau de bord. */
  litige: (facture: string) => emettre("charge.dispute.created", { object: "dispute", id: id("du"), customer: "", charge: `ch_essai:${facture}` }),
  paiements: (client: string) => Object.values(monde().paiements).filter((x) => x.client === client),
  /** Un paiement déjà en route quand la session s'est fermée : Stripe l'accepte, et le message arrive. */
  payerQuandMeme(client: string, facture: string, cents: number) {
    encaisserLicence(client, facture, cents, "4242");
    emettre("checkout.session.completed", { object: "checkout.session", id: id("cs"), customer: client });
  },
  rembourserAilleurs(facture: string, cents: number) {
    const f = monde().factures[facture] ?? monde().paiements[facture]!;
    f.remboursements.push({ id: id("re"), cents, etat: "rembourse", demande: null });
    emettre("charge.refunded", { object: "charge", id: `ch_essai:${facture}`, customer: f.client });
  },
};

export function passerelleEssai(): Passerelle {
  /** Une panne d'essai : toute demande échoue, comme quand Stripe ne répond pas. */
  const la = () => {
    const m = monde();
    if (m.panne) throw new Error("Stripe ne répond pas (essai)");
    return m;
  };
  const facture = (x: string) => {
    const f = la().factures[x];
    if (!f) throw new Error("Facture inconnue du double");
    return f;
  };
  return {
    genre: "essai",
    clePublique: null,
    creerClient: async (o) => {
      const c = rendu(o.cle, la().clients as Record<string, { courriel: string; province: Province; codePostal: string | null; id?: string }>, () => ({ id: id("cus"), courriel: o.courriel, province: o.province, codePostal: o.codePostal }));
      return (c as { id: string }).id;
    },
    modifierClient: async (x, o) => void Object.assign(la().clients[x]!, o),
    lireClient: async (client) => ({ abonnements: Object.values(la().abonnements).filter((a) => a.client === client).map(lireAbo), factures: Object.values(la().factures).filter((f) => f.client === client).map(lireFac) }),
    sessionsOuvertes: async (client) => Object.values(la().sessions).filter((s) => s.client === client).map(lireSes).filter((s) => s.etat === "ouverte"),
    creerSession: async (o) =>
      lireSes(
        rendu(o.cle, la().sessions, () => {
          const rabaisPourcent = RABAIS[(o.promo ?? "").replace("promo_essai_", "")] ?? 0;
          const d = calculerDevis(o.offre, o.rythme, la().clients[o.client]!.province, Math.round((PRIX[o.offre][o.rythme] * rabaisPourcent) / 100));
          return { ...session({ client: o.client, but: "abonner", empreinte: o.empreinte }), offre: o.offre, rythme: o.rythme, rabaisPourcent, sousTotal: d.sousTotal, rabais: d.rabais, taxes: d.total - d.sousTotal + d.rabais, total: d.total };
        }),
      ),
    creerSessionCarte: async (o) => lireSes(rendu(o.cle, la().sessions, () => ({ ...session(o), offre: null, rythme: "mois", rabaisPourcent: 0, sousTotal: null, rabais: null, taxes: null, total: null }))),
    creerSessionLicence: async (o) =>
      lireSes(
        rendu(o.cle, la().sessions, () => {
          const d = calculerLicence(o.eleves, la().clients[o.client]!.province);
          return { ...session({ client: o.client, but: "licence", empreinte: o.facture }), offre: null, rythme: "an" as const, rabaisPourcent: 0, sousTotal: o.eleves * o.prixEleve, rabais: 0, taxes: d.total - d.sousTotal, total: d.total };
        }),
      ),
    paiementsDe: async (client) => Object.values(la().paiements).filter((x) => x.client === client).map(({ id, facture, cents, le, fin4, ...x }) => ({ id, facture, cents, fin4, le: new Date(le), remboursements: x.remboursements.map((r) => ({ ...r })) })),
    lireSession: async (x) => {
      const s = la().sessions[x];
      return s ? lireSes(s) : null;
    },
    async fermerSession(x) {
      const s = la().sessions[x];
      if (s?.etat === "ouverte") s.etat = "expiree";
      garder();
    },
    chercherPromo: async (code, cents) => {
      const p = (la(), RABAIS[code]);
      return p ? { id: `promo_essai_${code}`, rabais: Math.round((cents * p) / 100) } : null;
    },
    async poserCarte(_, abonnements, moyen) {
      la();
      for (const x of abonnements) emettreAbo("updated", Object.assign(abo(x), { moyen }));
    },
    async payerFacture(x, moyen) {
      const f = facture(x);
      if (f.etat !== "ouverte") return;
      if (tenter(f, moyen).etat !== "payee") throw new PaiementRefuse();
      const a = abo(f.abonnement!);
      a.etat = "actif";
      emettreFacture("paid", f);
      emettreAbo("updated", a);
    },
    async apercuRythme(x, offre, rythme, le) {
      la();
      const a = abo(x);
      const [sousTotal, rendre] = [PRIX[offre][rythme], credit(a, le.getTime())];
      const taxes = detaillerTaxes(sousTotal - rendre, monde().clients[a.client]!.province).reduce((n, t) => n + t.cents, 0);
      return { sousTotal, credit: rendre, taxes, total: sousTotal - rendre + taxes };
    },
    async changerRythme(x, offre, rythme, le, cle) {
      if (la().cles[cle]) return;
      const a = abo(x);
      if (["refuse", "echoue_ensuite"].includes(carteDuMoyen(a.moyen))) throw new PaiementRefuse();
      monde().cles[cle] = a.id;
      const montants = { sousTotal: PRIX[offre][rythme], credit: credit(a, le.getTime()) };
      const debut = maintenant();
      Object.assign(a, { offre, rythme, debut, fin: periodeSuivante(new Date(debut), rythme).getTime() });
      emettreFacture("paid", facturer(a.client, a, montants, a.moyen));
      emettreAbo("updated", a);
    },
    async arreterEnFin(x) {
      la();
      emettreAbo("updated", Object.assign(abo(x), { arretEnFin: true }));
    },
    async reprendre(x) {
      la();
      const a = abo(x);
      if (a.etat === "arrete") throw new Error("Un abonnement fini ne reprend pas");
      emettreAbo("updated", Object.assign(a, { arretEnFin: false }));
    },
    async annuler(x) {
      la();
      if (abo(x).etat !== "arrete") finir(abo(x));
    },
    async annulerFacture(x) {
      const f = facture(x);
      if (f.etat === "ouverte") Object.assign(f, { etat: "annulee", prochainEssai: null });
      garder();
    },
    async rembourser({ facture: x, cents, demande }): Promise<RemboursementLu> {
      const p = la().paiements[x];
      const f = p ? Object.assign(p, { total: p.cents }) : facture(x);
      const deja = f.remboursements.find((r) => r.demande === demande);
      if (deja) return { ...deja };
      if (f.remboursements.reduce((n, r) => n + r.cents, 0) + cents > f.total) throw new Error("Remboursement trop grand");
      const r: RemboursementLu = { id: id("re"), cents, etat: "rembourse", demande };
      f.remboursements.push(r);
      emettre("charge.refunded", { object: "charge", id: `ch_essai:${x}`, customer: f.client });
      return { ...r };
    },
    verifierMessage(texte, signature) {
      if (!modeLocal() || !signature) return null;
      try {
        return lireMessage(Stripe.webhooks.constructEvent(texte, signature, secretEssai()));
      } catch {
        return null;
      }
    },
    lireMessage: async (x) => {
      const e = la().evenements.find((y) => y.id === x);
      return e ? lireMessage(JSON.parse(ecrireMessage(e)) as Stripe.Event) : null;
    },
    messagesDepuis: async (depuis) => la().evenements.filter((e) => e.created * 1000 >= depuis.getTime()).map((e) => lireMessage(JSON.parse(ecrireMessage(e)) as Stripe.Event)),
    clientDeCharge: async (charge) => ({ client: (la().factures[charge.split(":")[1] ?? ""] ?? la().paiements[charge.split(":")[1] ?? ""])?.client ?? null }),
    verifier: async () => void la(),
  };
}
