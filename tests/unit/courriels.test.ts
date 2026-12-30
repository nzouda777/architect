import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { messages } from "@/messages";

/** Un objet de courriel reçoit les mêmes valeurs que son texte, et ne nomme jamais un enfant. */
it("les objets de courriel n'attendent que des valeurs permises", () => {
  const permises = new Set(["ecole"]);
  for (const [gabarit, m] of Object.entries(messages.courriels)) {
    if (typeof m === "string") continue;
    for (const [, nom] of (m as { sujet: string }).sujet.matchAll(/\{(\w+)/g)) expect(permises.has(nom!), `${gabarit} : {${nom}}`).toBe(true);
  }
  expect(readFileSync("src/server/acces/courriels.ts", "utf8")).toContain(".sujet`, valeurs)");
});
