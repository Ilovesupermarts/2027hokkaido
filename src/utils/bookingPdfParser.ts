import type { BookingCurrency } from '../types/itinerary'
import { formatBookingCost, getCurrencySymbol } from './bookingCost'

export interface PdfTextCell {
  text: string
  x?: number
  endX?: number
}

export interface PdfTextLine {
  text: string
  cells: PdfTextCell[]
}

export interface ParseHotelBookingOptions {
  /** Accommodation name, used to prevent hotel names (e.g. "Hotel Villa ...") from matching as a room type. */
  hotelName?: string
}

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
  /\b(?:grand\s+total|total\s+(?:price|cost|amount|charged|paid|payable|due|payment|rate|stay|for\s+\d+\s+(?:rooms?|nights?))|amount\s+(?:paid|charged|due|payable)|final\s+(?:price|total|amount)|balance\s+due|you\s+(?:paid|pay|will\s+pay)|payment\s+(?:amount|total)|prepay\s+online|total\s*(?:\(|:|$))\b|(?:合計料金|宿泊料金合計|お支払い(?:合計|金額|総額)?|ご請求(?:金額|額)|総額|合計金額|合計)(?:\s*[（(][^）)]*[）)])?/i

const SUBTOTAL_OR_ROOM_PRICE_RE =
  /\b(?:room\s+\d+\s*(?:price|cost|rate|subtotal|total)?|room\s+(?:rate|price|charge|subtotal)|subtotal)\b|(?:部屋料金|室料|客室料金)/i

const EXCLUDED_MONEY_RE =
  /\b(?:cancel(?:lation)?\s+fee|penalty|deposit|damage|security|parking|breakfast\s+(?:fee|charge)|extra\s+bed|resort\s+fee|city\s+tax|local\s+tax|accommodation\s+tax|bathing\s+tax|onsen\s+tax|hot\s+spring\s+tax|service\s+charge|taxes?\s*(?:and|&)\s*fees?|tax\s+only|vat|gst|includes?:?\s*(?:vat|tax)|discount|saved?|you\s+save|coupon|promo|voucher|cashback|reward|points|per\s+night|\/\s*night|nightly\s+rate|avg\.?\s*per\s+night)\b|(?:キャンセル料|取消料|入湯税|宿泊税|駐車(?:場)?料金|割引|適用済みクーポン|クーポン|ポイント(?:付与対象額|・楽天ペイ|残高)?|税抜|1泊あたり|税込内訳)/i

const APPROX_PREFIX_RE =
  /(?:approx\.?|approximately|about|est\.?|estimated|≈|~|converted|equivalent)\s*$/i

const ROOM_TYPE_CELL_LABEL_RE =
  /^(?:room\s+type|room\s+category|room\s+name|room\s+booked|room\s+details?|accommodation\s+type|unit\s+type|客室タイプ|お部屋タイプ|部屋タイプ|客室名|お部屋名|ルームタイプ)\s*[：:]?$/i

const ROOM_TYPE_LABEL_RE =
  /^(?:room\s+type|room\s+category|room\s+name|room\s+booked|room\s+details?|accommodation\s+type|unit\s+type|客室タイプ|お部屋タイプ|部屋タイプ|客室名|お部屋名|ルームタイプ)\s*[：:]\s*(.*)$/i

const ROOM_TYPE_SPACE_LABEL_RE =
  /^(?:客室タイプ|お部屋タイプ|部屋タイプ|客室名|お部屋名|ルームタイプ)\s+(.+)$/i

const ADJACENT_FIELD_CUT_RE =
  /\s+(?:(?:食事条件|食事|人数・部屋数|人数|部屋数|宿泊プラン|チェックイン|チェックアウト|宿泊代表者|お支払い|キャンセル)|(?:Meals|Occupancy|Guest\s+names?|Room\s+info|Price\s+details|Check-?in|Check-?out)\b).*$/i

