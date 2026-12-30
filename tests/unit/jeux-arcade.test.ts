import { describe, expect, it } from "vitest";
import { avancer, depart, type Rejeu, type Source } from "@/jeux/moteur";
import { atelier, melangerLettres } from "@/jeux/lettres/regles";
import { reglesDe } from "@/jeux/regles";
import { JEUX_ARCHITECT } from "@/server/db/socle";
import { sourceDe } from "../aide/joueurs";

// L'archipel du savoir : les règles propres à chaque jeu, reprises de reference/source/Arcade.dc.html.

const archi = (modele: string): Source => sourceDe(JEUX_ARCHITECT.find((x) => x.modele === modele)!);
/** Joue une suite de gestes et rend la partie, avec le dernier message. */
function jouer(modele: string, gestes: unknown[], source = archi(modele)) {
  const r = reglesDe(modele)!;
  const j = r.lire(source, "g")!;
  let p: Rejeu<unknown> = depart(r, j);
  let dernier: ReturnType<typeof avancer> = null;
  for (const g of gestes) {
    dernier = avancer(r, j, p, g);
    if (!dernier) throw new Error(`refusé : ${JSON.stringify(g)}`);
    p = dernier.partie;
  }
  const vue = r.vue(j, p.etat) as Record<string, unknown>;
  return { points: p.points, justes: p.justes, vue, retour: dernier?.coup.retour, coup: dernier?.coup, essayer: (g: unknown) => avancer(r, j, p, g), finie: r.finie(j, p.etat), max: r.max(j) };
}

describe("Atelier des lettres", () => {
  it("une erreur garde les premières lettres justes, puis le mot vaut 5 points", () => {
    const un = jouer("lettres", [{ mot: "MAÇNO" }]);
    expect(un).toMatchObject({ points: 0, vue: { debut: "MAÇ" }, retour: { ton: "faux", message: { cle: "lettresDebut", valeurs: { nombre: 3 } } } });
    expect(jouer("lettres", [{ mot: "NAÇMO" }]).retour?.message).toEqual({ cle: "lettresDebut", valeurs: { nombre: 0, premiere: "M" } });
    expect(jouer("lettres", [{ mot: "MAÇNO" }, { mot: "MAÇON" }])).toMatchObject({ points: 5, justes: 0, vue: { fait: 1, debut: "" }, retour: { message: { cle: "lettresBon", valeurs: { mot: "maçon" } } } });
    expect(jouer("lettres", [{ mot: "MAÇON" }])).toMatchObject({ points: 10, justes: 1 });
  });
  it("une lettre donnée vaut un indice ; toutes les lettres données finissent le mot à 5 points", () => {
    expect(jouer("lettres", [{ aide: "MNO" }])).toMatchObject({ points: 0, vue: { debut: "MA" }, retour: { message: { cle: "lettrePosee", valeurs: { lettre: "A" } } } });
    const donne = jouer("lettres", [{ aide: "" }, { aide: "M" }, { aide: "MA" }, { aide: "MAÇ" }, { aide: "MAÇO" }]);
    expect(donne).toMatchObject({ points: 5, justes: 0, vue: { fait: 1 }, retour: { message: { cle: "lettresDonne" } } });
  });
  it("le mot n'est jamais dans la vue, et ses lettres ne sont jamais déjà en ordre", () => {
    expect(JSON.stringify(jouer("lettres", []).vue)).not.toContain("MAÇON");
    for (let i = 0; i < 300; i++) for (const m of ["MAÇON", "LOL", "ÉTÉ"]) {
      const l = melangerLettres(m, `g${i}`);
      expect(l.join("")).not.toBe(m);
      expect([...l].sort()).toEqual([...m].sort());
    }
    expect(atelier.lire({ contenu: {}, lignes: [{ id: "1", prompt: "a", answer: "deux mots" }] }, "g")).toBeNull();
  });
});
