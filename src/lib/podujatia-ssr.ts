// Prvé podujatia pre HTML zo servera (domovská stránka a /events).
//
// Katalóg sa inak načítava až v prehliadači (`useEvents`), takže server
// posielal stránku bez jediného podujatia — prehliadače bez JS (affiliate
// siete, vyhľadávače) nevideli nič. Loader routy zavolá toto a výsledok
// dostane `useEvents` ako `placeholderData`; plný zoznam si prehliadač
// dotiahne hneď potom.
//
// Zámerne len prvých PRVYCH_PODUJATI — celý katalóg by nafúkol HTML.
// Hostname: subdoménu organizátora zisťuje server z hlavičky `Host`
// tejto požiadavky; nič sa neukladá do spoločnej cache procesu.
import { listEvents } from "./events.functions";
import { getSubdomainContext } from "./subdomena.server";
import type { EventRecord } from "./events.functions";

export const PRVYCH_PODUJATI = 24;

export async function prvePodujatia(limit = PRVYCH_PODUJATI): Promise<EventRecord[]> {
  try {
    const kontext = await getSubdomainContext();
    return await listEvents({
      data: {
        limit,
        ...(kontext.organizer_id ? { organizer_id: kontext.organizer_id } : {}),
      },
    });
  } catch {
    // Zlyhanie loadera nesmie zhodiť stránku — prehliadač si zoznam načíta sám.
    return [];
  }
}
