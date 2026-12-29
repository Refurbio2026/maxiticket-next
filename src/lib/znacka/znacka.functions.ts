// Vzhľad podľa domény, na ktorej beží požiadavka. Verejné; Host nastavuje
// nginx/HAProxy na skutočnú doménu, X-Forwarded-Host sa neberie.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { COOKIE_NAHLADU } from "./znacka";
import { znackaPreHost, znackaPreNahlad } from "./znacka.server";

export const getZnackaDomeny = createServerFn({ method: "GET" }).handler(async () => {
  const hlavicky = getRequest()?.headers;
  const naDomene = await znackaPreHost(hlavicky?.get("host"));
  if (naDomene) return naDomene;
  // Náhľad vzhľadu tenanta pred prepnutím jeho domény.
  const m = (hlavicky?.get("cookie") ?? "").match(
    new RegExp(`(?:^|;\\s*)${COOKIE_NAHLADU}=([a-z0-9-]+)`),
  );
  return znackaPreNahlad(m?.[1]);
});
