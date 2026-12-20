// Prihlásenie zákazníka — ten istý účet ako na eticketo.eu.
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { SERVER } from "../lib/konfig";
import { supabase } from "../lib/supabase";
import { FARBY } from "../lib/tema";

export default function Prihlasenie() {
  const [email, setEmail] = useState("");
  const [heslo, setHeslo] = useState("");
  const [chyba, setChyba] = useState<string | null>(null);
  const [caka, setCaka] = useState(false);

  const prihlas = async () => {
    setChyba(null);
    setCaka(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: heslo });
    setCaka(false);
    if (error) return setChyba("Nesprávny e-mail alebo heslo.");
    router.back();
  };

  return (
    <View style={s.obal}>
      <Text style={s.nadpis}>Prihlás sa účtom z eticketo.eu</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="E-mail"
        placeholderTextColor={FARBY.tlmeny}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        style={s.pole}
      />
      <TextInput
        value={heslo}
        onChangeText={setHeslo}
        placeholder="Heslo"
        placeholderTextColor={FARBY.tlmeny}
        secureTextEntry
        autoComplete="password"
        style={s.pole}
        onSubmitEditing={prihlas}
      />
      {chyba && <Text style={s.chyba}>{chyba}</Text>}
      <Pressable onPress={prihlas} disabled={caka || !email || !heslo} style={[s.tl, (caka || !email || !heslo) && { opacity: 0.5 }]}>
        {caka ? <ActivityIndicator color="#fff" /> : <Text style={s.tlText}>Prihlásiť</Text>}
      </Pressable>
      <Pressable onPress={() => WebBrowser.openBrowserAsync(`${SERVER}/register`)}>
        <Text style={s.odkaz}>Nemáš účet? Zaregistruj sa na webe e-mailom, na ktorý kupuješ.</Text>
      </Pressable>
      <Pressable onPress={() => WebBrowser.openBrowserAsync(`${SERVER}/login`)}>
        <Text style={s.odkaz}>Zabudnuté heslo</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  obal: { flex: 1, padding: 24, gap: 12, backgroundColor: FARBY.pozadie },
  nadpis: { color: FARBY.text, fontSize: 20, fontWeight: "800", marginBottom: 8 },
  pole: {
    backgroundColor: FARBY.karta,
    borderColor: FARBY.okraj,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    color: FARBY.text,
    fontSize: 16,
  },
  chyba: { color: FARBY.cervena },
  tl: { backgroundColor: FARBY.oranzova, borderRadius: 999, padding: 14, alignItems: "center", marginTop: 4 },
  tlText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  odkaz: { color: FARBY.tlmeny, textAlign: "center", marginTop: 8 },
});
