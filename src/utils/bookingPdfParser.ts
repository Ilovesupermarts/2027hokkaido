import type { BookingCurrency } from '../types/itinerary'
import { formatBookingCost, getCurrencySymbol } from './bookingCost'

export interface ParsedPdfCost {
  amount: number
  currency: BookingCurrency
}

export interface ParsedSinglePdfBooking {
  rooms: string[]
  cost: ParsedPdfCost | null
  /** True when the PDF had readable text (false for scanned image-only PDFs). */
  hasReadableText: boolean
}

export interface CombinedPdfBookingResult {
  rooms: string[]
  cost: string | null
  costCurrency: BookingCurrency | null
  totalAmount: number | null
  pdfCount: number
  readablePdfCount: number
  /** Non-empty when PDFs had costs in more than one currency that couldn't be summed together. */
  mixedCurrencyNote?: string
}

interface MoneyCandidate {
  amount: number
  currency: BookingCurrency
  lineIndex: number
  line: string
  score: number
  isApprox: boolean
  isGrandTotal: boolean
  isRoomPrice: boolean
  isExcluded: boolean
}

const GRAND_TOTAL_RE =
  /\b(?:grand\s+total|total\s+(?:price|cost|amount|charged|paid|payable|due|payment|rate|stay|for\s+\d+\s+(?:rooms?|nights?))|amount\s+(?:paid|charged|due|payable)|final\s+(?:price|total|amount)|balance\s+due|you\s+(?:paid|pay|will\s+pay)|payment\s+(?:amount|total)|total\s*(?:\(|:|$))\b|(?:合計料金|宿泊料金合計|お支払い(?:合計|金額|総額)?|ご請求(?:金額|額)|総額|合計金額|合計)\s*[：:¥￥\d]/i

const SUBTOTAL_OR_ROOM_PRICE_RE =
  /\b(?:room\s+\d+\s*(?:price|cost|rate|subtotal|total)?|room\s+(?:rate|price|charge|subtotal)|subtotal)\b|(?:部屋料金|室料|客室料金)/i

const EXCLUDED_MONEY_RE =
  /\b(?:cancel(?:lation)?\s+fee|penalty|deposit|damage|security|parking|breakfast\s+(?:fee|charge)|extra\s+bed|resort\s+fee|city\s+tax|local\s+tax|accommodation\s+tax|bathing\s+tax|onsen\s+tax|hot\s+spring\s+tax|service\s+charge|taxes?\s*(?:and|&)\s*fees?|tax\s+only|discount|saved?|you\s+save|coupon|promo|voucher|cashback|reward|points|per\s+night|\/\s*night|nightly\s+rate|avg\.?\s*per\s+night)\b|(?:キャンセル料|取消料|入湯税|宿泊税|駐車(?:場)?料金|割引|クーポン|ポイント|1泊あたり|税込内訳)/i

const APPROX_PREFIX_RE =
  /(?:approx\.?|approximately|about|est\.?|estimated|≈|~|converted|equivalent)\s*$/i

const ROOM_TYPE_LABEL_RE =
  /^(?:room\s+type|room\s+category|room\s+name|room\s+booked|room\s+details?|accommodation\s+type|unit\s+type|客室タイプ|お部屋タイプ|部屋タイプ|客室名|お部屋名|ルームタイプ)\s*[：:]\s*(.*)$/i

const NUMBERED_ROOM_HEADER_RE =
  /^(?:room\s*#?\s*(\d+)|(\d+)\s*(?:部屋目|室目))\s*(?:[：:\-–—|]\s*(.*))?$/i

const QUANTITY_PREFIX_RE =
  /^(\d{1,2})\s*[x×]\s+(.+)$/i

const QUANTITY_SUFFIX_RE =
  /^(.+?)\s*[x×]\s*(\d{1,2})\b(?:\s*rooms?)?$/i

const ROOM_COUNT_PATTERNS: RegExp[] = [
  /\b(?:number\s+of\s+rooms?|no\.?\s*of\s+rooms?|total\s+rooms?|rooms?\s+booked)\s*[：:]?\s*(\d{1,2})\b/i,
  /\b(\d{1,2})\s+rooms?\b(?:\s*[,·/|]\s*\d+\s+(?:adults?|guests?|nights?|people))?/i,
  /(?:部屋数|客室数|予約室数)\s*[：:]?\s*(\d{1,2})\s*(?:室|部屋)?/i,
  /(\d{1,2})\s*(?:室|部屋)\b/,
]

const ROOM_KEYWORD_RE =
  /\b(?:twin|double|single|triple|quad(?:ruple)?|king|queen|family|deluxe|superior|standard|executive|moderate|economy|comfort|compact|corner|suite|studio|junior\s+suite|japanese[\s-]*style|japanese[\s-]*western|western[\s-]*style|tatami|futon|villa|cottage|bungalow|loft|penthouse|cabin|capsule|dormitory|semi[\s-]*double|hollywood\s+twin|connecting\s+room)\b|(?:ツイン|ダブル|シングル|トリプル|フォース|キング|クイーン|セミダブル|デラックス|スーペリア|スタンダード|和室|洋室|和洋室|スイート|コテージ|ヴィラ|禁煙ルーム|喫煙ルーム)/i

const ROOM_BOILERPLATE_RE =
  /\b(?:free\s+cancel|non[\s-]*refundable|cancellation\s+policy|check[\s-]*in\s+time|check[\s-]*out\s+time|special\s+request|please\s+note|terms\s+and\s+conditions|booking\s+(?:id|number|reference|confirmation)|confirmation\s+(?:number|code)|pin\s+code|hotel\s+address|phone|telephone|email|website|customer\s+service|help\s+center|pay\s+at\s+the\s+property|payment\s+details?|price\s+summary|price\s+breakdown|guest\s+name|lead\s+guest|booked\s+by|property\s+policies|important\s+information|smoking\s+policy|children\s+policy|pet\s+policy|additional\s+charges?|room\s+service|front\s+desk|shuttle\s+bus)\b|(?:キャンセルポリシー|お支払い方法|ご予約番号|予約番号|チェックイン時刻|チェックアウト時刻|注意事項|ご案内|お問い合わせ|電話番号|住所)/i

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanRoomTypeText(raw: string): string {
  let cleaned = normalizeWhitespace(raw)
  // Strip leading bullets or numbering like "• ", "- ", "1. ", "Room 1: "
  cleaned = cleaned
    .replace(/^[•·▪▸\-–—*]+\s*/, '')
    .replace(/^Room\s*#?\s*\d+\s*[：:\-–—]\s*/i, '')
    .replace(/^\d{1,2}\s*[x×]\s+/i, '')
  // Remove trailing price snippets or guest/night counts that sometimes share the same table row
  cleaned = cleaned
    .replace(
      /\s*(?:[|·•]\s*)?(?:S\$|SG\$|SGD|¥|￥|JPY)\s*[\d,]+(?:\.\d{1,2})?.*$/i,
      '',
    )
    .replace(/\s*[\d,]+(?:\.\d{1,2})?\s*(?:SGD|JPY|円|yen)\b.*$/i, '')
    .replace(/\s*[-–—|·]\s*(?:free\s+cancellation|non[\s-]*refundable|pay\s+later|pay\s+now).*$/i, '')
    .replace(/\s*\(\s*\d+\s*(?:adults?|guests?|persons?|people|名)[^)]*\)\s*$/i, '')
    .replace(/\s*[|·•,;:]+$/, '')
    .trim()

  if (cleaned.length > 90) {
    cleaned = cleaned.slice(0, 90).trim()
  }
  return cleaned
}

function isPlausibleRoomType(candidate: string): boolean {
  const text = candidate.trim()
  if (text.length < 3 || text.length > 90) return false
  if (/^\d[\d\s,.:/-]*$/.test(text)) return false
  if (ROOM_BOILERPLATE_RE.test(text)) return false
  // Avoid lines that are purely a date, email, URL, or guest count
  if (/@|https?:\/\//i.test(text)) return false
  if (/^\d+\s*(?:adults?|children|kids?|guests?|nights?|rooms?)(?:\s*[,·&]\s*\d+\s*(?:adults?|children|kids?|guests?|nights?|rooms?))*$/i.test(text)) {
    return false
  }
  return true
}

function detectExplicitRoomCount(lines: string[]): number | null {
  for (const line of lines) {
    // Skip policy lines like "Up to 5 rooms" or "Maximum 3 rooms per booking"
    if (/\b(?:up\s+to|max(?:imum)?|more\s+than|at\s+least)\s+\d+\s+rooms?\b/i.test(line)) {
      continue
    }
    for (const pattern of ROOM_COUNT_PATTERNS) {
      const m = pattern.exec(line)
      if (!m) continue
      const n = Number.parseInt(m[1], 10)
      if (Number.isInteger(n) && n >= 1 && n <= 12) {
        return n
      }
    }
  }
  return null
}

function extractRoomsFromLines(lines: string[]): string[] {
  const explicitCount = detectExplicitRoomCount(lines)

  // Strategy 1: Explicit numbered room blocks ("Room 1: ...", "Room 2: ...", or "Room 1" followed by room type)
  const numberedRooms = new Map<number, string>()
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const match = NUMBERED_ROOM_HEADER_RE.exec(line)
    if (!match) continue
    const roomNum = Number.parseInt(match[1] ?? match[2] ?? '', 10)
    if (!Number.isInteger(roomNum) || roomNum < 1 || roomNum > 12) continue

    const inlineRemainder = match[3]?.trim() ?? ''
    if (inlineRemainder) {
      const cleaned = cleanRoomTypeText(inlineRemainder)
      if (isPlausibleRoomType(cleaned)) {
        numberedRooms.set(roomNum, cleaned)
        continue
      }
    }

    // Look ahead up to 5 lines for an explicit "Room Type:" label or plausible room type line
    for (let look = 1; look <= 5 && i + look < lines.length; look += 1) {
      const nextLine = lines[i + look]
      if (NUMBERED_ROOM_HEADER_RE.test(nextLine)) break
      const labelMatch = ROOM_TYPE_LABEL_RE.exec(nextLine)
      if (labelMatch) {
        const val = labelMatch[1]?.trim() || lines[i + look + 1]?.trim() || ''
        const cleaned = cleanRoomTypeText(val)
        if (isPlausibleRoomType(cleaned)) {
          numberedRooms.set(roomNum, cleaned)
          break
        }
      }
      const cleaned = cleanRoomTypeText(nextLine)
      if (isPlausibleRoomType(cleaned) && ROOM_KEYWORD_RE.test(cleaned)) {
        numberedRooms.set(roomNum, cleaned)
        break
      }
    }
  }

  if (numberedRooms.size > 0) {
    const ordered = [...numberedRooms.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => val)
    if (explicitCount && explicitCount > ordered.length && ordered.length === 1) {
      return Array.from({ length: explicitCount }, () => ordered[0])
    }
    return ordered
  }

  // Strategy 2: Quantity-prefixed or quantity-suffixed room lines ("2 x Deluxe Twin Room", "1 × Double Room")
  const qtyRooms: string[] = []
  for (const line of lines) {
    if (ROOM_BOILERPLATE_RE.test(line)) continue
    let qty = 0
    let candidate = ''
    const pref = QUANTITY_PREFIX_RE.exec(line)
    if (pref) {
      qty = Number.parseInt(pref[1], 10)
      candidate = pref[2]
    } else {
      const suff = QUANTITY_SUFFIX_RE.exec(line)
      if (suff) {
        qty = Number.parseInt(suff[2], 10)
        candidate = suff[1]
      }
    }
    if (qty >= 1 && qty <= 12 && candidate) {
      const cleaned = cleanRoomTypeText(candidate)
      if (isPlausibleRoomType(cleaned) && (ROOM_KEYWORD_RE.test(cleaned) || /\broom\b|室|ルーム/i.test(cleaned))) {
        for (let q = 0; q < qty; q += 1) qtyRooms.push(cleaned)
      }
    }
  }
  if (qtyRooms.length > 0) {
    return qtyRooms
  }

  // Strategy 3: Explicit "Room Type:" / "客室タイプ:" labeled lines
  const labeledRooms: string[] = []
  for (let i = 0; i < lines.length; i += 1) {
    const match = ROOM_TYPE_LABEL_RE.exec(lines[i])
    if (!match) continue
    let rawVal = match[1]?.trim() ?? ''
    if (!rawVal && i + 1 < lines.length) {
      rawVal = lines[i + 1].trim()
    }
    if (!rawVal) continue

    const pref = QUANTITY_PREFIX_RE.exec(rawVal)
    if (pref) {
      const qty = Number.parseInt(pref[1], 10)
      const cleaned = cleanRoomTypeText(pref[2])
      if (qty >= 1 && qty <= 12 && isPlausibleRoomType(cleaned)) {
        for (let q = 0; q < qty; q += 1) labeledRooms.push(cleaned)
        continue
      }
    }

    const cleaned = cleanRoomTypeText(rawVal)
    if (isPlausibleRoomType(cleaned)) {
      labeledRooms.push(cleaned)
    }
  }

  if (labeledRooms.length > 0) {
    if (explicitCount && explicitCount > labeledRooms.length && labeledRooms.length === 1) {
      return Array.from({ length: explicitCount }, () => labeledRooms[0])
    }
    return labeledRooms
  }

  // Strategy 4: Fallback scan for standalone room-type lines matching strong room keywords
  const keywordMatches: string[] = []
  const seen = new Set<string>()
  for (const line of lines) {
    if (ROOM_BOILERPLATE_RE.test(line)) continue
    if (!ROOM_KEYWORD_RE.test(line)) continue
    const cleaned = cleanRoomTypeText(line)
    if (!isPlausibleRoomType(cleaned)) continue
    // Require either the word "room"/"suite"/"villa"/Japanese room suffix or a compact room-name line
    const looksLikeRoomHeading =
      /\b(?:room|suite|studio|villa|cottage|bungalow|loft|cabin|twin|double|triple|king|queen)\b|和室|洋室|和洋室|ツイン|ダブル|シングル|トリプル|スイート|ルーム/i.test(
        cleaned,
      )
    if (!looksLikeRoomHeading) continue
    // Skip long prose sentences (more than 10 words with sentence punctuation)
    if (cleaned.split(/\s+/).length > 10 && /[.!?。]/.test(cleaned)) continue
    const key = cleaned.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      keywordMatches.push(cleaned)
    }
  }

  if (keywordMatches.length > 0) {
    if (explicitCount && explicitCount > keywordMatches.length && keywordMatches.length === 1) {
      return Array.from({ length: explicitCount }, () => keywordMatches[0])
    }
    // Cap fallback guesses to explicitCount (if known) or 1 so random amenity mentions don't create bogus rooms
    const cap = explicitCount ?? 1
    return keywordMatches.slice(0, cap)
  }

  return []
}

interface RawMoneyMatch {
  amount: number
  currency: BookingCurrency
  index: number
  isApprox: boolean
}

function extractMoneyMatchesFromLine(
  line: string,
  allowBareDollarAsSgd: boolean,
): RawMoneyMatch[] {
  const matches: RawMoneyMatch[] = []
  const seenSpans: [number, number][] = []

  const addMatch = (
    start: number,
    end: number,
    numStr: string,
    currency: BookingCurrency,
  ) => {
    for (const [s, e] of seenSpans) {
      if (start < e && end > s) return
    }
    const numeric = Number(numStr.replace(/,/g, ''))
    if (!Number.isFinite(numeric) || numeric <= 0) return
    // Ignore unrealistically tiny JPY values (< 500 yen) or huge ID numbers (> 50M yen / > 500k SGD)
    if (currency === 'JPY' && (numeric < 500 || numeric > 50_000_000)) return
    if (currency === 'SGD' && (numeric < 5 || numeric > 500_000)) return
    // Ignore negative/discount amounts immediately preceded by '-' or '−'
    const prefix = line.slice(Math.max(0, start - 24), start)
    if (/[-−]\s*$/.test(prefix)) return
    const isApprox =
      APPROX_PREFIX_RE.test(prefix) ||
      (/\([^)]*$/.test(prefix) && /\b(?:approx|about|est|≈|~)/i.test(prefix))
    seenSpans.push([start, end])
    matches.push({ amount: numeric, currency, index: start, isApprox })
  }

  const patterns: { re: RegExp; currency: BookingCurrency }[] = [
    // SGD prefixes: S$480.50, SG$ 480, SGD 480.50
    {
      re: /\b(?:S\$|SG\$|SGD)\s*([\d,]+(?:\.\d{1,2})?)\b/gi,
      currency: 'SGD',
    },
    // SGD suffix: 480.50 SGD
    {
      re: /\b([\d,]+(?:\.\d{1,2})?)\s*(?:SGD|S\$)\b/gi,
      currency: 'SGD',
    },
    // JPY prefixes: ¥68,500, ￥68,500, JPY 68,500
    {
      re: /(?:¥|￥|\bJPY)\s*([\d,]+(?:\.\d{1,2})?)\b/gi,
      currency: 'JPY',
    },
    // JPY suffixes: 68,500 JPY, 68,500円, 68,500 yen
    {
      re: /\b([\d,]+(?:\.\d{1,2})?)\s*(?:JPY|円|yen\b)/gi,
      currency: 'JPY',
    },
  ]

  if (allowBareDollarAsSgd) {
    patterns.push({
      re: /(?<![A-Za-z])\$([\d,]+(?:\.\d{1,2})?)\b/g,
      currency: 'SGD',
    })
  }

  for (const { re, currency } of patterns) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(line)) !== null) {
      addMatch(m.index, m.index + m[0].length, m[1], currency)
    }
  }

  return matches
}

