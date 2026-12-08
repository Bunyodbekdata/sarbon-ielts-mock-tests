import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = ""
): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out.push(...flattenKeys(v as Record<string, unknown>, key));
    } else {
      out.push([key, String(v ?? "")]);
    }
  }
  return out;
}

describe("i18n completeness and security invariants", () => {
  const root = path.resolve(import.meta.dirname, "..");

  it("maintains identical non-empty EN and UZ translation keys", () => {
    const en = JSON.parse(
      fs.readFileSync(path.join(root, "messages/en.json"), "utf8")
    ) as Record<string, unknown>;
    const uz = JSON.parse(
      fs.readFileSync(path.join(root, "messages/uz.json"), "utf8")
    ) as Record<string, unknown>;

    const enPairs = flattenKeys(en);
    const uzPairs = flattenKeys(uz);
    const enKeys = enPairs.map(([k]) => k).sort();
    const uzKeys = uzPairs.map(([k]) => k).sort();

    expect(uzKeys).toEqual(enKeys);
    for (const [k, v] of enPairs) {
      expect(v.trim().length, `Empty EN key: ${k}`).toBeGreaterThan(0);
    }
    for (const [k, v] of uzPairs) {
      expect(v.trim().length, `Empty UZ key: ${k}`).toBeGreaterThan(0);
    }
  });

  it("keeps copyrighted content, DB, storage, and secrets out of Git via .gitignore", () => {
    const gi = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
    expect(gi).toContain("/data/");
    expect(gi).toContain("/storage/");
    expect(gi).toContain("/content-src/");
    expect(gi).toContain("/content/cambridge-19/");
    expect(gi).toContain(".env*");
    expect(gi).toContain("!.env.example");
  });

  it("does not advertise staff login entry points on student login UI", () => {
    const loginCard = fs.readFileSync(
      path.join(root, "src/components/auth/LoginCard.tsx"),
      "utf8"
    );
    const studentLogin = fs.readFileSync(
      path.join(root, "src/app/student/login/page.tsx"),
      "utf8"
    );
    expect(loginCard).not.toContain("/teacher/login");
    expect(loginCard).not.toContain("/admin/login");
    expect(studentLogin).not.toContain("/teacher/login");
    expect(studentLogin).not.toContain("/admin/login");
  });
});
