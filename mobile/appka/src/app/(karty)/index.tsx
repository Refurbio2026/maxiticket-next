// Objavuj: celý katalóg s hľadaním, kategóriou a obdobím.
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Karta } from "../../components/Karta";
import { Prazdne } from "../../components/Prazdne";
import { klucKategorie, maTerminV, sedi } from "../../lib/geo";
import { FARBY } from "../../lib/tema";
import { useKatalog } from "../../lib/useKatalog";

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function obdobie(k: string): [string?, string?] {
  const d = new Date();
  if (k === "dnes") return [iso(d), iso(d)];
  if (k === "vikend") {
    const pi = new Date(d);
    pi.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    const ne = new Date(pi);
    ne.setDate(pi.getDate() + 2);
    return [iso(d.getDay() === 6 || d.getDay() === 0 ? d : pi), iso(d.getDay() === 0 ? d : ne)];
  }
  if (k === "mesiac") {
    const po = new Date(d);
    po.setDate(d.getDate() + 30);
    return [iso(d), iso(po)];
  }
  return [];
}

const OBDOBIA = [
  ["", "Kedykoľvek"],
  ["dnes", "Dnes"],
  ["vikend", "Víkend"],
  ["mesiac", "30 dní"],
] as const;

export default function Objavuj() {
  const { podujatia, nacitava, obnov, offline, aktualizovane } = useKatalog();
  const [dotaz, setDotaz] = useState("");
  const [kat, setKat] = useState("");
  const [obd, setObd] = useState("");

  const kategorie = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of podujatia) if (!m.has(klucKategorie(p.kategoria))) m.set(klucKategorie(p.kategoria), p.kategoria);
    return [...m.entries()];
  }, [podujatia]);

  const zoznam = useMemo(() => {
    const [od, po] = obdobie(obd);
    return podujatia
      .filter((p) => sedi(p, dotaz) && (!kat || klucKategorie(p.kategoria) === kat) && maTerminV(p, od, po))
      .sort((a, b) => (a.terminy[0].datum + a.terminy[0].cas).localeCompare(b.terminy[0].datum + b.terminy[0].cas));
  }, [podujatia, dotaz, kat, obd]);

  const cip = (aktivny: boolean) => [s.cip, aktivny && s.cipAktivny];

  return (
    <FlatList
      data={zoznam}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <Karta p={item} />}
      contentContainerStyle={s.obsah}
      refreshControl={<RefreshControl refreshing={nacitava} onRefresh={obnov} tintColor={FARBY.oranzova} />}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 12 }}>
          <TextInput
            value={dotaz}
            onChangeText={setDotaz}
            placeholder="Hľadaj podujatie, mesto, miesto…"
            placeholderTextColor={FARBY.tlmeny}
            style={s.hladaj}
            accessibilityLabel="Hľadať"
            returnKeyType="search"
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Pressable style={cip(!kat)} onPress={() => setKat("")}>
              <Text style={s.cipText}>Všetko</Text>
            </Pressable>
            {kategorie.map(([k, n]) => (
              <Pressable key={k} style={cip(kat === k)} onPress={() => setKat(kat === k ? "" : k)}>
                <Text style={s.cipText}>{n}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {OBDOBIA.map(([k, n]) => (
              <Pressable key={k} style={cip(obd === k)} onPress={() => setObd(k)}>
                <Text style={s.cipText}>{n}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {offline && aktualizovane && (
            <Text style={s.offline}>Bez pripojenia — zobrazujem uložený program.</Text>
          )}
        </View>
      }
      ListEmptyComponent={
        nacitava ? undefined : (
          <Prazdne
            text={podujatia.length ? "Nič sa nenašlo. Skús iné slovo alebo obdobie." : "Program sa nepodarilo načítať."}
            tlacidlo={podujatia.length ? undefined : "Skúsiť znova"}
            onPress={obnov}
          />
        )
      }
    />
  );
}

const s = StyleSheet.create({
  obsah: { padding: 16 },
  hladaj: {
    backgroundColor: FARBY.karta,
    borderColor: FARBY.okraj,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: FARBY.text,
    fontSize: 15,
  },
  cip: {
    borderWidth: 1,
    borderColor: FARBY.okraj,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: FARBY.karta,
  },
  cipAktivny: { backgroundColor: FARBY.oranzova, borderColor: FARBY.oranzova },
  cipText: { color: FARBY.text, fontWeight: "600" },
  offline: { color: FARBY.oranzovaSvetla, fontSize: 12 },
});
