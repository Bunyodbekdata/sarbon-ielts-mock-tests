export function normalizeAnswer(raw: string): string {
  return raw
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.,;:]+$/g, "")
    .trim();
}

function expandParentheticals(text: string): string[] {
  const match = /\(([^()]+)\)/.exec(text);
  if (!match) return [text];
  const before = text.slice(0, match.index);
  const inner = match[1];
  const after = text.slice(match.index + match[0].length);
  const without = expandParentheticals(`${before}${after}`);
  const withInner = expandParentheticals(`${before}${inner}${after}`);
  return [...without, ...withInner];
}

function expandTokenSlashes(text: string): string[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  let combos: string[][] = [[]];
  for (const tok of tokens) {
    if (tok.includes("/") && tok.length > 1) {
      const alts = tok.split("/").filter(Boolean);
      if (alts.length > 1) {
        const next: string[][] = [];
        for (const c of combos) {
          for (const alt of alts) {
            next.push([...c, alt]);
          }
        }
        combos = next;
        continue;
      }
    }
    combos = combos.map((c) => [...c, tok]);
  }
  return combos.map((c) => c.join(" "));
}

export function expandAnswerKey(originalKey: string): string[] {
  const topParts = originalKey
    .split(/\s+\/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const out = new Set<string>();
  for (const part of topParts.length > 0 ? topParts : [originalKey]) {
    const parenExpanded = expandParentheticals(part);
    for (const pe of parenExpanded) {
      for (const se of expandTokenSlashes(pe)) {
        const norm = normalizeAnswer(se);
        if (norm) out.add(norm);
      }
    }
  }
  return Array.from(out);
}

export function checkObjectiveAnswer(
  studentRaw: unknown,
  key: {
    accepted: string[];
    matchMode: "text" | "option" | "multi_any_order";
  }
): boolean {
  if (typeof studentRaw !== "string") return false;
  const normalizedStudent = normalizeAnswer(studentRaw);
  if (!normalizedStudent) return false;
  const acceptedSet = new Set(key.accepted.map((a) => normalizeAnswer(a)));
  return acceptedSet.has(normalizedStudent);
}

export function scoreMcqMultiGroup(
  selected: string[],
  correctSet: string[],
  questionCount: number
): { score: number; perQuestionCorrect: boolean[] } {
  const uniqueSelected = Array.from(
    new Set(
      selected
        .map((s) => normalizeAnswer(String(s)))
        .filter(Boolean)
    )
  ).slice(0, questionCount);

  const correctNorm = new Set(
    correctSet.map((c) => normalizeAnswer(String(c))).filter(Boolean)
  );

  let matched = 0;
  for (const sel of uniqueSelected) {
    if (correctNorm.has(sel)) matched++;
  }
  const score = Math.min(matched, questionCount);
  const perQuestionCorrect = Array.from(
    { length: questionCount },
    (_, i) => i < score
  );
  return { score, perQuestionCorrect };
}
