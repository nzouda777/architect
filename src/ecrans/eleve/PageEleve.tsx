import { Suspense, type ReactElement } from "react";
import { Textes } from "@/i18n/Textes";
import type { Lot } from "@/messages";
import type { Tx } from "@/server/db";
import { lireReglagesEleve, texteEleve, type Qui } from "@/server/eleve/commun";
import { Attente, Scene } from "@/ui";
import { cleAppareil } from "@/server/jeux/hors-ligne";
import { Appareil } from "./Appareil";
import { Espace } from "./Espace";
import css from "./Espace.module.css";

/**
 * Le cadre de toute page de l'espace élève, jeux compris. Les réglages d'accessibilité sont lus avant le premier affichage,
 * l'attente comprise. L'écran arrive ensuite, dès que ses données sont lues.
 *
 *   ({ qui, lire }) => <PageEleve qui={qui} lire={lire} ecran={async (tx) => <ElvProfil {...(await lireProfil(tx, qui))} />} />
 */
export async function PageEleve({ qui, lire, lots = [], ecran }: { qui: Qui; lire: <T>(faire: (tx: Tx) => Promise<T>) => Promise<T>; lots?: readonly Lot[]; ecran: (tx: Tx) => Promise<ReactElement> }) {
  const { reglages, version } = await lire((tx) => lireReglagesEleve(tx, qui));
  return (
    <Textes lots={["eleve", "cpt", ...lots]}>
      <Espace cle={qui.eleveId} reglages={reglages} version={version}>
        <Appareil cle={cleAppareil(qui.eleveId)} />
        <Suspense
          fallback={
            <Scene>
              <div className={css.attente}>
                <Attente texte={texteEleve("commun.attente")} />
              </div>
            </Scene>
          }
        >
          {lire(ecran)}
        </Suspense>
      </Espace>
    </Textes>
  );
}
