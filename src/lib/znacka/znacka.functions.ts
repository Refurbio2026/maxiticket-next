// Vzhľad podľa domény, na ktorej beží požiadavka. Verejné; Host nastavuje
// nginx/HAProxy na skutočnú doménu, X-Forwarded-Host sa neberie.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { znackaPreHost } from "./znacka.server";

export const getZnackaDomeny = createServerFn({ method: "GET" }).handler(async () =>
  znackaPreHost(getRequest()?.headers?.get("host")),
);
