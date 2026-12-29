import { getTranslations } from "next-intl/server";

export default async function Page() {
  const t = await getTranslations("app");
  return <h1>{t("nom")}</h1>;
}
