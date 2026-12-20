import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { FARBY } from "../lib/tema";
import { obnovKatalog } from "../lib/useKatalog";

export default function Rozlozenie() {
  useEffect(() => {
    obnovKatalog();
    // Ťuk na upozornenie otvorí podujatie.
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const id = r.notification.request.content.data?.id;
      if (typeof id === "string") router.push({ pathname: "/podujatie/[id]", params: { id } });
    });
    return () => sub.remove();
  }, []);
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: FARBY.pozadie },
          headerTintColor: FARBY.text,
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: FARBY.pozadie },
        }}
      >
        <Stack.Screen name="(karty)" options={{ headerShown: false }} />
        <Stack.Screen name="podujatie/[id]" options={{ title: "" }} />
        <Stack.Screen name="prihlasenie" options={{ title: "Prihlásenie", presentation: "modal" }} />
      </Stack>
    </>
  );
}
