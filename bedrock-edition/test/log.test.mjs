import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const l = await load("util/logFormat.js");

test("시간은 한국 시간(UTC+9)으로 보여줘요", () => {
  // 2026-12-04 23:30 UTC = 2026-12-05 08:30 한국 시간
  assert.equal(l.kstTime(Date.UTC(2026, 11, 4, 23, 30)), "12/05 08:30");
});

test("기록은 최근 것만 남겨요", () => {
  const e = (n) => ({ t: n, k: "송금", who: [], m: "" + n });
  assert.deepEqual(l.trimLog([e(1), e(2), e(3)], 2).map((x) => x.t), [2, 3]);
  assert.equal(l.trimLog([e(1)], 2).length, 1);
});
