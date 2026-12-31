// Vlajky jazykov ako SVG — emoji vlajky sa vo Windows nezobrazujú (ukáže sa
// len „SK“). Zjednodušené, ale na prvý pohľad rozpoznateľné.
import type { Lang } from "@/lib/i18n";

export function VlajkaJazyka({
  lang,
  className = "h-3.5 w-5",
}: {
  lang: Lang;
  className?: string;
}) {
  const spolocne = {
    viewBox: "0 0 30 20",
    className: `${className} shrink-0 rounded-[2px] ring-1 ring-black/10`,
    "aria-hidden": true,
    preserveAspectRatio: "none" as const,
  };
  switch (lang) {
    case "sk":
      return (
        <svg {...spolocne}>
          <rect width="30" height="20" fill="#fff" />
          <rect y="6.67" width="30" height="6.67" fill="#0b4ea2" />
          <rect y="13.33" width="30" height="6.67" fill="#ee1c25" />
          <path d="M6 4.2h7.4v6.6c0 2.6-1.9 4.3-3.7 5.2-1.8-.9-3.7-2.6-3.7-5.2z" fill="#fff" />
          <path d="M6.6 4.8h6.2v6c0 2.2-1.5 3.6-3.1 4.5-1.6-.9-3.1-2.3-3.1-4.5z" fill="#ee1c25" />
          <path
            d="M9.35 5.6h.7v1.3h1.3v.65h-1.3v.9h1.7v.65h-1.7v2.1h-.7V9.1H7.6v-.65h1.75v-.9H8.1V6.9h1.25z"
            fill="#fff"
          />
          <path
            d="M6.7 12.2c.6-.7 1.3-.9 1.9-.6.4-.6 1.4-.6 1.8 0 .6-.3 1.3-.1 1.9.6-.6 1.2-1.6 2.1-2.8 2.8-1.2-.7-2.2-1.6-2.8-2.8z"
            fill="#0b4ea2"
          />
        </svg>
      );
    case "en":
      return (
        <svg {...spolocne}>
          <rect width="30" height="20" fill="#012169" />
          <path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
          <path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.6" />
          <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
          <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.4" />
        </svg>
      );
    case "de":
      return (
        <svg {...spolocne}>
          <rect width="30" height="6.67" fill="#000" />
          <rect y="6.67" width="30" height="6.67" fill="#dd0000" />
          <rect y="13.33" width="30" height="6.67" fill="#ffce00" />
        </svg>
      );
    case "hu":
      return (
        <svg {...spolocne}>
          <rect width="30" height="6.67" fill="#ce2939" />
          <rect y="6.67" width="30" height="6.67" fill="#fff" />
          <rect y="13.33" width="30" height="6.67" fill="#477050" />
        </svg>
      );
    case "uk":
      return (
        <svg {...spolocne}>
          <rect width="30" height="10" fill="#0057b7" />
          <rect y="10" width="30" height="10" fill="#ffd700" />
        </svg>
      );
    case "pl":
      return (
        <svg {...spolocne}>
          <rect width="30" height="10" fill="#fff" />
          <rect y="10" width="30" height="10" fill="#dc143c" />
        </svg>
      );
    case "fr":
      return (
        <svg {...spolocne}>
          <rect width="10" height="20" fill="#002395" />
          <rect x="10" width="10" height="20" fill="#fff" />
          <rect x="20" width="10" height="20" fill="#ed2939" />
        </svg>
      );
    case "es":
      return (
        <svg {...spolocne}>
          <rect width="30" height="20" fill="#aa151b" />
          <rect y="5" width="30" height="10" fill="#f1bf00" />
        </svg>
      );
    default:
      return null;
  }
}
