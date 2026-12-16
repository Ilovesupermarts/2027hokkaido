import type {
  ItineraryBundle,
  ItineraryDay,
  StopCategory,
  ThemeSeasonMode,
} from '../types/itinerary'
import { parseDisplayDateToIso, parseIsoParts } from '../utils/dates'

export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn'
export type SeasonMode = ThemeSeasonMode

export interface WadaSwatch {
  name: string
  jpName: string
  romaji: string
  hex: string
  role: string
  proportion: number // percentage width for Haishoku proportion bar
}

export interface CategoryColorStyle {
  color: string
  deep: string
  softBg: string
  border: string
}

export interface SeasonalPalette {
  id: SeasonId
  plateCode: string
  seasonLabel: string
  seasonKanji: string
  monthNote: string
  title: string
  jpTitle: string
  description: string
  swatches: WadaSwatch[]
  tokens: {
    paper: string
    surface: string
    surfaceStrong: string
    surfaceSubtle: string
    ink: string
    inkSoft: string
    inkMuted: string
    primary: string
    primaryDeep: string
    primarySoft: string
    secondary: string
    secondaryDeep: string
    secondarySoft: string
    tertiary: string
    tertiaryDeep: string
    tertiarySoft: string
    botanical: string
    botanicalDeep: string
    botanicalSoft: string
    accent5: string
    border: string
    borderStrong: string
    heroFrom: string
    heroVia: string
    heroTint: string
  }
  /** 4 vibrant watercolor/ink pigments mixed over `tokens.paper` on the dynamic scroll canvas */
  inkPigments: [string, string, string, string]
  /** 8 harmonious pigments from the Sanzo Wada seasonal study for Days 1..N */
  dayColors: string[]
  categoryColors: Record<StopCategory, CategoryColorStyle>
  budgetColors: string[]
}

/**
 * Curated seasonal color combinations grounded in Sanzo Wada's
 * "A Dictionary of Color Combinations" (配色事典 — 大正・昭和の色彩ノート / Haishoku Sōkan, 1933–35).
 * Each palette balances an ivory washi ground, deep Taisho editorial ink, and 4 jewel-like pigments
 * for modern, chic contrast and vivid ink-mixing diffusion on scroll.
 */
