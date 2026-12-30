import { describe, expect, it, vi } from "vitest";
import { BORNES, MODELES_STUDIO, type LigneStudio } from "@/jeux/contenu/modeles";
import { trouverMot } from "@/jeux/contenu/grille";
import { SCHEMAS } from "@/jeux/contenu/schemas";
import { construire, fautes, relire } from "@/jeux/contenu/studio";
import { contient, motsCherches } from "@/server/prof-b/mots";

vi.mock("server-only", () => ({}));

const MOTS = "maçon plombier peintre forêt castor orignal mélèze mousse hibou renard érable sapin".split(" ");
const lignes = (n: number): LigneStudio[] => MOTS.slice(0, n).map((mot, i) => ({ mot, indice: `Indice numéro ${i + 1}` }));

describe("création à la main", () => {
  it.each(MODELES_STUDIO)("%s : le contenu construit passe son schéma et se rouvre pareil", (m) => {
    const l = lignes(Math.max(BORNES[m].min, 5));
    expect(fautes(m, l)).toEqual([]);
    const j = SCHEMAS[m].parse(construire(m, l, "graine"));
    expect(j.lignes).toHaveLength(l.length);
    expect(relire(m, j.lignes).map((x) => x.mot.toLowerCase())).toHaveLength(l.length);
    // Même graine, même jeu : une partie reprise ne change pas.
    expect(construire(m, l, "graine")).toEqual(construire(m, l, "graine"));
  });
  it("refuse une liste trop courte, un vide, un double et un mot trop long", () => {
    expect(fautes("paires", lignes(1)).map((f) => f.code)).toContain("peu");
    expect(fautes("paires", [...lignes(4), { mot: "", indice: "x" }]).map((f) => f.code)).toContain("motVide");
    expect(fautes("paires", [...lignes(4), { mot: "Macon", indice: "autre" }]).map((f) => f.code)).toContain("double");
    expect(fautes("mots", [...lignes(4), { mot: "anticonstitutionnel", indice: "long" }]).map((f) => f.code)).toContain("motLong");
  });
  it("cent grilles : chaque mot y est", () => {
    for (let i = 0; i < 100; i++) {
      const j = SCHEMAS.mots.parse(construire("mots", lignes(8), `g${i}`));
      for (const l of j.lignes) expect(trouverMot(j.contenu, l.answer), `${l.answer}, grille ${i}`).toBeTruthy();
    }
  });
  it("un schéma refuse une réponse absente des choix et un mot absent de la grille", () => {
    const quiz = construire("quiz", lignes(5), "q");
    expect(SCHEMAS.quiz.safeParse({ ...quiz, lignes: quiz.lignes.map((l) => ({ ...l, answer: "absent" })) }).success).toBe(false);
    const mots = construire("mots", lignes(5), "q");
    expect(SCHEMAS.mots.safeParse({ ...mots, lignes: [{ ...mots.lignes[0]!, answer: "ZZZZ" }, ...mots.lignes.slice(1)] }).success).toBe(false);
  });
});

describe("mots cherchés", () => {
  it.each([
    ["moins", "Soustraction des grands nombres"],
    ["SOUSTRACTION", "Les moins de la rentrée"],
    ["foret", "Les mots de la forêt"],
    ["fractions", "Une fraction simple"],
    ["animaux", "L'animal mystère"],
    ["fois", "Bingo des multiplications"],
  ])("« %s » trouve « %s »", (q, titre) => expect(contient(titre, motsCherches(q))).toBe(true));
  it("tous les mots comptent, et un petit mot ne trouve pas tout", () => {
    expect(contient("Les fractions", motsCherches("fractions castor"))).toBe(false);
    expect(contient("Les fractions", motsCherches("les castors"))).toBe(false);
    expect(motsCherches("  !! ")).toEqual([]);
  });
});
