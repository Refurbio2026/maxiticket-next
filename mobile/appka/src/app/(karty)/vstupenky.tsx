// Moje vstupenky s QR kódom — uložené aj na cestu bez signálu.
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import QRCode from "react-native-qrcode-svg";
import { Prazdne } from "../../components/Prazdne";
import { nacitajVstupenky, vstupenkyZPamate, zabudniVstupenky } from "../../lib/data";
import type { VstupenkaAppky } from "../../lib/protokol";
import { supabase } from "../../lib/supabase";
import { FARBY, datumTerminu } from "../../lib/tema";

export default function Vstupenky() {
  const [email, setEmail] = useState<string | null>(null);
  const [zoznam, setZoznam] = useState<VstupenkaAppky[]>(vstupenkyZPamate());
  const [stav, setStav] = useState<{ nacitava: boolean; offline: boolean; chyba?: string }>({
    nacitava: false,
    offline: false,
  });
  const [otvorena, setOtvorena] = useState<string | null>(null);

  const nacitaj = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setEmail(data.session?.user.email ?? null);
    if (!data.session) return setZoznam([]);
    setStav((x) => ({ ...x, nacitava: true }));
    const r = await nacitajVstupenky();
    setZoznam(r.vstupenky);
    setStav({ nacitava: false, offline: r.offline, chyba: r.chyba });
  }, []);
  useFocusEffect(
    useCallback(() => {
      nacitaj();
    }, [nacitaj]),
  );

  if (!email)
    return (
      <Prazdne
        text="Prihlás sa e-mailom, na ktorý si kupoval vstupenky. Ukážeme ti ich s QR kódom aj bez internetu."
        tlacidlo="Prihlásiť sa"
        onPress={() => router.push("/prihlasenie")}
      />
    );

  return (
    <FlatList
      data={zoznam}
      keyExtractor={(v) => v.id}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={stav.nacitava} onRefresh={nacitaj} tintColor={FARBY.oranzova} />}
      ListHeaderComponent={
        <View style={{ marginBottom: 12, gap: 4 }}>
          <Text style={s.tlmeny}>Prihlásený: {email}</Text>
          {stav.offline && <Text style={s.varovanie}>Bez pripojenia — zobrazujem uložené vstupenky.</Text>}
          {stav.chyba && <Text style={s.varovanie}>{stav.chyba}</Text>}
        </View>
      }
      renderItem={({ item: v }) => (
        <Pressable
          onPress={() => setOtvorena(otvorena === v.id ? null : v.id)}
          style={s.karta}
          accessibilityRole="button"
          accessibilityLabel={`Vstupenka ${v.nazov}, ukázať QR kód`}
        >
          <Text style={s.nazov}>{v.nazov}</Text>
          <Text style={s.tlmeny}>{datumTerminu(v.datum, v.cas)}</Text>
          <Text style={s.tlmeny}>
            {v.miesto}, {v.mesto}
          </Text>
          {v.sedadlo && <Text style={s.sedadlo}>{v.sedadlo}</Text>}
          {v.pouzita && <Text style={s.varovanie}>Už použitá pri vstupe</Text>}
          {otvorena === v.id ? (
            <View style={s.qr}>
              <QRCode value={v.kod} size={240} backgroundColor="#fff" color="#000" quietZone={12} />
              <Text style={s.kod}>{v.kod.slice(0, 12)}…</Text>
            </View>
          ) : (
            <Text style={s.odkaz}>Ťukni pre QR kód</Text>
          )}
        </Pressable>
      )}
      ListEmptyComponent={
        stav.nacitava ? undefined : <Prazdne text="Na tento e-mail nemáš žiadne platné vstupenky na budúce podujatia." />
      }
      ListFooterComponent={
        <Pressable
          onPress={async () => {
            await supabase.auth.signOut();
            zabudniVstupenky();
            setEmail(null);
            setZoznam([]);
          }}
          style={{ padding: 16, alignItems: "center" }}
        >
          <Text style={s.tlmeny}>Odhlásiť sa</Text>
        </Pressable>
      }
    />
  );
}

const s = StyleSheet.create({
  karta: {
    backgroundColor: FARBY.karta,
    borderColor: FARBY.okraj,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    gap: 4,
  },
  nazov: { color: FARBY.text, fontSize: 17, fontWeight: "700" },
  tlmeny: { color: FARBY.tlmeny },
  sedadlo: { color: FARBY.text, fontWeight: "700", marginTop: 4 },
  varovanie: { color: FARBY.oranzovaSvetla },
  odkaz: { color: FARBY.oranzova, marginTop: 8, fontWeight: "600" },
  qr: { alignItems: "center", marginTop: 12, gap: 8, backgroundColor: "#fff", borderRadius: 12, padding: 12 },
  kod: { color: "#333", fontFamily: "monospace", fontSize: 12 },
});