export const SEASONAL_PALETTES: Record<SeasonId, SeasonalPalette> = {
  winter: {
    id: 'winter',
    plateCode: 'Vol. I · No. 248 / B-hen 如月',
    seasonLabel: 'Winter',
    seasonKanji: '冬',
    monthNote: 'Dec – Feb · Kisaragi Snow & Lantern Light',
    title: 'Camellia & Glacial Indigo',
    jpTitle: '雪と紅椿・浅葱の配色',
    description:
      'Crisp snow-lit washi grounded in Dark Tyrian Blue, sparked by Taisho camellia crimson, Otaru ice cerulean, and warm paper-lantern apricot.',
    swatches: [
      {
        name: 'Dark Tyrian Blue',
        jpName: '深藍',
        romaji: 'Fukiai',
        hex: '#12354E',
        role: 'Editorial Ink Anchor',
        proportion: 28,
      },
      {
        name: 'Eugenia Red',
        jpName: '紅椿',
        romaji: 'Benitsubaki',
        hex: '#D8315B',
        role: 'Signature Accent',
        proportion: 22,
      },
      {
        name: 'Antwerp Blue',
        jpName: '浅葱青',
        romaji: 'Asagiao',
        hex: '#008AA1',
        role: 'Glacial Cerulean',
        proportion: 20,
      },
      {
        name: 'Golden Apricot',
        jpName: '杏黄',
        romaji: 'Anzuki',
        hex: '#E58A2B',
        role: 'Lantern Warmth',
        proportion: 16,
      },
      {
        name: 'Porcelain Green',
        jpName: '青磁',
        romaji: 'Seiji',
        hex: '#1E8E75',
        role: 'Onsen & Alpine Pine',
        proportion: 14,
      },
    ],
    tokens: {
      paper: '#FAF7F1',
      surface: 'rgba(255, 253, 249, 0.89)',
      surfaceStrong: 'rgba(252, 249, 243, 0.88)',
      surfaceSubtle: 'rgba(250, 246, 239, 0.84)',
      ink: '#12354E',
      inkSoft: '#2E4354',
      inkMuted: '#5C6F7F',
      primary: '#D8315B',
      primaryDeep: '#A81E44',
      primarySoft: 'rgba(216, 49, 91, 0.11)',
      secondary: '#008AA1',
      secondaryDeep: '#006678',
      secondarySoft: 'rgba(0, 138, 161, 0.11)',
      tertiary: '#E58A2B',
      tertiaryDeep: '#A85C0B',
      tertiarySoft: 'rgba(229, 138, 43, 0.13)',
      botanical: '#1E8E75',
      botanicalDeep: '#146956',
      botanicalSoft: 'rgba(30, 142, 117, 0.11)',
      accent5: '#5A4E9C',
      border: 'rgba(18, 53, 78, 0.12)',
      borderStrong: 'rgba(18, 53, 78, 0.22)',
      heroFrom: 'rgba(18, 53, 78, 0.92)',
      heroVia: 'rgba(18, 53, 78, 0.45)',
      heroTint: 'rgba(216, 49, 91, 0.20)',
    },
    // Luminous watercolor pigments for suminagashi ink mixing:
    // Antwerp Cerulean, Camellia Rose, Salvia Mist Blue, Golden Apricot
    inkPigments: ['#008AA1', '#E63B6B', '#6FA8DC', '#F29A38'],
    dayColors: [
      '#12354E', // Day 1: Dark Tyrian Blue (Sapporo Opening Night)
      '#D8315B', // Day 2: Eugenia Red (Seafood Market & Mt. Moiwa)
      '#008AA1', // Day 3: Antwerp Blue (Otaru Canal & Glass)
      '#1E8E75', // Day 4: Porcelain Green (Asahikawa & Ningle Forest)
      '#5A4E9C', // Day 5: Dull Blue Violet (Furano Powder & Biei)
      '#D6532C', // Day 6: English Vermilion (Noboribetsu Hell Valley)
      '#B8741C', // Day 7: Ochre Amber (Lake Toya & Hakodate Twilight)
      '#0F6E6E', // Day 8: Deep Medici Teal (Hakodate Star Fort & Shinkansen)
    ],
    categoryColors: {
      sightseeing: {
        color: '#12354E',
        deep: '#0D273B',
        softBg: 'rgba(18, 53, 78, 0.10)',
        border: 'rgba(18, 53, 78, 0.22)',
      },
      food: {
        color: '#D8315B',
        deep: '#A81E44',
        softBg: 'rgba(216, 49, 91, 0.10)',
        border: 'rgba(216, 49, 91, 0.24)',
      },
      family: {
        color: '#D97B1E',
        deep: '#9F540D',
        softBg: 'rgba(229, 138, 43, 0.13)',
        border: 'rgba(217, 123, 30, 0.26)',
      },
      stay: {
        color: '#1E8E75',
        deep: '#146956',
        softBg: 'rgba(30, 142, 117, 0.11)',
        border: 'rgba(30, 142, 117, 0.24)',
      },
      transit: {
        color: '#008AA1',
        deep: '#006678',
        softBg: 'rgba(0, 138, 161, 0.11)',
        border: 'rgba(0, 138, 161, 0.24)',
      },
    },
    budgetColors: ['#12354E', '#D8315B', '#008AA1', '#E58A2B', '#1E8E75', '#5A4E9C'],
  },

  spring: {
    id: 'spring',
    plateCode: 'Vol. I · No. 117 / B-hen 桜月',
    seasonLabel: 'Spring',
    seasonKanji: '春',
    monthNote: 'Mar – May · Sakura & Snowmelt Meadow',
    title: 'Coral Blossom & Young Moss',
    jpTitle: '珊瑚桜と若葉の配色',
    description:
      'Airy blossom washi paired with Deep Slate Pine, Coral Red sakura petals, Cerulean snowmelt streams, and golden canola fields.',
    swatches: [
      {
        name: 'Deep Slate Green',
        jpName: '深緑',
        romaji: 'Fukamidori',
        hex: '#193D36',
        role: 'Editorial Ink Anchor',
        proportion: 26,
      },
      {
        name: 'Coral Red',
        jpName: '珊瑚桜',
        romaji: 'Sangozakura',
        hex: '#E64C78',
        role: 'Signature Accent',
        proportion: 24,
      },
      {
        name: 'Cerulean Blue',
        jpName: '新橋色',
        romaji: 'Shinbashi',
        hex: '#1D9C94',
        role: 'Snowmelt Stream',
        proportion: 18,
      },
      {
        name: 'Cream Yellow',
        jpName: '菜の花',
        romaji: 'Nanohana',
        hex: '#E6A422',
        role: 'Spring Sunlight',
        proportion: 16,
      },
      {
        name: 'Pistachio Green',
        jpName: '若葉色',
        romaji: 'Wakaba',
        hex: '#579E52',
        role: 'Fresh Foliage',
        proportion: 16,
      },
    ],
    tokens: {
      paper: '#FCF8F3',
      surface: 'rgba(255, 253, 250, 0.89)',
      surfaceStrong: 'rgba(253, 249, 244, 0.88)',
      surfaceSubtle: 'rgba(251, 246, 240, 0.84)',
      ink: '#193D36',
      inkSoft: '#304D46',
      inkMuted: '#5D746E',
      primary: '#E64C78',
      primaryDeep: '#B32E55',
      primarySoft: 'rgba(230, 76, 120, 0.11)',
      secondary: '#1D9C94',
      secondaryDeep: '#12736D',
      secondarySoft: 'rgba(29, 156, 148, 0.11)',
      tertiary: '#E6A422',
      tertiaryDeep: '#A67008',
      tertiarySoft: 'rgba(230, 164, 34, 0.14)',
      botanical: '#579E52',
      botanicalDeep: '#3A7336',
      botanicalSoft: 'rgba(87, 158, 82, 0.12)',
      accent5: '#8C52B8',
      border: 'rgba(25, 61, 54, 0.12)',
      borderStrong: 'rgba(25, 61, 54, 0.22)',
      heroFrom: 'rgba(25, 61, 54, 0.90)',
      heroVia: 'rgba(25, 61, 54, 0.42)',
      heroTint: 'rgba(230, 76, 120, 0.22)',
    },
    inkPigments: ['#F0628F', '#6EC47B', '#3EB8B0', '#F5BC42'],
    dayColors: [
      '#E64C78',
      '#193D36',
      '#1D9C94',
      '#579E52',
      '#D99416',
      '#8C52B8',
      '#D45A4A',
      '#2B7A78',
    ],
    categoryColors: {
      sightseeing: {
        color: '#193D36',
        deep: '#102B26',
        softBg: 'rgba(25, 61, 54, 0.10)',
        border: 'rgba(25, 61, 54, 0.22)',
      },
      food: {
        color: '#E64C78',
        deep: '#B32E55',
        softBg: 'rgba(230, 76, 120, 0.11)',
        border: 'rgba(230, 76, 120, 0.24)',
      },
      family: {
        color: '#D99416',
        deep: '#9C6808',
        softBg: 'rgba(230, 164, 34, 0.14)',
        border: 'rgba(217, 148, 22, 0.26)',
      },
      stay: {
        color: '#579E52',
        deep: '#3A7336',
        softBg: 'rgba(87, 158, 82, 0.12)',
        border: 'rgba(87, 158, 82, 0.24)',
      },
      transit: {
        color: '#1D9C94',
        deep: '#12736D',
        softBg: 'rgba(29, 156, 148, 0.11)',
        border: 'rgba(29, 156, 148, 0.24)',
      },
    },
    budgetColors: ['#193D36', '#E64C78', '#1D9C94', '#E6A422', '#579E52', '#8C52B8'],
  },

  summer: {
    id: 'summer',
    plateCode: 'Vol. I · No. 209 / B-hen 文月',
    seasonLabel: 'Summer',
    seasonKanji: '夏',
    monthNote: 'Jun – Aug · Furano Lavender & Biei Pond',
    title: 'Furano Lavender & Peacock Pond',
    jpTitle: '富良野藤と孔雀青の配色',
    description:
      'Sun-washed linen paper infused with Violet Blue depth, Furano Aconite Lavender, Biei Peacock Teal, and Yubari melon apricot.',
    swatches: [
      {
        name: 'Violet Blue',
        jpName: '瑠璃紺',
        romaji: 'Rurikon',
        hex: '#1E2D6B',
        role: 'Editorial Ink Anchor',
        proportion: 26,
      },
      {
        name: 'Aconite Violet',
        jpName: '藤紫',
        romaji: 'Fujimurasaki',
        hex: '#7C4FD4',
        role: 'Furano Lavender',
        proportion: 22,
      },
      {
        name: 'Peacock Teal',
        jpName: '孔雀青',
        romaji: 'Kujakuao',
        hex: '#009B9E',
        role: 'Biei Blue Pond',
        proportion: 20,
      },
      {
        name: 'Apricot Orange',
        jpName: '夕張橙',
        romaji: 'Yubari Daidai',
        hex: '#ED6A34',
        role: 'Summer Melon Glow',
        proportion: 17,
      },
      {
        name: 'Benzol Green',
        jpName: '緑青',
        romaji: 'Rokusho',
        hex: '#1E9C65',
        role: 'Highland Meadow',
        proportion: 15,
      },
    ],
    tokens: {
      paper: '#F8FAF4',
      surface: 'rgba(255, 255, 252, 0.89)',
      surfaceStrong: 'rgba(250, 252, 247, 0.88)',
      surfaceSubtle: 'rgba(246, 250, 244, 0.84)',
      ink: '#1E2D6B',
      inkSoft: '#344169',
      inkMuted: '#606D8C',
      primary: '#7C4FD4',
      primaryDeep: '#5A32AA',
      primarySoft: 'rgba(124, 79, 212, 0.11)',
      secondary: '#009B9E',
      secondaryDeep: '#007275',
      secondarySoft: 'rgba(0, 155, 158, 0.11)',
      tertiary: '#ED6A34',
      tertiaryDeep: '#B84718',
      tertiarySoft: 'rgba(237, 106, 52, 0.12)',
      botanical: '#1E9C65',
      botanicalDeep: '#137349',
      botanicalSoft: 'rgba(30, 156, 101, 0.11)',
      accent5: '#D49E18',
      border: 'rgba(30, 45, 107, 0.12)',
      borderStrong: 'rgba(30, 45, 107, 0.22)',
      heroFrom: 'rgba(30, 45, 107, 0.90)',
      heroVia: 'rgba(30, 45, 107, 0.44)',
      heroTint: 'rgba(124, 79, 212, 0.24)',
    },
    inkPigments: ['#8F65E6', '#1CB5B0', '#F58549', '#49C285'],
    dayColors: [
      '#1E2D6B',
      '#7C4FD4',
      '#009B9E',
      '#1E9C65',
      '#ED6A34',
      '#2B6CB0',
      '#C84E89',
      '#0E7C7B',
    ],
    categoryColors: {
      sightseeing: {
        color: '#1E2D6B',
        deep: '#15204D',
        softBg: 'rgba(30, 45, 107, 0.10)',
        border: 'rgba(30, 45, 107, 0.22)',
      },
      food: {
        color: '#ED6A34',
        deep: '#B84718',
        softBg: 'rgba(237, 106, 52, 0.11)',
        border: 'rgba(237, 106, 52, 0.24)',
      },
      family: {
        color: '#7C4FD4',
        deep: '#5A32AA',
        softBg: 'rgba(124, 79, 212, 0.11)',
        border: 'rgba(124, 79, 212, 0.24)',
      },
      stay: {
        color: '#1E9C65',
        deep: '#137349',
        softBg: 'rgba(30, 156, 101, 0.11)',
        border: 'rgba(30, 156, 101, 0.24)',
      },
      transit: {
        color: '#009B9E',
        deep: '#007275',
        softBg: 'rgba(0, 155, 158, 0.11)',
        border: 'rgba(0, 155, 158, 0.24)',
      },
    },
    budgetColors: ['#1E2D6B', '#7C4FD4', '#009B9E', '#ED6A34', '#1E9C65', '#D49E18'],
  },

  autumn: {
    id: 'autumn',
    plateCode: 'Vol. I · No. 164 / B-hen 紅葉月',
    seasonLabel: 'Autumn',
    seasonKanji: '秋',
    monthNote: 'Sep – Nov · Daisetsuzan Kōyō & Ginkgo',
    title: 'Vermilion Maple & Medici Teal',
    jpTitle: '紅葉朱と納戸・鬱金の配色',
    description:
      'Warm mulberry washi anchored by Hay’s Russet plum, ablaze with English Red maple, Ginkgo Ochre gold, and deep mountain Medici Teal.',
    swatches: [
      {
        name: "Hay's Russet",
        jpName: '蘇芳',
        romaji: 'Suō',
        hex: '#4A1F28',
        role: 'Editorial Ink Anchor',
        proportion: 26,
      },
      {
        name: 'English Red',
        jpName: '紅葉朱',
        romaji: 'Momijishu',
        hex: '#D63D1C',
        role: 'Signature Maple',
        proportion: 24,
      },
      {
        name: 'Dark Medici Blue',
        jpName: '納戸色',
        romaji: 'Nando',
        hex: '#266E73',
        role: 'Mountain Lake',
        proportion: 18,
      },
      {
        name: 'Yellow Ocher',
        jpName: '鬱金',
        romaji: 'Ukon',
        hex: '#D99614',
        role: 'Ginkgo Gold',
        proportion: 17,
      },
      {
        name: 'Olive Citrine',
        jpName: '鴬色',
        romaji: 'Uguisu',
        hex: '#677D2B',
        role: 'Autumn Moss',
        proportion: 15,
      },
    ],
    tokens: {
      paper: '#FBF5EC',
      surface: 'rgba(255, 252, 246, 0.89)',
      surfaceStrong: 'rgba(252, 246, 237, 0.88)',
      surfaceSubtle: 'rgba(249, 243, 234, 0.84)',
      ink: '#4A1F28',
      inkSoft: '#5C3840',
      inkMuted: '#826369',
      primary: '#D63D1C',
      primaryDeep: '#A32A10',
      primarySoft: 'rgba(214, 61, 28, 0.11)',
      secondary: '#266E73',
      secondaryDeep: '#1A5054',
      secondarySoft: 'rgba(38, 110, 115, 0.11)',
      tertiary: '#D99614',
      tertiaryDeep: '#9E6906',
      tertiarySoft: 'rgba(217, 150, 20, 0.14)',
      botanical: '#677D2B',
      botanicalDeep: '#4B5C1D',
      botanicalSoft: 'rgba(103, 125, 43, 0.12)',
      accent5: '#A84266',
      border: 'rgba(74, 31, 40, 0.12)',
      borderStrong: 'rgba(74, 31, 40, 0.22)',
      heroFrom: 'rgba(74, 31, 40, 0.92)',
      heroVia: 'rgba(74, 31, 40, 0.45)',
      heroTint: 'rgba(214, 61, 28, 0.24)',
    },
    inkPigments: ['#DC4822', '#E0981A', '#267B82', '#B83B5E'],
    dayColors: [
      '#D63D1C',
      '#4A1F28',
      '#266E73',
      '#D99614',
      '#677D2B',
      '#A84266',
      '#B8551E',
      '#1F5961',
    ],
    categoryColors: {
      sightseeing: {
        color: '#4A1F28',
        deep: '#33141B',
        softBg: 'rgba(74, 31, 40, 0.10)',
        border: 'rgba(74, 31, 40, 0.22)',
      },
      food: {
        color: '#D63D1C',
        deep: '#A32A10',
        softBg: 'rgba(214, 61, 28, 0.11)',
        border: 'rgba(214, 61, 28, 0.24)',
      },
      family: {
        color: '#D99614',
        deep: '#9E6906',
        softBg: 'rgba(217, 150, 20, 0.14)',
        border: 'rgba(217, 150, 20, 0.26)',
      },
      stay: {
        color: '#677D2B',
        deep: '#4B5C1D',
        softBg: 'rgba(103, 125, 43, 0.12)',
        border: 'rgba(103, 125, 43, 0.24)',
      },
      transit: {
        color: '#266E73',
        deep: '#1A5054',
        softBg: 'rgba(38, 110, 115, 0.11)',
        border: 'rgba(38, 110, 115, 0.24)',
      },
    },
    budgetColors: ['#4A1F28', '#D63D1C', '#266E73', '#D99614', '#677D2B', '#A84266'],
  },
}

