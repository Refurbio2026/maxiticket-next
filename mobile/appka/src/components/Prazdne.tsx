import { Pressable, StyleSheet, Text, View } from "react-native";
import { FARBY } from "../lib/tema";

export function Prazdne({ text, tlacidlo, onPress }: { text: string; tlacidlo?: string; onPress?: () => void }) {
  return (
    <View style={s.box}>
      <Text style={s.text}>{text}</Text>
      {tlacidlo && onPress && (
        <Pressable onPress={onPress} style={s.tl} accessibilityRole="button">
          <Text style={s.tlText}>{tlacidlo}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { padding: 32, alignItems: "center", gap: 16 },
  text: { color: FARBY.tlmeny, textAlign: "center", fontSize: 15, lineHeight: 21 },
  tl: { backgroundColor: FARBY.oranzova, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  tlText: { color: "#fff", fontWeight: "700" },
});
