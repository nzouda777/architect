export const DECORS = ["erable", "cloture", "drapeau", "chat", "serre"] as const;
export type Decor = (typeof DECORS)[number];
export type Decors = Record<Decor, boolean>;

/** La maison de l'élève et ce qu'il y a posé. Sert à ElvMaison et à ElvPause. */
export function MaisonDecors({ decors, etiquette, className }: { decors: Decors; etiquette: string; className?: string }) {
  return (
    <svg viewBox="0 0 640 360" role="img" aria-label={etiquette} className={className}>
      <ellipse cx="320" cy="326" rx="306" ry="30" fill="#43A862" />
      <rect x="210" y="170" width="190" height="152" fill="#C8401A" />
      <path d="M210 196H400M210 222H400M210 248H400M210 274H400M210 300H400" stroke="#E8795A" strokeWidth="3" />
      <path d="M192 174L305 70L418 174Z" fill="#2340C8" />
      <path d="M305 70L418 174H305Z" fill="#16298A" />
      <rect x="234" y="248" width="46" height="74" fill="#FFC21A" />
      <rect x="306" y="196" width="66" height="52" fill="#FFF0C2" />
      <path d="M339 196V248M306 222H372" stroke="#16298A" strokeWidth="5" />
      <g opacity={decors.erable ? 1 : 0}>
        <rect x="92" y="250" width="14" height="70" fill="#6B3417" />
        <circle cx="99" cy="220" r="48" fill="#C8401A" />
        <circle cx="66" cy="242" r="30" fill="#E8643C" />
        <circle cx="132" cy="240" r="30" fill="#E8643C" />
      </g>
      <g opacity={decors.cloture ? 1 : 0} fill="#FFFFFF">
        <path d="M440 322V290L448 280L456 290V322Z" />
        <path d="M466 322V290L474 280L482 290V322Z" />
        <path d="M492 322V290L500 280L508 290V322Z" />
        <path d="M518 322V290L526 280L534 290V322Z" />
        <path d="M544 322V290L552 280L560 290V322Z" />
        <path d="M570 322V290L578 280L586 290V322Z" />
        <path d="M596 322V290L604 280L612 290V322Z" />
        <rect x="436" y="298" width="186" height="7" />
      </g>
      <g opacity={decors.drapeau ? 1 : 0}>
        <path d="M300 74V12" stroke="#141B3D" strokeWidth="6" />
        <path d="M303 12H366L350 29L366 46H303Z" fill="#2C9455" />
      </g>
      <g opacity={decors.chat ? 1 : 0}>
        <path d="M398 322Q392 280 412 276L408 262L418 268H428L438 262L434 276Q450 292 444 322Z" fill="#F0A04B" />
        <circle cx="417" cy="277" r="2.5" fill="#141B3D" />
        <circle cx="428" cy="277" r="2.5" fill="#141B3D" />
      </g>
      <g opacity={decors.serre ? 1 : 0}>
        <path d="M150 322V270L190 240L230 270V322Z" fill="#CDEFF5" stroke="#FFFFFF" strokeWidth="6" />
        <path d="M190 316V282" stroke="#1B6B3C" strokeWidth="5" />
        <circle cx="190" cy="280" r="13" fill="#2C9455" />
      </g>
    </svg>
  );
}
