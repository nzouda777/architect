const phrasesDe = (x: string) => x.split(/[.!?\n]+/).map((p) => p.trim()).filter(Boolean);
/** Le cours déposé est-il encore la leçon préparée ? Une leçon remplacée par un autre texte reste sur l'appareil. */
export function vientDe(depose: string, lecon: string): boolean {
  const l = phrasesDe(lecon);
  const d = new Set(phrasesDe(depose));
  return l.length > 0 && l.filter((p) => d.has(p)).length * 2 >= l.length;
}
