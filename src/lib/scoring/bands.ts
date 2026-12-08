export interface BandRow {
  minRaw: number;
  maxRaw: number;
  band: number;
}

export type RoundingMode = "nearest_half_up" | "down_to_half";

export function validateBandTableRows(
  rows: BandRow[],
  totalQuestions: number
): { valid: true } | { valid: false; error: string } {
  if (!Number.isInteger(totalQuestions) || totalQuestions <= 0) {
    return { valid: false, error: "Total questions must be a positive integer." };
  }
  if (rows.length === 0) {
    return { valid: false, error: "Band table must have at least one row." };
  }

  const covered = new Array<number>(totalQuestions + 1).fill(0);

  for (const row of rows) {
    if (
      !Number.isInteger(row.minRaw) ||
      !Number.isInteger(row.maxRaw) ||
      row.minRaw < 0 ||
      row.maxRaw > totalQuestions ||
      row.minRaw > row.maxRaw
    ) {
      return {
        valid: false,
        error: `Invalid raw range ${row.minRaw}-${row.maxRaw} for 0..${totalQuestions}.`,
      };
    }
    const doubled = Math.round(row.band * 2);
    if (
      row.band < 0 ||
      row.band > 9 ||
      Math.abs(row.band * 2 - doubled) > 1e-9
    ) {
      return {
        valid: false,
        error: `Band ${row.band} must be between 0 and 9 in 0.5 increments.`,
      };
    }
    for (let q = row.minRaw; q <= row.maxRaw; q++) {
      covered[q] += 1;
      if (covered[q] > 1) {
        return {
          valid: false,
          error: `Overlapping band row at raw score ${q}.`,
        };
      }
    }
  }

  const missing: number[] = [];
  for (let q = 0; q <= totalQuestions; q++) {
    if (covered[q] === 0) missing.push(q);
  }
  if (missing.length > 0) {
    return {
      valid: false,
      error: `Missing raw score coverage for: ${missing.slice(0, 10).join(", ")}${missing.length > 10 ? "..." : ""}`,
    };
  }

  return { valid: true };
}

export function lookupBand(rawScore: number, rows: BandRow[]): number {
  const clamped = Math.max(0, Math.round(rawScore));
  for (const r of rows) {
    if (clamped >= r.minRaw && clamped <= r.maxRaw) {
      return r.band;
    }
  }
  return 0;
}

export function roundHalf(value: number, mode: RoundingMode): number {
  if (value <= 0) return 0;
  if (value >= 9) return 9;
  if (mode === "down_to_half") {
    return Math.floor(value * 2 + 1e-9) / 2;
  }
  return Math.floor(value * 2 + 0.5 + 1e-9) / 2;
}

export function calculateWritingBand(
  task1Scores: number[],
  task2Scores: number[],
  opts: { task2Weight: number; rounding: RoundingMode }
): { task1Band: number; task2Band: number; band: number } {
  const avg = (arr: number[]) =>
    arr.length === 0 ? 0 : arr.reduce((a, b) => a + b, 0) / arr.length;
  const t1Raw = avg(task1Scores);
  const t2Raw = avg(task2Scores);
  const w = opts.task2Weight > 0 ? opts.task2Weight : 2;
  const weighted = (t1Raw + w * t2Raw) / (1 + w);
  return {
    task1Band: roundHalf(t1Raw, opts.rounding),
    task2Band: roundHalf(t2Raw, opts.rounding),
    band: roundHalf(weighted, opts.rounding),
  };
}

export function calculateSpeakingBand(
  scores: number[],
  rounding: RoundingMode
): number {
  if (scores.length === 0) return 0;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  return roundHalf(mean, rounding);
}

export function calculateOverallBand(
  components: {
    listening: number | null;
    reading: number | null;
    writing: number | null;
    speaking: number | null;
  },
  opts?: { includeSpeaking?: boolean }
): number | null {
  const { listening, reading, writing, speaking } = components;
  const includeSpeaking = opts?.includeSpeaking ?? true;

  if (listening === null || reading === null || writing === null) {
    return null;
  }

  if (!includeSpeaking) {
    return roundHalf((listening + reading + writing) / 3, "nearest_half_up");
  }

  if (speaking === null) {
    return null;
  }

  const s2 =
    Math.round(listening * 2) +
    Math.round(reading * 2) +
    Math.round(writing * 2) +
    Math.round(speaking * 2);
  return Math.floor((s2 + 2) / 4) / 2;
}
