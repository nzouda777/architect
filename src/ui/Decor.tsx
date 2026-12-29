import { useId, type ReactNode } from "react";
import { cx } from "./cx";
import { Logo } from "./Logo";
import s from "./Decor.module.css";

const CIELS = { nuit: ["#0D1B55", "#2472C0"], violet: ["#3B1E66", "#7A2A8B"] } as const;
export type Ciel = keyof typeof CIELS;

/** Ciel, montagnes et sapins, derrière tout l'écran. Le parent est en position relative. */
export function CielMontagnes({ ciel = "nuit", sommet = true }: { ciel?: Ciel; sommet?: boolean }) {
  const id = useId();
  const [haut, bas] = CIELS[ciel];
  return (
    <svg viewBox="0 0 1280 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={s.fond}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={haut} />
          <stop offset="1" stopColor={bas} />
        </linearGradient>
      </defs>
      <rect width="1280" height="800" fill={`url(#${id})`} />
      <path d="M0 660L170 520L300 620L470 480L640 640L820 520L980 650L1130 530L1280 620V800H0Z" fill="#2B78C2" />
      {sommet ? <path d="M470 480L516 520L488 510L468 530L446 504L430 512Z" fill="#FFFFFF" /> : null}
      <path d="M0 730Q320 680 640 730T1280 720V800H0Z" fill="#1A5190" />
      <path d="M40 640L72 714H8ZM40 676L83 750H-3Z" fill="#0C5A4A" />
      <rect x="36" y="748" width="8" height="12" fill="#5B2C13" />
      <path d="M110 690L132 740H88ZM110 714L139 764H81Z" fill="#127060" />
      <rect x="106" y="762" width="8" height="8" fill="#5B2C13" />
      <path d="M1236 630L1271 711H1201ZM1236 669L1283 750H1189Z" fill="#0C5A4A" />
      <rect x="1232" y="747" width="8" height="13" fill="#5B2C13" />
      <path d="M1170 686L1193 738H1147ZM1170 711L1200 763H1140Z" fill="#127060" />
      <rect x="1166" y="762" width="8" height="8" fill="#5B2C13" />
      <path d="M0 768Q320 742 640 770T1280 764V800H0Z" fill="#FFFFFF" />
    </svg>
  );
}

/** Scène plein écran : le décor, puis le contenu en colonne. Couleur et textes de base des écrans élève et compte. */
export function Scene({ ciel, sommet, className, children }: { ciel?: Ciel; sommet?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cx(s.scene, className)}>
      <CielMontagnes ciel={ciel} sommet={sommet} />
      {children}
    </div>
  );
}

/** Carte blanche centrée sous le logo : connexion, accord, états du compte. */
export function CarteCentree({ largeur = 560, children }: { largeur?: 560 | 620 | 640 | 660; children: ReactNode }) {
  return (
    <Scene className={s.centree}>
      <div className={s.logo}>
        <Logo taille="centre" />
      </div>
      <main className={cx(s.carte, s[`l${largeur}`])}>{children}</main>
    </Scene>
  );
}
