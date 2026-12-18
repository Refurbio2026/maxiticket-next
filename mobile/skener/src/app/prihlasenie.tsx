// Prihlásenie účtom organizátora z eticketo.eu. Skener potom ukáže len jeho podujatia.
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { nacitajPodujatia } from "../lib/api";
import { supabase } from "../lib/supabase";
import { FARBY } from "../lib/tema";

export default function Prihlasenie() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [heslo, setHeslo] = useState("");
  const [chyba, setChyba] = useState<string | null>(null);
  const [bezi, setBezi] = useState(false);

  const prihlas = async () => {
    setChyba(null);
    setBezi(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: heslo,
      });
      if (error) {
        setChyba(
          error.message.includes("Invalid login") ? "Nesprávny e-mail alebo heslo." : error.message,
        );
        return;
      }
      // Overí, že účet smie skenovať (organizátor alebo admin).
      try {
        await nacitajPodujatia();
      } catch (e) {
        await supabase.auth.signOut();
        setChyba(e instanceof Error ? e.message : "Účet nemá prístup ku skeneru.");
        return;
      }
      router.replace("/podujatia");
    } finally {
      setBezi(false);
    }
  };

  return (
    <SafeAreaView style={s.obal}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={s.stred}
      >
        <Text style={s.logo}>
          eticketo<Text style={{ color: FARBY.oranzova }}>.eu</Text>
        </Text>
        <Text style={s.podnadpis}>Skener vstupeniek</Text>

        <View style={s.karta}>
          <Text style={s.popis}>E-mail organizátora</Text>
          <TextInput
            style={s.pole}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="meno@firma.sk"
            placeholderTextColor={FARBY.tlmeny}
          />
          <Text style={s.popis}>Heslo</Text>
          <TextInput
            style={s.pole}
            value={heslo}
            onChangeText={setHeslo}
            secureTextEntry
            autoComplete="password"
            placeholder="••••••••"
            placeholderTextColor={FARBY.tlmeny}
            onSubmitEditing={prihlas}
          />
          {chyba && <Text style={s.chyba}>{chyba}</Text>}
          <Pressable
            style={({ pressed }) => [s.tlacidlo, (pressed || bezi) && { opacity: 0.7 }]}
            onPress={prihlas}
            disabled={bezi || !email || !heslo}
          >
            {bezi ? (
              <ActivityIndicator color="#000" />
            ) : (
              <Text style={s.tlacidloText}>Prihlásiť sa</Text>
            )}
          </Pressable>
        </View>
        <Text style={s.pata}>
          Rovnaké prihlásenie ako na eticketo.eu. Uvidíte len svoje podujatia.
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  obal: { flex: 1, backgroundColor: FARBY.pozadie },
  stred: { flex: 1, justifyContent: "center", padding: 24 },
  logo: { color: FARBY.text, fontSize: 34, fontWeight: "800", textAlign: "center" },
  podnadpis: {
    color: FARBY.tlmeny,
    fontSize: 16,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 32,
  },
  karta: {
    backgroundColor: FARBY.karta,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: FARBY.okraj,
  },
  popis: { color: FARBY.tlmeny, fontSize: 13, marginBottom: 6, marginTop: 8 },
  pole: {
    backgroundColor: FARBY.pozadie,
    color: FARBY.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: FARBY.okraj,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  chyba: { color: "#f87171", marginTop: 12 },
  tlacidlo: {
    backgroundColor: FARBY.oranzova,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 20,
  },
  tlacidloText: { color: "#000", fontWeight: "800", fontSize: 16 },
  pata: { color: FARBY.tlmeny, fontSize: 12, textAlign: "center", marginTop: 20 },
});
