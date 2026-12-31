import { desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/ecoles/soumission/exemple/route";
import { lirePdf } from "../aide/pdf";
import PageDevisOk from "@/app/ecoles/soumission/envoyee/page";
import PageInscription from "@/app/inscription/page";
import { presenterLien } from "@/server/actions/cpt";
import { commencerEssai, demanderInscription, demanderSoumission, donnerAvis, ecrireContact, finirInscription } from "@/server/actions/site";
import { t } from "@/server/db";
import { etatDuReleve, FRAICHEUR_MS, lireStatut, mesurer } from "@/server/site/statut";
import { proprietaire, type Proprietaire } from "./monde";
import { courrielsDe, jetonDe, proprietes, Visiteur } from "./visiteur";

let p: Proprietaire;
beforeAll(async () => {
  p = await proprietaire();
});
afterAll(() => p.fermer());

let n = 0;
const marque = Date.now().toString(36);
const neuf = (nom = "site") => `${nom}${n++}.${marque}@exemple.ca`;
const dossiers = (courriel: string) => p.db.select().from(t.supportTickets).where(eq(t.supportTickets.contactEmail, courriel));
const soumissions = (courriel: string) => p.db.select().from(t.quotes).where(eq(t.quotes.contactEmail, courriel));

describe("contact", () => {
  const message = (courriel: string, plus: object = {}) => ({ role: "direction", nom: "Karim Haddad", courriel, message: "Bonjour,\nune question.", ...plus });
  it("crée un dossier et son premier message", async () => {
    const c = neuf();
    expect((await new Visiteur().action(ecrireContact, message(c))).reponse).toMatchObject({ etat: "ok", donnees: { etat: "recu" } });
    const [d, ...autres] = await dossiers(c);
    expect(autres).toEqual([]);
    expect(d).toMatchObject({ contactName: "Karim Haddad", contactRole: "direction", source: "contact" });
    const m = await p.db.select().from(t.supportMessages).where(eq(t.supportMessages.ticketId, d!.id));
    expect(m.map((x) => x.body)).toEqual(["Bonjour,\nune question."]);
  });
  it("un robot voit la même réponse, et rien n'est gardé", async () => {
    const c = neuf();
    expect((await new Visiteur().action(ecrireContact, message(c, { site_web: "http://a.ca" }))).reponse).toMatchObject({ etat: "ok", donnees: { etat: "recu" } });
    expect(await dossiers(c)).toEqual([]);
  });
  it("une adresse temporaire est expliquée, un champ vide est nommé", async () => {
    expect((await new Visiteur().action(ecrireContact, message("a@yopmail.com"))).reponse).toMatchObject({ etat: "ok", donnees: { etat: "courriel", raison: "temporaire" } });
    expect((await new Visiteur().action(ecrireContact, message(neuf(), { nom: "", message: " " }))).reponse).toMatchObject({ etat: "invalide", champs: { nom: expect.anything(), message: expect.anything() } });
  });
  it("attaque : une rafale est arrêtée, avec une adresse ou avec cent", async () => {
    const rafale = async (combien: number, adresse: () => string) => {
      const v = new Visiteur();
      const etats: string[] = [];
      for (let i = 0; i < combien; i++) etats.push((await v.action(ecrireContact, message(adresse()))).reponse!.etat);
      return etats.filter((e) => e === "ok").length;
    };
    const c = neuf("rafale");
    expect(await rafale(8, () => c)).toBe(5);
    expect(await rafale(34, () => neuf("rafale"))).toBe(30);
  });
});

describe("soumission", () => {
  const demande = (courriel: string, plus: object = {}) => ({ ecole: "École des Érables", province: "QC", nom: "Karim Haddad", courriel, eleves: "340", demo: "oui", ...plus });
  it("calcule le prix lui-même, crée le dossier et envoie le courriel", async () => {
    const c = neuf("ecole");
    const v = new Visiteur();
    expect(await v.action(demanderSoumission, demande(c, { total: 1, subtotalCents: 1 }))).toMatchObject({ vers: "/ecoles/soumission/envoyee" });
    expect(await soumissions(c)).toMatchObject([{ seats: 340, subtotalCents: 170_000, taxCents: 25_458, totalCents: 195_458, wantsDemo: true, province: "QC" }]);
    expect(await dossiers(c)).toMatchObject([{ source: "soumission", contactRole: "direction" }]);
    const [lettre] = courrielsDe(c);
    expect(lettre?.texte.replace(/\s/g, " ")).toContain("1 954,58 $");
    // Aucun texte libre : personne ne s'en sert pour écrire à quelqu'un d'autre.
    expect(lettre?.texte).not.toMatch(/Érables|Karim/);
    // Le PDF joint : deux pages, le même total, et aucun texte libre non plus.
    const [piece] = lettre!.pieces!;
    expect(piece).toMatchObject({ nom: expect.stringMatching(/^soumission-[0-9A-F]{8}\.pdf$/), type: "application/pdf" });
    const lu = lirePdf(piece!.contenu);
    expect(lu.pages).toBe(2);
    expect(lu.texte).toContain("1 954,58 $");
    expect(lu.texte).toContain("Licence école, 340 élèves");
    expect(lu.texte).not.toMatch(/Érables|Karim/);
    // Seul ce navigateur voit la confirmation, et l'adresse n'est pas dans l'URL.
    const { rendu } = await v.page(PageDevisOk);
    expect(rendu).toBeTruthy();
    expect((await new Visiteur().page(PageDevisOk)).vers).toBe("/ecoles/soumission");
  });
  it("l'exemple de facture est public, marqué comme exemple, et ne lit aucune vraie facture", async () => {
    const r = await new Visiteur().lire(() => GET(new Request("http://localhost:3000/ecoles/soumission/exemple"), { params: Promise.resolve({}) }));
    expect([r.status, r.headers.get("content-type")]).toEqual([200, "application/pdf"]);
    const { texte } = lirePdf(Buffer.from(await r.arrayBuffer()));
    for (const x of ["Exemple de facture", "Modèle seulement", "École d'exemple", "1 954,58 $"]) expect(texte).toContain(x);
    expect(texte).not.toMatch(/ARC-E/);
  });
  it("refuse un nombre impossible et une province inconnue", async () => {
    for (const eleves of ["0", "-5", "1e5", "100001", "12.5", ""]) expect((await new Visiteur().action(demanderSoumission, demande(neuf(), { eleves }))).reponse, eleves).toMatchObject({ etat: "invalide", champs: { eleves: expect.anything() } });
    expect((await new Visiteur().action(demanderSoumission, demande(neuf(), { province: "XX" }))).reponse).toMatchObject({ etat: "invalide" });
  });
  it("un robot arrive à la même page sans rien créer", async () => {
    const c = neuf();
    expect((await new Visiteur().action(demanderSoumission, demande(c, { site_web: "x" }))).vers).toBe("/ecoles/soumission/envoyee");
    expect([await soumissions(c), await dossiers(c), courrielsDe(c)]).toEqual([[], [], []]);
  });
});

describe("inscription", () => {
  const ecran = async (v: Visiteur) => proprietes((await v.page(PageInscription)).rendu);
  const premier = async (v: Visiteur) => {
    const page = await v.page(PageInscription);
    const enfant = (page.rendu as { props: { children: { props: Record<string, unknown> } } }).props.children;
    return enfant.props;
  };
  it("le courriel de l'accueil suit, hors de l'adresse", async () => {
    const v = new Visiteur();
    const c = neuf();
    expect((await v.action(commencerEssai, { courriel: c.toUpperCase() })).vers).toBe("/inscription");
    expect([...v.pot.keys()].every((k) => k.startsWith("__Host-"))).toBe(true);
    expect(await premier(v)).toMatchObject({ courriel: c, etape: 1 });
    expect(await premier(new Visiteur())).toMatchObject({ courriel: "", etape: 1 });
  });
  it("une adresse mal écrite n'est pas gardée", async () => {
    const v = new Visiteur();
    await v.action(commencerEssai, { courriel: "<b>@@" });
    expect(await premier(v)).toMatchObject({ courriel: "" });
  });
  it("demande le lien, continue, finit à « Regardez vos courriels », puis le lien ouvre un compte enseignant", async () => {
    const v = new Visiteur();
    const c = neuf("prof");
    expect((await v.action(demanderInscription, { courriel: c })).reponse).toMatchObject({ etat: "ok", donnees: { etat: "envoye" } });
    expect(await premier(v)).toMatchObject({ courriel: c, etape: 2 });
    expect((await v.action(finirInscription, {})).vers).toBe("/connexion/lien-envoye");
    expect((await v.action(presenterLien, { jeton: jetonDe(courrielsDe(c)[0]) })).vers).toBe("/enseignant");
    const [u] = await p.db.select().from(t.users).where(eq(t.users.email, c));
    expect(u).toMatchObject({ spaces: ["enseignant"] });
    expect((await v.action(finirInscription, {})).vers).toMatch(/^\/(?:enseignant|connexion\/lien-envoye)$/);
  });
  it("sans demande de lien, la fin ramène à la première étape", async () => {
    expect((await new Visiteur().action(finirInscription, {})).reponse).toMatchObject({ etat: "ok", donnees: { etat: "recommencer" } });
  });
  it("adresse temporaire : expliquée par CptMail ; une autre tapée sur l'accueil repart à zéro", async () => {
    const v = new Visiteur();
    expect((await v.action(demanderInscription, { courriel: "a@yopmail.com" })).vers).toBe("/inscription");
    expect(await ecran(v)).toMatchObject({ courriel: "a@yopmail.com", raison: "temporaire" });
    const c = neuf();
    await v.action(commencerEssai, { courriel: c });
    expect(await premier(v)).toMatchObject({ courriel: c, etape: 1 });
  });
  it("un robot ne reçoit et ne crée rien, et ne le sait pas", async () => {
    const c = neuf();
    expect((await new Visiteur().action(demanderInscription, { courriel: c, site_web: "x" })).reponse).toMatchObject({ etat: "ok", donnees: { etat: "envoye" } });
    expect(courrielsDe(c)).toEqual([]);
  });
});

describe("avis sur un article", () => {
  it("garde un oui ou un non, sans identité", async () => {
    expect((await new Visiteur().action(donnerAvis, { article: "accord-des-parents", utile: false })).reponse).toMatchObject({ etat: "ok" });
    const [a] = await p.db.select().from(t.helpVotes).orderBy(desc(t.helpVotes.createdAt)).limit(1);
    expect(a).toMatchObject({ article: "accord-des-parents", helpful: false });
    expect((await new Visiteur().action(donnerAvis, { article: "autre", utile: true })).reponse).toMatchObject({ etat: "invalide" });
  });
});

describe("état du service", () => {
  it("mesure vraiment : une panne et une lenteur se voient", async () => {
    expect(await mesurer(async () => 1)).toBe("en_service");
    expect(await mesurer(() => Promise.reject(new Error("non")))).toBe("en_panne");
    expect(await mesurer(() => new Promise((ok) => setTimeout(ok, 1600)))).toBe("ralenti");
  });
  it("un relevé vieux, futur ou absent ne prouve rien", () => {
    const instant = Date.now();
    const releve = (age: number) => ({ service: "ia", status: "en_service" as const, checkedAt: new Date(instant - age) });
    expect(etatDuReleve(releve(60_000), instant)).toBe("en_service");
    expect(etatDuReleve(releve(FRAICHEUR_MS + 1000), instant)).toBe("inconnu");
    expect(etatDuReleve(releve(-3600_000), instant)).toBe("inconnu");
    expect(etatDuReleve(undefined, instant)).toBe("inconnu");
  });
  it("dit « en service » pour les jeux, et seulement ce qui est mesuré pour le reste", async () => {
    await p.db.delete(t.serviceChecks);
    const s = await lireStatut();
    expect(Object.fromEntries(s.services.map((x) => [x.nom, x.etat]))).toEqual({ jeux: "en_service", ia: "inconnu", connexion: "inconnu", paiements: "inconnu", exports: "inconnu" });
    expect(Math.abs(Date.now() - s.verifieLe.getTime())).toBeLessThan(5000);
    expect(s.incidents).not.toBeNull();
  });
});
