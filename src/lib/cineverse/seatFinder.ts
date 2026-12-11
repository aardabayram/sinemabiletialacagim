import type { RowRegion, SeatGroup, SeatMap, SeatSide, Orientation } from "./types";

/**
 * Find all N-seat adjacent groups in the same row (strictly contiguous columns).
 * "Adjacent" = consecutive data-c values, no gap, no occupied seat between them.
 */
export function findAdjacentGroups(seatMap: SeatMap, partySize: number, orientation: Orientation = "bottom"): SeatGroup[] {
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
        if ((seat.state ? seat.state !== "free" : seat.occupied || seat.handicapped) || seat.area !== window[0]!.area || seat.areaCategoryCode !== window[0]!.areaCategoryCode) { ok = false; break; }
        if (seat.loveseat && (!seat.pairId || sorted.some(s => s.pairId === seat.pairId && !window.includes(s)))) { ok = false; break; }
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
        region: classifyRow(orientation === "bottom" ? row.rowIndex : seatMap.totalRows - 1 - row.rowIndex, seatMap.totalRows),
        side: classifySide((window[0]!.col + window[window.length - 1]!.col) / 2, minCol, maxCol, orientation),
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
export function classifySide(midCol: number, minCol: number, maxCol: number, orientation: Orientation = "bottom"): SeatSide {
  if (minCol === maxCol) return "center";
  const ratio = (midCol - minCol) / (maxCol - minCol);
  if (ratio < 1 / 3) return orientation === "bottom" ? "right" : "left";
  if (ratio > 2 / 3) return orientation === "bottom" ? "left" : "right";
  return "center";
}

/**
 * Rank seat groups by:
 *  1. Match of row preference (preferred regions first).
 *  2. Centrality within row (seats closer to middle of row score higher).
 *  3. Row centrality (middle rows generally preferred when no preference).
 */
export function rankGroups(groups: SeatGroup[], seatMap: SeatMap, preferences: RowRegion[], orientation: Orientation = "bottom"): SeatGroup[] {
  const xs = seatMap.rows.flatMap(r => r.seats.map(s => s.col)).sort((a,b) => a-b);
  if (!xs.length) return [];
  const min = xs[0]!, max = xs[xs.length-1]!, mid = (min+max)/2;
  return groups.map(g => {
    const index = g.seats[0]?.rowIndex ?? 0;
    const depth = seatMap.totalRows <= 1 ? 0.65 : (orientation === "bottom" ? index : seatMap.totalRows-1-index) / (seatMap.totalRows-1);
    const center = (g.seats[0]!.col + g.seats[g.seats.length-1]!.col)/2;
    const score = Math.max(0,Math.min(100,Math.round(100 - 65*Math.abs(center-mid)*2/Math.max(1,max-min) - 35*Math.abs(depth-.65)/.65)));
    return {...g,score};
  }).sort((a,b) => Number(preferences.includes(b.region))-Number(preferences.includes(a.region)) || (b.score ?? 0)-(a.score ?? 0));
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
