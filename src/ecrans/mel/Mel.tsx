import { messages } from "@/messages";
import { echapper, enCorps, type Contenu, type Polices } from "./rendre";

const POLICES: Polices = { titre: "var(--titre)", texte: "var(--texte)" };
/** L'image d'un courriel pour `/ref` : le même HTML que celui qui part, sous la ligne « De, Objet » que montre la messagerie. Tout y est échappé. */
export function Mel({ contenu }: { contenu: Contenu }) {
  const ligne = `<p style="max-width:560px;margin:0 auto 12px;color:#4A5275">${echapper(messages.mel.commun.de)} <strong style="color:#141B3D">${echapper(contenu.sujet)}</strong></p>`;
  return <div dangerouslySetInnerHTML={{ __html: enCorps(contenu, "/", POLICES, ligne) }} />;
}
