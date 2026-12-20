// V okolí: podujatia v zvolenom okruhu, zoradené podľa vzdialenosti.
// Pri prvom zobrazení s polohou ohlási podujatia, ktoré od minula pribudli.
import { useEffect, useMemo, useState } from "react";
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Karta } from "../../components/Karta";
import { Prazdne } from "../../components/Prazdne";
import { OKRUHY, okruh as okruhUloz, videneVOkoli } from "../../lib/data";
import { vOkoli } from "../../lib/geo";
import { FARBY } from "../../lib/tema";
import { ohlasNoveVOkoli, povolenie } from "../../lib/upozornenia";
import { useKatalog, usePoloha } from "../../lib/useKatalog";

export default function Okolie() {
  const { podujatia, nacitava, obnov } = useKatalog();
  const poloha = usePoloha();
  const [okruh, setOkruh] = useState(okruhUloz.citaj());

  const zoznam = useMemo(
    () => (poloha.bod ? vOkoli(podujatia, poloha.bod, okruh) : []),
    [podujatia, poloha.bod, okruh],
  );

  // Nové v okolí: porovnanie s tým, čo používateľ videl naposledy.
  useEffect(() => {
    if (!poloha.bod || !zoznam.length) return;
    const videne = videneVOkoli.citaj();
    const nove = videne.size ? zoznam.filter((p) => !videne.has(p.id)) : [];
    videneVOkoli.zapis(new Set([...videne, ...zoznam.map((p) => p.id)]));
    if (nove.length) povolenie().then((ok) => {
        if (ok) ohlasNoveVOkoli(nove);
      });
  }, [poloha.bod, zoznam]);

  const zmenOkruh = (km: number) => {
    setOkruh(km);
    okruhUloz.zapis(km);
  };

  return (
    <FlatList
      data={zoznam}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <Karta p={item} km={item.km} />}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={nacitava}
          onRefresh={() => {
            obnov();
            poloha.zisti();
          }}
          tintColor={FARBY.oranzova}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 12 }}>
          <Text style={s.popis}>Okruh od tvojej polohy. Poloha neopúšťa telefón.</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {OKRUHY.map((km) => (
              <Pressable
                key={km}
                onPress={() => zmenOkruh(km)}
                style={[s.cip, okruh === km && s.cipAktivny]}
                accessibilityRole="button"
                accessibilityState={{ selected: okruh === km }}
              >
                <Text style={s.cipText}>{km} km</Text>
              </Pressable>
            ))}
          </View>
        </View>
      }
      ListEmptyComponent={
        poloha.stav === "zamietnute" ? (
          <Prazdne
            text="Bez prístupu k polohe neviem zoradiť podujatia podľa vzdialenosti. Povoľ polohu v nastaveniach telefónu."
            tlacidlo="Otvoriť nastavenia"
            onPress={() => Linking.openSettings()}
          />
        ) : poloha.stav === "caka" ? (
          <Prazdne text="Zisťujem polohu…" />
        ) : poloha.stav === "chyba" ? (
          <Prazdne text="Polohu sa nepodarilo zistiť. Zapni GPS a skús znova." tlacidlo="Skúsiť znova" onPress={poloha.zisti} />
        ) : (
          <Prazdne
            text={`Do ${okruh} km od teba teraz nič nie je v predaji.`}
            tlacidlo={okruh < 100 ? "Zväčšiť okruh" : undefined}
            onPress={() => zmenOkruh(OKRUHY[Math.min(OKRUHY.indexOf(okruh as never) + 1, OKRUHY.length - 1)])}
          />
        )
      }
    />
  );
}

const s = StyleSheet.create({
  popis: { color: FARBY.tlmeny, fontSize: 13 },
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
});
