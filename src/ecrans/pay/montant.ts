/** « 8,04 », « 8.04 $ », « 8 » : en cents. Zéro si ce n'est pas un montant. */
export function lireMontant(v: string): number {
  const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(v.replace(/[\s$]/g, ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : 0;
}
