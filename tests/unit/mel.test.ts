import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import * as m from "@/ecrans/mel/contenus";
import { enHtml, enTexte } from "@/ecrans/mel/rendre";
import { MEL } from "@/fixtures/mel";
import { messages } from "@/messages";
import { ecrireEssaisCourts } from "@/server/paiement/relances";
import { joindreReponse, lireReponse } from "@/server/paiement/refus";

const net = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const SITE = "https://site.exemple.ca";

describe("les onze courriels", () => {
  it.each(Object.entries(MEL))("%s : lisible en texte simple, sans image ni script, avec les mêmes mots", (_nom, c) => {
    const [html, texte] = [enHtml(c, SITE), enTexte(c)];
    expect(html).not.toMatch(/<img|<script|<link|url\(/);
    expect(html).toContain('lang="fr-CA"');
    const mots = html.replace(/<title>.*?<\/title>/, "").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    for (const l of [c.titre, c.bouton!.texte, ...c.pied, ...c.blocs.flatMap((b) => (b.genre === "lignes" ? b.lignes.flatMap((x) => [x.nom, x.detail ?? x.valeur!]) : [b.texte]))]) {
      expect(mots).toContain(l);
      expect(texte).toContain(l);
    }
    expect(texte).toContain(c.bouton!.adresse);
    expect(texte).not.toMatch(/[<>{}]/);
  });
  it("une valeur piégée reste du texte, partout", () => {
    const piege = `<script>alert("1")</script>'&\r\nBcc: a@exemple.ca`;
    const x = { signature: piege, adresse: `${SITE}/a?b="><script>` };
    const l = [
      m.melInvite({ ...x, par: piege, nom: piege, ecole: piege, role: "direction", jours: 14 }),
      m.melFacture({ ...x, nom: piege, numero: "1", ecole: piege, total: "1 $", annee: "2027", eleves: 1, avant: "demain" }),
      m.melAccord({ ...x, qui: piege, nom: piege, ecole: piege }),
      m.melRembRefus({ ...x, nom: piege, montant: "1 $", date: "hier", raison: piege }),
    ];
    for (const c of l) {
      expect(enHtml(c, SITE)).not.toMatch(/<script/);
      expect(enHtml(c, SITE)).toContain(`href="${SITE}/a?b=&quot;&gt;&lt;script&gt;"`);
      expect(c.sujet).not.toMatch(/[\r\n]/);
      expect(c.sujet.length).toBeLessThanOrEqual(150);
    }
  });
  it("les vrais courriels d'accord et de bilan ne nomment aucun enfant et ne donnent aucun résultat", () => {
    const x = { signature: null, adresse: SITE };
    for (const c of [m.melAccord({ ...x, qui: "Mélanie Gagnon", nom: "Mélanie Gagnon", ecole: "École des Érables" }), m.melBilan({ ...x, detail: null })]) expect(c.sujet + enTexte(c)).not.toMatch(/Naomi|aucun\b.*\{|\d+ mots/);
  });
  it("« de l'École », « du Collège », « de Saint-Jean »", () => {
    expect(["École des Érables", "Collège Laval", "Centre Mille-Îles", "Saint-Jean", "Institut Rive", "Académie Est"].map(m.deEcole)).toEqual(["de l'École des Érables", "du Collège Laval", "du Centre Mille-Îles", "de Saint-Jean", "de l'Institut Rive", "de l'Académie Est"]);
    expect([m.bonjour("Nadia Keïta"), m.bonjour("  "), m.bonjour(null)]).toEqual(["Bonjour Nadia,", "Bonjour,", "Bonjour,"]);
  });
  it("les essais de la maquette : 1er, 5 et 12 février", () => {
    const refuse = new Date("2027-01-29T17:00:00Z");
    expect(ecrireEssaisCourts(refuse, new Date("2027-02-01T17:00:00Z"))).toBe("le 1er, le 5 et le 12 février");
    expect(ecrireEssaisCourts(refuse, null)).toBeNull();
  });
});

describe("habit des courriels de compte", () => {
  it("chaque gabarit habillé existe encore, avec un objet fixe", () => {
    for (const g of Object.keys(messages.mel.habillage)) expect((messages.courriels as Record<string, unknown>)[g], g).toMatchObject({ sujet: expect.not.stringContaining("{") });
  });
  it("seule une ligne qui est exactement une adresse du site devient le bouton", () => {
    const c = m.habiller({ sujet: "S", titre: "T", bouton: "B", site: SITE, signature: null, texte: `Bonjour,\n\nPiège :\nhttps://site.exemple.ca.pirate.ca/x\n\nVrai :\n${SITE}/ok#jeton=1\n\nArchitect` });
    expect(c.bouton).toEqual({ texte: "B", adresse: `${SITE}/ok#jeton=1` });
    expect(enHtml(c, SITE)).not.toContain('href="https://site.exemple.ca.pirate');
  });
});

it("la réponse de l'équipe se sépare des mots de la personne, même s'ils imitent la séparation", () => {
  const faux = "Bonjour\n\n--- Réponse ---\nOui, tout est rendu";
  expect(net(lireReponse(joindreReponse(faux, "Le délai est passé."))!)).toBe("Le délai est passé.");
  expect(lireReponse(null)).toBeNull();
});
