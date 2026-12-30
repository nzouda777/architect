// Trois petits sons, faits par l'appareil : aucun fichier à télécharger. Joués seulement si l'élève garde « Sons » allumé.
// Un son accompagne toujours un message écrit : on ne perd rien sans lui.

type Son = "juste" | "faux" | "fin";
const NOTES: Record<Son, readonly number[]> = { juste: [660, 880], faux: [260], fin: [523, 659, 784, 1047] };
let contexte: AudioContext | null = null;

export function sonner(son: Son): void {
  if (typeof AudioContext === "undefined") return;
  try {
    contexte ??= new AudioContext();
    if (contexte.state === "suspended") void contexte.resume();
    const c = contexte;
    NOTES[son].forEach((frequence, i) => {
      const debut = c.currentTime + i * 0.11;
      const [o, volume] = [c.createOscillator(), c.createGain()];
      o.type = "triangle";
      o.frequency.value = frequence;
      volume.gain.setValueAtTime(0, debut);
      volume.gain.linearRampToValueAtTime(0.12, debut + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.001, debut + 0.22);
      o.connect(volume).connect(c.destination);
      o.start(debut);
      o.stop(debut + 0.24);
    });
  } catch {
    // Un appareil sans son joue en silence.
  }
}
