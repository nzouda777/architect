import { describe, expect, it } from "vitest";
import { quiz } from "@/jeux/quiz/regles";
import { creerEssai } from "@/jeux/essai";
import { dureeDe, perime, peutJouerHors, type Paquet, type PartieGardee } from "@/jeux/hors/paquet";
import { REGLAGES } from "@/ecrans/eleve/reglages";
import { JOUEURS } from "../aide/joueurs";
import { instantLocal, SANS_LIMITE } from "@/temps-de-jeu";

// Un mercredi et un samedi, à midi.
const [mercredi, samedi] = [instantLocal("2026-12-16", 720), instantLocal("2026-12-19", 720)];
const paquet = (emis: Date, ecole: number | null, jouees = 0, fin: number | null = null): Paquet => ({ cle: "a", eleve: { prenom: "Milo", niveau: 1 }, reglages: REGLAGES, emis: emis.getTime(), temps: { limites: { ...SANS_LIMITE, ecole, fin }, jouees }, jeux: [] });
const partie = (debut: Date, minutes: number, defi = false): PartieGardee => ({ partie: String(debut), cle: "a", defi, billet: "", signature: "", debut: debut.getTime(), gestes: Array.from({ length: minutes }, (_, i) => ({ g: {}, t: (i + 1) * 60_000 })), finie: true });

describe("hors ligne", () => {
  it("coupe les pauses à deux minutes et périme après sept jours", () => {
    expect(dureeDe([{ g: 0, t: 1000 }, { g: 0, t: 3_600_000 }])).toBe(121_000);
    expect([perime(0, 7 * 86_400_000), perime(0, 7 * 86_400_000 + 1)]).toEqual([false, true]);
  });
  it("respecte le temps de jeu du parent sans le serveur, et ne bloque jamais un devoir", () => {
    const p = paquet(mercredi, 30, 20);
    expect(peutJouerHors(p, [], false, mercredi)).toBe(true);
    expect(peutJouerHors(p, [partie(mercredi, 10)], false, mercredi)).toBe(false);
    expect(peutJouerHors(p, [partie(mercredi, 10)], true, mercredi)).toBe(true);
    expect(peutJouerHors(p, [partie(mercredi, 10, true)], false, mercredi)).toBe(true);
    // Le lendemain, les minutes de la veille ne comptent plus.
    expect(peutJouerHors(p, [partie(mercredi, 10)], false, new Date(mercredi.getTime() + 86_400_000))).toBe(true);
    // Samedi et dimanche se comptent ensemble.
    expect(peutJouerHors(paquet(samedi, null, 50, 60), [partie(samedi, 10)], false, new Date(samedi.getTime() + 86_400_000))).toBe(false);
    expect(peutJouerHors({ ...p, temps: null }, [partie(mercredi, 500)], false, mercredi)).toBe(true);
  });
  it("garde chaque geste, reprend au même endroit, et recommence à zéro", async () => {
    const source = { contenu: {}, lignes: Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, prompt: `Question ${i} ?`, answer: `r${i}`, choices: [`r${i}`, `x${i}`, `y${i}`, `z${i}`], explanation: "Parce que." })) };
    let gardes: readonly unknown[] = [];
    const suivi = () => ({ graine: "g", gestes: gardes, noter: async (l: readonly unknown[]) => void (gardes = l) });
    const j = quiz.lire(source, "g");
    const un = creerEssai("quiz", source, suivi());
    const a = (await un.ouvrir({ modele: "quiz" })).donnees;
    const b = (await un.jouer({ partie: a.partie, seq: 0, geste: JOUEURS.quiz!.juste(j as never, quiz.debut(j as never) as never) })).donnees;
    if (b.etat !== "en_cours") throw new Error(b.etat);
    expect(gardes).toHaveLength(1);
    const deux = creerEssai("quiz", source, suivi());
    expect((await deux.ouvrir({ modele: "quiz" })).donnees).toMatchObject({ partie: "g", seq: b.seq, points: b.points, vue: b.vue });
    expect((await deux.ouvrir({ modele: "quiz", recommencer: true })).donnees).toMatchObject({ seq: 0, points: 0 });
    expect(gardes).toEqual([]);
  });
});