const NUMBERED_ROOM_HEADER_RE =
  /^(?:room\s*#?\s*(\d+)|(\d+)\s*(?:部屋目|室目))\s*(?:[：:\-–—|]\s*(.*))?$/i

const QUANTITY_PREFIX_RE = /^(\d{1,2})\s*[x×]\s+(.+)$/i

const QUANTITY_SUFFIX_RE = /^(.+?)\s*[x×]\s*(\d{1,2})\b(?:\s*rooms?)?$/i

const ROOM_COUNT_CELL_LABEL_RE =
  /^(?:number\s+of\s+rooms?|no\.?\s*of\s+rooms?|total\s+rooms?|rooms?(?:\s+booked)?|部屋数|客室数|予約室数|人数[・/]部屋数(?:\s*[/／]\s*食事)?)$/i

const ROOM_COUNT_PATTERNS: RegExp[] = [
  /\b(?:number\s+of\s+rooms?|no\.?\s*of\s+rooms?|total\s+rooms?|rooms?\s+booked)\s*[：:]?\s*(\d{1,2})\b/i,
  /\b(\d{1,2})\s+rooms?\b(?:\s*[,·/|]\s*\d+\s+(?:adults?|guests?|nights?|people))?/i,
  /(?:部屋数|客室数|予約室数)\s*[：:]?\s*(\d{1,2})\s*(?:室|部屋)?/i,
  /(\d{1,2})\s*(?:室|部屋)/,
]

const ROOM_KEYWORD_RE =
  /\b(?:twin|double|single|triple|quad(?:ruple)?|king|queen|family|deluxe|superior|standard|executive|moderate|economy|comfort|compact|corner|suite|studio|junior\s+suite|japanese[\s-]*style|japanese[\s-]*western|western[\s-]*style|tatami|futon|villa|cottage|bungalow|loft|penthouse|cabin|capsule|dormitory|semi[\s-]*double|hollywood\s+twin|connecting\s+room)\b|(?:ツイン(?:ルーム)?|ダブル(?:ルーム)?|シングル(?:ルーム)?|トリプル(?:ルーム)?|フォース|キング|クイーン|セミダブル|デラックス|スーペリア|スタンダード|和室|洋室|和洋室|スイート|コテージ|ヴィラ|禁煙ルーム|喫煙ルーム)/i

const PROPERTY_NAME_RE =
  /\b(?:hotel|ryokan|hostel|inn|resort|motel|lodge|guesthouse|apart-?hotel|sparesort)\b|(?:ホテル|旅館|スパリゾート|別邸|旅籠|民宿|天然温泉)/i

const ADDRESS_OR_CONTACT_RE =
  /〒\d{3}|\b(?:chome|ward|ku,|shi,|japan|hokkaido|tokyo|hakodate|otaru|sapporo|furano|chuo|minato|shinjuku)\b|\b(?:address|phone|tel|fax)\s*[：:]|\+\d{1,3}-\d/i

const ROOM_BOILERPLATE_RE =
  /\b(?:free\s+cancel|non[\s-]*refundable|cancellation\s+policy|check[\s-]*in\s+time|check[\s-]*out\s+time|special\s+request|please\s+note|terms\s+and\s+conditions|booking\s+(?:id|number|reference|confirmation)|confirmation\s+(?:number|code)|pin\s+code|hotel\s+address|phone|telephone|email|website|customer\s+service|help\s+center|pay\s+at\s+the\s+property|payment\s+details?|price\s+details?|price\s+summary|price\s+breakdown|guest\s+names?|lead\s+guest|booked\s+by|property\s+policies|important\s+information|smoking\s+policy|children\s+policy|pet\s+policy|additional\s+charges?|room\s+service|room\s+amenities|room\s+info|occupancy|meals|no\s+meals|front\s+desk|shuttle\s+bus|can\s+accommodate|single\s+beds?|double\s+beds?|queen\s+beds?|king\s+beds?)\b|(?:キャンセルポリシー|お支払い方法|お支払い明細|お支払い詳細|ご予約番号|予約番号|チェックイン時刻|チェックアウト時刻|注意事項|ご案内|お問い合わせ|電話番号|住所|宿泊詳細|宿泊プラン|食事条件|朝食なし|夕食なし|現地決済|獲得予定)/i

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeTokenComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function toStructuredLines(
  rawLines: readonly (string | PdfTextLine)[],
): PdfTextLine[] {
  const out: PdfTextLine[] = []
  for (const entry of rawLines) {
    if (typeof entry === 'string') {
      const trimmed = entry.replace(/\u00A0/g, ' ').trim()
      if (!trimmed) continue
      const splitCells = trimmed
        .split(/\t+|\s{2,}/)
        .map((c) => normalizeWhitespace(c))
        .filter(Boolean)
      const fullText = normalizeWhitespace(trimmed)
      out.push({
        text: fullText,
        cells: (splitCells.length > 0 ? splitCells : [fullText]).map((text) => ({
          text,
        })),
      })
    } else {
      const cells = entry.cells
        .map((c) => ({ ...c, text: normalizeWhitespace(c.text) }))
        .filter((c) => Boolean(c.text))
      const text = normalizeWhitespace(
        entry.text || cells.map((c) => c.text).join(' '),
      )
      if (!text) continue
      out.push({
        text,
        cells: cells.length > 0 ? cells : [{ text }],
      })
    }
  }
  return out
}

function looksLikeHotelOrPropertyName(
  candidate: string,
  hotelName?: string,
): boolean {
  if (PROPERTY_NAME_RE.test(candidate)) return true
  if (ADDRESS_OR_CONTACT_RE.test(candidate)) return true

  const normHotel = hotelName ? normalizeTokenComparison(hotelName) : ''
  const normCand = normalizeTokenComparison(candidate)
  if (normHotel.length >= 4 && normCand.length >= 4) {
    if (normHotel.includes(normCand) || normCand.includes(normHotel)) {
      return true
    }
    const hotelTokens = new Set(
      normHotel.split(' ').filter((t) => t.length >= 3),
    )
    const candTokens = normCand.split(' ').filter((t) => t.length >= 3)
    if (hotelTokens.size >= 2 && candTokens.length >= 2) {
      const overlap = candTokens.filter((t) => hotelTokens.has(t)).length
      if (overlap / candTokens.length >= 0.6) return true
    }
  }

  return false
}

function cleanRoomTypeText(raw: string): string {
  let cleaned = normalizeWhitespace(raw)
  cleaned = cleaned
    .replace(/^[•·▪▸\-–—*]+\s*/, '')
    .replace(/^Room\s*#?\s*\d+\s*[：:\-–—]\s*/i, '')
    .replace(
      /^(?:room\s+type|room\s+category|room\s+name|room\s+booked|room\s+details?|客室タイプ|お部屋タイプ|部屋タイプ|客室名|お部屋名|ルームタイプ)\s*[：:]?\s*/i,
      '',
    )
    .replace(/^\d{1,2}\s*[x×]\s+/i, '')
    .replace(ADJACENT_FIELD_CUT_RE, '')
    .replace(
      /\s*(?:[|·•]\s*)?(?:S\$|SG\$|SGD|¥|￥|JPY)\s*[\d,]+(?:\.\d{1,2})?.*$/i,
      '',
    )
    .replace(/\s*[\d,]+(?:\.\d{1,2})?\s*(?:SGD|JPY|円|yen)\b.*$/i, '')
    .replace(
      /\s*[-–—|·]\s*(?:free\s+cancellation|non[\s-]*refundable|pay\s+later|pay\s+now).*$/i,
      '',
    )
    .replace(/\s*\(\s*\d+\s*(?:adults?|guests?|persons?|people|名)[^)]*\)\s*$/i, '')
    .replace(/\s*[|·•,;:]+$/, '')
    .trim()

  if (cleaned.length > 90) {
    cleaned = cleaned.slice(0, 90).trim()
  }
  return cleaned
}

function isPlausibleRoomType(
  candidate: string,
  hotelName?: string,
): boolean {
  const text = candidate.trim()
  if (text.length < 3 || text.length > 90) return false
  if (/^\d[\d\s,.:/-]*$/.test(text)) return false
  if (ROOM_BOILERPLATE_RE.test(text)) return false
  if (looksLikeHotelOrPropertyName(text, hotelName)) return false
  if (/@|https?:\/\//i.test(text)) return false
  if (
    /^\d+\s*(?:adults?|children|kids?|guests?|nights?|rooms?|single\s+beds?|double\s+beds?|beds?)(?:\s*[,·&]\s*\d+\s*(?:adults?|children|kids?|guests?|nights?|rooms?|beds?))*$/i.test(
      text,
    )
  ) {
    return false
  }
  return true
}

function cellCenterX(cell: PdfTextCell): number | null {
  if (typeof cell.x !== 'number') return null
  if (typeof cell.endX === 'number' && cell.endX >= cell.x) {
    return (cell.x + cell.endX) / 2
  }
  return cell.x
}

function parseSmallRoomInt(raw: string): number | null {
  const m = /^\s*(\d{1,2})\s*$/.exec(raw)
  if (!m) return null
  const n = Number.parseInt(m[1], 10)
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null
}

function detectExplicitRoomCount(lines: PdfTextLine[]): number | null {
  // 1. Multi-row header table (e.g. Trip.com: "Check-in  Check-out  Rooms  Nights" above "Jun 18, 2027  Jun 19, 2027  2 / 1")
  for (let i = 0; i < lines.length - 1; i += 1) {
    const line = lines[i]
    const roomsCellIdx = line.cells.findIndex((c) =>
      /^(?:rooms?|部屋数|客室数)$/i.test(c.text),
    )
    const headerHasRoomsAndNights =
      /\brooms?\b/i.test(line.text) && /\bnights?\b/i.test(line.text)

    if (roomsCellIdx >= 0 || headerHasRoomsAndNights) {
      const roomsPos = line.text.search(/\brooms?\b/i)
      const nightsPos = line.text.search(/\bnights?\b/i)
      const roomsFirst = roomsPos >= 0 && (nightsPos < 0 || roomsPos < nightsPos)

      for (let offset = 1; offset <= 3 && i + offset < lines.length; offset += 1) {
        const valLine = lines[i + offset]

        // 1a. Check X-aligned integer cell directly under the "Rooms" column header
        if (roomsCellIdx >= 0) {
          const roomsCenter = cellCenterX(line.cells[roomsCellIdx])
          if (roomsCenter !== null) {
            let bestDist = Infinity
            let bestVal: number | null = null
            for (const c of valLine.cells) {
              const cx = cellCenterX(c)
              if (cx === null) continue
              const dist = Math.abs(cx - roomsCenter)
              if (dist > 45) continue
              const directInt = parseSmallRoomInt(c.text)
              if (directInt !== null && dist < bestDist) {
                bestDist = dist
                bestVal = directInt
              }
            }
            if (bestVal !== null) return bestVal
          }
        }

        // 1b. Check paired "2 / 1" or "2 1" (when '/' is drawn as a vector graphic) under "Rooms  Nights"
        if (headerHasRoomsAndNights) {
          const pairMatch =
            /(?:^|\s)(\d{1,2})\s*(?:[/／]\s*|\s+)(\d{1,2})\s*$/.exec(
              valLine.text,
            )
          if (pairMatch) {
            const candidate = Number.parseInt(
              roomsFirst ? pairMatch[1] : pairMatch[2],
              10,
            )
            if (Number.isInteger(candidate) && candidate >= 1 && candidate <= 12) {
              return candidate
            }
          }
        }

        // 1c. Same cell index fallback (when x coordinates aren't provided, e.g. plain text tables)
        if (roomsCellIdx >= 0 && roomsCellIdx < valLine.cells.length) {
          const n = parseSmallRoomInt(valLine.cells[roomsCellIdx].text)
          if (n !== null) return n
        }
      }
    }
  }

  // 2. Same-row table cell pairs (e.g. ["人数・部屋数", "大人 2 名 ／ 1部屋"] or ["Number of rooms", "2"])
  for (const line of lines) {
    for (let c = 0; c < line.cells.length - 1; c += 1) {
      if (!ROOM_COUNT_CELL_LABEL_RE.test(line.cells[c].text)) continue
      const val = line.cells[c + 1].text
      const roomUnitMatch = /(\d{1,2})\s*(?:室|部屋|rooms?\b)/i.exec(val)
      if (roomUnitMatch) {
        const n = Number.parseInt(roomUnitMatch[1], 10)
        if (Number.isInteger(n) && n >= 1 && n <= 12) return n
      }
      const directInt = parseSmallRoomInt(val)
      if (directInt !== null) return directInt
    }
  }

  // 3. Inline text patterns
  for (const line of lines) {
    if (
      /\b(?:up\s+to|max(?:imum)?|more\s+than|at\s+least|per\s+room)\b/i.test(
        line.text,
      )
    ) {
      continue
    }
    for (const pattern of ROOM_COUNT_PATTERNS) {
      const m = pattern.exec(line.text)
      if (!m) continue
      const n = Number.parseInt(m[1], 10)
      if (Number.isInteger(n) && n >= 1 && n <= 12) {
        return n
      }
    }
  }

  return null
}

function extractRoomsFromLines(
  lines: PdfTextLine[],
  hotelName?: string,
): string[] {
  const explicitCount = detectExplicitRoomCount(lines)

  // Strategy 1: Explicit numbered room blocks ("Room 1: ...", "Room 2: ...", or "Room 1" followed by room type)
  const numberedRooms = new Map<number, string>()
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const match = NUMBERED_ROOM_HEADER_RE.exec(line.text)
    if (!match) continue
    const roomNum = Number.parseInt(match[1] ?? match[2] ?? '', 10)
    if (!Number.isInteger(roomNum) || roomNum < 1 || roomNum > 12) continue

    const inlineRemainder = match[3]?.trim() ?? ''
    if (inlineRemainder) {
      const cleaned = cleanRoomTypeText(inlineRemainder)
      if (isPlausibleRoomType(cleaned, hotelName)) {
        numberedRooms.set(roomNum, cleaned)
        continue
      }
    }

    // Look ahead up to 5 lines for an explicit "Room Type:" label or plausible room type cell
    for (let look = 1; look <= 5 && i + look < lines.length; look += 1) {
      const nextLine = lines[i + look]
      if (NUMBERED_ROOM_HEADER_RE.test(nextLine.text)) break
      const labelMatch = ROOM_TYPE_LABEL_RE.exec(nextLine.text)
      if (labelMatch) {
        const val =
          labelMatch[1]?.trim() || lines[i + look + 1]?.text.trim() || ''
        const cleaned = cleanRoomTypeText(val)
        if (isPlausibleRoomType(cleaned, hotelName)) {
          numberedRooms.set(roomNum, cleaned)
          break
        }
      }
      for (const cell of nextLine.cells) {
        const cleaned = cleanRoomTypeText(cell.text)
        if (
          isPlausibleRoomType(cleaned, hotelName) &&
          ROOM_KEYWORD_RE.test(cleaned)
        ) {
          numberedRooms.set(roomNum, cleaned)
          break
        }
      }
      if (numberedRooms.has(roomNum)) break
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

  // Strategy 2: Quantity-prefixed or quantity-suffixed room lines/cells ("2 x Deluxe Twin Room")
  const qtyRooms: string[] = []
  for (const line of lines) {
    const units =
      line.cells.length > 1 ? [...line.cells.map((c) => c.text), line.text] : [line.text]
    let matchedLine = false
    for (const unit of units) {
      if (ROOM_BOILERPLATE_RE.test(unit)) continue
      let qty = 0
      let candidate = ''
      const pref = QUANTITY_PREFIX_RE.exec(unit)
      if (pref) {
        qty = Number.parseInt(pref[1], 10)
        candidate = pref[2]
      } else {
        const suff = QUANTITY_SUFFIX_RE.exec(unit)
        if (suff) {
          qty = Number.parseInt(suff[2], 10)
          candidate = suff[1]
        }
      }
      if (qty >= 1 && qty <= 12 && candidate) {
        const cleaned = cleanRoomTypeText(candidate)
        if (
          isPlausibleRoomType(cleaned, hotelName) &&
          (ROOM_KEYWORD_RE.test(cleaned) || /\broom\b|室|ルーム/i.test(cleaned))
        ) {
          for (let q = 0; q < qty; q += 1) qtyRooms.push(cleaned)
          matchedLine = true
          break
        }
      }
    }
    if (matchedLine) continue
  }
  if (qtyRooms.length > 0) {
    return qtyRooms
  }

  // Strategy 3: Explicit "Room Type" / "部屋タイプ" / "お部屋タイプ" labels (both table-cell and colonized/space-separated)
  const labeledRooms: string[] = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    let matchedCell = false

    // 3a. Table-cell label without colon (e.g. ["部屋タイプ", "ツインルーム", "食事条件", "朝食なし"])
    for (let c = 0; c < line.cells.length; c += 1) {
      const cellText = line.cells[c].text
      if (ROOM_TYPE_CELL_LABEL_RE.test(cellText)) {
        const rawVal =
          line.cells[c + 1]?.text ??
          (c === line.cells.length - 1 ? lines[i + 1]?.cells[0]?.text : '') ??
          ''
        if (rawVal) {
          const pref = QUANTITY_PREFIX_RE.exec(rawVal)
          if (pref) {
            const qty = Number.parseInt(pref[1], 10)
            const cleaned = cleanRoomTypeText(pref[2])
            if (qty >= 1 && qty <= 12 && isPlausibleRoomType(cleaned, hotelName)) {
              for (let q = 0; q < qty; q += 1) labeledRooms.push(cleaned)
              matchedCell = true
              break
            }
          }
          const cleaned = cleanRoomTypeText(rawVal)
          if (isPlausibleRoomType(cleaned, hotelName)) {
            labeledRooms.push(cleaned)
            matchedCell = true
            break
          }
        }
      }

      // 3b. Single cell with colon or Japanese space-separated label ("Room Type: ..." / "部屋タイプ ツインルーム")
      const cellLabelMatch =
        ROOM_TYPE_LABEL_RE.exec(cellText) ??
        ROOM_TYPE_SPACE_LABEL_RE.exec(cellText)
      if (cellLabelMatch) {
        const rawVal =
          cellLabelMatch[1]?.trim() ||
          line.cells[c + 1]?.text ||
          lines[i + 1]?.cells[0]?.text ||
          ''
        if (rawVal) {
          const pref = QUANTITY_PREFIX_RE.exec(rawVal)
          if (pref) {
            const qty = Number.parseInt(pref[1], 10)
            const cleaned = cleanRoomTypeText(pref[2])
            if (qty >= 1 && qty <= 12 && isPlausibleRoomType(cleaned, hotelName)) {
              for (let q = 0; q < qty; q += 1) labeledRooms.push(cleaned)
              matchedCell = true
              break
            }
          }
          const cleaned = cleanRoomTypeText(rawVal)
          if (isPlausibleRoomType(cleaned, hotelName)) {
            labeledRooms.push(cleaned)
            matchedCell = true
            break
          }
        }
      }
    }

    if (matchedCell) continue

    // 3c. Full-line fallback (colon or space-separated Japanese label)
    const lineMatch =
      ROOM_TYPE_LABEL_RE.exec(line.text) ??
      ROOM_TYPE_SPACE_LABEL_RE.exec(line.text)
    if (!lineMatch) continue
    let rawVal = lineMatch[1]?.trim() ?? ''
    if (!rawVal && i + 1 < lines.length) {
      rawVal = lines[i + 1].cells[0]?.text ?? lines[i + 1].text
    }
    if (!rawVal) continue

    const pref = QUANTITY_PREFIX_RE.exec(rawVal)
    if (pref) {
      const qty = Number.parseInt(pref[1], 10)
      const cleaned = cleanRoomTypeText(pref[2])
      if (qty >= 1 && qty <= 12 && isPlausibleRoomType(cleaned, hotelName)) {
        for (let q = 0; q < qty; q += 1) labeledRooms.push(cleaned)
        continue
      }
    }

    const cleaned = cleanRoomTypeText(rawVal)
    if (isPlausibleRoomType(cleaned, hotelName)) {
      labeledRooms.push(cleaned)
    }
  }

  if (labeledRooms.length > 0) {
    if (
      explicitCount &&
      explicitCount > labeledRooms.length &&
      labeledRooms.length === 1
    ) {
      return Array.from({ length: explicitCount }, () => labeledRooms[0])
    }
    return labeledRooms
  }

  // Strategy 4: Fallback scan across INDIVIDUAL CELLS (keeps multi-column headings like "Twin Room" separate from "Price details")
  const keywordMatches: string[] = []
  const seen = new Set<string>()
  for (const line of lines) {
    for (const cell of line.cells) {
      const cellText = cell.text
      if (ROOM_BOILERPLATE_RE.test(cellText)) continue
      if (!ROOM_KEYWORD_RE.test(cellText)) continue
      const cleaned = cleanRoomTypeText(cellText)
      if (!isPlausibleRoomType(cleaned, hotelName)) continue
      const looksLikeRoomHeading =
        /\b(?:room|suite|studio|villa|cottage|bungalow|loft|cabin|twin|double|triple|king|queen)\b|和室|洋室|和洋室|ツイン|ダブル|シングル|トリプル|スイート|ルーム/i.test(
          cleaned,
        )
      if (!looksLikeRoomHeading) continue
      if (cleaned.split(/\s+/).length > 10 && /[.!?。]/.test(cleaned)) continue
      const key = cleaned.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        keywordMatches.push(cleaned)
      }
    }
  }

  if (keywordMatches.length > 0) {
    if (
      explicitCount &&
      explicitCount > keywordMatches.length &&
      keywordMatches.length === 1
    ) {
      return Array.from({ length: explicitCount }, () => keywordMatches[0])
    }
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
  lines: PdfTextLine[],
  roomCount: number,
): ParsedPdfCost | null {
  const fullText = lines.map((l) => l.text).join('\n')
  const allowBareDollarAsSgd =
    /\b(?:SGD|Singapore\s+Dollar)\b/i.test(fullText) &&
    !/\b(?:USD|US\$|AUD|A\$|HKD|HK\$|CAD|NZD)\b/i.test(fullText)

  const candidates: MoneyCandidate[] = []

  for (let i = 0; i < lines.length; i += 1) {
    const lineObj = lines[i]
    const prevLineObj = i > 0 ? lines[i - 1] : null

    // Evaluate per-cell context so a cancellation fee in the right column never poisons a total in the left column
    for (let cIdx = 0; cIdx < lineObj.cells.length; cIdx += 1) {
      const cell = lineObj.cells[cIdx]
      const moneyMatches = extractMoneyMatchesFromLine(
        cell.text,
        allowBareDollarAsSgd,
      )
      if (moneyMatches.length === 0) continue

      const leftLabel = cIdx > 0 ? lineObj.cells[cIdx - 1].text : ''
      const contextText = leftLabel ? `${leftLabel} ${cell.text}` : cell.text

      // Also check the cell directly above (e.g. "Prepay Online" above "JPY 29,848")
      let aboveText = ''
      if (prevLineObj) {
        const cx = cellCenterX(cell)
        if (cx !== null) {
          const alignedAbove = prevLineObj.cells.find((pc) => {
            const pcx = cellCenterX(pc)
            return pcx !== null && Math.abs(pcx - cx) <= 60
          })
          aboveText = alignedAbove?.text ?? prevLineObj.text
        } else {
          aboveText = prevLineObj.text
        }
      }

      const isExcluded =
        EXCLUDED_MONEY_RE.test(contextText) ||
        (EXCLUDED_MONEY_RE.test(aboveText) &&
          extractMoneyMatchesFromLine(aboveText, allowBareDollarAsSgd).length ===
            0 &&
          !GRAND_TOTAL_RE.test(contextText))

      const isGrandTotal =
        !isExcluded &&
        (GRAND_TOTAL_RE.test(contextText) ||
          (GRAND_TOTAL_RE.test(aboveText) &&
            extractMoneyMatchesFromLine(aboveText, allowBareDollarAsSgd)
              .length === 0))

      const isRoomPrice =
        !isExcluded &&
        !isGrandTotal &&
        (SUBTOTAL_OR_ROOM_PRICE_RE.test(contextText) ||
          NUMBERED_ROOM_HEADER_RE.test(contextText) ||
          QUANTITY_PREFIX_RE.test(contextText) ||
          ROOM_TYPE_LABEL_RE.test(contextText) ||
          (NUMBERED_ROOM_HEADER_RE.test(aboveText) &&
            extractMoneyMatchesFromLine(aboveText, allowBareDollarAsSgd)
              .length === 0))

      for (const m of moneyMatches) {
        let score = 0
        if (isGrandTotal) score += 100
        if (isRoomPrice) score += 45
        if (isExcluded) score -= 90
        if (m.isApprox) score -= 25
        if (
          /\b(?:paid|charged|billed|final|prepay\s+online)\b|お支払い(?:金額|合計|総額)|合計料金/i.test(
            `${aboveText} ${contextText}`,
          )
        ) {
          score += 20
        }
        score += (i / Math.max(1, lines.length)) * 8

        candidates.push({
          amount: m.amount,
          currency: m.currency,
          lineIndex: i,
          line: contextText,
          score,
          isApprox: m.isApprox,
          isGrandTotal,
          isRoomPrice,
          isExcluded,
        })
      }
    }
  }

  if (candidates.length === 0) return null

  // 1. Prefer an explicit Grand Total line if present
  const grandTotals = candidates
    .filter((c) => c.isGrandTotal && !c.isExcluded)
    .sort((a, b) => b.score - a.score || b.amount - a.amount)

  if (grandTotals.length > 0) {
    const best = grandTotals[0]
    return { amount: best.amount, currency: best.currency }
  }

  // 2. If there is no grand total, check if individual per-room prices exist and sum them!
  const roomPrices = candidates.filter(
    (c) => c.isRoomPrice && !c.isExcluded && !c.isApprox,
  )
  if (roomPrices.length >= 2) {
    const byCurrency = new Map<BookingCurrency, MoneyCandidate[]>()
    for (const rp of roomPrices) {
      const list = byCurrency.get(rp.currency) ?? []
      if (!list.some((existing) => existing.lineIndex === rp.lineIndex)) {
        list.push(rp)
        byCurrency.set(rp.currency, list)
      }
    }
    let bestGroup: MoneyCandidate[] = []
    for (const list of byCurrency.values()) {
      if (list.length > bestGroup.length) bestGroup = list
    }
    if (
      bestGroup.length >= 2 &&
      (roomCount <= 1 || bestGroup.length <= roomCount + 1)
    ) {
      const sum = bestGroup.reduce((acc, item) => acc + item.amount, 0)
      return { amount: sum, currency: bestGroup[0].currency }
    }
  }

  // 3. Fallback: pick the best non-excluded money amount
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

const HAS_JAPANESE_RE = /[\u3040-\u30FF\u4E00-\u9FFF\u33A1]/

/**
 * Longest-match Japanese hotel room glossary (compounds before individual terms).
 */
const JP_ROOM_GLOSSARY: readonly [string, string][] = [
  // Multi-word compounds & room categories
  ['部屋タイプおまかせ', 'Run of House'],
  ['客室タイプおまかせ', 'Run of House'],
  ['お部屋おまかせ', 'Run of House'],
  ['おまかせ客室', 'Run of House'],
  ['おまかせ', 'Run of House'],
  ['露天風呂付き客室', 'Room with Private Open-Air Bath'],
  ['露天風呂付客室', 'Room with Private Open-Air Bath'],
  ['半露天風呂付き客室', 'Room with Semi Open-Air Bath'],
  ['半露天風呂付客室', 'Room with Semi Open-Air Bath'],
  ['展望風呂付き客室', 'Room with Scenic Bath'],
  ['展望風呂付客室', 'Room with Scenic Bath'],
  ['温泉風呂付き客室', 'Room with Private Onsen Bath'],
  ['温泉風呂付客室', 'Room with Private Onsen Bath'],
  ['露天風呂付き', 'with Private Open-Air Bath'],
  ['露天風呂付', 'with Private Open-Air Bath'],
  ['半露天風呂付き', 'with Semi Open-Air Bath'],
  ['半露天風呂付', 'with Semi Open-Air Bath'],
  ['展望風呂付き', 'with Scenic Bath'],
  ['展望風呂付', 'with Scenic Bath'],
  ['温泉風呂付き', 'with Private Onsen Bath'],
  ['温泉風呂付', 'with Private Onsen Bath'],
  ['特別和洋室', 'Special Japanese-Western Room'],
  ['和洋室', 'Japanese-Western Room'],
  ['特別和室', 'Special Japanese-Style Room'],
  ['和室', 'Japanese-Style Room'],
  ['洋室', 'Western-Style Room'],
  ['和モダン', 'Japanese Modern'],
  ['コネクティングルーム', 'Connecting Room'],
  ['ファミリールーム', 'Family Room'],
  ['バリアフリールーム', 'Accessible Room'],
  ['ユニバーサルルーム', 'Accessible Room'],
  ['ハリウッドツインルーム', 'Hollywood Twin Room'],
  ['ハリウッドツイン', 'Hollywood Twin'],
  ['ジュニアスイートルーム', 'Junior Suite'],
  ['ジュニアスイート', 'Junior Suite'],
  ['セミダブルルーム', 'Semi-Double Room'],
  ['ツインルーム', 'Twin Room'],
  ['ダブルルーム', 'Double Room'],
  ['シングルルーム', 'Single Room'],
  ['トリプルルーム', 'Triple Room'],
  ['フォースルーム', 'Quad Room'],
  ['キングルーム', 'King Room'],
  ['クイーンルーム', 'Queen Room'],
  ['スイートルーム', 'Suite'],
  ['スタンダード', 'Standard'],
  ['スーペリア', 'Superior'],
  ['デラックス', 'Deluxe'],
  ['モデレート', 'Moderate'],
  ['コンフォート', 'Comfort'],
  ['コンパクト', 'Compact'],
  ['エコノミー', 'Economy'],
  ['エグゼクティブ', 'Executive'],
  ['プレミアム', 'Premium'],
  ['ラグジュアリー', 'Luxury'],
  ['グランド', 'Grand'],
  ['ロイヤル', 'Royal'],
  ['クラシック', 'Classic'],
  ['カジュアル', 'Casual'],
  ['デザイナーズ', 'Designer'],
  ['コーナー', 'Corner'],
  ['ラージ', 'Large'],
  ['ワイド', 'Wide'],
  ['スペーシャス', 'Spacious'],
  ['レディース', 'Ladies'],
  ['ファミリー', 'Family'],
  ['モダン', 'Modern'],
  ['セミダブル', 'Semi-Double'],
  ['ハリウッド', 'Hollywood'],
  ['ツイン', 'Twin'],
  ['ダブル', 'Double'],
  ['シングル', 'Single'],
  ['トリプル', 'Triple'],
  ['フォース', 'Quad'],
  ['キング', 'King'],
  ['クイーン', 'Queen'],
  ['スイート', 'Suite'],
  ['スタジオ', 'Studio'],
  ['コテージ', 'Cottage'],
  ['ヴィラ', 'Villa'],
  ['バンガロー', 'Bungalow'],
  ['ロフト', 'Loft'],
  ['キャビン', 'Cabin'],
  ['カプセル', 'Capsule'],
  ['ドミトリー', 'Dormitory'],
  // Smoking
  ['全室禁煙', 'Non-Smoking'],
  ['禁煙ルーム', 'Non-Smoking'],
  ['禁煙', 'Non-Smoking'],
  ['喫煙ルーム', 'Smoking'],
  ['喫煙可', 'Smoking'],
  ['喫煙', 'Smoking'],
  // Views, wings, floors & amenities
  ['オーシャンビュー', 'Ocean View'],
  ['マウンテンビュー', 'Mountain View'],
  ['シティビュー', 'City View'],
  ['リバービュー', 'River View'],
  ['レイクビュー', 'Lake View'],
  ['ガーデンビュー', 'Garden View'],
  ['パークビュー', 'Park View'],
  ['ハーバービュー', 'Harbor View'],
  ['海側眺望', 'Ocean View'],
  ['海眺望', 'Ocean View'],
  ['海側', 'Ocean View'],
  ['山側', 'Mountain View'],
  ['街側', 'City View'],
  ['川側', 'River View'],
  ['湖側', 'Lake View'],
  ['庭側', 'Garden View'],
  ['港側', 'Harbor View'],
  ['最上階', 'Top Floor'],
  ['高層階', 'High Floor'],
  ['低層階', 'Low Floor'],
  ['角部屋', 'Corner'],
  ['本館', 'Main Building'],
  ['新館', 'New Wing'],
  ['別館', 'Annex'],
  ['別邸', 'Annex'],
  ['東館', 'East Wing'],
  ['西館', 'West Wing'],
  ['南館', 'South Wing'],
  ['北館', 'North Wing'],
  ['離れ', 'Private Villa'],
  ['バス・トイレ別', 'Separate Bath & Toilet'],
  ['バストイレ別', 'Separate Bath & Toilet'],
  ['ユニットバス', 'Unit Bath'],
  ['シャワーブース', 'Shower Only'],
  ['シャワーのみ', 'Shower Only'],
  ['朝食付き', 'with Breakfast'],
  ['朝食付', 'with Breakfast'],
  ['朝夕食付き', 'Half Board'],
  ['朝夕食付', 'Half Board'],
  ['2食付き', 'Half Board'],
  ['2食付', 'Half Board'],
  ['二食付き', 'Half Board'],
  ['二食付', 'Half Board'],
  ['素泊まり', 'Room Only'],
  ['ベッド', 'Bed'],
  ['ルーム', 'Room'],
  ['客室', 'Room'],
  ['お部屋', 'Room'],
  ['部屋', 'Room'],
]

const HAS_LATIN_WORD_RE = /[A-Za-z]{3,}/

function stripUnbalancedParens(text: string): string {
  const chars = [...text]
  const openStack: number[] = []
  const toRemove = new Set<number>()
  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] === '(') {
      openStack.push(i)
    } else if (chars[i] === ')') {
      if (openStack.length > 0) {
        openStack.pop()
      } else {
        toRemove.add(i)
      }
    }
  }
  for (const idx of openStack) toRemove.add(idx)
  if (toRemove.size === 0) return text
  return chars.filter((_, idx) => !toRemove.has(idx)).join('')
}

