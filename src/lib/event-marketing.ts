// Marketing pri podujatí — číselníky zdieľané klientom aj serverom.

export const TYPY = ["prispevok", "kampan", "material", "odkaz", "poznamka", "plan"] as const;
export const KANALY = [
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "google",
  "newsletter",
  "web",
  "tlac",
  "radio",
  "vonkajsia",
  "ine",
] as const;
export const STAVY = ["planovane", "hotove", "zrusene"] as const;
