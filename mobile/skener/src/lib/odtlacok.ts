import * as Crypto from "expo-crypto";

/** SHA-256 vytlačeného kódu, prvých 32 hex znakov — server počíta rovnako. */
export async function odtlacokKodu(kod: string): Promise<string> {
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, kod.trim());
  return hex.slice(0, 32).toLowerCase();
}