/**
 * Removes repeated room-type phrases (e.g. "Twin Room Twin Room",
 * "Twin Room (Twin Room)", "Deluxe Twin · Deluxe Twin") and stray parentheses.
 */
function dedupeRepeatedRoomText(input: string): string {
  let out = stripUnbalancedParens(input).replace(/\s+/g, ' ').trim()

  // Remove parenthetical that merely repeats text already before it, e.g. "Twin Room (Twin Room)"
  out = out.replace(/\s*\(([^()]+)\)/g, (full, inner: string, offset: number) => {
    const before = out.slice(0, offset).toLowerCase()
    const cleanInner = inner.trim().toLowerCase()
    if (cleanInner && before.includes(cleanInner)) return ''
    return full
  })

  // Iteratively collapse consecutive repeated 1–4 word phrases (e.g. "Twin Room Twin Room")
  const phraseRepeatRe =
    /\b([A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z][A-Za-z0-9-]*){0,3})(?:\s*[·,/\-–—]\s*|\s+)\1\b/gi
  for (let pass = 0; pass < 4; pass += 1) {
    const next = out.replace(phraseRepeatRe, '$1')
    if (next === out) break
    out = next
  }

  return out
    .replace(/\(\s*[·,/\s-]*\s*\)/g, ' ')
    .replace(/\(\s*[·,/\-–—\s]+/g, '(')
    .replace(/[·,/\-–—\s]+\)/g, ')')
    .replace(/\s*·\s*(?:·\s*)+/g, ' · ')
    .replace(/\s*,\s*(?:,\s*)+/g, ', ')
    .replace(/^\s*[·,/\-–—]+\s*/, '')
    .replace(/\s*[·,/\-–—]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Handles bilingual room names where English and Japanese appear together
 * (e.g. "Non-Smoking Twin Room (禁煙ツインルーム)", "禁煙ツインルーム (Non-Smoking Twin Room)",
 * or "Twin Room / ツインルーム"), returning the clean English half without duplicating it.
 */
function resolveBilingualRoomName(raw: string): string {
  // 1. Slash / pipe separated bilingual pair: "Twin Room / ツインルーム" or "ツインルーム | Twin Room"
  if (/\s*[/／|]\s*/.test(raw)) {
    const parts = raw
      .split(/\s*[/／|]\s*/)
      .map((p) => p.trim())
      .filter(Boolean)
    if (parts.length >= 2) {
      const englishParts = parts.filter(
        (p) => !HAS_JAPANESE_RE.test(p) && HAS_LATIN_WORD_RE.test(p),
      )
      const japaneseParts = parts.filter((p) => HAS_JAPANESE_RE.test(p))
      if (
        englishParts.length > 0 &&
        japaneseParts.length > 0 &&
        englishParts.some((p) => ROOM_KEYWORD_RE.test(p) || /\broom\b/i.test(p))
      ) {
        return englishParts.join(' · ')
      }
    }
  }

  // 2. Parenthetical bilingual pair
  const parenRe = /([（(【［])([^()（）【】［］]+)([）)】］])/g
  const outsideText = raw.replace(parenRe, ' ').replace(/\s+/g, ' ').trim()

  // 2a. English outside + Japanese translation inside parentheses -> drop Japanese translation parenthetical
  //     (preserve purely numeric area/tatami parentheticals like "(24㎡)" or "(10畳)")
  if (HAS_LATIN_WORD_RE.test(outsideText) && !HAS_JAPANESE_RE.test(outsideText)) {
    const stripped = raw
      .replace(parenRe, (full, _open: string, inner: string) => {
        if (!HAS_JAPANESE_RE.test(inner)) return full
        const isOnlySize = /^\s*\d+(?:\.\d+)?\s*(?:畳|㎡|m²|平米)\s*$/i.test(inner)
        return isOnlySize ? full : ' '
      })
      .replace(/\s+/g, ' ')
      .trim()
    if (stripped) return stripped
  }

  // 2b. Japanese outside + English room translation inside parentheses -> prefer the English inside
  if (HAS_JAPANESE_RE.test(outsideText) && !HAS_LATIN_WORD_RE.test(outsideText)) {
    const englishParens: string[] = []
    let match: RegExpExecArray | null
    parenRe.lastIndex = 0
    while ((match = parenRe.exec(raw)) !== null) {
      const inner = match[2].trim()
      if (
        !HAS_JAPANESE_RE.test(inner) &&
        HAS_LATIN_WORD_RE.test(inner) &&
        (ROOM_KEYWORD_RE.test(inner) || /\broom\b/i.test(inner))
      ) {
        englishParens.push(inner)
      }
    }
    if (englishParens.length > 0) {
      return englishParens.join(' · ')
    }
  }

  return raw
}

/**
 * Translates common Japanese hotel room type strings (e.g. `ツインルーム`,
 * `和洋室（禁煙）`, `【禁煙】デラックスツイン 24㎡`) into clean English,
 * and deduplicates bilingual strings like `Non-Smoking Twin Room (禁煙ツインルーム)`.
 */
export function translateJapaneseRoomTypeToEnglish(raw: string): string {
  const original = normalizeWhitespace(raw)
  if (!original) return original
  if (!HAS_JAPANESE_RE.test(original)) {
    return dedupeRepeatedRoomText(original) || original
  }

  let work = resolveBilingualRoomName(original)
  if (!HAS_JAPANESE_RE.test(work)) {
    return dedupeRepeatedRoomText(work) || original
  }

  // Extract smoking tags carefully without eating an opening bracket belonging to other text
  let smokingTag: 'Non-Smoking' | 'Smoking' | null = null

  if (/全室禁煙|禁煙ルーム|禁煙/.test(work)) {
    smokingTag = 'Non-Smoking'
    work = work
      .replace(
        /(?:\(\s*(?:全室禁煙|禁煙ルーム|禁煙)\s*\)|（\s*(?:全室禁煙|禁煙ルーム|禁煙)\s*）|【\s*(?:全室禁煙|禁煙ルーム|禁煙)\s*】|［\s*(?:全室禁煙|禁煙ルーム|禁煙)\s*］)/g,
        ' ',
      )
      .replace(/全室禁煙|禁煙ルーム|禁煙/g, ' ')
  } else if (/喫煙ルーム|喫煙可|喫煙/.test(work)) {
    smokingTag = 'Smoking'
    work = work
      .replace(
        /(?:\(\s*(?:喫煙ルーム|喫煙可|喫煙)\s*\)|（\s*(?:喫煙ルーム|喫煙可|喫煙)\s*）|【\s*(?:喫煙ルーム|喫煙可|喫煙)\s*】|［\s*(?:喫煙ルーム|喫煙可|喫煙)\s*］)/g,
        ' ',
      )
      .replace(/喫煙ルーム|喫煙可|喫煙/g, ' ')
  }

  // Convert tatami count ("10畳", "12.5畳") and floor area ("24㎡", "24平米")
  work = work
    .replace(/(\d+(?:\.\d+)?)\s*畳/g, ' $1-Tatami ')
    .replace(/(\d+(?:\.\d+)?)\s*(?:㎡|m²|平米)/gi, ' $1 sqm ')

  // Normalize full-width brackets and Japanese punctuation
  work = work
    .replace(/[【［「『]/g, ' (')
    .replace(/[】］」』]/g, ') ')
    .replace(/（/g, ' (')
    .replace(/）/g, ') ')
    .replace(/[・／/]/g, ' · ')
    .replace(/、/g, ', ')

  // Apply longest-match glossary replacements with spaces around English tokens
  for (const [jp, en] of JP_ROOM_GLOSSARY) {
    if (work.includes(jp)) {
      work = work.split(jp).join(` ${en} `)
    }
  }

  work = dedupeRepeatedRoomText(work)

  // If the core name is a bare bed/tier type like "Deluxe Twin" or "Standard Semi-Double", append "Room"
  if (
    /^(?:(?:Standard|Superior|Deluxe|Moderate|Comfort|Compact|Economy|Executive|Premium|Luxury|Grand|Royal|Classic|Casual|Designer|Corner|Large|Wide|Spacious|Ladies|Family|Modern|Japanese Modern|Hollywood)\s+)*(?:Twin|Double|Single|Triple|Quad|King|Queen|Semi-Double)$/i.test(
      work,
    )
  ) {
    work = `${work} Room`
  }

  if (smokingTag && !/\b(?:non[\s-]*smoking|smoking)\b/i.test(work)) {
    if (!work) {
      work = `${smokingTag} Room`
    } else if (work.endsWith(')')) {
      work = `${work.slice(0, -1)}, ${smokingTag})`
    } else {
      work = `${work} (${smokingTag})`
    }
  }

  return dedupeRepeatedRoomText(work) || original
}

/**
 * Parses visual text lines (or column-aware `PdfTextLine` objects) extracted
 * from a single hotel booking confirmation PDF to detect room type(s) and
 * total cost (S$ / ¥). Japanese room names are translated into English.
 */
export function parseHotelBookingPdfLines(
  rawLines: readonly (string | PdfTextLine)[],
  options: ParseHotelBookingOptions = {},
): ParsedSinglePdfBooking {
  const lines = toStructuredLines(rawLines)
  const totalChars = lines.reduce((sum, l) => sum + l.text.length, 0)
  const hasReadableText = totalChars >= 12
  if (!hasReadableText) {
    return { rooms: [], cost: null, hasReadableText: false }
  }

  const rooms = extractRoomsFromLines(lines, options.hotelName).map(
    translateJapaneseRoomTypeToEnglish,
  )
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
