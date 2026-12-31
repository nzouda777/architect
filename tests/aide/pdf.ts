import { inflateSync } from "node:zlib";

/** Le texte et le nombre de pages d'un PDF écrit par `src/server/fichiers/pdf.ts`. */
export function lirePdf(pdf: Buffer): { pages: number; texte: string } {
  const brut = pdf.toString("latin1");
  const flux = [...brut.matchAll(/\/Length (\d+)[^\n]*\nstream\n/g)].map((m) => {
    const debut = m.index + m[0].length;
    return inflateSync(pdf.subarray(debut, debut + Number(m[1]))).toString("latin1");
  });
  const lignes = flux.flatMap((f) => [...f.matchAll(/\(((?:\\.|[^()\\])*)\) Tj/g)].map((m) => m[1]!.replace(/\\([0-7]{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, "$1")));
  return { pages: Number(/\/Count (\d+)/.exec(brut)?.[1]), texte: lignes.join("\n") };
}
