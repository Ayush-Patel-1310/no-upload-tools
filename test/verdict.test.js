import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync(new URL("../verdict/index.html", import.meta.url), "utf8");
const between = (a, b) => {
  const i = html.indexOf(a), j = html.indexOf(b, i);
  assert.ok(i > 0 && j > i, `markers not found: ${a}`);
  return html.slice(i, j);
};
const app = vm.runInNewContext(
  between("const MAPS = [", "const status =") + between("const GENERIC =", '$("#exG")') +
  ";({ GENERIC, SHARP, judge: (answers) => { for (const k in S) S[k] = typeof S[k] === 'number' ? 0 : ''; Object.assign(S, answers); return verdict(scores()); } })",
);

test("a generic idea is not told to build", () => assert.notEqual(app.judge(app.GENERIC).kind, "build"));
test("the reshaped idea is told to build", () => assert.equal(app.judge(app.SHARP).kind, "build"));
test("an empty form is parked", () => assert.equal(app.judge({}).kind, "park"));
test("no evidence means no build, however sharp the rest is", () =>
  assert.notEqual(app.judge({ ...app.SHARP, ev: 1 }).kind, "build"));
test("naming everyone as the customer lowers the score", () =>
  assert.ok(app.judge({ ...app.SHARP, who: "Everyone, all users, all businesses and people" }).avg < app.judge(app.SHARP).avg));
test("the page blocks every outgoing connection", () => assert.match(html, /connect-src 'none'/));