export const SEASON_ORDER: SeasonId[] = ['winter', 'spring', 'summer', 'autumn']

export function monthToSeason(month: number): SeasonId {
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

export interface DetectedSeasonInfo {
  season: SeasonId
  month: number | null
  dateSummary: string
}

/**
 * Automatically determines the travel season from the itinerary's actual travel dates
 * (so shifting dates in Admin Studio shifts the entire Sanzo Wada palette!).
 */
export function detectSeasonFromBundle(bundle: ItineraryBundle): DetectedSeasonInfo {
  const monthCounts = new Map<number, number>()

  for (const day of bundle.days) {
    const iso = parseDisplayDateToIso(day.date)
    const parts = iso ? parseIsoParts(iso) : null
    if (parts) {
      monthCounts.set(parts.month, (monthCounts.get(parts.month) ?? 0) + 1)
    }
  }

  let dominantMonth: number | null = null
  let bestCount = 0
  for (const [m, count] of monthCounts.entries()) {
    if (count > bestCount) {
      bestCount = count
      dominantMonth = m
    }
  }

  if (dominantMonth !== null) {
    return {
      season: monthToSeason(dominantMonth),
      month: dominantMonth,
      dateSummary: bundle.tripMetadata.dateRange || bundle.days[0]?.date || '',
    }
  }

  // Fallback: inspect tripMetadata.season or dateRange keywords
  const text = `${bundle.tripMetadata.season} ${bundle.tripMetadata.dateRange}`.toLowerCase()
  if (/(spring|sakura|mar|apr|may)/.test(text)) {
    return { season: 'spring', month: 4, dateSummary: bundle.tripMetadata.dateRange }
  }
  if (/(summer|lavender|jun|jul|aug)/.test(text)) {
    return { season: 'summer', month: 7, dateSummary: bundle.tripMetadata.dateRange }
  }
  if (/(autumn|fall|koyo|maple|sep|oct|nov)/.test(text)) {
    return { season: 'autumn', month: 10, dateSummary: bundle.tripMetadata.dateRange }
  }

  return {
    season: 'winter',
    month: 2,
    dateSummary: bundle.tripMetadata.dateRange,
  }
}

export function normalizeSeasonMode(value: unknown): SeasonMode {
  if (
    value === 'auto' ||
    value === 'winter' ||
    value === 'spring' ||
    value === 'summer' ||
    value === 'autumn'
  ) {
    return value
  }
  return 'auto'
}

export interface ResolvedPaletteInfo {
  seasonMode: SeasonMode
  detectedSeason: DetectedSeasonInfo
  activeSeasonId: SeasonId
  activePalette: SeasonalPalette
}

/**
 * Resolves the active Sanzo Wada palette from the admin-configured themeSeasonMode
 * (defaulting to 'auto', which matches the itinerary's travel dates).
 */
export function resolveActivePalette(
  bundle: ItineraryBundle,
): ResolvedPaletteInfo {
  const detectedSeason = detectSeasonFromBundle(bundle)
  const seasonMode = normalizeSeasonMode(bundle.themeSeasonMode)
  const activeSeasonId: SeasonId =
    seasonMode === 'auto' ? detectedSeason.season : seasonMode
  return {
    seasonMode,
    detectedSeason,
    activeSeasonId,
    activePalette: SEASONAL_PALETTES[activeSeasonId],
  }
}

/**
 * Assigns each day a crisp, harmonious Sanzo Wada pigment from the active seasonal plate.
 */
export function getSeasonalDayColor(
  _day: ItineraryDay,
  dayIndex: number,
  palette: SeasonalPalette,
): string {
  return palette.dayColors[dayIndex % palette.dayColors.length]
}

/**
 * Converts a #RRGGBB hex into "r, g, b" for translucent CSS rgba() usage.
 */
export function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const num = Number.parseInt(full, 16)
  if (Number.isNaN(num)) return '18, 53, 78'
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  return `${r}, ${g}, ${b}`
}