function extractCostFromLines(
  lines: string[],
  roomCount: number,
): ParsedPdfCost | null {
  const fullText = lines.join('\n')
  const allowBareDollarAsSgd =
    /\b(?:SGD|Singapore\s+Dollar)\b/i.test(fullText) &&
    !/\b(?:USD|US\$|AUD|A\$|HKD|HK\$|CAD|NZD)\b/i.test(fullText)

  const candidates: MoneyCandidate[] = []

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const prevLine = i > 0 ? lines[i - 1] : ''
    const moneyMatches = extractMoneyMatchesFromLine(line, allowBareDollarAsSgd)
    if (moneyMatches.length === 0) continue

    const isExcluded = EXCLUDED_MONEY_RE.test(line)
    const isGrandTotal =
      !isExcluded &&
      (GRAND_TOTAL_RE.test(line) ||
        (GRAND_TOTAL_RE.test(prevLine) &&
          extractMoneyMatchesFromLine(prevLine, allowBareDollarAsSgd).length === 0))
    const isRoomPrice =
      !isExcluded &&
      !isGrandTotal &&
      (SUBTOTAL_OR_ROOM_PRICE_RE.test(line) ||
        NUMBERED_ROOM_HEADER_RE.test(line) ||
        QUANTITY_PREFIX_RE.test(line) ||
        ROOM_TYPE_LABEL_RE.test(line) ||
        (NUMBERED_ROOM_HEADER_RE.test(prevLine) &&
          extractMoneyMatchesFromLine(prevLine, allowBareDollarAsSgd).length === 0))

    for (const m of moneyMatches) {
      let score = 0
      if (isGrandTotal) score += 100
      if (isRoomPrice) score += 45
      if (isExcluded) score -= 90
      if (m.isApprox) score -= 25
      if (/\b(?:paid|charged|billed|final)\b|お支払い|合計料金/i.test(line)) {
        score += 20
      }
      // Slightly prefer totals that appear later in the document (summary section)
      score += (i / Math.max(1, lines.length)) * 8

      candidates.push({
        amount: m.amount,
        currency: m.currency,
        lineIndex: i,
        line,
        score,
        isApprox: m.isApprox,
        isGrandTotal,
        isRoomPrice,
        isExcluded,
      })
    }
  }

  if (candidates.length === 0) return null

  // 1. Prefer an explicit Grand Total line if present
  const grandTotals = candidates
    .filter((c) => c.isGrandTotal && !c.isExcluded)
    .sort((a, b) => b.score - a.score || b.amount - a.amount)

  if (grandTotals.length > 0) {
    // If multiple non-approx totals share the top score, pick the highest (e.g. tax-inclusive grand total)
    const best = grandTotals[0]
    return { amount: best.amount, currency: best.currency }
  }

  // 2. If there is no grand total, check if individual per-room prices exist and sum them!
  const roomPrices = candidates.filter(
    (c) => c.isRoomPrice && !c.isExcluded && !c.isApprox,
  )
  if (roomPrices.length >= 2) {
    // Group by dominant currency and sum distinct lines
    const byCurrency = new Map<BookingCurrency, MoneyCandidate[]>()
    for (const rp of roomPrices) {
      const list = byCurrency.get(rp.currency) ?? []
      // Avoid summing two prices from the exact same line
      if (!list.some((existing) => existing.lineIndex === rp.lineIndex)) {
        list.push(rp)
        byCurrency.set(rp.currency, list)
      }
    }
    let bestGroup: MoneyCandidate[] = []
    for (const list of byCurrency.values()) {
      if (list.length > bestGroup.length) bestGroup = list
    }
    if (bestGroup.length >= 2 && (roomCount <= 1 || bestGroup.length <= roomCount + 1)) {
      const sum = bestGroup.reduce((acc, item) => acc + item.amount, 0)
      return { amount: sum, currency: bestGroup[0].currency }
    }
  }

  // 3. Fallback: pick the best non-excluded money amount (favoring largest non-approx amount)
  const usable = candidates
    .filter((c) => !c.isExcluded)
    .sort((a, b) => {
      if (a.isApprox !== b.isApprox) return a.isApprox ? 1 : -1
      if (Math.abs(b.score - a.score) > 10) return b.score - a.score
      return b.amount - a.amount
    })

  if (usable.length > 0) {
    return { amount: usable[0].amount, currency: usable[0].currency }
  }

  return null
}

