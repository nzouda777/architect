import { describe, expect, it } from "vitest";
import { decalerJour, decider, instantLocal, lundiDe, momentLocal, SANS_LIMITE, type Limites } from "@/server/temps-de-jeu";

const NAOMI: Limites = { ecole: 30, fin: 60, avant: "07:00", apres: "19:30", bonusLe: null, bonus: 0 };
const a = (texte: string) => new Date(texte);

describe("l'heure de Toronto", () => {
  it("change de jour à minuit à Toronto, pas à minuit UTC", () => {
    expect(momentLocal(a("2026-12-30T04:59:00Z"))).toEqual({ jour: "2026-12-29", minutes: 1439, semaine: 2 });
    expect(momentLocal(a("2026-12-30T05:00:00Z"))).toEqual({ jour: "2026-12-30", minutes: 0, semaine: 3 });
  });
  it("suit les deux changements d'heure", () => {
    // 14 mars 2027 : 2 h devient 3 h.
    expect(momentLocal(a("2027-03-14T06:59:00Z")).minutes).toBe(119);
    expect(momentLocal(a("2027-03-14T07:00:00Z")).minutes).toBe(180);
    expect(instantLocal("2027-03-14", 420).toISOString()).toBe("2027-03-14T11:00:00.000Z");
    expect(instantLocal("2027-03-13", 420).toISOString()).toBe("2027-03-13T12:00:00.000Z");
    // 1er novembre 2026 : 1 h 30 arrive deux fois.
    expect(momentLocal(a("2026-11-01T05:30:00Z")).minutes).toBe(90);
    expect(momentLocal(a("2026-11-01T06:30:00Z")).minutes).toBe(90);
    expect(instantLocal("2026-11-01", 1170).toISOString()).toBe("2026-11-02T00:30:00.000Z");
  });
  it("trouve le lundi, et compte les jours sans se tromper d'une heure", () => {
    expect(lundiDe(a("2026-12-29T23:00:00-05:00"))).toBe("2026-12-28");
    expect(lundiDe(a("2026-12-28T04:30:00Z"))).toBe("2026-12-21");
    expect(decalerJour("2027-03-13", 1)).toBe("2027-03-14");
    expect(decalerJour("2026-11-01", 1)).toBe("2026-11-02");
    expect(decalerJour("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("peut-il jouer ?", () => {
  it("un mardi, à l'intérieur des heures", () => {
    expect(decider(NAOMI, 12, a("2026-12-29T17:00:00-05:00"))).toEqual({ peut: true, reste: 18, jusqua: a("2026-12-29T19:30:00-05:00") });
  });
  it("trop tôt, trop tard, à la minute près", () => {
    expect(decider(NAOMI, 0, a("2026-12-29T06:59:59-05:00"))).toEqual({ peut: false, raison: "trop_tot", reprise: a("2026-12-29T07:00:00-05:00") });
    expect(decider(NAOMI, 0, a("2026-12-29T07:00:00-05:00")).peut).toBe(true);
    expect(decider(NAOMI, 0, a("2026-12-29T19:29:59-05:00")).peut).toBe(true);
    expect(decider(NAOMI, 0, a("2026-12-29T19:30:00-05:00"))).toEqual({ peut: false, raison: "trop_tard", reprise: a("2026-12-30T07:00:00-05:00") });
  });
  it("à minuit, un nouveau jour commence", () => {
    const sansHeures = { ...NAOMI, avant: null, apres: null };
    expect(decider(sansHeures, 30, a("2026-12-29T23:59:00-05:00"))).toEqual({ peut: false, raison: "temps_fini", reprise: a("2026-12-30T00:00:00-05:00") });
    expect(decider(sansHeures, 0, a("2026-12-30T00:00:00-05:00"))).toEqual({ peut: true, reste: 30, jusqua: null });
  });
  it("la fin de semaine compte samedi et dimanche ensemble, et reprend le lundi", () => {
    expect(decider(NAOMI, 45, a("2027-01-02T10:00:00-05:00"))).toMatchObject({ peut: true, reste: 15 });
    for (const jour of ["2027-01-02", "2027-01-03"]) expect(decider(NAOMI, 60, a(`${jour}T10:00:00-05:00`))).toEqual({ peut: false, raison: "temps_fini", reprise: a("2027-01-04T07:00:00-05:00") });
    // Vendredi soir est encore un jour d'école, dimanche à 23 h encore la fin de semaine.
    expect(decider({ ...NAOMI, apres: null }, 30, a("2027-01-01T23:00:00-05:00"))).toMatchObject({ peut: false, reprise: a("2027-01-02T07:00:00-05:00") });
  });
  it("dix minutes en plus : ce jour seulement, et l'heure de fin suit", () => {
    const plus = { ...NAOMI, bonusLe: "2026-12-29", bonus: 10 };
    expect(decider(plus, 30, a("2026-12-29T17:00:00-05:00"))).toMatchObject({ peut: true, reste: 10 });
    expect(decider(plus, 0, a("2026-12-29T19:39:00-05:00")).peut).toBe(true);
    expect(decider(plus, 0, a("2026-12-29T19:40:00-05:00"))).toMatchObject({ peut: false, raison: "trop_tard" });
    expect(decider(plus, 30, a("2026-12-30T17:00:00-05:00"))).toMatchObject({ peut: false, raison: "temps_fini" });
  });
  it("le jour du changement d'heure garde les heures de l'horloge", () => {
    expect(decider(NAOMI, 0, a("2027-03-14T06:59:00-04:00"))).toMatchObject({ peut: false, raison: "trop_tot", reprise: a("2027-03-14T07:00:00-04:00") });
    expect(decider(NAOMI, 0, a("2027-03-13T20:00:00-05:00"))).toMatchObject({ reprise: a("2027-03-14T07:00:00-04:00") });
    expect(decider(NAOMI, 0, a("2026-11-01T19:00:00-05:00"))).toMatchObject({ peut: true, jusqua: a("2026-11-01T19:30:00-05:00") });
  });
  it("sans réglage, rien n'est limité", () => {
    expect(decider(SANS_LIMITE, 500, a("2026-12-29T23:59:00-05:00"))).toEqual({ peut: true, reste: null, jusqua: null });
    expect(decider({ ...NAOMI, fin: null }, 500, a("2027-01-02T10:00:00-05:00"))).toMatchObject({ peut: true, reste: null });
  });
});
