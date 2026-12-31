// Un courriel, écrit une fois : le même contenu donne la page HTML, le texte simple et l'image de /ref.
// Des tableaux et des styles sur chaque élément : c'est ce que lisent les messageries. Aucune image à charger, aucun suivi, aucun script.

export type Bloc =
  /** `fort` : le début en gras. */
  | { genre: "texte"; texte: string; fort?: string; gris?: boolean }
  | { genre: "lignes"; lignes: { nom: string; detail?: string; valeur?: string; fort?: boolean }[] }
  | { genre: "encadre"; texte: string };
export interface Contenu {
  sujet: string;
  titre: string;
  blocs: Bloc[];
  bouton?: { texte: string; adresse: string };
  /** Une ligne par entrée. */
  pied: string[];
}

const ECHAPPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Tout ce qui vient d'une personne passe ici : un nom d'école n'est jamais du HTML. */
export const echapper = (s: string): string => s.replace(/[&<>"']/g, (c) => ECHAPPES[c]!);

export interface Polices {
  titre: string;
  texte: string;
}
const COURRIEL: Polices = { titre: "Gabarito, Figtree, Arial, sans-serif", texte: "Figtree, system-ui, -apple-system, Arial, sans-serif" };
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
const LOGO = '<svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true" style="display:block"><rect x="3" y="15" width="28" height="16" fill="#F0764B"></rect><path d="M0 16L17 3L34 16Z" fill="#FFC21A"></path><rect x="13" y="20" width="8" height="11" fill="#0D1B55"></rect></svg>';

function bloc(b: Bloc, p: Polices): string {
  const police = `font-family:${p.texte};font-size:17px;line-height:1.45;color:#141B3D`;
  if (b.genre === "encadre") return `<div style="margin:0 0 16px;padding:14px 18px;border-radius:16px;background:#DFE5FF;color:#1B33A6;font-family:${p.texte};font-size:16px;line-height:1.45">${echapper(b.texte)}</div>`;
  if (b.genre === "texte") return `<p style="margin:0 0 16px;${police}${b.gris ? ";font-size:15px;color:#4A5275" : ""}">${b.fort ? `<strong>${echapper(b.fort)}</strong> ` : ""}${echapper(b.texte).replace(/\n/g, "<br>")}</p>`;
  const lignes = b.lignes.map((l, i) => {
    const bord = `padding:13px 0;border-top:${i ? "1px solid #E4E8F7" : "0"};${police}`;
    const nom = l.fort || l.detail ? `<strong style="display:block;font-size:17px">${echapper(l.nom)}</strong>${l.detail ? `<span style="color:#4A5275">${echapper(l.detail)}</span>` : ""}` : echapper(l.nom);
    const valeur = l.valeur === undefined ? "" : `<td align="right" valign="middle" style="${bord};padding-left:16px;white-space:nowrap"><div>${l.fort ? `<strong>${echapper(l.valeur)}</strong>` : echapper(l.valeur)}</div></td>`;
    return `<tr><td align="left" valign="middle" style="${bord}">${nom}</td>${valeur}</tr>`;
  });
  return `<table ${TABLE} style="margin:0 0 16px;border-collapse:separate;border-spacing:0">${lignes.join("")}</table>`;
}

/** Le corps, sans l'enveloppe de la page. `accueil` : adresse du site. */
export function enCorps(c: Contenu, accueil: string, p: Polices = COURRIEL, avant = ""): string {
  const bouton = c.bouton
    ? `<a href="${echapper(c.bouton.adresse)}" style="display:block;box-sizing:border-box;padding:18px 24px;border-radius:14px;background:#FFC21A;color:#141B3D;font-family:${p.texte};font-size:18px;font-weight:700;line-height:22px;text-align:center;text-decoration:none">${echapper(c.bouton.texte)}</a>`
    : "";
  return [
    `<div style="margin:0;padding:24px 16px;background:#E9ECF6;font-family:${p.texte};font-size:16px;line-height:1.45;color:#141B3D">${avant}`,
    `<div style="max-width:560px;margin:0 auto;border-radius:20px;overflow:hidden;background:#FFFFFF">`,
    `<div style="padding:18px 28px;background:#0D1B55"><a href="${echapper(accueil)}" aria-label="Architect, accueil" style="color:#FFFFFF;text-decoration:none"><table ${TABLE.replace('width="100%" ', "")} style="border-collapse:separate;border-spacing:0"><tr><td valign="middle" style="padding:0;height:30px">${LOGO}</td><td valign="middle" style="padding:0 0 0 10px;height:30px;font-family:${p.titre};font-size:22px;font-weight:800;line-height:22px;color:#FFFFFF">Architect</td></tr></table></a></div>`,
    `<div style="padding:28px"><h1 style="margin:0 0 16px;font-family:${p.titre};font-size:30px;font-weight:800;line-height:33px;color:#141B3D;text-wrap:balance">${echapper(c.titre)}</h1>${c.blocs.map((b) => bloc(b, p)).join("")}${bouton}</div>`,
    `<p style="margin:0;padding:18px 28px;background:#F4F6FD;font-family:${p.texte};font-size:14px;line-height:1.45;color:#4A5275">${c.pied.map(echapper).join("<br>")}</p>`,
    `</div></div>`,
  ].join("");
}
export const enHtml = (c: Contenu, accueil: string): string =>
  `<!DOCTYPE html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${echapper(c.sujet)}</title></head><body style="margin:0;padding:0;background:#E9ECF6">${enCorps(c, accueil)}</body></html>`;

/** Le même message sans mise en page : tout y est, dans le même ordre, avec l'adresse du bouton écrite en entier. */
export function enTexte(c: Contenu): string {
  const blocs = c.blocs.map((b) =>
    b.genre === "lignes" ? b.lignes.map((l) => [l.nom, l.valeur ?? l.detail].filter(Boolean).join(" : ")).join("\n") : b.genre === "texte" && b.fort ? `${b.fort} ${b.texte}` : b.texte,
  );
  return [c.titre, ...blocs, ...(c.bouton ? [`${c.bouton.texte} :\n${c.bouton.adresse}`] : []), c.pied.join("\n")].join("\n\n");
}
