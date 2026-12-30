import "server-only";

const NAVIGATEURS: [RegExp, string][] = [[/Edg(?:e|A|iOS)?\//, "Edge"], [/OPR\//, "Opera"], [/SamsungBrowser\//, "Samsung Internet"], [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"]];
const SYSTEMES: [RegExp, string][] = [[/iPhone/, "iPhone"], [/iPad/, "iPad"], [/CrOS/, "Chromebook"], [/Android/, "Android"], [/Windows/, "Windows"], [/Macintosh|Mac OS X/, "Mac"], [/Linux/, "Linux"]];
const trouver = (liste: [RegExp, string][], ua: string) => liste.find(([r]) => r.test(ua))?.[1];

/** « Chrome sur Windows ». Jamais la version ni le modèle : ce résumé suffit pour reconnaître son appareil. */
export function resumerAppareil(ua: string | null): string {
  if (!ua) return "Appareil inconnu";
  const n = trouver(NAVIGATEURS, ua);
  const s = trouver(SYSTEMES, ua);
  return n && s ? `${n} sur ${s}` : (n ?? s ?? "Appareil inconnu");
}
