// Rozpoznanie robotov podľa User-Agent — aby vyhľadávače a náhľady odkazov
// (Facebook, Slack, WhatsApp) nenafukovali návštevnosť podujatia.
//
// Nie je to ochrana pred útočníkom (hlavička sa dá podvrhnúť), len filter
// slušných robotov, ktoré sa hlásia samy. Prázdny User-Agent posiela skoro
// výhradne skript, nie prehliadač.

const ROBOT =
  /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-externalagent|embedly|quora link preview|whatsapp|telegram|discord|preview|headless|lighthouse|pagespeed|pingdom|uptime|monitor|curl|wget|python-requests|httpclient|axios|node-fetch|go-http-client|java\//i;

export function jeRobot(userAgent: string | null | undefined): boolean {
  const ua = (userAgent || "").trim();
  if (ua.length < 10) return true;
  return ROBOT.test(ua);
}
