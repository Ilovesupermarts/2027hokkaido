export interface FlightScheduleRecord {
  flightNumber: string // Normalized e.g. "CX714"
  airline: string
  origin: string
  destination: string
  departureTime: string
  arrivalTime: string
  duration: string
}

export const AIRLINE_NAMES: Record<string, string> = {
  CX: 'Cathay Pacific',
  SQ: 'Singapore Airlines',
  NH: 'ANA (All Nippon Airways)',
  JL: 'Japan Airlines',
  TR: 'Scoot',
  UO: 'HK Express',
  HX: 'Hong Kong Airlines',
  HD: 'AIRDO',
  BC: 'Skymark Airlines',
  MM: 'Peach Aviation',
  GK: 'Jetstar Japan',
  ZG: 'ZIPAIR Tokyo',
  BR: 'EVA Air',
  CI: 'China Airlines',
  JX: 'STARLUX Airlines',
  KE: 'Korean Air',
  OZ: 'Asiana Airlines',
  TG: 'Thai Airways',
  MH: 'Malaysia Airlines',
  AK: 'AirAsia',
  D7: 'AirAsia X',
  QF: 'Qantas',
  UA: 'United Airlines',
  AA: 'American Airlines',
  DL: 'Delta Air Lines',
  AC: 'Air Canada',
  BA: 'British Airways',
  EK: 'Emirates',
  QR: 'Qatar Airways',
  '6J': 'Solaseed Air',
}

/**
 * Curated directory of popular Singapore, Hong Kong, Tokyo & Hokkaido flights
 * with real scheduled routes, departure/arrival times, and durations.
 */
