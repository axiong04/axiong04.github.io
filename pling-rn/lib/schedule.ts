/* Weekly availability schedule. Grid = 7 rows (Mon→Sun) × 4 slots
   (Morning / Afternoon / Evening / Night), each char 'f' (free) or 'b' (busy).
   Derived from a user's recurring routines; shown on the profile THIS WEEK heatmap,
   aggregated into a circle's best-times heat, and used to auto-set busy during blocks. */

const FREE_ROW = 'ffff';
const FREE_GRID = () => [FREE_ROW, FREE_ROW, FREE_ROW, FREE_ROW, FREE_ROW, FREE_ROW, FREE_ROW];

/** Hour (0-23) → slot index. Night wraps midnight (21:00–04:59). */
export function hourToSlot(h: number): number {
  if (h < 5) return 3;        // late night
  if (h < 12) return 0;       // morning
  if (h < 17) return 1;       // afternoon
  if (h < 21) return 2;       // evening
  return 3;                   // night
}

/* Parse a time string → minutes since midnight (0–1439), or null if invalid. Accepts:
   "7", "07", "12", "13" (bare hour, 24h) · "9:30", "13:45" (24h) · "1pm", "9:30am", "12 AM" (12h).
   Bare hours like "01"/"12" now work — the old parser required a colon, so they silently failed. */
export function parseTime(raw: string): number | null {
  const t = (raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/.exec(t);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const mer = m[3];
  if (min > 59) return null;
  if (mer) {
    if (h < 1 || h > 12) return null;            // 12h clock: 1–12 only
    h = mer[0] === 'p' ? (h === 12 ? 12 : h + 12) : (h === 12 ? 0 : h);
  } else if (h > 23) return null;                // 24h clock: 0–23
  return h * 60 + min;
}

/** Normalize any accepted time string → "HH:MM" (24h), or null if invalid. */
export function normalizeTime(raw: string): string | null {
  const m = parseTime(raw);
  if (m == null) return null;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Which slots a time range covers (sampled every 30 min). end<=start defaults to +1h. */
export function timeToSlots(start: string, end: string): number[] {
  const s = parseTime(start);
  if (s == null) return [];
  let e = parseTime(end);
  if (e == null || e <= s) e = s + 60;
  const slots = new Set<number>();
  for (let t = s; t < e; t += 30) slots.add(hourToSlot(Math.floor((t / 60) % 24)));
  return [...slots].sort((a, b) => a - b);
}

export type RoutineLike = { days: number[]; slots?: number[]; on: boolean };

/** Recurring routines → the 7×4 busy/free grid (a routine block marks its slots busy). */
export function routinesToGrid(routines: RoutineLike[]): string[] {
  const grid = Array.from({ length: 7 }, () => ['f', 'f', 'f', 'f']);
  for (const r of routines) {
    if (!r.on || !r.slots?.length) continue;
    for (const d of r.days) for (const sl of r.slots) {
      if (d >= 0 && d < 7 && sl >= 0 && sl < 4) grid[d][sl] = 'b';
    }
  }
  return grid.map((row) => row.join(''));
}

/** Current weekday (Mon=0) + slot, from the device clock. */
export function nowDaySlot(): { day: number; slot: number } {
  const d = new Date();
  return { day: (d.getDay() + 6) % 7, slot: hourToSlot(d.getHours()) };
}

/** Is the schedule busy right now? (no schedule → false / free) */
export function isBusyNow(schedule?: string[] | null): boolean {
  if (!schedule?.length) return false;
  const { day, slot } = nowDaySlot();
  return schedule[day]?.[slot] === 'b';
}

/** Aggregate member schedules into a circle heat matrix = # free per cell.
    Members without a schedule count as free (optimistic). */
export function heatFromSchedules(schedules: (string[] | undefined)[]): number[][] {
  const heat = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
  const grids = schedules.map((s) => (s?.length ? s : FREE_GRID()));
  for (let d = 0; d < 7; d++) for (let s = 0; s < 4; s++) {
    let free = 0;
    for (const g of grids) if (g[d]?.[s] !== 'b') free++;
    heat[d][s] = free;
  }
  return heat;
}

export { FREE_GRID };
