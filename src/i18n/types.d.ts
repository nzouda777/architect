import type { Messages } from "@/messages";

// Une clé de message inconnue est une erreur de compilation.
declare module "next-intl" {
  interface AppConfig {
    Locale: "fr-CA";
    Messages: Messages;
  }
}
