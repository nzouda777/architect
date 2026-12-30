import css from "./Ressource.module.css";

/** Le dessin de la maquette : trois lignes à remplir. */
export const Arbre = ({ nom }: { nom: string }) => (
  <svg viewBox="0 0 500 270" role="img" aria-label={nom} className={css.arbre}>
    <path d="M0 206H500" stroke="#141B3D" strokeWidth="2" />
    <path d="M170 206L178 110H212L220 206Z" fill="#C8401A" />
    <path d="M176 206C160 226 140 226 118 246M195 206V256M214 206C230 226 250 226 272 246" fill="none" stroke="#C8401A" strokeWidth="9" strokeLinecap="round" />
    <circle cx="195" cy="76" r="58" fill="#2F8F4E" />
    <circle cx="146" cy="96" r="40" fill="#2F8F4E" />
    <circle cx="244" cy="96" r="40" fill="#2F8F4E" />
    <path d="M330 74H490M330 164H490M330 250H490" stroke="#141B3D" strokeWidth="2" strokeDasharray="3 5" />
    <path d="M246 70L322 66M216 156H322M262 240L322 242" stroke="#141B3D" strokeWidth="2" />
  </svg>
);
