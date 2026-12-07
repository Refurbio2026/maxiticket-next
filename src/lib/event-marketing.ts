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

/** Súkromný bucket na materiály — musí sedieť s migráciou. */
export const BUCKET_MATERIALOV = "marketing-materialy";
export const MAX_MATERIAL_BYTES = 100 * 1024 * 1024;

/** Povolené typy a prípona súboru. Musí sedieť s `allowed_mime_types`. */
export const TYPY_MATERIALOV: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "application/pdf": "pdf",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};