function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  if (full.length !== 6) return null
  const num = Number.parseInt(full, 16)
  if (Number.isNaN(num)) return null
  const r = ((num >> 16) & 255) / 255
  const g = ((num >> 8) & 255) / 255
  const b = (num & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
  else if (max === g) h = ((b - r) / d + 2) * 60
  else h = ((r - g) / d + 4) * 60
  return { h, s, l }
}

function areColorsCloseInHue(hexA: string, hexB: string): boolean {
  const a = hexToHsl(hexA)
  const b = hexToHsl(hexB)
  if (!a || !b) return hexA.toLowerCase() === hexB.toLowerCase()
  const rawDiff = Math.abs(a.h - b.h)
  const hueDiff = Math.min(rawDiff, 360 - rawDiff)
  return a.s > 0.15 && b.s > 0.15 && hueDiff < 48
}

/**
 * Picks a crisp, high-contrast Sanzo Wada palette accent for the set-off time
 * that is visually distinct from both the day's transit-mode pigment (`dayColor`)
 * and the main body ink (`tokens.ink`).
 */
export function resolveSetOffTimeColor(
  palette: SeasonalPalette,
  dayColor: string,
): string {
  const { tokens } = palette
  const candidates = [
    tokens.primaryDeep,
    tokens.secondaryDeep,
    tokens.tertiaryDeep,
    tokens.botanicalDeep,
  ]
  for (const candidate of candidates) {
    if (!areColorsCloseInHue(candidate, dayColor)) {
      return candidate
    }
  }
  return tokens.primaryDeep
}

