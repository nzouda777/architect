import { expect, it } from "vitest";
import { duree } from "@/i18n/duree";

it("écrit une durée comme les maquettes", () => {
  expect([0, 5, 45, 60, 65, 90, 110, 210].map(duree)).toEqual(["0 min", "5 min", "45 min", "1 h", "1 h 05", "1 h 30", "1 h 50", "3 h 30"]);
});