export const FLIGHT_DIRECTORY: FlightScheduleRecord[] = [
  // SIN -> HKG
  { flightNumber: 'CX714', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '01:25', arrivalTime: '05:20', duration: '3h 55m' },
  { flightNumber: 'CX710', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '07:30', arrivalTime: '11:25', duration: '3h 55m' },
  { flightNumber: 'CX658', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '10:00', arrivalTime: '14:00', duration: '4h 00m' },
  { flightNumber: 'CX690', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '12:55', arrivalTime: '16:55', duration: '4h 00m' },
  { flightNumber: 'CX758', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '14:05', arrivalTime: '18:15', duration: '4h 10m' },
  { flightNumber: 'CX734', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '16:45', arrivalTime: '20:40', duration: '3h 55m' },
  { flightNumber: 'CX716', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '18:00', arrivalTime: '22:00', duration: '4h 00m' },
  { flightNumber: 'CX636', airline: 'Cathay Pacific', origin: 'SIN', destination: 'HKG', departureTime: '20:20', arrivalTime: '00:10+1', duration: '3h 50m' },
  { flightNumber: 'SQ874', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HKG', departureTime: '07:20', arrivalTime: '11:20', duration: '4h 00m' },
  { flightNumber: 'SQ882', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HKG', departureTime: '08:25', arrivalTime: '12:25', duration: '4h 00m' },
  { flightNumber: 'SQ892', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HKG', departureTime: '09:55', arrivalTime: '13:55', duration: '4h 00m' },
  { flightNumber: 'SQ894', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HKG', departureTime: '13:10', arrivalTime: '17:10', duration: '4h 00m' },
  { flightNumber: 'SQ898', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HKG', departureTime: '18:55', arrivalTime: '22:45', duration: '3h 50m' },
  { flightNumber: 'TR982', airline: 'Scoot', origin: 'SIN', destination: 'HKG', departureTime: '16:00', arrivalTime: '20:35', duration: '4h 35m' },

  // HKG -> SIN
  { flightNumber: 'CX659', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '01:40', arrivalTime: '05:40', duration: '4h 00m' },
  { flightNumber: 'CX759', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '09:00', arrivalTime: '13:00', duration: '4h 00m' },
  { flightNumber: 'CX739', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '11:40', arrivalTime: '15:40', duration: '4h 00m' },
  { flightNumber: 'CX791', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '12:50', arrivalTime: '16:50', duration: '4h 00m' },
  { flightNumber: 'CX635', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '15:05', arrivalTime: '19:10', duration: '4h 05m' },
  { flightNumber: 'CX657', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '16:05', arrivalTime: '20:05', duration: '4h 00m' },
  { flightNumber: 'CX715', airline: 'Cathay Pacific', origin: 'HKG', destination: 'SIN', departureTime: '20:15', arrivalTime: '00:20+1', duration: '4h 05m' },
  { flightNumber: 'SQ899', airline: 'Singapore Airlines', origin: 'HKG', destination: 'SIN', departureTime: '09:05', arrivalTime: '12:55', duration: '3h 50m' },
  { flightNumber: 'SQ875', airline: 'Singapore Airlines', origin: 'HKG', destination: 'SIN', departureTime: '12:30', arrivalTime: '16:30', duration: '4h 00m' },
  { flightNumber: 'SQ883', airline: 'Singapore Airlines', origin: 'HKG', destination: 'SIN', departureTime: '14:10', arrivalTime: '18:15', duration: '4h 05m' },
  { flightNumber: 'SQ893', airline: 'Singapore Airlines', origin: 'HKG', destination: 'SIN', departureTime: '15:45', arrivalTime: '19:50', duration: '4h 05m' },
  { flightNumber: 'SQ895', airline: 'Singapore Airlines', origin: 'HKG', destination: 'SIN', departureTime: '18:50', arrivalTime: '22:50', duration: '4h 00m' },
  { flightNumber: 'TR983', airline: 'Scoot', origin: 'HKG', destination: 'SIN', departureTime: '22:00', arrivalTime: '02:15+1', duration: '4h 15m' },

  // HKG -> HND / NRT / CTS
  { flightNumber: 'NH814', airline: 'ANA (All Nippon Airways)', origin: 'HKG', destination: 'HND', departureTime: '00:15', arrivalTime: '05:00', duration: '3h 45m' },
  { flightNumber: 'CX548', airline: 'Cathay Pacific', origin: 'HKG', destination: 'HND', departureTime: '08:55', arrivalTime: '13:45', duration: '3h 50m' },
  { flightNumber: 'NH860', airline: 'ANA (All Nippon Airways)', origin: 'HKG', destination: 'HND', departureTime: '14:20', arrivalTime: '19:15', duration: '3h 55m' },
  { flightNumber: 'JL26', airline: 'Japan Airlines', origin: 'HKG', destination: 'HND', departureTime: '15:35', arrivalTime: '20:25', duration: '3h 50m' },
  { flightNumber: 'CX542', airline: 'Cathay Pacific', origin: 'HKG', destination: 'HND', departureTime: '16:30', arrivalTime: '21:15', duration: '3h 45m' },
  { flightNumber: 'UO622', airline: 'HK Express', origin: 'HKG', destination: 'HND', departureTime: '17:55', arrivalTime: '22:45', duration: '3h 50m' },
  { flightNumber: 'UO628', airline: 'HK Express', origin: 'HKG', destination: 'HND', departureTime: '19:55', arrivalTime: '00:45+1', duration: '3h 50m' },
  { flightNumber: 'UO624', airline: 'HK Express', origin: 'HKG', destination: 'HND', departureTime: '23:55', arrivalTime: '04:45+1', duration: '3h 50m' },
  { flightNumber: 'CX504', airline: 'Cathay Pacific', origin: 'HKG', destination: 'NRT', departureTime: '09:05', arrivalTime: '14:25', duration: '4h 20m' },
  { flightNumber: 'CX520', airline: 'Cathay Pacific', origin: 'HKG', destination: 'NRT', departureTime: '10:30', arrivalTime: '15:50', duration: '4h 20m' },
  { flightNumber: 'CX500', airline: 'Cathay Pacific', origin: 'HKG', destination: 'NRT', departureTime: '15:25', arrivalTime: '20:45', duration: '4h 20m' },
  { flightNumber: 'CX580', airline: 'Cathay Pacific', origin: 'HKG', destination: 'CTS', departureTime: '09:10', arrivalTime: '14:55', duration: '4h 45m' },
  { flightNumber: 'CX582', airline: 'Cathay Pacific', origin: 'HKG', destination: 'CTS', departureTime: '10:15', arrivalTime: '16:00', duration: '4h 45m' },

  // HND / NRT / CTS -> HKG
  { flightNumber: 'NH813', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'HKG', departureTime: '01:45', arrivalTime: '05:45', duration: '5h 00m' },
  { flightNumber: 'UO629', airline: 'HK Express', origin: 'HND', destination: 'HKG', departureTime: '01:55', arrivalTime: '06:10', duration: '5h 15m' },
  { flightNumber: 'UO625', airline: 'HK Express', origin: 'HND', destination: 'HKG', departureTime: '06:35', arrivalTime: '10:50', duration: '5h 15m' },
  { flightNumber: 'NH859', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'HKG', departureTime: '08:50', arrivalTime: '12:55', duration: '5h 05m' },
  { flightNumber: 'JL29', airline: 'Japan Airlines', origin: 'HND', destination: 'HKG', departureTime: '09:35', arrivalTime: '13:50', duration: '5h 15m' },
  { flightNumber: 'CX543', airline: 'Cathay Pacific', origin: 'HND', destination: 'HKG', departureTime: '10:10', arrivalTime: '14:25', duration: '5h 15m' },
  { flightNumber: 'CX549', airline: 'Cathay Pacific', origin: 'HND', destination: 'HKG', departureTime: '16:00', arrivalTime: '20:15', duration: '5h 15m' },
  { flightNumber: 'UO623', airline: 'HK Express', origin: 'HND', destination: 'HKG', departureTime: '23:55', arrivalTime: '04:15+1', duration: '5h 20m' },
  { flightNumber: 'CX501', airline: 'Cathay Pacific', origin: 'NRT', destination: 'HKG', departureTime: '10:45', arrivalTime: '15:05', duration: '5h 20m' },
  { flightNumber: 'CX505', airline: 'Cathay Pacific', origin: 'NRT', destination: 'HKG', departureTime: '18:05', arrivalTime: '22:25', duration: '5h 20m' },
  { flightNumber: 'CX581', airline: 'Cathay Pacific', origin: 'CTS', destination: 'HKG', departureTime: '16:05', arrivalTime: '20:05', duration: '5h 00m' },
  { flightNumber: 'CX583', airline: 'Cathay Pacific', origin: 'CTS', destination: 'HKG', departureTime: '17:10', arrivalTime: '21:15', duration: '5h 05m' },

  // SIN -> HND / NRT / CTS
  { flightNumber: 'JL38', airline: 'Japan Airlines', origin: 'SIN', destination: 'HND', departureTime: '02:20', arrivalTime: '09:55', duration: '6h 35m' },
  { flightNumber: 'SQ632', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HND', departureTime: '08:05', arrivalTime: '15:35', duration: '6h 30m' },
  { flightNumber: 'NH842', airline: 'ANA (All Nippon Airways)', origin: 'SIN', destination: 'HND', departureTime: '10:45', arrivalTime: '18:25', duration: '6h 40m' },
  { flightNumber: 'SQ634', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HND', departureTime: '14:05', arrivalTime: '21:40', duration: '6h 35m' },
  { flightNumber: 'TR804', airline: 'Scoot', origin: 'SIN', destination: 'HND', departureTime: '17:35', arrivalTime: '01:00+1', duration: '6h 25m' },
  { flightNumber: 'NH844', airline: 'ANA (All Nippon Airways)', origin: 'SIN', destination: 'HND', departureTime: '22:20', arrivalTime: '05:55+1', duration: '6h 35m' },
  { flightNumber: 'JL36', airline: 'Japan Airlines', origin: 'SIN', destination: 'HND', departureTime: '22:25', arrivalTime: '05:55+1', duration: '6h 30m' },
  { flightNumber: 'SQ636', airline: 'Singapore Airlines', origin: 'SIN', destination: 'HND', departureTime: '22:55', arrivalTime: '06:20+1', duration: '6h 25m' },
  { flightNumber: 'ZG54', airline: 'ZIPAIR Tokyo', origin: 'SIN', destination: 'NRT', departureTime: '00:40', arrivalTime: '08:30', duration: '6h 50m' },
  { flightNumber: 'NH804', airline: 'ANA (All Nippon Airways)', origin: 'SIN', destination: 'NRT', departureTime: '00:55', arrivalTime: '08:40', duration: '6h 45m' },
  { flightNumber: 'NH802', airline: 'ANA (All Nippon Airways)', origin: 'SIN', destination: 'NRT', departureTime: '06:35', arrivalTime: '14:30', duration: '6h 55m' },
  { flightNumber: 'JL712', airline: 'Japan Airlines', origin: 'SIN', destination: 'NRT', departureTime: '08:15', arrivalTime: '16:00', duration: '6h 45m' },
  { flightNumber: 'SQ12', airline: 'Singapore Airlines', origin: 'SIN', destination: 'NRT', departureTime: '09:20', arrivalTime: '17:05', duration: '6h 45m' },
  { flightNumber: 'TR894', airline: 'Scoot', origin: 'SIN', destination: 'NRT', departureTime: '23:30', arrivalTime: '07:10+1', duration: '6h 40m' },
  { flightNumber: 'SQ638', airline: 'Singapore Airlines', origin: 'SIN', destination: 'NRT', departureTime: '23:55', arrivalTime: '07:30+1', duration: '6h 35m' },
  { flightNumber: 'SQ660', airline: 'Singapore Airlines', origin: 'SIN', destination: 'CTS', departureTime: '23:00', arrivalTime: '07:30+1', duration: '7h 30m' },
  { flightNumber: 'TR892', airline: 'Scoot', origin: 'SIN', destination: 'CTS', departureTime: '05:45', arrivalTime: '16:45', duration: '10h 00m' },

  // HND / NRT / CTS -> SIN
  { flightNumber: 'JL35', airline: 'Japan Airlines', origin: 'HND', destination: 'SIN', departureTime: '00:05', arrivalTime: '06:15', duration: '7h 10m' },
  { flightNumber: 'NH843', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'SIN', departureTime: '00:35', arrivalTime: '06:45', duration: '7h 10m' },
  { flightNumber: 'SQ631', airline: 'Singapore Airlines', origin: 'HND', destination: 'SIN', departureTime: '09:15', arrivalTime: '15:20', duration: '7h 05m' },
  { flightNumber: 'NH841', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'SIN', departureTime: '11:05', arrivalTime: '17:15', duration: '7h 10m' },
  { flightNumber: 'JL37', airline: 'Japan Airlines', origin: 'HND', destination: 'SIN', departureTime: '11:25', arrivalTime: '17:35', duration: '7h 10m' },
  { flightNumber: 'SQ633', airline: 'Singapore Airlines', origin: 'HND', destination: 'SIN', departureTime: '16:40', arrivalTime: '22:50', duration: '7h 10m' },
  { flightNumber: 'SQ635', airline: 'Singapore Airlines', origin: 'HND', destination: 'SIN', departureTime: '22:55', arrivalTime: '04:55+1', duration: '7h 00m' },
  { flightNumber: 'TR895', airline: 'Scoot', origin: 'NRT', destination: 'SIN', departureTime: '08:50', arrivalTime: '15:30', duration: '7h 40m' },
  { flightNumber: 'SQ637', airline: 'Singapore Airlines', origin: 'NRT', destination: 'SIN', departureTime: '10:00', arrivalTime: '16:30', duration: '7h 30m' },
  { flightNumber: 'ZG53', airline: 'ZIPAIR Tokyo', origin: 'NRT', destination: 'SIN', departureTime: '16:40', arrivalTime: '23:10', duration: '7h 30m' },
  { flightNumber: 'NH803', airline: 'ANA (All Nippon Airways)', origin: 'NRT', destination: 'SIN', departureTime: '17:00', arrivalTime: '23:40', duration: '7h 40m' },
  { flightNumber: 'NH801', airline: 'ANA (All Nippon Airways)', origin: 'NRT', destination: 'SIN', departureTime: '18:00', arrivalTime: '00:45+1', duration: '7h 45m' },
  { flightNumber: 'JL711', airline: 'Japan Airlines', origin: 'NRT', destination: 'SIN', departureTime: '18:10', arrivalTime: '00:50+1', duration: '7h 40m' },
  { flightNumber: 'SQ11', airline: 'Singapore Airlines', origin: 'NRT', destination: 'SIN', departureTime: '18:50', arrivalTime: '01:20+1', duration: '7h 30m' },
  { flightNumber: 'SQ661', airline: 'Singapore Airlines', origin: 'CTS', destination: 'SIN', departureTime: '08:55', arrivalTime: '16:40', duration: '8h 45m' },
  { flightNumber: 'TR893', airline: 'Scoot', origin: 'CTS', destination: 'SIN', departureTime: '18:15', arrivalTime: '03:55+1', duration: '10h 40m' },

  // Domestic Japan: HND <-> CTS (Sapporo)
  { flightNumber: 'JL501', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '06:25', arrivalTime: '08:00', duration: '1h 35m' },
  { flightNumber: 'NH987', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '06:30', arrivalTime: '08:00', duration: '1h 30m' },
  { flightNumber: 'BC703', airline: 'Skymark Airlines', origin: 'HND', destination: 'CTS', departureTime: '06:45', arrivalTime: '08:20', duration: '1h 35m' },
  { flightNumber: 'HD11', airline: 'AIRDO', origin: 'HND', destination: 'CTS', departureTime: '06:50', arrivalTime: '08:20', duration: '1h 30m' },
  { flightNumber: 'NH51', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '07:00', arrivalTime: '08:30', duration: '1h 30m' },
  { flightNumber: 'JL503', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '07:30', arrivalTime: '09:00', duration: '1h 30m' },
  { flightNumber: 'JL505', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '08:00', arrivalTime: '09:35', duration: '1h 35m' },
  { flightNumber: 'NH53', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '08:00', arrivalTime: '09:30', duration: '1h 30m' },
  { flightNumber: 'HD15', airline: 'AIRDO', origin: 'HND', destination: 'CTS', departureTime: '08:15', arrivalTime: '09:45', duration: '1h 30m' },
  { flightNumber: 'JL507', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '08:55', arrivalTime: '10:35', duration: '1h 40m' },
  { flightNumber: 'NH55', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '09:00', arrivalTime: '10:35', duration: '1h 35m' },
  { flightNumber: 'NH57', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '09:30', arrivalTime: '11:05', duration: '1h 35m' },
  { flightNumber: 'JL509', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '10:05', arrivalTime: '11:40', duration: '1h 35m' },
  { flightNumber: 'HD19', airline: 'AIRDO', origin: 'HND', destination: 'CTS', departureTime: '10:15', arrivalTime: '11:45', duration: '1h 30m' },
  { flightNumber: 'JL511', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '10:25', arrivalTime: '12:00', duration: '1h 35m' },
  { flightNumber: 'NH61', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '11:00', arrivalTime: '12:40', duration: '1h 40m' },
  { flightNumber: 'BC711', airline: 'Skymark Airlines', origin: 'HND', destination: 'CTS', departureTime: '11:00', arrivalTime: '12:35', duration: '1h 35m' },
  { flightNumber: 'JL513', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '11:30', arrivalTime: '13:05', duration: '1h 35m' },
  { flightNumber: 'NH63', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '12:00', arrivalTime: '13:35', duration: '1h 35m' },
  { flightNumber: 'JL515', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '12:30', arrivalTime: '14:05', duration: '1h 35m' },
  { flightNumber: 'NH65', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '13:00', arrivalTime: '14:35', duration: '1h 35m' },
  { flightNumber: 'JL517', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '13:30', arrivalTime: '15:05', duration: '1h 35m' },
  { flightNumber: 'NH67', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '14:00', arrivalTime: '15:35', duration: '1h 35m' },
  { flightNumber: 'JL519', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '14:30', arrivalTime: '16:05', duration: '1h 35m' },
  { flightNumber: 'NH69', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '15:00', arrivalTime: '16:35', duration: '1h 35m' },
  { flightNumber: 'JL521', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '15:30', arrivalTime: '17:05', duration: '1h 35m' },
  { flightNumber: 'NH71', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '16:00', arrivalTime: '17:35', duration: '1h 35m' },
  { flightNumber: 'JL523', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '16:30', arrivalTime: '18:05', duration: '1h 35m' },
  { flightNumber: 'NH73', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '17:00', arrivalTime: '18:35', duration: '1h 35m' },
  { flightNumber: 'JL525', airline: 'Japan Airlines', origin: 'HND', destination: 'CTS', departureTime: '17:30', arrivalTime: '19:05', duration: '1h 35m' },
  { flightNumber: 'NH75', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '18:00', arrivalTime: '19:35', duration: '1h 35m' },
  { flightNumber: 'NH77', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '19:00', arrivalTime: '20:35', duration: '1h 35m' },
  { flightNumber: 'NH79', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'CTS', departureTime: '20:00', arrivalTime: '21:35', duration: '1h 35m' },

  // Domestic Japan: CTS -> HND
  { flightNumber: 'NH50', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '07:30', arrivalTime: '09:10', duration: '1h 40m' },
  { flightNumber: 'JL500', airline: 'Japan Airlines', origin: 'CTS', destination: 'HND', departureTime: '07:55', arrivalTime: '09:35', duration: '1h 40m' },
  { flightNumber: 'NH52', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '08:30', arrivalTime: '10:10', duration: '1h 40m' },
  { flightNumber: 'JL504', airline: 'Japan Airlines', origin: 'CTS', destination: 'HND', departureTime: '10:00', arrivalTime: '11:40', duration: '1h 40m' },
  { flightNumber: 'NH58', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '11:30', arrivalTime: '13:10', duration: '1h 40m' },
  { flightNumber: 'JL510', airline: 'Japan Airlines', origin: 'CTS', destination: 'HND', departureTime: '13:00', arrivalTime: '14:40', duration: '1h 40m' },
  { flightNumber: 'NH62', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '13:30', arrivalTime: '15:10', duration: '1h 40m' },
  { flightNumber: 'JL514', airline: 'Japan Airlines', origin: 'CTS', destination: 'HND', departureTime: '15:00', arrivalTime: '16:40', duration: '1h 40m' },
  { flightNumber: 'NH66', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '15:30', arrivalTime: '17:10', duration: '1h 40m' },
  { flightNumber: 'JL518', airline: 'Japan Airlines', origin: 'CTS', destination: 'HND', departureTime: '17:00', arrivalTime: '18:40', duration: '1h 40m' },
  { flightNumber: 'NH72', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '17:30', arrivalTime: '19:10', duration: '1h 40m' },
  { flightNumber: 'JL522', airline: 'Japan Airlines', origin: 'CTS', destination: 'HND', departureTime: '19:00', arrivalTime: '20:40', duration: '1h 40m' },
  { flightNumber: 'NH78', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HND', departureTime: '19:30', arrivalTime: '21:10', duration: '1h 40m' },

  // Domestic Japan: HND <-> HKD (Hakodate) & CTS <-> HKD
  { flightNumber: 'HD57', airline: 'AIRDO', origin: 'HND', destination: 'HKD', departureTime: '07:05', arrivalTime: '08:25', duration: '1h 20m' },
  { flightNumber: 'JL585', airline: 'Japan Airlines', origin: 'HND', destination: 'HKD', departureTime: '07:25', arrivalTime: '08:45', duration: '1h 20m' },
  { flightNumber: 'NH553', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'HKD', departureTime: '09:45', arrivalTime: '11:05', duration: '1h 20m' },
  { flightNumber: 'JL587', airline: 'Japan Airlines', origin: 'HND', destination: 'HKD', departureTime: '12:45', arrivalTime: '14:10', duration: '1h 25m' },
  { flightNumber: 'NH555', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'HKD', departureTime: '12:50', arrivalTime: '14:10', duration: '1h 20m' },
  { flightNumber: 'HD59', airline: 'AIRDO', origin: 'HND', destination: 'HKD', departureTime: '14:40', arrivalTime: '16:00', duration: '1h 20m' },
  { flightNumber: 'NH557', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'HKD', departureTime: '16:50', arrivalTime: '18:15', duration: '1h 25m' },
  { flightNumber: 'JL589', airline: 'Japan Airlines', origin: 'HND', destination: 'HKD', departureTime: '17:05', arrivalTime: '18:30', duration: '1h 25m' },
  { flightNumber: 'NH559', airline: 'ANA (All Nippon Airways)', origin: 'HND', destination: 'HKD', departureTime: '18:25', arrivalTime: '19:45', duration: '1h 20m' },
  { flightNumber: 'NH4853', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HKD', departureTime: '10:55', arrivalTime: '11:35', duration: '0h 40m' },
  { flightNumber: 'NH4857', airline: 'ANA (All Nippon Airways)', origin: 'CTS', destination: 'HKD', departureTime: '17:55', arrivalTime: '18:35', duration: '0h 40m' },
]

/**
 * Normalizes flight numbers like "cx 0714", "NH 061", "JL036" into canonical "CX714", "NH61", "JL36".
 */
export function normalizeFlightNumber(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const match = /^([A-Z]{2}|[0-9][A-Z]|[A-Z][0-9])0*(\d+[A-Z]?)$/.exec(compact)
  if (!match) return compact
  return `${match[1]}${match[2]}`
}

export function detectAirlineFromFlightNumber(raw: string): string | undefined {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const prefix = compact.slice(0, 2)
  return AIRLINE_NAMES[prefix]
}

export function lookupLocalFlight(raw: string): FlightScheduleRecord | null {
  const norm = normalizeFlightNumber(raw)
  if (!norm) return null
  return FLIGHT_DIRECTORY.find((f) => f.flightNumber === norm) ?? null
}

export function suggestFlightsByPrefix(raw: string, limit = 6): FlightScheduleRecord[] {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!compact) return []
  const norm = normalizeFlightNumber(compact)
  return FLIGHT_DIRECTORY.filter(
    (f) =>
      f.flightNumber.startsWith(compact) ||
      f.flightNumber.startsWith(norm) ||
      `${f.origin}-${f.destination}`.includes(compact),
  ).slice(0, limit)
}

export const AIRLABS_KEY_STORAGE = 'hokkaido2027_airlabs_api_key_v1'

export function loadAirLabsKey(): string {
  try {
    return window.localStorage.getItem(AIRLABS_KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export function saveAirLabsKey(key: string): void {
  try {
    const trimmed = key.trim()
    if (trimmed) {
      window.localStorage.setItem(AIRLABS_KEY_STORAGE, trimmed)
    } else {
      window.localStorage.removeItem(AIRLABS_KEY_STORAGE)
    }
  } catch {
    // ignore storage errors
  }
}

function formatMinutesToDuration(mins: number): string {
  if (!Number.isFinite(mins) || mins <= 0) return ''
  const h = Math.floor(mins / 60)
  const m = Math.round(mins % 60)
  return `${h}h ${String(m).padStart(2, '0')}m`
}

function extractHHMM(dateTimeStr?: string): string {
  if (!dateTimeStr) return ''
  const match = /(\d{2}:\d{2})/.exec(dateTimeStr)
  return match ? match[1] : ''
}

/**
 * Looks up a flight number from the built-in Asia-Japan schedule directory first,
 * then falls back to live AirLabs API if the user configured a free AirLabs API key.
 */
export async function lookupFlightSchedule(
  rawFlightNumber: string,
): Promise<{
  record: FlightScheduleRecord | null
  source: 'directory' | 'airlabs' | 'airline-only' | 'none'
  airlineGuess?: string
}> {
  const local = lookupLocalFlight(rawFlightNumber)
  if (local) {
    return { record: local, source: 'directory', airlineGuess: local.airline }
  }

  const norm = normalizeFlightNumber(rawFlightNumber)
  const airlineGuess = detectAirlineFromFlightNumber(rawFlightNumber)
  const apiKey = loadAirLabsKey()

  if (apiKey && norm.length >= 3) {
    try {
      const url = `https://airlabs.co/api/v9/schedules?flight_iata=${encodeURIComponent(
        norm,
      )}&api_key=${encodeURIComponent(apiKey)}`
      const res = await fetch(url)
      if (res.ok) {
        const data = (await res.json()) as {
          response?: {
            flight_iata?: string
            dep_iata?: string
            arr_iata?: string
            dep_time?: string
            arr_time?: string
            duration?: number
          }[]
        }
        const first = data.response?.[0]
        if (first?.dep_iata && first?.arr_iata) {
          return {
            source: 'airlabs',
            airlineGuess,
            record: {
              flightNumber: first.flight_iata || norm,
              airline: airlineGuess ?? norm.slice(0, 2),
              origin: first.dep_iata,
              destination: first.arr_iata,
              departureTime: extractHHMM(first.dep_time),
              arrivalTime: extractHHMM(first.arr_time),
              duration: first.duration
                ? formatMinutesToDuration(first.duration)
                : '',
            },
          }
        }
      }
    } catch {
      // fall through gracefully
    }
  }

  if (airlineGuess) {
    return { record: null, source: 'airline-only', airlineGuess }
  }
  return { record: null, source: 'none' }
}
