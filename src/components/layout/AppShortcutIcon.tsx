import type { ShortcutIconId } from "../../types";

export const APP_SHORTCUT_PRESETS: { id: ShortcutIconId; label: string }[] = [
  { id: "explorer", label: "File Explorer" },
  { id: "terminal", label: "Terminal" },
  { id: "vscode", label: "VS Code" },
  { id: "browser", label: "Browser" },
  { id: "spotify", label: "Spotify" },
  { id: "notion", label: "Notion" },
  { id: "mail", label: "Mail" },
  { id: "calendar", label: "Calendar" },
];

export function AppShortcutIcon({
  icon,
  className = "h-4 w-4",
}: {
  icon: ShortcutIconId;
  className?: string;
}) {
  switch (icon) {
    case "explorer":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4.17a2 2 0 0 1 1.42.59l1.32 1.32a1 1 0 0 0 .71.29H18.5A2.5 2.5 0 0 1 21 8.7v8.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Z"
            fill="#E5A93B"
          />
          <rect x="3" y="8" width="18" height="11.5" rx="2.2" fill="#FFD265" />
          <rect x="7" y="16.5" width="10" height="3" rx="1" fill="#2574D4" />
        </svg>
      );

    case "terminal":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect
            x="2.5"
            y="3.5"
            width="19"
            height="17"
            rx="3.5"
            fill="#1A1F29"
            stroke="#475569"
            strokeWidth="1.2"
          />
          <path
            d="M7 9.2 10.6 12 7 14.8"
            stroke="#F8FAFC"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 15.2H17"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "vscode":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M17.4 2.6 21 4.4v15.2l-3.6 1.8-9.8-7.4L4.2 16.6 2.8 15.4 6.1 12 2.8 8.6l1.4-1.2 3.4 2.6 9.8-7.4Z"
            fill="#0065A9"
          />
          <path
            d="M17.4 2.6 7.6 10l-3.4-2.6-1.4 1.2L6.6 12l10.8-9.4Z"
            fill="#007ACC"
          />
          <path
            d="M17.4 21.4 7.6 14l-3.4 2.6-1.4-1.2L6.6 12l10.8 9.4Z"
            fill="#007ACC"
          />
          <path d="M17.4 2.6 21 4.4v15.2l-3.6 1.8V2.6Z" fill="#1F9CF0" />
        </svg>
      );

    case "browser":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9.5" fill="#F8FAFC" />
          <path
            d="M12 2.5a9.5 9.5 0 0 1 8.23 4.75H12a4.75 4.75 0 0 0-4.11 2.38L4.95 4.54A9.47 9.47 0 0 1 12 2.5Z"
            fill="#EA4335"
          />
          <path
            d="M4.95 4.54 7.89 9.63A4.75 4.75 0 0 0 9.62 16.1l-2.94 5.1A9.5 9.5 0 0 1 4.95 4.54Z"
            fill="#34A853"
          />
          <path
            d="M20.23 7.25A9.5 9.5 0 0 1 6.68 21.2l2.94-5.1A4.75 4.75 0 0 0 16.75 12c0-.85-.22-1.65-.61-2.34L20.23 7.25Z"
            fill="#FBBC05"
          />
          <circle cx="12" cy="12" r="4.6" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="3.4" fill="#3B82F6" />
        </svg>
      );

    case "spotify":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9.5" fill="#1DB954" />
          <path
            d="M7.3 9.7c3.1-.9 6.6-.6 9.5.8"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M8.1 12.7c2.6-.7 5.4-.4 7.8.7"
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M8.9 15.5c2-.5 4.2-.3 6 .6"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case "notion":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect
            x="3.5"
            y="3"
            width="17"
            height="18"
            rx="3"
            fill="#FFFFFF"
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />
          <path
            d="M7.5 7.5h2.2l4.8 6.8V7.5h2v9h-2.1l-4.9-6.9v6.9h-2v-9Z"
            fill="#191919"
          />
          <path d="M6.8 7.5h3.2M14 7.5h3.2M6.8 16.5h3.2" stroke="#191919" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case "mail":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect
            x="2.5"
            y="4.5"
            width="19"
            height="15"
            rx="3"
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="1.1"
          />
          <path
            d="M3.3 6.2 12 12.6l8.7-6.4"
            stroke="#E5484D"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M3.4 17.6 8.6 13M20.6 17.6 15.4 13"
            stroke="#3B82F6"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case "calendar":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect
            x="3"
            y="4"
            width="18"
            height="17"
            rx="3"
            fill="#FFFFFF"
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />
          <path
            d="M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2.5H3V7Z"
            fill="#D9483B"
          />
          <text
            x="12"
            y="17.5"
            textAnchor="middle"
            fill="#1E293B"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            19
          </text>
        </svg>
      );

    default:
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="3" fill="#E5A93B" />
        </svg>
      );
  }
}
