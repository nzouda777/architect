import "server-only";
import { deflateSync } from "node:zlib";

// Un PDF simple, en texte : titres, phrases, lignes de montants, barres et champs à remplir. Polices intégrées à tout lecteur PDF,
// donc aucun fichier à joindre et aucune dépendance. Les fiches de jeux ont leur mise en page dans `src/server/exports/pdf.ts`, avec les mêmes outils.

export type BlocPdf =
  | { genre: "titre" | "sous" | "texte" | "gris"; texte: string }
  | { genre: "ligne"; nom: string; valeur: string; fort?: boolean }
  /** De 0 à 100. */
  | { genre: "barre"; valeur: number; ambre?: boolean }
  /** Des lignes vides à remplir à la main. */
  | { genre: "champ"; nom: string; lignes: number }
  | { genre: "espace" }
  /** Le reste commence sur une page neuve. */
  | { genre: "page" };
export interface DocumentPdf {
  titre: string;
  /** Au bas de chaque page. */
  pied: string;
  blocs: readonly BlocPdf[];
}

const LARGEURS = {
  normal: "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
  gras: "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584",
};
export type Police = keyof typeof LARGEURS;
const mesures: Record<Police, number[]> = { normal: LARGEURS.normal.split(" ").map(Number), gras: LARGEURS.gras.split(" ").map(Number) };
/** Signes de mathématique, pris dans la police Symbol de tout lecteur PDF : son code, sa largeur. */
const SYMBOLES: Record<string, readonly [number, number]> = { "−": [0x2d, 549], "≤": [0xa3, 549], "≥": [0xb3, 549], "≠": [0xb9, 549], "≈": [0xbb, 549], "π": [0x70, 549], "√": [0xd6, 549], "∞": [0xa5, 713], "→": [0xae, 987], "←": [0xac, 987], "∠": [0xd0, 768] };
/** Windows-1252, la table des polices intégrées. */
const HORS_LATIN: Record<string, number> = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };
const propre = (texte: string) => texte.normalize("NFC").replace(/[\s\u202f\u2009]/g, " ").replace(/[\u2010\u2011]/g, "-").replace(/[\u00ad\u200b-\u200d\ufe0e\ufe0f]/g, "");
const code = (c: string): number | null => {
  const n = c.codePointAt(0)!;
  return HORS_LATIN[c] ?? (n >= 32 && n < 256 && !(n >= 127 && n < 160) ? n : null);
};
/** Un signe que ces polices ne savent pas dessiner. Il sortirait en « ? » : une fiche ne doit pas le cacher. */
export const signeAbsent = (texte: string): boolean => [...propre(texte)].some((c) => !SYMBOLES[c] && code(c) === null);

const vues: Record<Police, Map<string, number>> = { normal: new Map(), gras: new Map() };
/** Largeur d'un signe, en millièmes de la taille. */
function chasse(c: string, police: Police): number {
  const connue = vues[police].get(c);
  if (connue !== undefined) return connue;
  const n = SYMBOLES[c]?.[1] ?? mesures[police][c.normalize("NFD").charCodeAt(0) - 32] ?? (/[…—œŒ]/.test(c) ? 1000 : 600);
  // Quelques centaines de signes au plus servent vraiment.
  if (vues[police].size < 2000) vues[police].set(c, n);
  return n;
}
const millemes = (texte: string, police: Police) => {
  let n = 0;
  for (const c of propre(texte)) n += chasse(c, police);
  return n;
};
export const largeurDe = (texte: string, police: Police, taille: number): number => (millemes(texte, police) * taille) / 1000;
const octet = (o: number) => (o === 40 || o === 41 || o === 92 ? `\\${String.fromCharCode(o)}` : o < 127 ? String.fromCharCode(o) : `\\${o.toString(8).padStart(3, "0")}`);
/** Les ordres de dessin d'une ligne de texte. Tout caractère passe par un code : un texte ne peut pas ajouter un ordre. */
export function dessinerTexte(texte: string, x: number, y: number, police: Police, taille: number, couleur: string): string {
  const f = police === "gras" ? "F2" : "F1";
  let ordres = "";
  let suite = "";
  const finir = () => {
    if (suite) ordres += `/${f} ${taille} Tf (${suite}) Tj `;
    suite = "";
  };
  for (const c of propre(texte)) {
    const s = SYMBOLES[c];
    if (s) {
      finir();
      ordres += `/F3 ${taille} Tf (${octet(s[0])}) Tj `;
    } else suite += octet(code(c) ?? 63);
  }
  finir();
  return `BT ${couleur} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${ordres}ET`;
}
/** Coupe aux espaces, et dans un mot plus long que la ligne. */
export function couper(texte: string, police: Police, taille: number, largeur: number): string[] {
  const max = (largeur * 1000) / taille;
  const espace = chasse(" ", police);
  const lignes: string[] = [];
  for (const paragraphe of texte.split("\n")) {
    let ligne = "";
    let prise = 0;
    for (const mot of paragraphe.split(" ")) {
      const l = millemes(mot, police);
      if (ligne && prise + espace + l <= max) {
        ligne += ` ${mot}`;
        prise += espace + l;
        continue;
      }
      if (ligne) lignes.push(ligne);
      [ligne, prise] = [mot, l];
      if (l <= max) continue;
      [ligne, prise] = ["", 0];
      for (const c of mot) {
        const n = millemes(c, police);
        if (ligne && prise + n > max) {
          lignes.push(ligne);
          [ligne, prise] = ["", 0];
        }
        ligne += c;
        prise += n;
      }
    }
    lignes.push(ligne);
  }
  return lignes;
}

