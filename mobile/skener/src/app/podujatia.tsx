// Zoznam podujatí organizátora. Pri každom termíne: skenovať, stiahnuť
// vstupenky na prácu bez internetu a stav synchronizácie.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ChybaApi, nacitajPodujatia, stiahniBalik } from "../lib/api";
import { pocetNeodoslanych, ulozBalik, vsetkyBaliky, zmazBalik, type Balik } from "../lib/db";
import { nacitajNazovZariadenia, ulozNazovZariadenia } from "../lib/nastavenia";
import type { PodujatieSkenera } from "../lib/protokol";
import { synchronizuj } from "../lib/skenovanie";
import { supabase } from "../lib/supabase";
import { casKratko, datumTerminu, FARBY } from "../lib/tema";

const STAV: Record<string, string> = {
  on_sale: "V predaji",
  box_office: "Iba na pokladni",
  coming_soon: "Pripravujeme",
  sold_out: "Vypredané",
};

export default function Podujatia() {
  const router = useRouter();
  const [podujatia, setPodujatia] = useState<PodujatieSkenera[] | null>(null);
  const [baliky, setBaliky] = useState<Map<string, Balik>>(new Map());
  const [chyba, setChyba] = useState<string | null>(null);
  const [nacitava, setNacitava] = useState(false);
  const [stahuje, setStahuje] = useState<string | null>(null);
  const [neodoslane, setNeodoslane] = useState(0);
  const [zariadenie, setZariadenie] = useState(nacitajNazovZariadenia());

  const nacitaj = useCallback(async () => {
    setNacitava(true);
    setChyba(null);
    setBaliky(new Map((await vsetkyBaliky()).map((b) => [b.event_date_id, b])));
    setNeodoslane(await pocetNeodoslanych());
    try {
      const r = await nacitajPodujatia();
      setPodujatia(r.podujatia);
      if ((await pocetNeodoslanych()) > 0) {
        await synchronizuj(nacitajNazovZariadenia()).catch(() => undefined);
        setNeodoslane(await pocetNeodoslanych());
      }
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) {
        router.replace("/prihlasenie");
        return;
      }
      setChyba(
        e instanceof ChybaApi && e.siet
          ? "Bez internetu. Skenovať sa dá na termínoch so stiahnutými vstupenkami."
          : e instanceof Error
            ? e.message
            : "Podujatia sa nepodarilo načítať.",
      );
    } finally {
      setNacitava(false);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      void nacitaj();
    }, [nacitaj]),
  );

  const stiahni = async (termin: string) => {
    setStahuje(termin);
    try {
      const b = await stiahniBalik(termin);
      await ulozBalik(b);
      setBaliky(new Map((await vsetkyBaliky()).map((x) => [x.event_date_id, x])));
      Alert.alert(
        "Stiahnuté",
        `${b.vstupenky.length} vstupeniek je pripravených na skenovanie bez internetu.`,
      );
    } catch (e) {
      Alert.alert("Nepodarilo sa stiahnuť", e instanceof Error ? e.message : "Skúste to znova.");
    } finally {
      setStahuje(null);
    }
  };

  const odhlas = () =>
    Alert.alert(
      "Odhlásiť sa?",
      neodoslane > 0
        ? `V zariadení čaká ${neodoslane} neodoslaných skenov. Odošlú sa po ďalšom prihlásení.`
        : "Stiahnuté vstupenky ostanú v zariadení.",
      [
        { text: "Zrušiť", style: "cancel" },
        {
          text: "Odhlásiť",
          style: "destructive",
          onPress: async () => {
            await supabase.auth.signOut();
            router.replace("/prihlasenie");
          },
        },
      ],
    );

  // Bez internetu ukážeme aspoň termíny, ktoré sú stiahnuté.
  const offlineZoznam: PodujatieSkenera[] = [...baliky.values()].map((b) => ({
    id: b.event_id,
    nazov: b.nazov,
    miesto: "",
    mesto: "",
    obrazok: null,
    terminy: [
      {
        id: b.event_date_id,
        datum: b.datum,
        cas: b.cas,
        stav: "on_sale",
        predane: b.pocet,
        vnutri: 0,
      },
    ],
  }));
  const zoznam = podujatia ?? (chyba ? offlineZoznam : null);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: FARBY.pozadie }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl refreshing={nacitava} onRefresh={nacitaj} tintColor={FARBY.oranzova} />
      }
    >
      <View style={s.karta}>
        <Text style={s.popis}>Názov tohto zariadenia (napr. Hlavný vchod)</Text>
        <TextInput
          style={s.pole}
          value={zariadenie}
          onChangeText={setZariadenie}
          onEndEditing={() => ulozNazovZariadenia(zariadenie)}
          placeholder="Vstup 1"
          placeholderTextColor={FARBY.tlmeny}
        />
        <View style={s.riadok}>
          <Text style={s.tlmeny}>
            {neodoslane > 0
              ? `Čaká na odoslanie: ${neodoslane} skenov`
              : "Všetky skeny sú odoslané"}
          </Text>
          <Pressable onPress={odhlas}>
            <Text style={{ color: FARBY.oranzova, fontWeight: "700" }}>Odhlásiť</Text>
          </Pressable>
        </View>
      </View>

      {chyba && <Text style={s.chyba}>{chyba}</Text>}
      {!zoznam && <ActivityIndicator color={FARBY.oranzova} style={{ marginTop: 32 }} />}
      {zoznam && zoznam.length === 0 && (
        <Text style={[s.tlmeny, { marginTop: 24, textAlign: "center" }]}>
          Nemáte žiadne podujatie s termínom od včera ďalej.
        </Text>
      )}

      {zoznam?.map((p) => (
        <View key={p.id} style={s.karta}>
          <Text style={s.nazov}>{p.nazov}</Text>
          {!!p.miesto && (
            <Text style={s.tlmeny}>
              {p.miesto}
              {p.mesto ? `, ${p.mesto}` : ""}
            </Text>
          )}
          {p.terminy.map((t) => {
            const b = baliky.get(t.id);
            return (
              <View key={t.id} style={s.termin}>
                <View style={s.riadok}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.datum}>{datumTerminu(t.datum, t.cas)}</Text>
                    <Text style={s.tlmeny}>
                      {STAV[t.stav] ?? t.stav}
                      {podujatia ? ` · predané ${t.predane} · vnútri ${t.vnutri}` : ""}
                    </Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [s.skenovat, pressed && { opacity: 0.7 }]}
                    onPress={() =>
                      router.push({
                        pathname: "/skener/[termin]",
                        params: {
                          termin: t.id,
                          nazov: p.nazov,
                          kedy: datumTerminu(t.datum, t.cas),
                        },
                      })
                    }
                  >
                    <Text style={s.skenovatText}>Skenovať</Text>
                  </Pressable>
                </View>
                <View style={[s.riadok, { marginTop: 8 }]}>
                  <Text style={[s.tlmeny, { flex: 1 }]}>
                    {b
                      ? `Offline: ${b.pocet} vstupeniek, stiahnuté ${datumTerminu(b.stiahnute.slice(0, 10), casKratko(b.stiahnute))}`
                      : "Offline zoznam nie je stiahnutý"}
                  </Text>
                  {podujatia &&
                    (stahuje === t.id ? (
                      <ActivityIndicator color={FARBY.oranzova} />
                    ) : (
                      <Pressable onPress={() => stiahni(t.id)}>
                        <Text style={s.odkaz}>{b ? "Obnoviť" : "Stiahnuť"}</Text>
                      </Pressable>
                    ))}
                  {b && (
                    <Pressable
                      onPress={() =>
                        Alert.alert(
                          "Zmazať offline zoznam?",
                          "Neodoslané skeny ostanú v zariadení.",
                          [
                            { text: "Zrušiť", style: "cancel" },
                            {
                              text: "Zmazať",
                              style: "destructive",
                              onPress: async () => {
                                await zmazBalik(t.id);
                                setBaliky(
                                  new Map((await vsetkyBaliky()).map((x) => [x.event_date_id, x])),
                                );
                              },
                            },
                          ],
                        )
                      }
                    >
                      <Text style={[s.odkaz, { color: FARBY.tlmeny, marginLeft: 16 }]}>Zmazať</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  karta: {
    backgroundColor: FARBY.karta,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: FARBY.okraj,
    marginBottom: 14,
  },
  popis: { color: FARBY.tlmeny, fontSize: 13, marginBottom: 6 },
  pole: {
    backgroundColor: FARBY.pozadie,
    color: FARBY.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: FARBY.okraj,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 10,
  },
  riadok: { flexDirection: "row", alignItems: "center", gap: 12 },
  tlmeny: { color: FARBY.tlmeny, fontSize: 13 },
  chyba: { color: "#fbbf24", marginBottom: 12 },
  nazov: { color: FARBY.text, fontSize: 18, fontWeight: "800" },
  termin: { borderTopWidth: 1, borderTopColor: FARBY.okraj, marginTop: 12, paddingTop: 12 },
  datum: { color: FARBY.text, fontSize: 16, fontWeight: "700" },
  skenovat: {
    backgroundColor: FARBY.oranzova,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  skenovatText: { color: "#000", fontWeight: "800" },
  odkaz: { color: FARBY.oranzova, fontWeight: "700" },
});
