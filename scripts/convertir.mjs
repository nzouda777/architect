// Traduit une source reference/source/<Écran>.dc.html en brouillon React : composant, module CSS et messages.
// node scripts/convertir.mjs <Écran> [--vers dossier]     (par défaut .brouillons/<Écran>/, hors Git)
// C'est un point de départ, pas un écran fini : les valeurs CSS sont recopiées telles quelles et les morceaux connus
// deviennent des composants de src/ui. À la main ensuite : nommer les classes, séparer les données des textes,
// écrire l'état (`v.…`, `s.…`), corriger le balisage. Aucun HTML de référence n'est servi par l'application.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const nom = process.argv[2];
if (!nom || nom.startsWith("--")) {
  console.error("Usage : node scripts/convertir.mjs <Écran> [--vers dossier]");
  process.exit(2);
}
const iVers = process.argv.indexOf("--vers");
const vers = iVers > 0 ? process.argv[iVers + 1] : join(RACINE, ".brouillons", nom);
const brut = await readFile(join(RACINE, "reference/source", `${nom}.dc.html`), "utf8");
const corps = brut.match(/<x-dc>([\s\S]*)<\/x-dc>/)[1];
const helmet = corps.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
const script = brut.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? "";
const balisage = corps.replace(/<helmet>[\s\S]*?<\/helmet>/, "");

