import { describe, it, expect } from "vitest";
import {
  checkObjectiveAnswer,
  expandAnswerKey,
  normalizeAnswer,
  scoreMcqMultiGroup,
} from "@/lib/scoring/normalize";
import {
  calculateOverallBand,
  calculateSpeakingBand,
  calculateWritingBand,
  lookupBand,
  roundHalf,
  validateBandTableRows,
  type BandRow,
} from "@/lib/scoring/bands";

describe("IELTS answer normalization & expansion", () => {
  it("normalizes whitespace, smart quotes, dashes, and trailing punctuation", () => {
    expect(normalizeAnswer("  ‘Sixty–Nine’,  ")).toBe("'sixty-nine'");
    expect(normalizeAnswer("  Oxygen. ")).toBe("oxygen");
    expect(normalizeAnswer("  A   big   STREAM; ")).toBe("a big stream");
  });

  it("expands optional parentheses and slash alternatives", () => {
    const expanded = expandAnswerKey("(the) river/stream");
    expect(expanded).toEqual(
      expect.arrayContaining(["river", "the river", "stream", "the stream"])
    );
    expect(expanded).toHaveLength(4);

    expect(expandAnswerKey("habitat(s)")).toEqual(["habitat", "habitats"]);
    expect(expandAnswerKey("69 / sixty-nine")).toEqual(["69", "sixty-nine"]);
  });

  it("enforces exact spelling while ignoring case and trailing punctuation", () => {
    const key = {
      accepted: expandAnswerKey("rectangular"),
      matchMode: "text" as const,
    };
    expect(checkObjectiveAnswer("  Rectangular. ", key)).toBe(true);
    expect(checkObjectiveAnswer("rectangulr", key)).toBe(false);
  });

  it("scores mcq_multi groups accurately and caps at question count", () => {
    expect(scoreMcqMultiGroup(["B", "D"], ["B", "D"], 2)).toEqual({
      score: 2,
      perQuestionCorrect: [true, true],
    });
    expect(scoreMcqMultiGroup(["B", "A"], ["B", "D"], 2)).toEqual({
      score: 1,
      perQuestionCorrect: [true, false],
    });
    expect(scoreMcqMultiGroup(["A", "B", "D"], ["B", "D"], 2)).toEqual({
      score: 1,
      perQuestionCorrect: [true, false],
    });
  });
});

describe("IELTS band conversion & rounding math", () => {
  it("computes overall band using IELTS rounding rules", () => {
    // 6.5 + 6.5 + 6.0 + 6.0 = 25 / 4 = 6.25 -> 6.5
    expect(
      calculateOverallBand({
        listening: 6.5,
        reading: 6.5,
        writing: 6.0,
        speaking: 6.0,
      })
    ).toBe(6.5);

    // 7.0 + 7.0 + 6.5 + 6.5 = 27 / 4 = 6.75 -> 7.0
    expect(
      calculateOverallBand({
        listening: 7.0,
        reading: 7.0,
        writing: 6.5,
        speaking: 6.5,
      })
    ).toBe(7.0);

    // 6.5 + 6.0 + 6.0 + 6.0 = 24.5 / 4 = 6.125 -> 6.0
    expect(
      calculateOverallBand({
        listening: 6.5,
        reading: 6.0,
        writing: 6.0,
        speaking: 6.0,
      })
    ).toBe(6.0);

    // 6.5 + 6.5 + 6.5 + 6.0 = 25.5 / 4 = 6.375 -> 6.5
    expect(
      calculateOverallBand({
        listening: 6.5,
        reading: 6.5,
        writing: 6.5,
        speaking: 6.0,
      })
    ).toBe(6.5);

    // Incomplete returns null
    expect(
      calculateOverallBand({
        listening: 7.0,
        reading: 7.0,
        writing: null,
        speaking: 7.0,
      })
    ).toBeNull();

    // 3-module Full Mock (L+R+W, Speaking omitted)
    // (7.0 + 7.0 + 6.5) / 3 = 6.833... -> 7.0
    expect(
      calculateOverallBand(
        {
          listening: 7.0,
          reading: 7.0,
          writing: 6.5,
          speaking: null,
        },
        { includeSpeaking: false }
      )
    ).toBe(7.0);

    // (6.5 + 6.0 + 6.0) / 3 = 6.166... -> 6.0
    expect(
      calculateOverallBand(
        {
          listening: 6.5,
          reading: 6.0,
          writing: 6.0,
          speaking: null,
        },
        { includeSpeaking: false }
      )
    ).toBe(6.0);

    // 3-module still returns null while Writing is ungraded
    expect(
      calculateOverallBand(
        {
          listening: 7.0,
          reading: 7.0,
          writing: null,
          speaking: null,
        },
        { includeSpeaking: false }
      )
    ).toBeNull();
  });

  it("validates band table coverage without gaps or overlaps", () => {
    const validRows: BandRow[] = [
      { minRaw: 39, maxRaw: 40, band: 9 },
      { minRaw: 30, maxRaw: 38, band: 7.5 },
      { minRaw: 0, maxRaw: 29, band: 5 },
    ];
    expect(validateBandTableRows(validRows, 40)).toEqual({ valid: true });
    expect(lookupBand(35, validRows)).toBe(7.5);

    const gapRows: BandRow[] = [
      { minRaw: 39, maxRaw: 40, band: 9 },
      { minRaw: 0, maxRaw: 37, band: 5 },
    ];
    expect(validateBandTableRows(gapRows, 40).valid).toBe(false);

    const overlapRows: BandRow[] = [
      { minRaw: 30, maxRaw: 40, band: 8 },
      { minRaw: 0, maxRaw: 30, band: 5 },
    ];
    expect(validateBandTableRows(overlapRows, 40).valid).toBe(false);
  });

  it("calculates Writing and Speaking bands with configurable rounding", () => {
    expect(roundHalf(6.25, "nearest_half_up")).toBe(6.5);
    expect(roundHalf(6.25, "down_to_half")).toBe(6.0);

    const w = calculateWritingBand([6, 6, 6, 6], [7, 7, 7, 7], {
      task2Weight: 2,
      rounding: "nearest_half_up",
    });
    // (6 + 2*7)/3 = 20/3 = 6.666 -> 6.5
    expect(w).toEqual({ task1Band: 6.0, task2Band: 7.0, band: 6.5 });

    // Speaking mean: (7+7+6+7)/4 = 6.75 -> 7.0 (nearest) or 6.5 (down)
    expect(calculateSpeakingBand([7, 7, 6, 7], "nearest_half_up")).toBe(7.0);
    expect(calculateSpeakingBand([7, 7, 6, 7], "down_to_half")).toBe(6.5);
  });
});
