"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { restaurerDefi } from "@/server/actions/prof-a";
import { Bouton, Formulaire } from "@/ui";
import css from "./EtatEnreg.module.css";

/** Dix secondes pour revenir en arrière. Le compte s'arrête tant que la souris ou le clavier est sur le message. `defi` absent : maquette. */
export function Annulable({ defi, titre }: { defi?: string; titre: string }) {
  const t = useTranslations("sys.EtatEnreg");
  const message = useMessage();
  const router = useRouter();
  const page = usePathname();
  const { envoyer, enCours, reponse } = useEnvoi(restaurerDefi);
  const [retenu, setRetenu] = useState(false);
  const fini = reponse?.etat === "ok";
  useEffect(() => {
    if (!defi || retenu || enCours || (reponse && !fini)) return;
    const fin = setTimeout(() => router.replace(page), fini ? 3000 : 10_000);
    return () => clearTimeout(fin);
  }, [defi, retenu, enCours, reponse, fini, router, page]);
  return (
    <div className={css.pied}>
      <div role="status" className={css.message} onMouseEnter={() => setRetenu(true)} onMouseLeave={() => setRetenu(false)} onFocus={() => setRetenu(true)} onBlur={() => setRetenu(false)}>
        <strong>{t(fini ? "remis" : "supprime", { titre })}</strong>
        {fini ? null : (
          <Formulaire noValidate onSubmit={soumettre(envoyer)}>
            <input type="hidden" name="defi" value={defi ?? ""} />
            <Bouton type="submit" variante="y" enCours={enCours}>
              {t("annuler")}
            </Bouton>
          </Formulaire>
        )}
      </div>
      <Souci>{message(reponse)}</Souci>
    </div>
  );
}
