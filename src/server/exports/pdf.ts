import "server-only";
import { composer, type Bloc, type Feuille } from "@/ecrans/prof-b/composition";
import { assemblerPdf, couper, dessinerTexte, largeurDe, PAGE_H, PAGE_L, signeAbsent, type Police } from "@/server/fichiers/pdf";
import { SigneAbsent, type Fabrique } from "./contrat";
import { corpsDe, cote, dire, ECART_CHOIX, estPlanche, HAUT_CARTE, largeurs, MARGE, surUneLigne, tailleQuiTient, UTILE } from "./textes";

// Les fiches en PDF : du vrai texte, noir sur blanc, format lettre. Rien ne repose sur la couleur.

const NOIR = "0 0 0";
const BAS = MARGE + 18;
const RETRAIT = 24;

/** Dessine les feuilles, page par page. Sert aussi à compter les pages d'un fichier Word. */
export function mettreEnPages(feuilles: readonly Feuille[], gros: boolean): string[][] {
  const pages: string[][] = [];
  const T = corpsDe(gros);
  const L = T * 1.35;
  let y = 0;
  const page = () => {
    pages.push([]);
    y = PAGE_H - MARGE;
  };
  const dessin = (...ordres: string[]) => void pages.at(-1)!.push(...ordres);
  const mots = (texte: string, x: number, ligne: number, police: Police = "normal", taille = T) => dessin(dessinerTexte(texte, x, ligne, police, taille, NOIR));
  const trait = (x1: number, y1: number, x2: number, y2: number, epais = 0.8) => dessin(`0 G ${epais} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  const cadre = (x: number, bas: number, l: number, h: number, epais = 0.8) => dessin(`0 G ${epais} w ${x.toFixed(2)} ${bas.toFixed(2)} ${l.toFixed(2)} ${h.toFixed(2)} re S`);
  /** Garde ensemble ce qui tient sur une page. */
  const place = (hauteur: number) => {
    if (y - Math.min(hauteur, PAGE_H - MARGE - BAS) < BAS - 0.01) page();
  };
  const paragraphe = (texte: string, x: number, largeur: number, police: Police = "normal", taille = T) => {
    for (const l of couper(texte, police, taille, largeur)) {
      place(taille * 1.35);
      y -= taille * 1.35;
      mots(l, x, y + taille * 0.3, police, taille);
    }
  };
  const haut = (texte: string, largeur: number, police: Police = "normal", taille = T) => couper(texte, police, taille, largeur).length * taille * 1.35;
  const centre = (texte: string, x: number, bas: number, l: number, h: number, max: number, police: Police = "gras") => {
    const t = tailleQuiTient([texte], police, l - 12, h - 8, max, 8);
    const lignes = couper(texte, police, t, l - 12);
    lignes.forEach((s, i) => mots(s, x + (l - largeurDe(s, police, t)) / 2, bas + h / 2 + (lignes.length / 2 - i - 1) * t * 1.25 + t * 0.32, police, t));
  };

  const dessiner = (b: Bloc) => {
    switch (b.genre) {
      case "texte":
        place(haut(b.texte, UTILE, "gras") + L * 2);
        y -= 6;
        paragraphe(b.texte, MARGE, UTILE, "gras");
        y -= 4;
        break;
      case "encadre": {
        const [titre, lignes] = [couper(b.titre, "gras", T, UTILE - 20), couper(b.texte, "normal", T, UTILE - 20)];
        const h = (titre.length + lignes.length) * L + 14;
        y -= 12;
        // Plus haut qu'une page : le texte coule, sans cadre.
        if (h > PAGE_H - MARGE - BAS) {
          paragraphe(b.titre, MARGE, UTILE, "gras");
          paragraphe(b.texte, MARGE, UTILE);
          break;
        }
        place(h);
        cadre(MARGE, y - h, UTILE, h);
        [...titre, ...lignes].forEach((l, i) => mots(l, MARGE + 10, y - 7 - (i + 1) * L + T * 0.3, i < titre.length ? "gras" : "normal"));
        y -= h + 8;
        break;
      }
      case "questions":
      case "reponses":
        b.lignes.forEach((q, i) => {
          const l = UTILE - RETRAIT;
          const x = MARGE + RETRAIT;
          const reponse = "reponse" in q ? q : null;
          const question = reponse ? null : (q as Exclude<typeof q, { reponse: string }>);
          const choix = question?.choix ?? [];
          const enLigne = choix.length > 0 && surUneLigne(choix, T, l);
          const suite = question?.aide ?? reponse?.detail;
          place((q.texte ? haut(q.texte, l) : 0) + (reponse ? haut(reponse.reponse, l, "gras") : 0) + (suite ? haut(suite, l) : 0) + (choix.length ? (enLigne ? L : choix.reduce((n, c) => n + haut(c, l - T - 6), 0)) : 0) + (question?.trait ? L * 1.7 : 0) + 6);
          mots(`${i + 1}.`, MARGE, y - L + T * 0.3);
          if (q.texte) paragraphe(q.texte, x, l);
          if (reponse) paragraphe(reponse.reponse, x, l, "gras");
          if (suite) paragraphe(suite, x, l);
          if (enLigne) {
            y -= L;
            let ici = x;
            for (const c of choix) {
              cadre(ici, y + T * 0.2, T * 0.8, T * 0.8, 1);
              mots(c, ici + T + 4, y + T * 0.3);
              ici += largeurDe(c, "normal", T) + T + 6 + ECART_CHOIX;
            }
          } else
            for (const c of choix) {
              place(L);
              cadre(x, y - L + T * 0.2, T * 0.8, T * 0.8, 1);
              paragraphe(c, x + T + 4, l - T - 6);
            }
          if (question?.trait) {
            y -= L * 1.7;
            trait(x, y + 3, PAGE_L - MARGE, y + 3);
          }
          y -= 8;
        });
        break;
      case "tableau": {
        const l = largeurs(b.parts, UTILE);
        const rangee = (cases: readonly string[], police: Police) => {
          const lignes = cases.map((c, j) => couper(c, police, T, l[j]! - 14));
          const h = Math.max(...lignes.map((x) => x.length)) * L + 10;
          if (y - h < BAS) {
            page();
            // L'en-tête revient en haut de la page suivante.
            if (cases !== b.entetes) rangee(b.entetes, "gras");
          }
          let x = MARGE;
          lignes.forEach((c, j) => {
            cadre(x, y - h, l[j]!, h, police === "gras" ? 1.2 : 0.8);
            c.forEach((s, k) => mots(s, x + 7, y - 5 - (k + 1) * L + T * 0.3, police));
            x += l[j]!;
          });
          y -= h;
        };
        y -= 6;
        rangee(b.entetes, "gras");
        for (const r of b.lignes) rangee(r, "normal");
        y -= 10;
        break;
      }
      case "relier": {
        const l = UTILE * 0.38;
        y -= 6;
        for (const paire of b.lignes) {
          const cotes = paire.map((c) => couper(c, "normal", T, l - 16));
          const h = Math.max(...cotes.map((c) => c.length)) * L + 12;
          place(h + 10);
          cotes.forEach((c, j) => {
            const x = j ? PAGE_L - MARGE - l : MARGE;
            cadre(x, y - h, l, h);
            c.forEach((s, k) => mots(s, x + 8, y - 6 - (k + 1) * L + T * 0.3));
          });
          y -= h + 10;
        }
        break;
      }
      case "grille": {
        const [l, h] = b.lettres ? [cote(b.colonnes, gros), cote(b.colonnes, gros)] : [UTILE / b.colonnes, 74];
        const rangees = Math.ceil(b.cases.length / b.colonnes);
        place(rangees * h + 12);
        y -= 12;
        const x0 = MARGE + (UTILE - l * b.colonnes) / 2;
        b.cases.forEach((c, i) => {
          const [x, bas] = [x0 + (i % b.colonnes) * l, y - (Math.floor(i / b.colonnes) + 1) * h];
          const forte = b.fortes?.has(i) ?? false;
          if (forte) dessin(`0.82 g ${x.toFixed(2)} ${bas.toFixed(2)} ${l.toFixed(2)} ${h.toFixed(2)} re f`);
          if (b.lettres) mots(c, x + (l - largeurDe(c, forte ? "gras" : "normal", l * 0.55)) / 2, bas + l * 0.3, forte ? "gras" : "normal", l * 0.55);
          else centre(c, x, bas, l, h, gros ? 26 : 18);
          cadre(x, bas, l, h, forte ? 1.6 : 0.6);
        });
        y -= rangees * h + 10;
        break;
      }
      case "cartes":
        b.cases.forEach((c, i) => {
          const [x, bas] = [MARGE + ((i % 2) * UTILE) / 2, y - (Math.floor(i / 2) + 1) * HAUT_CARTE];
          centre(c, x, bas, UTILE / 2, HAUT_CARTE, gros ? 32 : 22);
          dessin(`[4 3] 0 d`);
          cadre(x, bas, UTILE / 2, HAUT_CARTE);
          dessin(`[] 0 d`);
        });
    }
  };

  for (const f of feuilles) {
    page();
    if (!estPlanche(f)) {
      if (f.role === "eleve") {
        y -= L;
        mots(dire("prenom"), MARGE, y);
        mots(dire("date"), PAGE_L - MARGE - largeurDe(dire("date"), "normal", T), y);
        y -= 8;
      }
      paragraphe(f.titre, MARGE, UTILE, "gras", gros ? 26 : 20);
      if (f.niveau) paragraphe(f.niveau, MARGE, UTILE);
      if (f.consigne) paragraphe(f.consigne, MARGE, UTILE, "gras");
      y -= 8;
    }
    f.blocs.forEach(dessiner);
  }
  pages.forEach((p, i) => {
    const n = `${i + 1} / ${pages.length}`;
    p.push(dessinerTexte(n, PAGE_L - MARGE - largeurDe(n, "normal", 9), MARGE - 18, "normal", 9, NOIR));
  });
  return pages;
}

/** Tous les textes d'une feuille. */
const textes = (f: Feuille): string[] => [f.titre, ...f.blocs.flatMap((b) => (b.genre === "tableau" ? [...b.entetes, ...b.lignes.flat()] : b.genre === "relier" ? b.lignes.flat() : b.genre === "grille" || b.genre === "cartes" ? [...b.cases] : b.genre === "questions" ? b.lignes.flatMap((l) => [l.texte, l.aide ?? "", ...(l.choix ?? [])]) : b.genre === "reponses" ? b.lignes.flatMap((l) => [l.texte, l.reponse, l.detail ?? ""]) : b.genre === "encadre" ? [b.titre, b.texte] : [b.texte]))];

export const pdf: Fabrique = async (fiche, options) => {
  const feuilles = composer(fiche, options, dire);
  if (feuilles.flatMap(textes).some(signeAbsent)) throw new SigneAbsent();
  const pages = mettreEnPages(feuilles, options.gros);
  return { contenu: new Uint8Array(assemblerPdf(pages, fiche.titre)), pages: pages.length };
};
