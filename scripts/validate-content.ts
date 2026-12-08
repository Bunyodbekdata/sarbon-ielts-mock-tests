import fs from "node:fs";
import path from "node:path";
import {
  ListeningContentSchema,
  ReadingContentSchema,
  SpeakingContentSchema,
  WritingContentSchema,
} from "../src/lib/content/schema";
import { expandAnswerKey } from "../src/lib/scoring/normalize";

interface ReportItem {
  file: string;
  title: string;
  module: string;
  questionsCount: number;
  issues: string[];
  errors: string[];
}

function checkImageExists(baseDir: string, imgPath: string | null | undefined, errors: string[]) {
  if (!imgPath) return;
  const full = path.resolve(baseDir, imgPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing image file: ${imgPath}`);
  }
}

function main() {
  const root = process.cwd();
  const reportItems: ReportItem[] = [];
  let fatalCount = 0;

  // 1. Validate Cambridge 19 Tests 1..4
  for (let n = 1; n <= 4; n++) {
    const testDir = path.join(root, "content", "cambridge-19", `test-${n}`);
    if (!fs.existsSync(testDir)) {
      fatalCount++;
      reportItems.push({
        file: `content/cambridge-19/test-${n}`,
        title: `Cambridge 19 Test ${n}`,
        module: "all",
        questionsCount: 0,
        issues: [],
        errors: ["Test directory missing"],
      });
      continue;
    }

    // Listening
    const lPath = path.join(testDir, "listening.json");
    if (fs.existsSync(lPath)) {
      const errs: string[] = [];
      const raw = JSON.parse(fs.readFileSync(lPath, "utf8"));
      const parsed = ListeningContentSchema.safeParse(raw);
      if (!parsed.success) {
        fatalCount++;
        reportItems.push({
          file: `content/cambridge-19/test-${n}/listening.json`,
          title: raw.title || `Cambridge 19 Test ${n} Listening`,
          module: "listening",
          questionsCount: 0,
          issues: [],
          errors: [parsed.error.message],
        });
      } else {
        const data = parsed.data;
        const qNums: number[] = [];
        for (const p of data.parts) {
          const audioFull = path.join(root, "content-src", "cambridge-19", "audio", p.audioFile);
          if (!fs.existsSync(audioFull)) {
            errs.push(`Missing audio file: ${p.audioFile}`);
          }
          for (const g of p.questionGroups) {
            checkImageExists(testDir, g.image, errs);
            for (const q of g.questions) {
              qNums.push(q.number);
              if (expandAnswerKey(q.answerKey.original).length === 0) {
                errs.push(`Empty expanded answer key for Q${q.number}`);
              }
              if (
                (g.type === "mcq_single" || g.type === "mcq_multi") &&
                !(q.options?.length || g.options?.length)
              ) {
                errs.push(`MCQ Q${q.number} missing options`);
              }
            }
          }
        }
        const sorted = [...qNums].sort((a, b) => a - b);
        const expected = Array.from({ length: 40 }, (_, i) => i + 1);
        if (JSON.stringify(sorted) !== JSON.stringify(expected)) {
          errs.push(`Listening question numbers mismatch: got ${sorted.length} questions (${sorted.join(",")})`);
        }
        if (errs.length > 0) fatalCount += errs.length;
        reportItems.push({
          file: `content/cambridge-19/test-${n}/listening.json`,
          title: data.title,
          module: "listening",
          questionsCount: qNums.length,
          issues: data.issues,
          errors: errs,
        });
      }
    }

    // Reading
    const rPath = path.join(testDir, "reading.json");
    if (!fs.existsSync(rPath)) {
      fatalCount++;
      reportItems.push({
        file: `content/cambridge-19/test-${n}/reading.json`,
        title: `Cambridge 19 Test ${n} Reading`,
        module: "reading",
        questionsCount: 0,
        issues: [],
        errors: ["Missing reading.json"],
      });
    } else {
      const errs: string[] = [];
      const raw = JSON.parse(fs.readFileSync(rPath, "utf8"));
      const parsed = ReadingContentSchema.safeParse(raw);
      if (!parsed.success) {
        fatalCount++;
        reportItems.push({
          file: `content/cambridge-19/test-${n}/reading.json`,
          title: raw.title || `Cambridge 19 Test ${n} Reading`,
          module: "reading",
          questionsCount: 0,
          issues: [],
          errors: [parsed.error.message],
        });
      } else {
        const data = parsed.data;
        const qNums: number[] = [];
        for (const p of data.passages) {
          checkImageExists(testDir, p.image, errs);
          for (const g of p.questionGroups) {
            checkImageExists(testDir, g.image, errs);
            for (const q of g.questions) {
              qNums.push(q.number);
              if (expandAnswerKey(q.answerKey.original).length === 0) {
                errs.push(`Empty expanded answer key for Q${q.number}`);
              }
              if (
                (g.type === "mcq_single" || g.type === "mcq_multi") &&
                !(q.options?.length || g.options?.length)
              ) {
                errs.push(`MCQ Q${q.number} missing options`);
              }
            }
          }
        }
        const sorted = [...qNums].sort((a, b) => a - b);
        const expected = Array.from({ length: 40 }, (_, i) => i + 1);
        if (JSON.stringify(sorted) !== JSON.stringify(expected)) {
          errs.push(`Reading question numbers mismatch: got ${sorted.length} questions`);
        }
        if (errs.length > 0) fatalCount += errs.length;
        reportItems.push({
          file: `content/cambridge-19/test-${n}/reading.json`,
          title: data.title,
          module: "reading",
          questionsCount: qNums.length,
          issues: data.issues,
          errors: errs,
        });
      }
    }

    // Writing
    const wPath = path.join(testDir, "writing.json");
    if (fs.existsSync(wPath)) {
      const errs: string[] = [];
      const raw = JSON.parse(fs.readFileSync(wPath, "utf8"));
      const parsed = WritingContentSchema.safeParse(raw);
      if (!parsed.success) {
        errs.push(parsed.error.message);
        fatalCount++;
      } else {
        for (const task of parsed.data.tasks) {
          checkImageExists(testDir, task.image, errs);
        }
        if (errs.length > 0) fatalCount += errs.length;
        reportItems.push({
          file: `content/cambridge-19/test-${n}/writing.json`,
          title: parsed.data.title,
          module: "writing",
          questionsCount: parsed.data.tasks.length,
          issues: parsed.data.issues,
          errors: errs,
        });
      }
    }

    // Speaking
    const sPath = path.join(testDir, "speaking.json");
    if (fs.existsSync(sPath)) {
      const errs: string[] = [];
      const raw = JSON.parse(fs.readFileSync(sPath, "utf8"));
      const parsed = SpeakingContentSchema.safeParse(raw);
      if (!parsed.success) {
        errs.push(parsed.error.message);
        fatalCount++;
      } else {
        reportItems.push({
          file: `content/cambridge-19/test-${n}/speaking.json`,
          title: parsed.data.title,
          module: "speaking",
          questionsCount: parsed.data.parts.length,
          issues: parsed.data.issues,
          errors: errs,
        });
      }
    }
  }

  // 2. Validate Sarbon PDF extracted tests
  const sarbonDir = path.join(root, "content", "sarbon");
  if (fs.existsSync(sarbonDir)) {
    for (const fn of fs.readdirSync(sarbonDir).filter((f) => f.endsWith(".json")).sort()) {
      const fp = path.join(sarbonDir, fn);
      const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
      const errs: string[] = [];
      if (raw.module === "writing") {
        const parsed = WritingContentSchema.safeParse(raw);
        if (!parsed.success) errs.push(parsed.error.message);
        else {
          for (const task of parsed.data.tasks) {
            checkImageExists(sarbonDir, task.image, errs);
          }
          reportItems.push({
            file: `content/sarbon/${fn}`,
            title: parsed.data.title,
            module: "writing",
            questionsCount: parsed.data.tasks.length,
            issues: parsed.data.issues,
            errors: errs,
          });
        }
      } else if (raw.module === "speaking") {
        const parsed = SpeakingContentSchema.safeParse(raw);
        if (!parsed.success) errs.push(parsed.error.message);
        else {
          reportItems.push({
            file: `content/sarbon/${fn}`,
            title: parsed.data.title,
            module: "speaking",
            questionsCount: parsed.data.parts.length,
            issues: parsed.data.issues,
            errors: errs,
          });
        }
      }
      if (errs.length > 0) fatalCount += errs.length;
    }
  }

  // Generate docs/MATERIALS_REPORT.md
  const lines: string[] = [
    "# IELTS Educational Materials Inspection & Validation Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Summary",
    `- Total validated packages: **${reportItems.length}**`,
    `- Validation errors: **${fatalCount}**`,
    `- Excluded non-exam sections: Cambridge 19 Audioscripts (book pp. 99–119) and Sample Writing Answers (book pp. 128–138) were intentionally excluded from student exam content.`,
    "",
    "## Inventory & Validation Status",
    "",
    "| File | Title | Module | Items | Errors | Notes / Issues |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  for (const item of reportItems) {
    const notes =
      item.errors.length > 0
        ? `ERRORS: ${item.errors.join("; ")}`
        : item.issues.length > 0
          ? item.issues.join("; ")
          : "Clean";
    lines.push(
      `| \`${item.file}\` | ${item.title} | ${item.module} | ${item.questionsCount} | ${item.errors.length} | ${notes.replace(/\|/g, "\\|")} |`
    );
  }

  fs.mkdirSync(path.join(root, "docs"), { recursive: true });
  fs.writeFileSync(path.join(root, "docs", "MATERIALS_REPORT.md"), lines.join("\n"), "utf8");
  console.log(`Validated ${reportItems.length} content files. Errors: ${fatalCount}. Report written to docs/MATERIALS_REPORT.md.`);
  if (fatalCount > 0) {
    process.exit(1);
  }
}

main();
