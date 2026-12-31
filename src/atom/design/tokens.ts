export const ATOM_COLORS = {
  deepSpace: "#050810",
  midnight: "#101B32",
  intelligenceBlue: "#367EFF",
  silverLight: "#B9D7FF",
  voiceEnergy: "#FF8A42",
  empathy: "#56D8C4",
  deepMind: "#9564F4",
  premiumGold: "#F5C96B",
  pureLight: "#F5F7FC",
} as const;

export const ATOM_COLOR_NAMES = {
  deepSpace: "Deep Space",
  midnight: "Midnight",
  intelligenceBlue: "Intelligence Blue",
  silverLight: "Silver Light",
  voiceEnergy: "Voice Energy",
  empathy: "Empathy",
  deepMind: "Deep Mind",
  premiumGold: "Premium Gold",
  pureLight: "Pure Light",
} as const;

export const ATOM_SLOGANS = {
  primary: "Твой интеллект. Твои возможности. Твой АТОМ",
  secondary: "Один интеллект. Безграничные возможности",
} as const;

export const SHOP_IDENTITY = {
  gold: "#FFD700",
  black: "#0D0D0D",
} as const;

export type AtomColorName = keyof typeof ATOM_COLORS;
