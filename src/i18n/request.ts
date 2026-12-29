import { getRequestConfig } from "next-intl/server";
import messages from "../messages/fr-CA.json";

export default getRequestConfig(async () => ({
  locale: "fr-CA",
  timeZone: "America/Toronto",
  messages,
}));
