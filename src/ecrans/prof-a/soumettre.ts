import { startTransition, type FormEvent } from "react";

/**
 * Envoie un formulaire sans le remettre à zéro. Avec `action={…}`, React vide les champs après la réponse :
 * une liste ou un choix contrôlé reviendrait à sa première valeur sans le dire. Le bouton pressé (nom et valeur) part aussi.
 * Mets toujours `method="post"` sur le formulaire : envoyé avant que la page soit prête, il mettrait sinon ses champs dans l'adresse.
 */
export const soumettre = (envoyer: (d: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const bouton = (e.nativeEvent as SubmitEvent).submitter;
  const donnees = new FormData(e.currentTarget, bouton);
  startTransition(() => envoyer(donnees));
};
