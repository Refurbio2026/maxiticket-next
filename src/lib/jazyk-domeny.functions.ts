// Predvolený jazyk pre doménu, na ktorej beží požiadavka (SSR). Verejné,
// nič nečíta z databázy. Host berieme z hlavičky Host — nginx ju nastavuje
// na skutočnú doménu ($host), X-Forwarded-Host od klienta sa neberie.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { jazykDomeny } from "./jazyk-domeny";

export const getJazykDomeny = createServerFn({ method: "GET" }).handler(async () =>
  jazykDomeny(getRequest()?.headers?.get("host")),
);
