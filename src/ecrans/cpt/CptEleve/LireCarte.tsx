"use client";

import jsQR from "jsqr";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { donnerCarte } from "@/server/actions/cpt";
import type { Reponse } from "@/server/acces/cadre";
import { Bouton, CarteCentree, Titre } from "@/ui";
import { Souci } from "../Commun";
import css from "./CptEleve.module.css";

/** Lit la carte sur l'appareil : aucune image ne part au serveur, seulement le texte du code. */
export function LireCarte({ fermer }: { fermer: () => void }) {
  const t = useTranslations("cpt.CptEleve");
  const video = useRef<HTMLVideoElement>(null);
  const dernier = useRef("");
  const [refusee, setRefusee] = useState(false);
  const [reponse, envoyer] = useActionState<Reponse<unknown> | null, { carte: string }>(donnerCarte, null);
  useEffect(() => {
    let flux: MediaStream | undefined;
    let arret = false;
    const toile = document.createElement("canvas");
    const dessin = toile.getContext("2d", { willReadFrequently: true });
    const lire = () => {
      const v = video.current;
      if (arret || !v || !dessin) return;
      if (v.readyState >= 2) {
        toile.width = 480;
        toile.height = Math.round((480 * v.videoHeight) / v.videoWidth);
        dessin.drawImage(v, 0, 0, toile.width, toile.height);
        const { data } = dessin.getImageData(0, 0, toile.width, toile.height);
        const lu = jsQR(data, toile.width, toile.height)?.data;
        if (lu && lu !== dernier.current) {
          dernier.current = lu;
          startTransition(() => envoyer({ carte: lu.slice(0, 200) }));
        }
      }
      setTimeout(lire, 200);
    };
    const ouvrir = () => navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" }, audio: false }) ?? Promise.reject(new Error("camera absente"));
    ouvrir().then(
      async (f) => {
        flux = f;
        if (arret || !video.current) return f.getTracks().forEach((p) => p.stop());
        video.current.srcObject = f;
        await video.current.play().catch(() => {});
        lire();
      },
      () => setRefusee(true),
    );
    return () => {
      arret = true;
      flux?.getTracks().forEach((p) => p.stop());
    };
  }, [envoyer]);
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("camera")}</Titre>
      {refusee ? <Souci>{t("cameraRefusee")}</Souci> : <video ref={video} className={css.video} muted playsInline aria-label={t("camera")} />}
      <Souci>{reponse ? t(reponse.etat === "ok" ? "carteInconnue" : "erreur") : null}</Souci>
      <Bouton variante="s" bloc onClick={fermer}>
        {t("cameraFermer")}
      </Bouton>
    </CarteCentree>
  );
}
