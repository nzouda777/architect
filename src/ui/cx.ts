/** Réunit des classes, sans les valeurs vides. */
export function cx(...classes: (string | false | null | undefined)[]): string | undefined {
  return classes.filter(Boolean).join(" ") || undefined;
}
