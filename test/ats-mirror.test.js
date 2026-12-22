import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const window = {};
vm.runInNewContext(readFileSync(new URL("../ats-mirror/engine.js", import.meta.url), "utf8"), { window });
const { analyze, PROFILES } = window.ATSEngine;

// A made-up candidate.
const text = `Asha Rao
asha.rao@example.com | 98765 43210 | linkedin.com/in/example
Summary
Product manager with 4 years in payments.
Work Experience
Product Manager, Example Pay, Jan 2023 - Present
- Launched UPI refunds and reduced support tickets by 32%
- Led roadmap and SQL analysis for 3 squads
Education
B.Tech Computer Science, 2021
Skills
SQL, Python, product management, roadmap, user research, figma`;
const doc = (over = {}) => ({
  fileType: "pdf", fileName: "resume.pdf", fileSize: 90_000, pages: 1, rawText: text, strictText: text,
  duplicateItems: 0, totalItems: 200, dupStrings: [], multiColumnPages: 0, tables: 0, images: 0, textBoxes: 0,
  headerContact: false, iconGlyphs: 0, letterSpaced: 0, fonts: ["Arial"], ...over,
});
const run = (d, jd = "") => analyze(d, jd, "Product Manager");
const strictIds = PROFILES.filter((p) => p.parser === "strict").map((p) => p.id);
const total = (a, ids) => a.results.filter((r) => ids.includes(r.id)).reduce((s, r) => s + r.score, 0);

test("scores one resume on 12 profiles, each from 0 to 100", () => {
  const { results } = run(doc());
  assert.equal(results.length, 12);
  for (const r of results) assert.ok(r.score >= 0 && r.score <= 100, r.name);
});

test("the same input always gives the same scores", () => {
  const scores = () => JSON.stringify(run(doc()).results.map((r) => r.score));
  assert.equal(scores(), scores());
});

test("fake-bold text costs points on strict parsers", () => {
  const faux = doc({ duplicateItems: 60, dupStrings: ["SQL", "Python", "Work Experience", "Skills"] });
  assert.ok(strictIds.length > 0);
  assert.ok(total(run(faux), strictIds) < total(run(doc()), strictIds));
});

test("a job description it matches beats one it doesn't", () => {
  const ids = PROFILES.filter((p) => p.needsJD).map((p) => p.id);
  const fit = run(doc(), "Product Manager. Requirements: SQL, Python, product management, roadmap, user research, Figma.");
  const miss = run(doc(), "Embedded engineer. Requirements: Rust, Kubernetes, Terraform, AutoCAD, SolidWorks, embedded systems.");
  assert.ok(total(fit, ids) > total(miss, ids));
});
