import localFont from "next/font/local";

// Mêmes fichiers, mêmes plages et mêmes graisses que reference/html/ref.css.
// Un appel par sous-ensemble : next/font applique `declarations` à toutes les sources d'un appel.
// adjustFontFallback est coupé, sinon next/font ajoute une police de repli qui n'est pas dans la référence.
// next/font exige des littéraux : les plages sont donc répétées.
const gabarito = localFont({
  src: "./polices/gabarito-latin-wght-normal.woff2",
  weight: "400 900",
  display: "block",
  variable: "--gabarito",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    },
  ],
});
const gabaritoExt = localFont({
  src: "./polices/gabarito-latin-ext-wght-normal.woff2",
  weight: "400 900",
  display: "block",
  variable: "--gabarito-ext",
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF" }],
});
const figtree = localFont({
  src: "./polices/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  display: "block",
  variable: "--figtree",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    },
  ],
});
const figtreeExt = localFont({
  src: "./polices/figtree-latin-ext-wght-normal.woff2",
  weight: "300 900",
  display: "block",
  variable: "--figtree-ext",
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF" }],
});

export const classesPolices = [gabarito, gabaritoExt, figtree, figtreeExt].map((p) => p.variable).join(" ");
