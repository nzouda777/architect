import { Sit404 } from "@/ecrans/sys/Sit404/Sit404";

/** La page 404 de Next.js ajoute un style en ligne que notre politique de sécurité refuse : celle-ci la remplace partout. */
export default function Introuvable() {
  return <Sit404 />;
}
