// Drobné nastavenia zariadenia (názov čítačky, vynútený offline režim).
import Storage from "expo-sqlite/kv-store";

export const nacitajNazovZariadenia = () => Storage.getItemSync("zariadenie") ?? "";
export const ulozNazovZariadenia = (n: string) =>
  Storage.setItemSync("zariadenie", n.trim().slice(0, 60));

export const nacitajLenOffline = () => Storage.getItemSync("len_offline") === "1";
export const ulozLenOffline = (b: boolean) => Storage.setItemSync("len_offline", b ? "1" : "0");
