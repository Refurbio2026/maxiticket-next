import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { FARBY, cena, datumTerminu, vzdialenostText } from "../lib/tema";
import type { PodujatieAppky } from "../lib/protokol";

export function Karta({ p, km }: { p: PodujatieAppky; km?: number | null }) {
  const t = p.terminy[0];
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/podujatie/[id]", params: { id: p.id } })}
      style={({ pressed }) => [s.karta, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`${p.nazov}, ${p.mesto}`}
    >
      <Image source={p.obrazok ?? undefined} style={s.obrazok} contentFit="cover" transition={150} />
      <View style={s.telo}>
        <Text style={s.kategoria}>{p.kategoria.toUpperCase()}</Text>
        <Text style={s.nazov} numberOfLines={2}>
          {p.nazov}
        </Text>
        {t && (
          <Text style={s.info}>
            {datumTerminu(t.datum, t.cas)}
            {p.terminy.length > 1 ? `  +${p.terminy.length - 1}` : ""}
          </Text>
        )}
        <Text style={s.info} numberOfLines={1}>
          {p.miesto}, {p.mesto}
        </Text>
        <View style={s.riadok}>
          <Text style={s.cena}>{cena(p.cenaOd)}</Text>
          {km !== undefined && km !== null && <Text style={s.km}>{vzdialenostText(km)}</Text>}
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  karta: {
    flexDirection: "row",
    backgroundColor: FARBY.karta,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: FARBY.okraj,
    overflow: "hidden",
    marginBottom: 12,
  },
  obrazok: { width: 104, height: 130, backgroundColor: FARBY.okraj },
  telo: { flex: 1, padding: 12, gap: 3 },
  kategoria: { color: FARBY.oranzova, fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  nazov: { color: FARBY.text, fontSize: 16, fontWeight: "700" },
  info: { color: FARBY.tlmeny, fontSize: 12 },
  riadok: { flexDirection: "row", justifyContent: "space-between", marginTop: "auto" },
  cena: { color: FARBY.text, fontWeight: "700" },
  km: { color: FARBY.oranzovaSvetla, fontWeight: "700" },
});
