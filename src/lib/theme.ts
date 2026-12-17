export const THEME_COOKIE_NAME = "sarbon_theme";

export const SARBON_THEMES = [
  "botanical",
  "ivory",
  "sky",
  "sand",
  "twilight",
] as const;

export type SarbonThemeId = (typeof SARBON_THEMES)[number];

export const DEFAULT_THEME: SarbonThemeId = "botanical";

export function isValidSarbonTheme(value: unknown): value is SarbonThemeId {
  return (
    typeof value === "string" &&
    (SARBON_THEMES as readonly string[]).includes(value)
  );
}

export interface ThemeOptionMeta {
  id: SarbonThemeId;
  nameKey: string;
  shortKey: string;
  descKey: string;
  isDark: boolean;
  swatches: {
    canvas: string;
    paper: string;
    card: string;
    primary: string;
    cta: string;
  };
}

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: "botanical",
    nameKey: "themeBotanicalName",
    shortKey: "themeBotanicalShort",
    descKey: "themeBotanicalDesc",
    isDark: false,
    swatches: {
      canvas: "#E6ECE6",
      paper: "#EFF3EE",
      card: "#F4F7F3",
      primary: "#235245",
      cta: "#CFA14E",
    },
  },
  {
    id: "ivory",
    nameKey: "themeIvoryName",
    shortKey: "themeIvoryShort",
    descKey: "themeIvoryDesc",
    isDark: false,
    swatches: {
      canvas: "#ECE5D8",
      paper: "#F4EFE4",
      card: "#F8F4EC",
      primary: "#39463B",
      cta: "#C9974A",
    },
  },
  {
    id: "sky",
    nameKey: "themeSkyName",
    shortKey: "themeSkyShort",
    descKey: "themeSkyDesc",
    isDark: false,
    swatches: {
      canvas: "#E5ECF4",
      paper: "#EEF3F8",
      card: "#F4F7FB",
      primary: "#254668",
      cta: "#D2A354",
    },
  },
  {
    id: "sand",
    nameKey: "themeSandName",
    shortKey: "themeSandShort",
    descKey: "themeSandDesc",
    isDark: false,
    swatches: {
      canvas: "#E8E3DA",
      paper: "#F1EDE5",
      card: "#F6F3ED",
      primary: "#2C433B",
      cta: "#CCA052",
    },
  },
  {
    id: "twilight",
    nameKey: "themeTwilightName",
    shortKey: "themeTwilightShort",
    descKey: "themeTwilightDesc",
    isDark: true,
    swatches: {
      canvas: "#192220",
      paper: "#202B28",
      card: "#25322F",
      primary: "#32725D",
      cta: "#CAA85D",
    },
  },
];
