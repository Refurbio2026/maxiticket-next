// Úvod: podľa uloženého prihlásenia pošle na zoznam podujatí alebo na prihlásenie.
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { supabase } from "../lib/supabase";
import { FARBY } from "../lib/tema";

export default function Uvod() {
  const [stav, setStav] = useState<"caka" | "prihlaseny" | "odhlaseny">("caka");
  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setStav(data.session ? "prihlaseny" : "odhlaseny"));
  }, []);
  if (stav === "caka") {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: FARBY.pozadie,
        }}
      >
        <ActivityIndicator color={FARBY.oranzova} />
      </View>
    );
  }
  return <Redirect href={stav === "prihlaseny" ? "/podujatia" : "/prihlasenie"} />;
}
