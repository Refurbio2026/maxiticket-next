// Detail podujatia: plagát, termíny, miesto, obľúbené a nákup.
// Nákup otvorí web eticketo.eu v prehliadači appky — platby, kupóny aj
// výber sedadiel tak fungujú presne ako na webe.
import { useState } from "react";
import { Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { Prazdne } from "../../components/Prazdne";
import { SERVER } from "../../lib/konfig";
import { oblubene, katalogZPamate } from "../../lib/data";
import { FARBY, cena, datumTerminu } from "../../lib/tema";
import { naplanujPripomienky, povolenie } from "../../lib/upozornenia";
import { useKatalog } from "../../lib/useKatalog";

const STAV: Record<string, string> = {
  box_office: "Len na pokladni",
  coming_soon: "Predaj čoskoro",
  sold_out: "Vypredané",
};

const odkaz = (cesta: string) => `${SERVER}${cesta}?utm_source=appka&utm_medium=app`;

export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { podujatia } = useKatalog();
  const p = podujatia.find((x) => x.id === id);
  const [oblubene_, setOblubene] = useState(() => oblubene.zoznam().includes(id));

  if (!p) return <Prazdne text="Podujatie už nie je v predaji." />;

  const prepniOblubene = async () => {
    const je = oblubene.prepni(p.id);
    setOblubene(je);
    if (je) await povolenie();
    await naplanujPripomienky(katalogZPamate().podujatia, oblubene.zoznam());
  };
  const kupit = () => WebBrowser.openBrowserAsync(odkaz(p.cesta), { toolbarColor: FARBY.pozadie });
  const mapa = () => {
    const q = encodeURIComponent(`${p.miesto}, ${p.mesto}`);
    const url =
      p.lat !== null && p.lng !== null
        ? Platform.OS === "ios"
          ? `http://maps.apple.com/?ll=${p.lat},${p.lng}&q=${q}`
          : `geo:${p.lat},${p.lng}?q=${p.lat},${p.lng}(${q})`
        : `https://www.google.com/maps/search/?api=1&query=${q}`;
    Linking.openURL(url);
  };
  const vPredaji = p.terminy.some((t) => t.stav === "on_sale");

  return (
    <>
      <Stack.Screen
        options={{
          title: "",
          headerRight: () => (
            <View style={{ flexDirection: "row", gap: 18 }}>
              <Pressable onPress={() => Share.share({ message: `${p.nazov} – ${odkaz(p.cesta)}` })} accessibilityLabel="Zdieľať">
                <Ionicons name="share-outline" size={22} color={FARBY.text} />
              </Pressable>
              <Pressable onPress={prepniOblubene} accessibilityLabel={oblubene_ ? "Odobrať z obľúbených" : "Pridať do obľúbených"}>
                <Ionicons name={oblubene_ ? "heart" : "heart-outline"} size={22} color={oblubene_ ? FARBY.oranzova : FARBY.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {p.obrazok && <Image source={p.obrazok} style={s.plagat} contentFit="contain" />}
        <View style={s.telo}>
          <Text style={s.kategoria}>{p.kategoria.toUpperCase()}</Text>
          <Text style={s.nazov}>{p.nazov}</Text>
          <Pressable onPress={mapa} style={s.miesto} accessibilityRole="link">
            <Ionicons name="location-outline" size={18} color={FARBY.oranzova} />
            <Text style={s.miestoText}>
              {p.miesto}, {p.mesto}
            </Text>
          </Pressable>
          <Text style={s.nadpis}>Termíny</Text>
          {p.terminy.map((t) => (
            <View key={t.id} style={s.termin}>
              <Text style={s.terminText}>{datumTerminu(t.datum, t.cas)}</Text>
              {t.stav !== "on_sale" && <Text style={s.stav}>{STAV[t.stav] ?? t.stav}</Text>}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={s.lista}>
        <Text style={s.cena}>{cena(p.cenaOd)}</Text>
        <Pressable
          onPress={kupit}
          disabled={!vPredaji}
          style={[s.kupit, !vPredaji && { opacity: 0.5 }]}
          accessibilityRole="button"
        >
          <Text style={s.kupitText}>{vPredaji ? "Kúpiť vstupenky" : "Online sa nepredáva"}</Text>
        </Pressable>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  plagat: { width: "100%", aspectRatio: 4 / 5, backgroundColor: FARBY.karta },
  telo: { padding: 16, gap: 8 },
  kategoria: { color: FARBY.oranzova, fontWeight: "700", letterSpacing: 1.2, fontSize: 11 },
  nazov: { color: FARBY.text, fontSize: 26, fontWeight: "800" },
  miesto: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  miestoText: { color: FARBY.text, textDecorationLine: "underline", flexShrink: 1 },
  nadpis: { color: FARBY.text, fontWeight: "700", fontSize: 17, marginTop: 16 },
  termin: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: FARBY.karta,
    borderColor: FARBY.okraj,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  terminText: { color: FARBY.text, fontWeight: "600" },
  stav: { color: FARBY.oranzovaSvetla },
  lista: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    paddingBottom: 28,
    backgroundColor: FARBY.karta,
    borderTopColor: FARBY.okraj,
    borderTopWidth: 1,
  },
  cena: { color: FARBY.text, fontSize: 18, fontWeight: "800" },
  kupit: { backgroundColor: FARBY.oranzova, borderRadius: 999, paddingHorizontal: 22, paddingVertical: 13 },
  kupitText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
