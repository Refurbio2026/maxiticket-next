import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { FARBY } from "../lib/tema";

export default function Rozlozenie() {
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: FARBY.pozadie },
          headerTintColor: FARBY.text,
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: FARBY.pozadie },
          headerTransparent: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="prihlasenie" options={{ headerShown: false }} />
        <Stack.Screen name="podujatia" options={{ title: "Podujatia" }} />
        <Stack.Screen name="skener/[termin]" options={{ title: "Skener" }} />
      </Stack>
    </>
  );
}
