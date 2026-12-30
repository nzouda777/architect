import { useMessages } from "next-intl";

/** Textes d'un aperçu, listes comprises. Rendus par le serveur : ils n'alourdissent pas la page. */
export const useApercu = () => useMessages().site.apercus;