/**
 * Parses visual text lines extracted from a single hotel booking confirmation PDF
 * to detect room type(s) and total cost (S$ / ¥).
 */
export function parseHotelBookingPdfLines(
  rawLines: readonly string[],
): ParsedSinglePdfBooking {
  const lines = rawLines.map(normalizeWhitespace).filter(Boolean)
  const totalChars = lines.reduce((sum, l) => sum + l.length, 0)
  const hasReadableText = totalChars >= 12
  if (!hasReadableText) {
    return { rooms: [], cost: null, hasReadableText: false }
  }

  const rooms = extractRoomsFromLines(lines)
  const cost = extractCostFromLines(lines, rooms.length)
  return { rooms, cost, hasReadableText: true }
}

function formatPlainCostNumber(amount: number, currency: BookingCurrency): string {
  const rounded = Math.round(amount * 100) / 100
  const hasFraction = Math.abs(rounded - Math.trunc(rounded)) > 1e-9
  if (currency === 'JPY') {
    return Math.round(rounded).toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
  }
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })
}

/**
 * Combines parsed results across 1 or more uploaded booking PDFs:
 * - Collects all rooms in order across every PDF.
 * - Sums costs across all uploaded PDFs (grouping by currency if mixed).
 */
export function combineParsedHotelPdfs(
  parsedPdfs: readonly ParsedSinglePdfBooking[],
): CombinedPdfBookingResult {
  const rooms: string[] = []
  const sumsByCurrency: Record<BookingCurrency, { sum: number; count: number }> = {
    SGD: { sum: 0, count: 0 },
    JPY: { sum: 0, count: 0 },
  }

  let readablePdfCount = 0
  for (const pdf of parsedPdfs) {
    if (pdf.hasReadableText) readablePdfCount += 1
    rooms.push(...pdf.rooms)
    if (pdf.cost) {
      sumsByCurrency[pdf.cost.currency].sum += pdf.cost.amount
      sumsByCurrency[pdf.cost.currency].count += 1
    }
  }

  const activeCurrencies = (['SGD', 'JPY'] as const).filter(
    (code) => sumsByCurrency[code].count > 0,
  )

  let cost: string | null = null
  let costCurrency: BookingCurrency | null = null
  let totalAmount: number | null = null
  let mixedCurrencyNote: string | undefined

  if (activeCurrencies.length === 1) {
    const code = activeCurrencies[0]
    totalAmount = Math.round(sumsByCurrency[code].sum * 100) / 100
    costCurrency = code
    cost = formatPlainCostNumber(totalAmount, code)
  } else if (activeCurrencies.length > 1) {
    // Pick the currency with more PDFs (defaulting to SGD on tie) and note the other currency
    const sorted = [...activeCurrencies].sort(
      (a, b) => sumsByCurrency[b].count - sumsByCurrency[a].count,
    )
    const primary = sorted[0]
    const secondary = sorted[1]
    totalAmount = Math.round(sumsByCurrency[primary].sum * 100) / 100
    costCurrency = primary
    cost = formatPlainCostNumber(totalAmount, primary)
    const secondaryFormatted =
      formatBookingCost({
        cost: formatPlainCostNumber(sumsByCurrency[secondary].sum, secondary),
        costCurrency: secondary,
      }) ?? `${getCurrencySymbol(secondary)}${sumsByCurrency[secondary].sum}`
    mixedCurrencyNote = `Other PDF(s) were in ${secondary} (${secondaryFormatted}) and were not added into the ${primary} total.`
  }

  return {
    rooms,
    cost,
    costCurrency,
    totalAmount,
    pdfCount: parsedPdfs.length,
    readablePdfCount,
    mixedCurrencyNote,
  }
}
