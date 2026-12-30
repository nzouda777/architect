// Lecture à voix haute par l'appareil. Certains navigateurs proposent aussi des voix qui envoient le texte à un service en ligne :
// `localService` les écarte. Rien de ce que lit un élève ne quitte son appareil.

export type FinLecture = "lu" | "arrete" | "sans_voix" | "attend_un_geste";

const moteur = () => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);
export function choisirVoix(voix: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const ici = voix.filter((v) => v.localService && /^fr\b/i.test(v.lang.replace("_", "-")));
  return ici.find((v) => /^fr.CA$/i.test(v.lang)) ?? ici.find((v) => v.default) ?? ici[0] ?? null;
}
/** Les voix arrivent parfois un peu après la page. */
async function voixDuFrancais(m: SpeechSynthesis): Promise<SpeechSynthesisVoice | null> {
  if (!m.getVoices().length)
    await new Promise<void>((suite) => {
      const fin = () => (clearTimeout(minuterie), m.removeEventListener("voiceschanged", fin), suite());
      const minuterie = setTimeout(fin, 1500);
      m.addEventListener("voiceschanged", fin);
    });
  return choisirVoix(m.getVoices());
}

let tour = 0;
export function taire(): void {
  tour++;
  moteur()?.cancel();
}
/** Lit un texte, phrase par phrase : de longs textes s'arrêtent tout seuls dans certains navigateurs. */
export async function lire(texte: string): Promise<FinLecture> {
  const m = moteur();
  if (!m) return "sans_voix";
  taire();
  const moi = tour;
  const voix = await voixDuFrancais(m);
  if (moi !== tour) return "arrete";
  if (!voix) return "sans_voix";
  for (const phrase of texte.match(/[^.!?…]+[.!?…]*/g) ?? []) {
    if (!phrase.trim()) continue;
    const fin = await new Promise<FinLecture>((suite) => {
      const u = new SpeechSynthesisUtterance(phrase.trim());
      u.voice = voix;
      u.lang = voix.lang;
      u.rate = 0.9;
      u.onend = () => suite("lu");
      u.onerror = (e) => suite(e.error === "not-allowed" ? "attend_un_geste" : "arrete");
      m.speak(u);
    });
    if (moi !== tour) return "arrete";
    if (fin !== "lu") return fin;
  }
  return "lu";
}
