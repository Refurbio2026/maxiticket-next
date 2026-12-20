// Lokálne upozornenia (bez Firebase): pripomienka deň pred obľúbeným
// podujatím a hlásenie nových podujatí v okolí pri otvorení appky.
// Push zo servera príde, keď bude Firebase projekt (FCM) a Apple účet.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { PodujatieAppky } from "./protokol";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function povolenie(): Promise<boolean> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("podujatia", {
      name: "Podujatia",
      // eslint-disable-next-line import/namespace -- enum existuje, plugin ho nevidí
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const s = await Notifications.getPermissionsAsync();
  if (s.granted) return true;
  if (!s.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Pripomienka o 10:00 deň pred najbližším termínom obľúbeného podujatia. */
export async function naplanujPripomienky(podujatia: PodujatieAppky[], oblubeneIds: string[]) {
  const ok = await Notifications.getPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!ok.granted) return;
  const teraz = Date.now();
  for (const p of podujatia.filter((x) => oblubeneIds.includes(x.id))) {
    const t = p.terminy[0];
    if (!t) continue;
    const [r, m, d] = t.datum.split("-").map(Number);
    const kedy = new Date(r, m - 1, d - 1, 10, 0, 0);
    if (kedy.getTime() <= teraz) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Zajtra: ${p.nazov}`,
        body: `${p.miesto}, ${p.mesto}${t.cas ? ` o ${t.cas}` : ""}`,
        data: { id: p.id },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: kedy, channelId: "podujatia" },
    });
  }
}

export async function ohlasNoveVOkoli(nove: PodujatieAppky[]) {
  if (!nove.length || !(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: nove.length === 1 ? "Nové podujatie v okolí" : `${nove.length} nové podujatia v okolí`,
      body: nove.slice(0, 3).map((p) => p.nazov).join(", "),
      data: { id: nove[0].id },
    },
    trigger: null,
  });
}
