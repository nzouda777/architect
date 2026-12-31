/** Témoins de l'application. `__Host-` : ce site seulement, en HTTPS, illisibles par un script. */
export const TEMOINS = {
  /** Session d'un adulte, écrite et signée par Better Auth. */
  adulte: "__Host-architect.session_token",
  eleve: "__Host-eleve",
  /** Ce navigateur, pour compter ses essais et reconnaître un nouvel appareil. */
  appareil: "__Host-appareil",
  /** Lien demandé depuis ce navigateur : adresse et empreinte du jeton. */
  lien: "__Host-lien",
  /** Mot de passe juste : ce navigateur attend le code envoyé par courriel. */
  code: "__Host-code",
  pause: "__Host-pause",
  /** Adresse refusée, à corriger dans CptMail. */
  refus: "__Host-refus",
  classe: "__Host-classe",
  carte: "__Host-carte",
  choix: "__Host-choix",
  famille: "__Host-famille",
  /** Jeton d'une demande d'accord ou d'une invitation, sorti du fragment de l'adresse. */
  accord: "__Host-accord",
  invitation: "__Host-invitation",
  /** Date d'effacement, pour EtatSupprOk. */
  ferme: "__Host-ferme",
} as const;
