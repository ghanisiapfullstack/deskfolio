export type DemoThemeId =
  | "soft-daylight"
  | "matcha-paper"
  | "nordic-mist"
  | "swiss-eink"
  | "floating-glass"
  | "charcoal";

export interface DemoThemeSpec {
  id: DemoThemeId;
  name: string;
  tagline: string;
  swatchBg: string;
  swatchAccent: string;
  canvasBg: string;
  cardBg: string;
  cardBorder: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentInk: string;
  radius: string;
  useWallpaper: boolean;
  blur: string;
  isDark: boolean;
}

export const DEMO_THEMES: DemoThemeSpec[] = [
  {
    id: "soft-daylight",
    name: "Soft Daylight",
    tagline: "Warm linen daylight",
    swatchBg: "#EAE4DA",
    swatchAccent: "#B45E38",
    canvasBg: "radial-gradient(120% 90% at 15% 10%, #F8F5EF 0%, #EFECE6 50%, #E3DCD0 100%)",
    cardBg: "rgba(255, 253, 249, 0.84)",
    cardBorder: "rgba(30, 29, 26, 0.12)",
    ink: "#1E1D1A",
    inkMuted: "#6D6860",
    accent: "#B45E38",
    accentInk: "#FFFDF9",
    radius: "18px",
    useWallpaper: false,
    blur: "14px",
    isDark: false,
  },
  {
    id: "matcha-paper",
    name: "Matcha Paper",
    tagline: "Organic sage washi",
    swatchBg: "#DCE7D4",
    swatchAccent: "#4A7850",
    canvasBg: "radial-gradient(125% 95% at 15% 10%, #EDF2E8 0%, #E1E9DA 52%, #D1DEC7 100%)",
    cardBg: "rgba(247, 251, 244, 0.84)",
    cardBorder: "rgba(29, 43, 33, 0.13)",
    ink: "#1D2B21",
    inkMuted: "#5B6D5F",
    accent: "#4A7850",
    accentInk: "#F7FBF4",
    radius: "18px",
    useWallpaper: false,
    blur: "14px",
    isDark: false,
  },
  {
    id: "nordic-mist",
    name: "Nordic Mist",
    tagline: "Cool slate & steel",
    swatchBg: "#D8E5F0",
    swatchAccent: "#356A8E",
    canvasBg: "radial-gradient(120% 95% at 85% 12%, #EBF1F6 0%, #DCE6EE 50%, #C9D7E3 100%)",
    cardBg: "rgba(247, 251, 254, 0.80)",
    cardBorder: "rgba(24, 39, 52, 0.13)",
    ink: "#182734",
    inkMuted: "#586E82",
    accent: "#356A8E",
    accentInk: "#F7FBFE",
    radius: "18px",
    useWallpaper: false,
    blur: "16px",
    isDark: false,
  },
  {
    id: "swiss-eink",
    name: "Swiss E-Ink",
    tagline: "Monochrome editorial",
    swatchBg: "#F4F4F0",
    swatchAccent: "#C93A2B",
    canvasBg: "linear-gradient(180deg, #F6F6F3 0%, #EEEEEC 100%)",
    cardBg: "rgba(255, 255, 255, 0.96)",
    cardBorder: "rgba(17, 17, 17, 0.20)",
    ink: "#111111",
    inkMuted: "#5A5A5A",
    accent: "#C93A2B",
    accentInk: "#FFFFFF",
    radius: "6px",
    useWallpaper: false,
    blur: "0px",
    isDark: false,
  },
  {
    id: "floating-glass",
    name: "Floating Glass",
    tagline: "Apple frosted clear glass",
    swatchBg: "#DCE8FA",
    swatchAccent: "#18181B",
    canvasBg: "transparent",
    cardBg: "rgba(255, 255, 255, 0.56)",
    cardBorder: "rgba(255, 255, 255, 0.72)",
    ink: "#0F0F12",
    inkMuted: "#45454A",
    accent: "#18181B",
    accentInk: "#FFFFFF",
    radius: "20px",
    useWallpaper: true,
    blur: "22px",
    isDark: false,
  },
  {
    id: "charcoal",
    name: "Charcoal",
    tagline: "Architectural dark",
    swatchBg: "#1A1D23",
    swatchAccent: "#8CA7C9",
    canvasBg: "radial-gradient(115% 85% at 82% 10%, #20242C 0%, #14161A 54%, #0F1013 100%)",
    cardBg: "rgba(27, 30, 36, 0.84)",
    cardBorder: "rgba(255, 255, 255, 0.11)",
    ink: "#F1F0EC",
    inkMuted: "#8F95A0",
    accent: "#8CA7C9",
    accentInk: "#0F1115",
    radius: "18px",
    useWallpaper: false,
    blur: "16px",
    isDark: true,
  },
];

export const REPO_URL = "https://github.com/ghanisiapfullstack/deskfolio";
export const RELEASES_URL =
  "https://github.com/ghanisiapfullstack/deskfolio/releases";
export const WIN_EXE_DOWNLOAD_URL =
  "https://github.com/ghanisiapfullstack/deskfolio/releases/latest/download/Deskfolio-0.1.0-x64-setup.exe";
export const WIN_MSI_DOWNLOAD_URL =
  "https://github.com/ghanisiapfullstack/deskfolio/releases/latest/download/Deskfolio-0.1.0-x64.msi";
