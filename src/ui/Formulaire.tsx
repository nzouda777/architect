"use client";

import { useEffect, useRef, type FormEventHandler, type FormHTMLAttributes } from "react";
import { rejouerChoix, rejouerSaisies } from "./gestes";

/**
 * Le formulaire de tout écran qui écoute `onSubmit`. Envoyé avant que React soit prêt (téléphone lent, réseau d'école), le geste n'est pas perdu :
 * `ScriptGestes` le retient et le dit, puis il part d'ici, avec ce qui a été tapé. `method="post"` reste le dernier filet : jamais un champ dans l'adresse.
 * Un formulaire à `action={…}` n'en a pas besoin : React rejoue déjà son envoi.
 */
export function Formulaire({ onSubmit, children, ...reste }: Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "method"> & { onSubmit: FormEventHandler<HTMLFormElement> }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const [form, g] = [ref.current, window.__gestes];
    if (!form || !g || g.prets.has(form)) return;
    g.prets.add(form);
    rejouerSaisies(form, g);
    // Après les choix, au tour suivant : l'état de l'écran contient alors tout ce qui vient d'être redit.
    void rejouerChoix(form, g).then(() => {
      // Un message « trop tard » n'a plus de raison d'être : la page est prête. L'envoi d'un autre formulaire, lui, attend encore.
      if (!g.attend) return g.fini();
      if (g.attend.form !== form) return;
      const { bouton } = g.attend;
      g.fini();
      if (form.isConnected) form.requestSubmit(bouton instanceof HTMLButtonElement && bouton.form === form ? bouton : null);
    });
  }, []);
  return (
    <form ref={ref} method="post" data-geste="" onSubmit={onSubmit} {...reste}>
      {children}
    </form>
  );
}
