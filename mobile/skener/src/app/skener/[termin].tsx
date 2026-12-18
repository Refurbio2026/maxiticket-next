// Skenovanie jedného termínu. Režim VSTUP / VÝSTUP: pri odchode sa vstupenka
// „odpípne“ a držiteľ môže znova dnu (opakovaný vstup). Online sa každý sken
// hneď zapíše na server; bez internetu rozhodne stiahnutý zoznam a skeny sa
// odošlú, keď sa spojenie vráti.
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import * as Network from "expo-network";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import zvukOkSubor from "../../../assets/ok.wav";
import zvukOdchodSubor from "../../../assets/odchod.wav";
import zvukChybaSubor from "../../../assets/chyba.wav";
import { FlatList, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { ChybaApi, nacitajStav } from "../../lib/api";
import {
  balik as nacitajBalik,
  pocetNeodoslanych,
  pocetRozporov,
  pocetVnutri,
  posledneSkeny,
  type MiestnySken,
} from "../../lib/db";
import { nacitajLenOffline, nacitajNazovZariadenia, ulozLenOffline } from "../../lib/nastavenia";
import type { Smer } from "../../lib/protokol";
import { skenuj, synchronizuj, type VysledokNaObrazovke } from "../../lib/skenovanie";
import { casKratko, FARBA_VYSLEDKU, FARBY, NADPIS_VYSLEDKU } from "../../lib/tema";

const FORMATY = [
  "qr",
  "ean13",
  "ean8",
  "code128",
  "code39",
  "upc_a",
  "upc_e",
  "itf14",
  "codabar",
] as const;
const ROVNAKY_KOD_MS = 2500;
const ZOBRAZENIE_MS = 2200;

export default function Skener() {
  useKeepAwake();
  const { termin, nazov, kedy } = useLocalSearchParams<{
    termin: string;
    nazov?: string;
    kedy?: string;
  }>();
  const [povolenie, poziadaj] = useCameraPermissions();
  const siet = Network.useNetworkState();
  const [smer, setSmer] = useState<Smer>("in");
  const [lenOffline, setLenOffline] = useState(nacitajLenOffline());
  const [svetlo, setSvetlo] = useState(false);
  const [vysledok, setVysledok] = useState<(VysledokNaObrazovke & { cas: number }) | null>(null);
  const [rucne, setRucne] = useState("");
  const [vnutri, setVnutri] = useState<{
    n: number;
    z: number;
    zdroj: "server" | "zariadenie";
  } | null>(null);
  const [neodoslane, setNeodoslane] = useState(0);
  const [rozpory, setRozpory] = useState(0);
  const [skeny, setSkeny] = useState<MiestnySken[]>([]);
  const [maBalik, setMaBalik] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);

  const posledny = useRef<{ kod: string; cas: number } | null>(null);
  const spracuva = useRef(false);
  const zariadenie = useRef(nacitajNazovZariadenia());

  const zvukOk = useAudioPlayer(zvukOkSubor);
  const zvukOdchod = useAudioPlayer(zvukOdchodSubor);
  const zvukChyba = useAudioPlayer(zvukChybaSubor);
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  }, []);

  const online = !lenOffline && siet.isConnected !== false && siet.isInternetReachable !== false;

  const obnovPocty = useCallback(async () => {
    setNeodoslane(await pocetNeodoslanych());
    setRozpory(await pocetRozporov(termin));
    setSkeny(await posledneSkeny(termin, 25));
    setMaBalik(!!(await nacitajBalik(termin)));
    if (online) {
      try {
        const st = await nacitajStav(termin);
        setVnutri({ n: st.vnutri, z: st.predane, zdroj: "server" });
        setChyba(null);
        return;
      } catch (e) {
        if (e instanceof ChybaApi && !e.siet) setChyba(e.message);
      }
    }
    const p = await pocetVnutri(termin);
    setVnutri({ n: p.vnutri, z: p.spolu, zdroj: "zariadenie" });
  }, [online, termin]);

  useEffect(() => {
    const prvy = setTimeout(() => void obnovPocty(), 0);
    const i = setInterval(() => void obnovPocty(), 5000);
    return () => {
      clearTimeout(prvy);
      clearInterval(i);
    };
  }, [obnovPocty]);

  // Offline skeny sa odosielajú, keď je spojenie.
  useEffect(() => {
    if (!online) return;
    const posli = () =>
      synchronizuj(zariadenie.current)
        .then(() => obnovPocty())
        .catch(() => undefined);
    void posli();
    const i = setInterval(posli, 10_000);
    return () => clearInterval(i);
  }, [online, obnovPocty]);

  const spracuj = useCallback(
    async (kod: string) => {
      const k = kod.trim();
      if (!k || spracuva.current) return;
      const teraz = Date.now();
      if (
        posledny.current &&
        posledny.current.kod === k &&
        teraz - posledny.current.cas < ROVNAKY_KOD_MS
      )
        return;
      posledny.current = { kod: k, cas: teraz };
      spracuva.current = true;
      try {
        const r = await skenuj({
          eventDateId: termin,
          kod: k,
          smer,
          zariadenie: zariadenie.current,
          lenOffline: !online,
        });
        setVysledok({ ...r, cas: Date.now() });
        const presiel = r.vysledok === "valid" || r.vysledok === "reentry" || r.vysledok === "exit";
        const zvuk = !presiel ? zvukChyba : r.vysledok === "exit" ? zvukOdchod : zvukOk;
        void zvuk
          .seekTo(0)
          .then(() => zvuk.play())
          .catch(() => undefined);
        void Haptics.notificationAsync(
          presiel
            ? Haptics.NotificationFeedbackType.Success
            : Haptics.NotificationFeedbackType.Error,
        ).catch(() => undefined);
        void obnovPocty();
      } catch (e) {
        setVysledok({
          vysledok: "invalid",
          sprava: e instanceof Error ? e.message : "Sken sa nepodaril.",
          miesto: null,
          offline: false,
          cas: Date.now(),
        });
        void zvukChyba
          .seekTo(0)
          .then(() => zvukChyba.play())
          .catch(() => undefined);
      } finally {
        spracuva.current = false;
      }
    },
    [online, smer, termin, obnovPocty, zvukChyba, zvukOdchod, zvukOk],
  );

  useEffect(() => {
    if (!vysledok) return;
    const t = setTimeout(
      () => setVysledok((v) => (v && Date.now() - v.cas >= ZOBRAZENIE_MS ? null : v)),
      ZOBRAZENIE_MS,
    );
    return () => clearTimeout(t);
  }, [vysledok]);

  const onKod = (r: BarcodeScanningResult) => void spracuj(r.data);

  return (
    <View style={s.obal}>
      <Stack.Screen options={{ title: nazov ?? "Skener", headerBackTitle: "Späť" }} />

      <View style={s.hlavicka}>
        <Text style={s.kedy} numberOfLines={1}>
          {kedy ?? ""}
        </Text>
        <View style={[s.stitok, { backgroundColor: online ? "#14532d" : "#78350f" }]}>
          <Text style={s.stitokText}>
            {online ? "ONLINE" : maBalik ? "OFFLINE" : "OFFLINE · bez zoznamu"}
          </Text>
        </View>
      </View>

      <View style={s.prepinac}>
        <Pressable
          style={[
            s.rezim,
            smer === "in" && { backgroundColor: FARBY.zelena, borderColor: FARBY.zelena },
          ]}
          onPress={() => setSmer("in")}
        >
          <Text style={[s.rezimText, smer === "in" && s.rezimAktivny]}>↓ VSTUP</Text>
        </Pressable>
        <Pressable
          style={[
            s.rezim,
            smer === "out" && { backgroundColor: FARBY.oranzova, borderColor: FARBY.oranzova },
          ]}
          onPress={() => setSmer("out")}
        >
          <Text style={[s.rezimText, smer === "out" && s.rezimAktivny]}>↑ VÝSTUP</Text>
        </Pressable>
      </View>

      <View style={s.kamera}>
        {!povolenie ? null : !povolenie.granted ? (
          <View style={s.bezKamery}>
            <Text style={s.text}>Skener potrebuje prístup ku kamere.</Text>
            <Pressable style={s.tlacidlo} onPress={poziadaj}>
              <Text style={s.tlacidloText}>Povoliť kameru</Text>
            </Pressable>
          </View>
        ) : (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={svetlo}
            barcodeScannerSettings={{ barcodeTypes: [...FORMATY] }}
            onBarcodeScanned={vysledok ? undefined : onKod}
          />
        )}
        {vysledok && (
          <Pressable
            style={[s.vysledok, { backgroundColor: FARBA_VYSLEDKU[vysledok.vysledok] }]}
            onPress={() => setVysledok(null)}
          >
            <Text style={s.vysledokNadpis}>{NADPIS_VYSLEDKU[vysledok.vysledok]}</Text>
            {!!vysledok.miesto && <Text style={s.vysledokMiesto}>{vysledok.miesto}</Text>}
            <Text style={s.vysledokSprava}>{vysledok.sprava}</Text>
            {vysledok.offline && <Text style={s.vysledokOffline}>overené offline</Text>}
          </Pressable>
        )}
        <Pressable style={s.svetlo} onPress={() => setSvetlo((x) => !x)}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>
            {svetlo ? "Svetlo vyp." : "Svetlo"}
          </Text>
        </Pressable>
      </View>

      <View style={s.pocty}>
        <View style={s.pocet}>
          <Text style={s.pocetCislo}>{vnutri ? vnutri.n : "–"}</Text>
          <Text style={s.pocetPopis}>
            vnútri{vnutri ? ` z ${vnutri.z}` : ""}
            {vnutri?.zdroj === "zariadenie" ? " (podľa zariadenia)" : ""}
          </Text>
        </View>
        <View style={s.pocet}>
          <Text style={s.pocetCislo}>{neodoslane}</Text>
          <Text style={s.pocetPopis}>čaká na odoslanie</Text>
        </View>
        {rozpory > 0 && (
          <View style={s.pocet}>
            <Text style={[s.pocetCislo, { color: "#fbbf24" }]}>{rozpory}</Text>
            <Text style={s.pocetPopis}>rozpory</Text>
          </View>
        )}
      </View>
      {chyba && <Text style={s.chyba}>{chyba}</Text>}

      <View style={s.rucne}>
        <TextInput
          style={s.pole}
          value={rucne}
          onChangeText={setRucne}
          placeholder="Kód vstupenky ručne"
          placeholderTextColor={FARBY.tlmeny}
          autoCapitalize="characters"
          autoCorrect={false}
          onSubmitEditing={() => {
            posledny.current = null;
            void spracuj(rucne);
            setRucne("");
          }}
        />
        <View style={s.offlinePrepinac}>
          <Text style={s.tlmeny}>Len offline</Text>
          <Switch
            value={lenOffline}
            onValueChange={(v) => {
              setLenOffline(v);
              ulozLenOffline(v);
            }}
          />
        </View>
      </View>

      <FlatList
        data={skeny}
        keyExtractor={(x) => x.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <View style={s.sken}>
            <Text style={s.skenCas}>{casKratko(item.cas)}</Text>
            <Text style={{ color: item.smer === "out" ? FARBY.oranzova : FARBY.zelena, width: 18 }}>
              {item.smer === "out" ? "↑" : "↓"}
            </Text>
            <View
              style={[
                s.bodka,
                { backgroundColor: FARBA_VYSLEDKU[item.server_vysledok ?? item.vysledok] },
              ]}
            />
            <Text style={s.skenText} numberOfLines={1}>
              {NADPIS_VYSLEDKU[item.server_vysledok ?? item.vysledok]}
              {item.miesto ? ` · ${item.miesto}` : ""}
            </Text>
            <Text style={s.skenStav}>
              {item.rozpor ? "rozpor" : item.offline && !item.odoslany ? "čaká" : ""}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  obal: { flex: 1, backgroundColor: FARBY.pozadie },
  hlavicka: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 8,
  },
  kedy: { color: FARBY.tlmeny, flex: 1 },
  stitok: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stitokText: { color: "#fff", fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
  prepinac: { flexDirection: "row", gap: 10, padding: 12 },
  rezim: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: FARBY.okraj,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: FARBY.karta,
  },
  rezimText: { color: FARBY.tlmeny, fontSize: 18, fontWeight: "900", letterSpacing: 1 },
  rezimAktivny: { color: "#fff" },
  kamera: {
    height: 300,
    marginHorizontal: 12,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  bezKamery: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 16 },
  text: { color: FARBY.text, textAlign: "center" },
  tlacidlo: {
    backgroundColor: FARBY.oranzova,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  tlacidloText: { color: "#000", fontWeight: "800" },
  vysledok: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  vysledokNadpis: { color: "#fff", fontSize: 34, fontWeight: "900", textAlign: "center" },
  vysledokMiesto: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "700",
    marginTop: 10,
    textAlign: "center",
  },
  vysledokSprava: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 16,
    marginTop: 8,
    textAlign: "center",
  },
  vysledokOffline: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 12,
    marginTop: 10,
    textTransform: "uppercase",
  },
  svetlo: {
    position: "absolute",
    right: 10,
    bottom: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pocty: { flexDirection: "row", gap: 10, paddingHorizontal: 12, paddingTop: 12 },
  pocet: {
    flex: 1,
    backgroundColor: FARBY.karta,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: FARBY.okraj,
  },
  pocetCislo: { color: FARBY.text, fontSize: 26, fontWeight: "900" },
  pocetPopis: { color: FARBY.tlmeny, fontSize: 12 },
  chyba: { color: "#f87171", paddingHorizontal: 12, paddingTop: 8 },
  rucne: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  pole: {
    flex: 1,
    backgroundColor: FARBY.karta,
    color: FARBY.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: FARBY.okraj,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offlinePrepinac: { alignItems: "center" },
  tlmeny: { color: FARBY.tlmeny, fontSize: 12 },
  sken: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: FARBY.okraj,
  },
  skenCas: { color: FARBY.tlmeny, width: 64, fontVariant: ["tabular-nums"] },
  bodka: { width: 10, height: 10, borderRadius: 5 },
  skenText: { color: FARBY.text, flex: 1 },
  skenStav: { color: "#fbbf24", fontSize: 12 },
});
