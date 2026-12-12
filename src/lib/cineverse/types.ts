export interface Cinema {
  id: string;
  title: string;
  slug: string;
  address: string;
  city: string;
  cinemaBranchNo: string;
  vistaCinemaId: string;
  latitude: string;
  longitude: string;
  technologies: string[];
}

export interface Film {
  id: string;
  title: string;
  presale: boolean;
  posterUrl?: string;
  detailPath?: string;
  releaseDate: string;
  formats: string[];
}

export type Dimension = "2D" | "3D";
export type AudioLanguage = "altyazili" | "dublaj";
export type FormatCombo = `${Dimension}-${AudioLanguage}`;
export type SeatSide = "left" | "center" | "right";

export interface SessionDate {
  date: string;
  dayName: string;
  monthLongName: string;
}

export interface Showtime {
  sessionId: string;
  cinemaCode: string;
  time: string;
  timeStr: string;
  dateStr: string;
  showtimeKey: string;
  available: boolean;
  warning: string;
  hallTech?: string;
  formatLabel: string;
  dimension: Dimension | null;
  language: AudioLanguage | null;
  bookingHref: string;
}

export interface Seat {
  row: string;
  rowIndex: number;
  col: number;
  number: number;
  areaCategoryCode: string;
  area: number;
  occupied: boolean;
  handicapped: boolean;
  loveseat: boolean;
  pairId?: string;
  state?: "free" | "occupied" | "other" | "unknown";
}

export interface SeatRow {
  letter: string;
  rowIndex: number;
  seats: Seat[];
}

export interface SeatMap {
  rows: SeatRow[];
  totalRows: number;
  totalSeats: number;
  occupiedSeats: number;
  availableSeats: number;
  ticketPrices?: TicketPrice[];
  ticketName?: string;
  capturedAt?: string;
  orientation?: Orientation;
}

export interface TicketPrice { name: string; price: number; restricted: boolean; }
export type TicketPreference = "full" | "student" | "cinema-day" | "any";
export type Orientation = "bottom" | "top";

export interface SeatGroup {
  row: string;
  seats: Seat[];
  seatNumbers: number[];
  label: string;
  region: "front" | "middle" | "back";
  side: SeatSide;
  score?: number;
}

export type RowRegion = "front" | "middle" | "back";

export interface SearchQuery {
  city: string;
  movieQuery: string;
  movieId?: string;
  dates: string[];
  timeRangeStart: string;
  timeRangeEnd: string;
  partySize: number;
  rowPreferences: RowRegion[];
  seatSides?: SeatSide[];
  seatZones?: Array<`${RowRegion}-${SeatSide}`>;
  formats?: FormatCombo[];
  hallTypes?: import("./hallTypes").HallType[];
  cinemaIds?: string[];
  ticketPreference?: TicketPreference;
  orientation?: Orientation;
}

export interface SessionMatch {
  cinema: Cinema;
  showtime: Showtime;
  bookingUrl: string;
}

export interface SearchResultSession extends SessionMatch {
  seatMap: SeatMap;
  suggestedGroups: SeatGroup[];
}

export interface SeatIssue {
  sessionKey: string;
  kind: "ticket-unavailable" | "insufficient" | "temporary" | "unknown";
  message: string;
}

export interface SearchResult {
  movieId: string;
  movieTitle: string;
  partySize: number;
  sessions: SearchResultSession[];
  errors: Array<{ where: string; message: string }>;
  matchedSessions?: number;
  matches?: SessionMatch[];
  seatIssues?: SeatIssue[];
  attemptedSessions?: number;
  scanStopped?: string;
}