/**
 * Applies the active seasonal Sanzo Wada tokens as CSS custom properties on :root.
 */
export function applySeasonalThemeToDocument(palette: SeasonalPalette): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const t = palette.tokens

  root.style.setProperty('--wada-paper', t.paper)
  root.style.setProperty('--wada-surface', t.surface)
  root.style.setProperty('--wada-surface-strong', t.surfaceStrong)
  root.style.setProperty('--wada-surface-subtle', t.surfaceSubtle)
  root.style.setProperty('--wada-ink', t.ink)
  root.style.setProperty('--wada-ink-rgb', hexToRgbTuple(t.ink))
  root.style.setProperty('--wada-ink-soft', t.inkSoft)
  root.style.setProperty('--wada-ink-muted', t.inkMuted)
  root.style.setProperty('--wada-primary', t.primary)
  root.style.setProperty('--wada-primary-rgb', hexToRgbTuple(t.primary))
  root.style.setProperty('--wada-primary-deep', t.primaryDeep)
  root.style.setProperty('--wada-primary-soft', t.primarySoft)
  root.style.setProperty('--wada-secondary', t.secondary)
  root.style.setProperty('--wada-secondary-rgb', hexToRgbTuple(t.secondary))
  root.style.setProperty('--wada-secondary-deep', t.secondaryDeep)
  root.style.setProperty('--wada-secondary-soft', t.secondarySoft)
  root.style.setProperty('--wada-tertiary', t.tertiary)
  root.style.setProperty('--wada-tertiary-rgb', hexToRgbTuple(t.tertiary))
  root.style.setProperty('--wada-tertiary-deep', t.tertiaryDeep)
  root.style.setProperty('--wada-tertiary-soft', t.tertiarySoft)
  root.style.setProperty('--wada-botanical', t.botanical)
  root.style.setProperty('--wada-botanical-rgb', hexToRgbTuple(t.botanical))
  root.style.setProperty('--wada-botanical-deep', t.botanicalDeep)
  root.style.setProperty('--wada-botanical-soft', t.botanicalSoft)
  root.style.setProperty('--wada-accent5', t.accent5)
  root.style.setProperty('--wada-border', t.border)
  root.style.setProperty('--wada-border-strong', t.borderStrong)
}
