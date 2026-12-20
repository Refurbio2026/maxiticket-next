import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { FARBY } from "../../lib/tema";

function ikona(n: keyof typeof Ionicons.glyphMap) {
  return function Ikona({ color, size }: { color: string | import("react-native").ColorValue; size: number }) {
    return <Ionicons name={n} color={color as string} size={size} />;
  };
}

export default function Karty() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: FARBY.pozadie },
        headerTintColor: FARBY.text,
        headerTitleStyle: { fontWeight: "800" },
        tabBarStyle: { backgroundColor: FARBY.karta, borderTopColor: FARBY.okraj },
        tabBarActiveTintColor: FARBY.oranzova,
        tabBarInactiveTintColor: FARBY.tlmeny,
        sceneStyle: { backgroundColor: FARBY.pozadie },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Objavuj", tabBarIcon: ikona("sparkles-outline") }} />
      <Tabs.Screen name="okolie" options={{ title: "V okolí", tabBarIcon: ikona("navigate-outline") }} />
      <Tabs.Screen name="oblubene" options={{ title: "Obľúbené", tabBarIcon: ikona("heart-outline") }} />
      <Tabs.Screen name="vstupenky" options={{ title: "Vstupenky", tabBarIcon: ikona("ticket-outline") }} />
    </Tabs>
  );
}
