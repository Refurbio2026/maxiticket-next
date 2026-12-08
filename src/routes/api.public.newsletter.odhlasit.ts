// Odhlásenie jedným klikom z poštového klienta (RFC 8058).
//
// Gmail a spol. pošlú POST na adresu z hlavičky List-Unsubscribe. Podpis
// v adrese overí, že odkaz vznikol u nás pre tento e-mail. GET nič nemení
// (prednačítanie odkazov by inak ľudí odhlasovalo) a presmeruje na stránku
// s potvrdením.
import { createFileRoute } from "@tanstack/react-router";
import { odhlasEmail, overOdhlasenie } from "@/lib/marketing-auto/odhlasenie.server";

async function post({ request }: { request: Request }) {
  const u = new URL(request.url);
  const email = overOdhlasenie(u.searchParams.get("e") ?? "", u.searchParams.get("t") ?? "");
  if (!email) return new Response("Neplatný odkaz", { status: 400 });
  await odhlasEmail(email);
  return new Response("Odhlásené", { status: 200 });
}

async function get({ request }: { request: Request }) {
  const u = new URL(request.url);
  return new Response(null, {
    status: 302,
    headers: { location: `/newsletter/odhlasit${u.search}`, "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/public/newsletter/odhlasit")({
  server: { handlers: { POST: post, GET: get } },
});
