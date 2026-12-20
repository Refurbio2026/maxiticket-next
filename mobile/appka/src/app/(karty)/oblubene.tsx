import { useCallback, useState } from "react";
import { FlatList } from "react-native";
import { useFocusEffect } from "expo-router";
import { Karta } from "../../components/Karta";
import { Prazdne } from "../../components/Prazdne";
import { oblubene } from "../../lib/data";
import { useKatalog } from "../../lib/useKatalog";

export default function Oblubene() {
  const { podujatia } = useKatalog();
  const [ids, setIds] = useState<string[]>(oblubene.zoznam());
  useFocusEffect(useCallback(() => setIds(oblubene.zoznam()), []));
  const zoznam = podujatia.filter((p) => ids.includes(p.id));
  return (
    <FlatList
      data={zoznam}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <Karta p={item} />}
      contentContainerStyle={{ padding: 16 }}
      ListEmptyComponent={
        <Prazdne text="Srdiečkom pri podujatí si ho uložíš sem. Deň pred podujatím ti pripomenieme." />
      }
    />
  );
}