/** Format lettre, en points. */
export const [PAGE_L, PAGE_H] = [612, 792];
const MARGE = 56;
const UTILE = PAGE_L - 2 * MARGE;
const NUIT = "0.078 0.106 0.239";
const GRIS = "0.29 0.322 0.459";
const STYLES = { titre: { police: "gras", taille: 22, saut: 30, couleur: NUIT }, sous: { police: "gras", taille: 14, saut: 22, couleur: NUIT }, texte: { police: "normal", taille: 11, saut: 16, couleur: NUIT }, gris: { police: "normal", taille: 10, saut: 14, couleur: GRIS } } as const;

/** Format lettre, comme au Canada. */
export function ecrirePdf(d: DocumentPdf): Buffer {
  const pages: string[][] = [[]];
  let y = PAGE_H - MARGE;
  const mots = (texte: string, x: number, ligne: number, police: Police, taille: number, couleur: string) => pages.at(-1)!.push(dessinerTexte(texte, x, ligne, police, taille, couleur));
  const place = (hauteur: number) => {
    if (y - hauteur >= MARGE + 20) return;
    pages.push([]);
    y = PAGE_H - MARGE;
  };
  for (const b of d.blocs) {
    switch (b.genre) {
      case "page":
        pages.push([]);
        y = PAGE_H - MARGE;
        break;
      case "espace":
        y -= 12;
        break;
      case "ligne": {
        place(22);
        y -= 22;
        const [police, taille]: [Police, number] = b.fort ? ["gras", 14] : ["normal", 11];
        mots(b.nom, MARGE, y + 6, police, taille, NUIT);
        mots(b.valeur, PAGE_L - MARGE - largeurDe(b.valeur, police, taille), y + 6, police, taille, NUIT);
        pages.at(-1)!.push(`0.894 0.91 0.969 RG 0.8 w ${MARGE} ${y} m ${PAGE_L - MARGE} ${y} l S`);
        break;
      }
      case "barre": {
        place(18);
        y -= 18;
        const v = Math.min(100, Math.max(0, b.valeur));
        pages.at(-1)!.push(`0.894 0.91 0.969 rg ${MARGE} ${y + 4} ${UTILE} 8 re f`, `${b.ambre ? "0.898 0.635 0" : "0.137 0.251 0.784"} rg ${MARGE} ${y + 4} ${((UTILE * v) / 100).toFixed(2)} 8 re f`);
        break;
      }
      case "champ": {
        const nom = couper(b.nom, "gras", 11, UTILE);
        place(nom.length * 16 + b.lignes * 24);
        for (const l of nom) mots(l, MARGE, (y -= 16), "gras", 11, NUIT);
        for (let i = 0; i < b.lignes; i++) {
          y -= 24;
          pages.at(-1)!.push(`0.486 0.525 0.69 RG 0.6 w ${MARGE} ${y} m ${PAGE_L - MARGE} ${y} l S`);
        }
        y -= 10;
        break;
      }
      default: {
        const s = STYLES[b.genre];
        if (b.genre === "sous") y -= 8;
        for (const l of couper(b.texte, s.police, s.taille, UTILE)) {
          place(s.saut);
          y -= s.saut;
          mots(l, MARGE, y + 4, s.police, s.taille, s.couleur);
        }
      }
    }
  }
  pages.forEach((p, i) => {
    const pied = `${d.pied}   ${i + 1} / ${pages.length}`;
    p.push(dessinerTexte(pied, MARGE, MARGE - 20, "normal", 9, GRIS));
  });
  return assemblerPdf(pages, d.titre);
}

/** Des pages déjà dessinées, une liste d'ordres chacune, en un fichier. Ni auteur ni date : rien d'autre que le titre dans les propriétés. */
export function assemblerPdf(pages: readonly (readonly string[])[], nom: string): Buffer {
  // UTF-16 pour le titre du document, lu par les lecteurs d'écran et l'onglet.
  const titre = `<FEFF${[...Buffer.from(nom, "utf16le").swap16()].map((o) => o.toString(16).padStart(2, "0")).join("")}>`;
  const objets: (string | Buffer)[] = [
    `<< /Type /Catalog /Pages 2 0 R /Lang (fr-CA) /ViewerPreferences << /DisplayDocTitle true >> >>`,
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${7 + i * 2} 0 R`).join(" ")}] >>`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`,
    `<< /Title ${titre} /Producer (Architect) >>`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>`,
  ];
  pages.forEach((p, i) => {
    const flux = deflateSync(Buffer.from(p.join("\n"), "latin1"));
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_L} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 6 0 R >> >> /Contents ${8 + i * 2} 0 R >>`, Buffer.concat([Buffer.from(`<< /Length ${flux.length} /Filter /FlateDecode >>\nstream\n`, "latin1"), flux, Buffer.from("\nendstream", "latin1")]));
  });
  const morceaux: Buffer[] = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let place0 = morceaux[0]!.length;
  const places = objets.map((o, i) => {
    const ici = place0;
    const m = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), Buffer.isBuffer(o) ? o : Buffer.from(o, "latin1"), Buffer.from("\nendobj\n", "latin1")]);
    morceaux.push(m);
    place0 += m.length;
    return ici;
  });
  morceaux.push(Buffer.from(`xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${place0}\n%%EOF\n`, "latin1"));
  return Buffer.concat(morceaux);
}
