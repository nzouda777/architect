import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";

/** Un formulaire envoyé avant que la page soit prête part tel quel. Sans `method="post"`, ses champs finissent dans l'adresse. */
it("aucun formulaire ne peut mettre un nom ou un courriel dans l'adresse", () => {
  const fautes: string[] = [];
  let vus = 0;
  for (const f of readdirSync("src", { recursive: true, encoding: "utf8" }).filter((n) => n.endsWith(".tsx"))) {
    const source = ts.createSourceFile(f, readFileSync(`src/${f}`, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visiter = (n: ts.Node): void => {
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === "form") {
        vus++;
        const texte = (nom: string) => n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === nom)?.initializer?.getText();
        // `action={fonction}` : React retient l'envoi jusqu'à ce que la page soit prête.
        const parReact = texte("action")?.startsWith("{");
        // Export de l'administration : un choix de période et de résultat, aucune donnée personnelle.
        const exportAdmin = texte("action") === '"/admin/journal/connexions/export"';
        // `role="search"` : une recherche, sans donnée personnelle, garde le droit d'être dans l'adresse.
        // Un écran qui écoute `onSubmit` passe par `Formulaire` : sinon un geste fait avant que React soit prêt se perd.
        if (texte("onSubmit") && !parReact && f !== "ui/Formulaire.tsx") fautes.push(`${f} : <form onSubmit> au lieu de <Formulaire>`);
        if (!parReact && !exportAdmin && texte("method") !== '"post"' && texte("role") !== '"search"') fautes.push(`${f}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${n.getText().replace(/\s+/g, " ").slice(0, 150)}`);
      }
      ts.forEachChild(n, visiter);
    };
    visiter(source);
  }
  expect(vus).toBeGreaterThan(10);
  expect(fautes).toEqual([]);
});
