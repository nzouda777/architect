import { useTranslations } from "next-intl";
import { cx, Icone } from "@/ui";
import css from "./Caisse.module.css";

/** L'image des champs de carte, pour `/ref` seulement. Rien ne s'y tape : dans l'application, ces champs sont ceux de Stripe. */
export function ChampsExemple({ etat }: { etat: "rempli" | "vide" | "erreur" }) {
  const t = useTranslations("pay.Caisse");
  const [faux, vide] = [etat === "erreur", etat === "vide"];
  const boite = cx(css.boite, faux && css.fausse);
  const ton = cx(vide && css.pale);
  return (
    <div data-fidelite-ignore="stripe" className={css.zone}>
      <div role="group" aria-label={t("moyen")} className={css.moyens}>
        {["Carte", "Apple Pay", "Google Pay"].map((m, i) => (
          <span key={m} className={cx(css.moyen, i === 0 && css.choisi)}>
            {m}
          </span>
        ))}
      </div>
      <div className={css.champs}>
        <div>
          <strong>{t("numero")}</strong>
          <div className={cx(boite, css.entre)}>
            <span className={ton}>{faux ? "4242 4242 42" : vide ? "1234 1234 1234 1234" : "4242 4242 4242 4242"}</span>
            <Icone nom="cadenas" couleur="#4A5275" />
          </div>
          {faux ? <p className={css.faute}>{t("manque")}</p> : null}
        </div>
        <div className={css.deux}>
          <div>
            <strong>{t("expiration")}</strong>
            <div className={cx(boite, ton)}>{faux ? "03 / 24" : vide ? "MM / AA" : "12 / 29"}</div>
          </div>
          <div>
            <strong>{t("code")}</strong>
            <div className={cx(css.boite, ton)}>{vide ? "CVC" : "•••"}</div>
          </div>
        </div>
        {faux ? <p className={cx(css.faute, css.fauteDate)}>{t("passee")}</p> : null}
      </div>
      <Discretion />
    </div>
  );
}
export function Discretion() {
  const t = useTranslations("pay.Caisse");
  return (
    <p className={css.discretion}>
      <Icone nom="cadenas" taille={18} />
      {t("discretion")}
    </p>
  );
}
