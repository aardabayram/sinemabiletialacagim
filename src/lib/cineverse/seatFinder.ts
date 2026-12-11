import type { RowRegion, SeatGroup, SeatMap, SeatRow, SeatSide } from "./types";

/**
 * Find all N-seat adjacent groups in the same row (strictly contiguous columns).
 * "Adjacent" = consecutive data-c values, no gap, no occupied seat between them.
 */
export function findAdjacentGroups(seatMap: SeatMap, partySize: number): SeatGroup[] {
  const groups: SeatGroup[] = [];
  if (partySize <= 0) return groups;
  const cols = seatMap.rows.flatMap((r) => r.seats.map((s) => s.col));
  const minCol = Math.min(...cols);
  const maxCol = Math.max(...cols);
  for (const row of seatMap.rows) {
    const sorted = [...row.seats].sort((a, b) => a.col - b.col);
    for (let i = 0; i + partySize <= sorted.length; i++) {
      const window = sorted.slice(i, i + partySize);
      // All must be available and columns must be consecutive (no gap)
      let ok = true;
      for (let j = 0; j < window.length; j++) {
        const seat = window[j]!;
        if (seat.occupied) { ok = false; break; }
        if (j > 0 && seat.col - window[j - 1]!.col !== 1) { ok = false; break; }
      }
      if (!ok) continue;
      const seatNumbers = window.map((s) => s.number);
      groups.push({
        row: row.letter,
        seats: window,
        seatNumbers,
        label: `${row.letter}${seatNumbers.join("-" + row.letter)}`.replace(
          new RegExp(`-${row.letter}(\\d)`, "g"),
          "-$1",
        ),
        region: classifyRow(row.rowIndex, seatMap.totalRows),
        side: classifySide((window[0]!.col + window[window.length - 1]!.col) / 2, minCol, maxCol),
      });
    }
  }
  return groups;
}

/**
 * Classify a row as front / middle / back based on position among all rows.
 * Rough thirds: front ~bottom third of row indices, middle ~middle, back ~top.
 * Row index 0 is the first row listed (closest to screen on most Vista plans).
 */
export function classifyRow(rowIndex: number, totalRows: number): RowRegion {
  if (totalRows <= 0) return "middle";
  const ratio = rowIndex / Math.max(totalRows - 1, 1);
  if (ratio <= 1 / 3) return "front";
  if (ratio >= 2 / 3) return "back";
  return "middle";
}

/**
 * Left/center/right as seen by someone facing the screen. The site draws the seat table rotated 180°
 * under the screen, so low column indices (seat 1 side) end up on the viewer's right.
 */
export function classifySide(midCol: number, minCol: number, maxCol: number): SeatSide {
  const ratio = (midCol - minCol) / Math.max(maxCol - minCol, 1);
  if (ratio < 1 / 3) return "right";
  if (ratio > 2 / 3) return "left";
  return "center";
}

/**
 * Rank seat groups by:
 *  1. Match of row preference (preferred regions first).
 *  2. Centrality within row (seats closer to middle of row score higher).
 *  3. Row centrality (middle rows generally preferred when no preference).
 */
export function rankGroups(
  groups: SeatGroup[],
  seatMap: SeatMap,
  preferences: RowRegion[],
): SeatGroup[] {
  const prefSet = new Set(preferences);
  const scored = groups.map((g) => {
    const row = seatMap.rows.find((r) => r.letter === g.row);
    const rowCenterRatio = row ? centralityRatio(row) : 0;
    const seatCenterRatio = centralityOfSeats(g.seats.map((s) => s.col), row);
    const regionMatch = prefSet.size === 0 || prefSet.has(g.region) ? 1 : 0;
    const score =
      regionMatch * 1000 + seatCenterRatio * 100 + rowCenterRatio * 10;
    return { g, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.g);
}

function centralityRatio(row: SeatRow): number {
  // How centered is this row among all rows? 1 = middle, 0 = edge
  // (Not useful on its own — we compare rows by rowIndex position.)
  return 1 - Math.abs(0.5 - row.rowIndex / 10);
}

function centralityOfSeats(cols: number[], row?: SeatRow): number {
  if (!row || cols.length === 0) return 0;
  const minCol = Math.min(...row.seats.map((s) => s.col));
  const maxCol = Math.max(...row.seats.map((s) => s.col));
  const width = Math.max(maxCol - minCol, 1);
  const groupMid = (cols[0]! + cols[cols.length - 1]!) / 2;
  const rowMid = (minCol + maxCol) / 2;
  const dist = Math.abs(groupMid - rowMid) / width;
  return 1 - dist;
}

export function filterGroups(
  groups: SeatGroup[],
  rows: RowRegion[],
  sides: SeatSide[],
): SeatGroup[] {
  return groups.filter((g) =>
    (rows.length === 0 || rows.includes(g.region))
    && (sides.length === 0 || sides.includes(g.side)),
  );
}
