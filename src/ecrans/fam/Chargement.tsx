import { Suspense, type ReactElement } from "react";
import { Attente } from "@/ui";
import css from "./Chargement.module.css";

/** L'accès est déjà contrôlé : la page s'ouvre tout de suite, et l'écran arrive dès que ses données sont lues. */
export function Chargement({ texte, children }: { texte: string; children: Promise<ReactElement> }) {
  return (
    <Suspense
      fallback={
        <div className={css.attente}>
          <Attente texte={texte} />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
