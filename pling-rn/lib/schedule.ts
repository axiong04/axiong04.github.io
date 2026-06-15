/* Weekly availability schedule. Grid = 7 rows (Mon→Sun) × 6 slots, each char 'f' free / 'm' partly
   booked / 'b' fully booked. Slots (SLOT_LABELS):
     Early 6–9 · Morning 9–12 · Noon 12–15 · Afternoon 15–18 · Evening 18–21 · Night 21–6 (wraps).
   Derived from a user's recurring routines; shown on the profile THIS WEEK heatmap, aggregated into
   a circle's best-times heat, and used to auto-set busy during blocks. */

export const SLOT_COUNT = 6;
/** Short column headers for the 6 slots (shared by every grid renderer). */
export const SLOT_LABELS = ['EARLY', 'MORN', 'NOON', 'AFT', 'EVE', 'NIGHT'];
/** Long forms (used in "best times" copy). */
export const SLOT_LABELS_LONG = ['early morning', 'morning', 'midday', 'afternoon', 'evening', 'night'];

const FREE_ROW = 'f'.repeat(SLOT_COUNT);
const FREE_GRID = () => Array.from({ length: 7 }, () => FREE_ROW);

/** Coerce any stored schedule to a valid 7×SLOT_COUNT grid (pads short rows free, truncates long) so
    renderers stay aligned even on legacy 4-slot data that predates the 6-slot grid. */
export function normalizeWeek(schedule?: string[] | null): string[] {
  if (!schedule?.length) return FREE_GRID();
  return Array.from({ length: 7 }, (_, d) => (`${schedule[d] ?? ''}${FREE_ROW}`).slice(0, SLOT_COUNT));
}

/** Hour (0-23) → slot index. Night (5) wraps midnight (21:00–05:59). */
export function hourToSlot(h: number): number {
  if (h < 6) return 5;        // 00:00–05:59 → Night (wrap)
  if (h < 9) return 0;        // Early     06–09
  if (h < 12) return 1;       // Morning   09–12
  if (h < 15) return 2;       // Noon      12–15
  if (h < 18) return 3;       // Afternoon 15–18
  if (h < 21) return 4;       // Evening   18–21
  return 5;                   // Night     21–24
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

export type RoutineLike = { days: number[]; slots?: number[]; start?: string; end?: string; on: boolean };

/* Minute ranges [start, end) each slot spans over a 1440-min day. Night wraps midnight, so it's two
   ranges. Drives the 3-state grid below: a slot is gray only when EVERY one of its minutes is booked. */
const SLOT_RANGES: [number, number][][] = [
  [[360, 540]],             // Early     06:00–09:00
  [[540, 720]],             // Morning   09:00–12:00
  [[720, 900]],             // Noon      12:00–15:00
  [[900, 1080]],            // Afternoon 15:00–18:00
  [[1080, 1260]],           // Evening   18:00–21:00
  [[1260, 1440], [0, 360]], // Night     21:00–06:00 (wraps midnight)
];

/* Recurring routines → the 7×4 schedule grid, 3 states per cell:
     'f' free  — nothing booked in that block        → green
     'm' some  — an event covers part of the block    → yellow
     'b' full  — events cover the WHOLE block          → gray
   Coverage is computed at minute resolution from each routine's start/end (legacy routines without
   parseable times fall back to marking their whole slots booked). */
export function routinesToGrid(routines: RoutineLike[]): string[] {
  // per-day minute coverage: 1 = an event is happening that minute
  const cover = Array.from({ length: 7 }, () => new Uint8Array(1440));
  const mark = (d: number, a: number, b: number) => {
    if (d < 0 || d > 6) return;
    for (let m = Math.max(0, a); m < Math.min(1440, b); m++) cover[d][m] = 1;
  };
  for (const r of routines) {
    if (!r.on) continue;
    const s = r.start ? parseTime(r.start) : null;
    if (s != null) {
      let e = r.end ? parseTime(r.end) : null;
      if (e == null || e <= s) e = s + 60; // open-ended / bad end → 1h block
      for (const d of r.days) mark(d, s, e);
    } else if (r.slots?.length) {
      // legacy routine with no parseable time → book its whole slots
      for (const d of r.days) for (const sl of r.slots) for (const [a, b] of SLOT_RANGES[sl] ?? []) mark(d, a, b);
    }
  }
  // collapse each slot's minutes to f / m / b
  const grid = Array.from({ length: 7 }, () => Array.from({ length: SLOT_COUNT }, () => 'f'));
  for (let d = 0; d < 7; d++) for (let sl = 0; sl < SLOT_COUNT; sl++) {
    let total = 0, booked = 0;
    for (const [a, b] of SLOT_RANGES[sl]) for (let m = a; m < b; m++) { total++; if (cover[d][m]) booked++; }
    grid[d][sl] = booked === 0 ? 'f' : booked >= total ? 'b' : 'm';
  }
  return grid.map((row) => row.join(''));
}

/** Current weekday (Mon=0) + slot, from the device clock. */
export function nowDaySlot(): { day: number; slot: number } {
  const d = new Date();
  return { day: (d.getDay() + 6) % 7, slot: hourToSlot(d.getHours()) };
}

/** Is the schedule busy right now? Any event in the current block counts ('m' or 'b'), matching the
    pre-3-state behaviour where a routine touching the slot made it busy. (no schedule → free) */
export function isBusyNow(schedule?: string[] | null): boolean {
  if (!schedule?.length) return false;
  const { day, slot } = nowDaySlot();
  const c = schedule[day]?.[slot];
  return c != null && c !== 'f';
}

/** Aggregate member schedules into a circle heat matrix = # free per cell.
    Members without a schedule count as free (optimistic). */
export function heatFromSchedules(schedules: (string[] | undefined)[]): number[][] {
  const heat = Array.from({ length: 7 }, () => Array.from({ length: SLOT_COUNT }, () => 0));
  const grids = schedules.map((s) => (s?.length ? s : FREE_GRID()));
  for (let d = 0; d < 7; d++) for (let s = 0; s < SLOT_COUNT; s++) {
    let free = 0;
    for (const g of grids) if (g[d]?.[s] !== 'b') free++;
    heat[d][s] = free;
  }
  return heat;
}

export { FREE_GRID };