// 1. Lecture du balisage
const VIDES = new Set(["input", "br", "img", "hr"]);
const entites = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: "\u00a0", "#39": "'" };
const decoder = (x) => x.replace(/&(#?\w+);/g, (m, e) => entites[e] ?? m);
const racine = { tag: null, a: {}, c: [] };
{
  const pile = [racine];
  for (const m of balisage.matchAll(/<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:=(?:"[^"]*"|[^\s>]+))?)*)\s*\/?>|([^<]+)/g)) {
    const haut = pile.at(-1);
    if (m[1]) pile.pop();
    else if (m[2]) {
      const n = { tag: m[2], a: {}, c: [] };
      for (const x of m[3].matchAll(/([\w:-]+)(?:=(?:"([^"]*)"|([^\s>]+)))?/g)) n.a[x[1]] = decoder(x[2] ?? x[3] ?? "");
      haut.c.push(n);
      if (!VIDES.has(m[2])) pile.push(n);
    } else if (!/^\s*\n\s*$/.test(m[4])) haut.c.push(decoder(m[4]));
  }
}

// 2. Styles, textes et expressions
const classes = new Map(), noms = {}, cles = new Map(), messages = {}, usages = new Set(), aller = new Set();
const PREFIXES = { div: "bloc", span: "mot", a: "lien", button: "bouton", p: "texte", strong: "fort", svg: "dessin", section: "section", h1: "titre", h2: "titre", h3: "titre" };
const police = (v) => v.replace(/Gabarito, sans-serif/g, "var(--titre)").replace(/Figtree, system-ui, sans-serif/g, "var(--texte)").replace(/Figtree, sans-serif/g, "var(--texte-bouton)");
const camel = (x) => x.replace(/-(\w)/g, (_, l) => l.toUpperCase());
const expr = (e, port) => { e = e.trim(); return port.includes(e.split(".")[0]) ? e : `v.${e}`; };
const modele = (v, port) => {
  const seul = v.match(/^\{\{([^}]*)\}\}$/);
  return seul ? expr(seul[1], port) : "`" + v.replace(/\{\{([^}]*)\}\}/g, (_, e) => "${" + expr(e, port) + "}") + "`";
};
function classe(tag, style) {
  const regles = style.split(";").map((x) => x.trim()).filter(Boolean).map(police).join(";\n  ");
  if (!classes.has(regles)) { const p = PREFIXES[tag] ?? tag; noms[p] = (noms[p] ?? 0) + 1; classes.set(regles, `${p}${noms[p]}`); }
  return classes.get(regles);
}
function cle(texte) {
  if (cles.has(texte)) return cles.get(texte);
  const mots = texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 5);
  let k = mots.map((m, i) => (i ? m[0].toUpperCase() + m.slice(1) : m)).join("") || "texte";
  if (/^\d/.test(k)) k = `n${k}`;
  let u = k;
  for (let i = 2; u in messages; i++) u = `${k}${i}`;
  cles.set(texte, u);
  // ICU : une apostrophe collée à une accolade doit être doublée.
  messages[u] = texte.replace(/'(?=[{}])/g, "''");
  return u;
}
const enTexte = (x) => `t("${cle(x)}")`;
function texte(x, port) {
  const [, avant, milieu, apres] = x.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const bord = (b) => (b && !b.includes("\n") ? [b === " " ? '{" "}' : `{${JSON.stringify(b)}}`] : []);
  const morceaux = milieu.split(/(\{\{[^}]*\}\})/).filter(Boolean).flatMap((m) => {
    const e = m.match(/^\{\{([^}]*)\}\}$/);
    if (e) return [`{${expr(e[1], port)}}`];
    const [, g, t, d] = m.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return [...bord(g), ...(t ? [/[\p{L}]/u.test(t) ? `{${enTexte(t)}}` : `{${JSON.stringify(t)}}`] : []), ...bord(d)];
  });
  return [...bord(avant), ...morceaux, ...bord(apres)];
}

// 3. Morceaux connus : le style exact donne le composant
const ICONES = Object.fromEntries([...(await readFile(join(RACINE, "src/ui/Icone.tsx"), "utf8")).matchAll(/^ {2}(\w+): "([^"]+)",$/gm)].map((m) => [m[2], m[1]]));
const TONS = { "#D3F1E2": "reussite", "#FFE9AF": "attente", "#FBDDD3": "alerte", "#E9ECF6": "neutre", "#DFE5FF": "info" };
const FONDS = { "#FFFFFF": "blanc", "#FFF0C2": "creme", "#D5F0F4": "lac", "#F4F6FD": "gris", "#D3F1E2": "vert", "#DFE5FF": "info", "#2340C8": "bleu", "#0D1B55": "nuit" };
const RONDS = { ...TONS, "#D5F0F4": "lac", "#FFC21A": "jaune", "#BFE8CB": "vert", "#CBD4FF": "ciel", "#F7A98A": "saumon" };
const TITRES = {
  "800 clamp(30px, 3.4vw, 40px)/1.1": "page", "800 clamp(32px, 3.8vw, 46px)/1.1": "eleve", "800 clamp(38px, 4.8vw, 62px)/1.04": "vitrine",
  "800 clamp(29px, 3.4vw, 44px)/1.08": "bloc", "700 24px/1.2": "section", "700 19px/1.25": "sous", "800 30px/1.1": "courriel",
};
const DEFAUTS = { h1: "page", h2: "section", h3: "sous" };
const elements = (n) => n.c.filter((x) => typeof x !== "string");
const st = (n) => n?.a?.style ?? "";
const props = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => (v === true ? ` ${k}` : typeof v === "string" && !v.startsWith("{") ? ` ${k}="${v}"` : ` ${k}=${typeof v === "string" ? v : `{${v}}`}`)).join("");
const lienVers = (h, port = []) => { const e = h?.match(/^(\w+)\.dc\.html$/)?.[1]; if (!e) return h && h.includes("{{") ? `{${modele(h, port)}}` : (h ?? ""); aller.add(e); return `{route("${e}")}`; };
const ui = (c) => (usages.add(c), c);
const seul = (n, port) => { const r = enfants(n, port); return r.length === 1 ? (r[0].startsWith("{") && r[0].endsWith("}") ? r[0] : `{${r[0]}}`) : `{<>${r.join("")}</>}`; };
const reste = (n, ...sauf) => attributs({ ...n, a: Object.fromEntries(Object.entries(n.a).filter(([k]) => !["style", ...sauf].includes(k))) }, []);

const REGLES = [
  (n, port) => {
    const m = n.a.class === "ecr" && st(n).match(/^--h: (\d+)px; (margin: 0 auto)$/);
    return m ? balise(ui("Apercu"), props({ hauteur: m[1] === "800" ? undefined : +m[1], className: `{css.${classe("div", m[2])}}` }), enfants(elements(n)[0], port)) : undefined;
  },
  (n) => {
    if (n.tag !== "svg" || n.a.viewBox !== "0 0 24 24" || n.a.role) return;
    const k = n.c.length === 1 && ICONES[n.c[0].a.d];
    if (!k) return;
    return [`<${ui("Icone")}${props({ nom: k, taille: n.a.width === "20" ? undefined : +n.a.width, trait: n.a["stroke-width"] === "2.2" ? undefined : +n.a["stroke-width"], couleur: n.a.stroke === "currentColor" ? undefined : n.a.stroke })} />`];
  },
  (n) => {
    if (n.tag !== "svg" || n.a.viewBox !== "0 0 64 64" || n.c.length < 7) return;
    const f = elements(n).map((x) => x.a.fill);
    return [`<${ui("Portrait")} taille={${n.a.width}} personnage={{ fond: "${f[0]}", peau: "${f[2]}", cheveux: "${f[3]}"${n.c.length === 8 ? `, casque: "${f[4]}"` : ""} }} />`];
  },
  (n, port) => {
    const m = st(n).match(/^display: (inline-flex|flex); align-items: center; justify-content: center; gap: 9px; min-height: (48|58)px; padding: 0 \d+px; box-sizing: border-box; border: ([^;]+); border-radius: 14px; background: (#\w+); color: (#\w+); font: 700 1[68]px\/1\.2 Figtree, sans-serif; text-decoration: none; text-align: center; cursor: pointer$/);
    if (!m) return;
    const variante = { "0#2340C8": "p", "2px solid #C9D0F5#FFFFFF": "s", "0#FFC21A": "y", "0#141B3D": "d", "2px solid #F0B7A5#FFFFFF": "r", "0#EDF0FF": "g" }[m[3] + m[4]];
    const p = props({ variante: variante === "p" ? undefined : variante, grand: m[2] === "58", bloc: m[1] === "flex", href: n.a.href && lienVers(n.a.href) });
    return balise(ui(n.tag === "a" ? "BoutonLien" : "Bouton"), p + reste(n, "href", "type"), enfants(n, port));
  },
  (n, port) => st(n) === "display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; color: #2340C8" && n.a.href ? balise(ui("Lien"), props({ href: lienVers(n.a.href) }) + reste(n, "href"), enfants(n, port)) : undefined,
  (n, port) => {
    const m = st(n).match(/^display: inline-block; width: fit-content; padding: 5px 11px; border-radius: 10px; background: (#\w+);/);
    return m && balise(ui("Etiquette"), props({ ton: TONS[m[1]] }), enfants(n, port));
  },
  (n, port) => {
    const m = st(n).match(/^padding: 14px 18px; border-radius: 16px; background: (#\w+); color: #\w+; font-size: 16px; display: flex; gap: 12px; align-items: flex-start$/);
    if (!m || n.c.length !== 2) return;
    const ton = TONS[m[1]];
    return balise(ui("Note"), props({ ton: ton === "info" ? undefined : ton, icone: ICONES[elements(n.c[0])[0]?.a.d] }) + reste(n), enfants(n.c[1], port));
  },
  (n, port) => {
    const m = n.tag === "section" && st(n).match(/^box-sizing: border-box; min-width: 0; padding: (\d+)px; border-radius: 22px; background: (#\w+); (?:color: #FFFFFF; )?(flex: [^;]+; )?display: flex; flex-direction: column; gap: (\d+)px$/);
    if (!m) return;
    return balise(ui("Carte"), props({ fond: m[2] === "#FFFFFF" ? undefined : FONDS[m[2]], marge: m[1] === "24" ? undefined : +m[1], ecart: m[4] === "14" ? undefined : +m[4], className: m[3] && `{css.${classe("section", m[3])}}` }) + reste(n), enfants(n, port));
  },
  (n, port) => {
    const m = /^h[123]$/.test(n.tag) && st(n).match(/^margin: 0; font: (.+) Gabarito, sans-serif(; text-wrap: balance)?$/);
    const aspect = m && TITRES[m[1]];
    return aspect ? balise(ui("Titre"), props({ niveau: n.tag === "h1" ? undefined : +n.tag[1], aspect: aspect === DEFAUTS[n.tag] ? undefined : aspect }) + reste(n), enfants(n, port)) : undefined;
  },
  (n, port) => {
    const m = n.tag === "p" && st(n).match(/^margin: 0(?:; font-size: (1[4-9]|2[01])px)?(; color: #4A5275)?$/);
    return m ? balise(ui("Texte"), props({ taille: m[1] && +m[1], gris: !!m[2] }) + reste(n), enfants(n, port)) : undefined;
  },
  (n, port) => {
    const m = st(n).match(/^display: flex; flex-wrap: (wrap|nowrap); align-items: (center|flex-end); justify-content: (flex-start|space-between|center); gap: 14px$/);
    return m ? balise(ui("Rang"), props({ uneLigne: m[1] === "nowrap", aligner: m[2] === "flex-end" ? "bas" : undefined, repartir: { "space-between": "entre", center: "centre" }[m[3]] }) + reste(n), enfants(n, port)) : undefined;
  },
  (n, port) => {
    const m = st(n).match(/^display: flex; flex-direction: column; gap: (0|2|4|14|18|20)(?:px)?; min-width: 0(; flex: [^;]+)?$/);
    return m ? balise(ui("Pile"), props({ ecart: m[1] === "14" ? undefined : +m[1], className: m[2] && `{css.${classe("div", m[2])}}` }) + reste(n), enfants(n, port)) : undefined;
  },
  (n, port) => {
    const m = st(n).match(/^display: grid; grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, (180|190|200|210|240|260|280|300|380)px\), 1fr\)\); gap: (12|16|20)px$/);
    if (!m) return;
    const choix = n.a.role === "group" && choixCartes(n, port, +m[1]);
    return choix || balise(ui("Grille"), props({ min: +m[1], ecart: m[2] === "16" ? undefined : +m[2] }) + reste(n), enfants(n, port));
  },
  (n, port) => {
    const m = n.a.role === "group" && st(n).match(/^display: flex; flex-wrap: wrap; gap: 5px; padding: 5px; border-radius: 16px; background: (#E4E9FF|rgba\(255, 255, 255, \.16\))$/);
    const g = m && elements(n)[0]?.a.onClick?.match(/^\{\{r(\d+)_/);
    if (!g) return;
    const options = elements(n).map((b, i) => `{ valeur: "${i}", texte: ${seul(b, port).slice(1, -1)} }`);
    return [`<${ui("ChoixSegmente")}${props({ ton: m[1] === "#E4E9FF" ? undefined : "nuit" })} etiquette={${enTexte(n.a["aria-label"])}} options={[${options.join(", ")}]} valeur={r[${g[1]}]} onChange={choisir(${g[1]})} />`];
  },
  (n, port) => {
    const m = n.a.role === "switch" && n.a.onClick?.match(/^\{\{t(\d+)\.go/);
    if (!m) return;
    const [mots] = elements(n), [fort, ...suite] = mots.c;
    return [`<${ui("Interrupteur")} titre=${seul(fort, port)}${suite.length ? ` detail=${seul({ c: suite }, port)}` : ""} actif={t${m[1]}} onChange={basculer(${m[1]})} />`];
  },
  (n, port) => {
    const m = n.tag === "button" && /^width: 100%; min-height: 48px; padding: 6px 0;/.test(st(n)) && n.a.onClick?.match(/^\{\{t(\d+)\.go/);
    return m ? balise(ui("Case"), ` actif={t${m[1]}} onChange={basculer(${m[1]})}`, enfants(elements(n)[1], port)) : undefined;
  },
  (n, port) => {
    const large = n.tag === "label" && st(n).match(/^display: block; font-weight: 700(?:; (.+))?$/);
    if (!large) return;
    const x = n.c.at(-1), genre = { input: "Champ", select: "Liste", textarea: "ZoneTexte" }[x?.tag];
    if (!genre || !/^width: 100%; box-sizing: border-box; min-height: 50px; margin-top: 6px;/.test(st(x))) return;
    const h = st(x).match(/min-height: (\d+)px; resize/)?.[1], i = x.a.value?.match(/^\{\{i(\d+)\./)?.[1];
    const p = props({ className: large[1] && `{css.${classe("label", large[1])}}`, hauteur: h && h !== "110" ? +h : undefined, type: x.a.type === "text" ? undefined : x.a.type, name: "A_NOMMER" }) + (i ? ` value={i${i}} onChange={saisir(${i})}` : "") + reste(x, "type", "value", "onChange");
    return balise(ui(genre), ` etiquette=${seul({ c: n.c.slice(0, -1) }, port)}${p}`, enfants(x, port));
  },
  (n, port) => {
    const m = st(n).match(/^display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 13px 0; border-top: (0|1px solid #E4E8F7)$/);
    if (!m) return;
    const [g, d] = n.c;
    return balise(ui("Ligne"), props({ premiere: m[1] === "0" }) + (d ? ` droite=${seul(d, port)}` : ""), enfants(g, port));
  },
  (n, port) => {
    if (st(n) !== "min-width: 0" || n.c.length !== 2 || st(n.c[0]) !== "display: block; font-size: 17px") return;
    return [`<${ui("TitreDetail")} titre=${seul(n.c[0], port)}${n.c[1].c.length ? ` detail=${seul(n.c[1], port)}` : ""} />`];
  },
  (n, port) => {
    const m = st(n).match(/^box-sizing: border-box; padding: 18px 20px; border-radius: 20px; background: (#FFFFFF|#FFE9AF); color: #141B3D$/);
    if (!m || n.c.length !== 3) return;
    return [`<${ui("Statistique")} nom=${seul(n.c[0], port)} valeur=${seul(n.c[1], port)}${n.c[2].c.length ? ` detail=${seul(n.c[2], port)}` : ""}${m[1] === "#FFE9AF" ? " attention" : ""} />`];
  },
  (n) => {
    if (st(n) !== "display: block; width: 100%; height: 12px; border-radius: 6px; background: #E4E8F7") return;
    const m = st(n.c[0]).match(/width: ([\d.]+)%;.*background: (#\w+)/);
    return m && [`<${ui("Barre")} valeur={${m[1]}}${props({ couleur: { "#1B6B3C": "vert", "#E5A200": "ambre" }[m[2]] })} />`];
  },
  (n) => {
    if (n.tag !== "ol" || !n.c[0]?.a?.style?.startsWith("flex: 1 1 110px; padding: 11px 14px")) return;
    return [`<${ui("Etapes")} etiquette={${enTexte(n.a["aria-label"])}} etapes={[${n.c.map((x) => enTexte(x.c[0])).join(", ")}]} actuelle={${n.c.findIndex((x) => x.a["aria-current"])}} />`];
  },
  (n) => {
    const m = st(n).match(/^flex: none; width: (\d+)px; height: \d+px; border-radius: 50%; background: (#\w+);/);
    if (!m) return;
    if (typeof n.c[0] === "string") return [`<${ui("Avatar")}${props({ initiales: n.c[0], taille: m[1] === "38" ? undefined : +m[1], jaune: m[1] === "42" && m[2] === "#FFC21A" })} />`];
    const d = ICONES[elements(n.c[0])[0]?.a.d];
    const ton = m[2] === "#E9ECF6" && n.c[0].a.stroke === "#8A94C4" ? "eteint" : m[2] === "#CBD4FF" && n.c[0].a.stroke === "#2340C8" ? "cielBleu" : RONDS[m[2]];
    return d && [`<${ui("RondIcone")}${props({ icone: d, ton: ton === "info" ? undefined : ton, taille: m[1] === "84" ? undefined : +m[1] })} />`];
  },
  (n, port) => {
    if (!/^overflow-x: auto$/.test(st(n)) || n.c[0]?.tag !== "table") return;
    const t = n.c[0], min = st(t).match(/^width: 100%; min-width: (560|600|820)px; border-collapse: separate/)?.[1];
    if (!min) return;
    const [tete, corpsT] = elements(t);
    const nu = (x) => (typeof x === "string" ? x : { ...x, a: Object.fromEntries(Object.entries(x.a).filter(([k]) => !(k === "style" && ["tr", "th", "td"].includes(x.tag)))), c: ["tr", "tbody"].includes(x.tag) ? x.c.map(nu) : x.c });
    return balise(ui("Tableau"), `${props({ min: min === "560" ? undefined : +min })} legende="A_NOMMER" entetes={[${elements(tete.c[0]).map((h) => (h.c.length ? enTexte(h.c[0]) : '""')).join(", ")}]}`, enfants(nu(corpsT), port));
  },
  (n, port) => {
    if (st(n) !== "display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-start" || n.c.length !== 2 || !st(n.c[0]).startsWith("flex: 1.6 1 440px") || !st(n.c[1]).startsWith("flex: 1 1 290px")) return;
    return [`<${ui("Colonnes")}`, ["large={", ["<>", enfants(n.c[0], port), "</>"], "}", "etroite={", ["<>", enfants(n.c[1], port), "</>"], "}"], "/>"];
  },
  (n, port) => {
    if (st(n) !== "display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px 24px" || st(n.c[0]) !== "flex: 1 1 380px; min-width: 0") return;
    const g = [...n.c[0].c], retour = g[0].tag === "a" ? g.shift() : null, [h1, p, plus] = g;
    if (h1?.tag !== "h1" || plus || (p && st(p) !== "margin: 0; font-size: 17px; color: #4A5275")) return;
    return balise(ui("EntetePage"), `${retour ? ` retour={${noeud(retour, port).join("")}}` : ""} titre=${seul(h1, port)}${p ? ` sousTitre=${seul(p, port)}` : ""}`, enfants({ c: n.c.slice(1) }, port));
  },
  (n, port) => {
    const nav = n.c?.[0];
    if (!n.tag || nav?.tag !== "nav" || !/^flex: 1 1 212px;/.test(st(nav))) return;
    const espace = { "#16298A": "enseignant", "#0F5561": "famille", "#3A2466": "ecole", "#101A45": "administration" }[st(nav).match(/background: (#\w+)/)[1]];
    const actif = elements(nav).find((x) => x.a["aria-current"])?.a.href.replace(".dc.html", "");
    const RACINE_COQUE = "min-height: 800px; box-sizing: border-box; display: flex; flex-wrap: wrap; background: #F4F6FD; font-family: Figtree, system-ui, sans-serif; font-size: 16px; line-height: 1.45; color: #141B3D";
    const CONTENU_COQUE = "flex: 999 1 560px; min-width: 0; box-sizing: border-box; padding: 26px clamp(16px, 3vw, 38px) 36px; display: flex; flex-direction: column; gap: 20px";
    // Seulement ce qui diffère de la coque habituelle.
    const ecarts = (x, base) => { const b = new Set(base.split("; ")); return st(x).split("; ").filter((r) => !b.has(r)).join("; "); };
    const [dc, dm] = [ecarts(n, RACINE_COQUE), ecarts(n.c[1], CONTENU_COQUE)];
    return balise(ui("CoqueEspace"), `${props({ espace, actif, className: dc && `{css.${classe("div", dc)}}`, classeContenu: dm && `{css.${classe("main", dm)}}` })} utilisateur={utilisateur}`, enfants(n.c[1], port));
  },
  (n, port) => {
    if (n.tag !== "div" || !/^min-height: 800px; box-sizing: border-box; position: relative; overflow: hidden; background: (#2472C0|#7A2A8B)/.test(st(n)) || n.c[0]?.tag !== "svg") return;
    const ciel = st(n).includes("#7A2A8B") ? "violet" : undefined, sommet = n.c[0].c.some((x) => x.a?.d?.startsWith("M470 480L516"));
    if (/padding: 34px 16px 90px$/.test(st(n)) && n.c.length === 3) {
      const l = st(n.c[2]).match(/max-width: (560|620|640|660)px/)?.[1];
      if (l) return balise(ui("CarteCentree"), props({ largeur: l === "560" ? undefined : +l }), enfants(n.c[2], port));
    }
    const main = n.c.at(-1);
    if (main.tag !== "main") return;
    const entete = n.c[1].tag === "header" ? elements(n.c[1]) : null;
    const actif = entete && elements(entete[1]).find((x) => x.a["aria-current"])?.a.href.replace(".dc.html", "");
    return balise(ui("CoqueEleve"), `${props({ actif, ciel, sommet: sommet ? undefined : "{false}", sansEntete: !entete })}${entete ? " eleve={eleve}" : ""}`, enfants(main, port));
  },
  (n) => (n.tag === "a" && n.a["aria-label"] === "Architect, accueil" ? [`<${ui("Logo")} taille="${{ 24: n.c[0].a.width === "34" ? "entete" : "espace", 28: "centre", 22: "courriel", 26: "page" }[st(n).match(/800 (\d+)px/)[1]]}"${/color: #141B3D/.test(st(n)) ? " surClair" : ""} />`] : undefined),
];
function choixCartes(n, port, min) {
  const g = elements(n)[0]?.a.onClick?.match(/^\{\{r(\d+)_/);
  if (!g || !/^min-height: 84px; padding: 14px 16px/.test(st(elements(n)[0]))) return;
  const options = elements(n).map((b, i) => `{ valeur: "${i}", texte: ${seul(b.c[0], port).slice(1, -1)}${b.c.length > 1 ? `, detail: ${seul({ c: b.c.slice(1) }, port).slice(1, -1)}` : ""} }`);
  return [`<${ui("ChoixCartes")}${props({ min: min === 210 ? undefined : min })} etiquette={${enTexte(n.a["aria-label"])}} options={[${options.join(", ")}]} valeur={r[${g[1]}]} onChange={choisir(${g[1]})} />`];
}

// 4. Écriture du JSX
function attributs(n, port) {
  let o = "";
  for (const [k0, v] of Object.entries(n.a)) {
    if (k0.startsWith("hint-")) continue;
    if (k0 === "style") {
      const parts = v.split(";").map((x) => x.trim()).filter(Boolean), fixes = parts.filter((x) => !x.includes("{{")), calc = parts.filter((x) => x.includes("{{"));
      if (fixes.length) o += ` className={${n.a.class ? `cx(${n.a.class.split(" ").map((x) => `css.${x}`).join(", ")}, css.${classe(n.tag, fixes.join("; "))})` : `css.${classe(n.tag, fixes.join("; "))}`}}`;
      if (calc.length) o += ` style={{ ${calc.map((x) => { const i = x.indexOf(":"); return `${camel(x.slice(0, i))}: ${modele(x.slice(i + 1).trim(), port)}`; }).join(", ")} }}`;
    } else if (k0 === "class") { if (!n.a.style) o += ` className={${v.split(" ").map((x) => `css.${x}`).join(" + ")}}`; }
    else if (k0 === "href") o += props({ href: lienVers(v, port) });
    else if (["aria-label", "placeholder", "alt", "title"].includes(k0)) o += v.includes("{{") ? ` ${k0}={${modele(v, port)}}` : ` ${k0}={${enTexte(v)}}`;
    else {
      const k = { for: "htmlFor", tabindex: "tabIndex" }[k0] ?? (/^(aria|data)-/.test(k0) ? k0 : camel(k0));
      if (k === "fontFamily") { o += ` className={css.police${v.includes("Gabarito") ? "Titre" : "Texte"}}`; continue; }
      o += v.includes("{{") ? ` ${k}={${modele(v, port)}}` : v === "" ? ` ${k}` : ` ${k}="${v}"`;
    }
  }
  return o;
}
const balise = (nomB, a, enf) => (enf.length ? [`<${nomB}${a}>`, enf, `</${nomB}>`] : [`<${nomB}${a} />`]);
function enfants(n, port) { return n.c.flatMap((x) => (typeof x === "string" ? texte(x, port) : noeud(x, port))); }
function noeud(n, port) {
  if (n.tag === "sc-if") { const e = enfants(n, port); return [`{${modele(n.a.value, port)} ? (`, e.length > 1 && typeof e !== "string" ? ["<>", e, "</>"] : e, ") : null}"]; }
  if (n.tag === "sc-for") return [`{${modele(n.a.list, port)}.map((${n.a.as}, i) => (`, ["<Fragment key={i}>", enfants(n, [...port, n.a.as]), "</Fragment>"], "))}"];
  if (n.tag === "dc-import") return [`<${n.a.name}${attributs({ ...n, a: Object.fromEntries(Object.entries(n.a).filter(([k]) => k !== "name")) }, port)} />`];
  for (const r of REGLES) { const x = r(n, port); if (x) return x; }
  const b = n.tag === "a" ? ui("Aller") : n.tag;
  return balise(b, attributs(n, port), enfants(n, port));
}
const ecrire = (l, p = 2) => l.flatMap((x) => (Array.isArray(x) ? ecrire(x, p + 1) : [`${"  ".repeat(p)}${x}`]));
const aplatir = (l) => l.reduce((a, x) => (Array.isArray(x) ? [...a, aplatir(x)] : [...a, x]), []);
const lignes = ecrire(aplatir(enfants(racine, [])));

const COMMUNS = [/^body\{margin:0\}$/, /^a\{color:#2340C8\}/, /^@media\(max-width:700px\)\{nav\[aria-label/, /^@media\(max-width:700px\)\{\.en\{/];
const propres = helmet.trim().split("\n").filter((l) => !COMMUNS.some((r) => r.test(l)));
await mkdir(vers, { recursive: true });
await writeFile(join(vers, `${nom}.tsx`), `import { useTranslations } from "next-intl";
import { Fragment } from "react";
${aller.size ? 'import { route } from "@/routes";\n' : ""}${usages.size ? `import { ${[...usages].sort().join(", ")} } from "@/ui";\n` : ""}import css from "./${nom}.module.css";

export function ${nom}() {
  const t = useTranslations("LOT.${nom}");
  return (
${lignes.join("\n")}
  );
}

/* Logique de la source, à traduire puis à effacer :
${script.trim().replace(/\*\//g, "* /")}
*/
`);
await writeFile(join(vers, `${nom}.module.css`), [...classes].map(([r, k]) => `.${k} {\n  ${r};\n}\n`).join("\n") + (lignes.some((l) => l.includes("css.police")) ? "\n.policeTitre {\n  font-family: var(--titre);\n}\n\n.policeTexte {\n  font-family: var(--texte-bouton);\n}\n" : "") + (propres.length ? `\n/* Styles globaux de la source, à traduire en classes puis à effacer :\n${propres.join("\n")}\n*/\n` : ""));
await writeFile(join(vers, `${nom}.json`), JSON.stringify({ [nom]: messages }, null, 2) + "\n");
console.log(`${vers} : ${lignes.length} lignes, ${classes.size} classes, ${Object.keys(messages).length} textes. Composants : ${[...usages].sort().join(", ") || "aucun"}`);
