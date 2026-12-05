import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const r = await load("util/rank.js");

test("돈이 많은 순서, 같은 돈은 같은 등수", () => {
  const out = r.rankEntries([
    { id: "a", name: "가", money: 100 },
    { id: "b", name: "나", money: 500 },
    { id: "c", name: "다", money: 100 },
    { id: "d", name: "라", money: 0 },
  ]);
  assert.deepEqual(
    out.map((e) => [e.id, e.rank]),
    [["b", 1], ["a", 2], ["c", 2], ["d", 4]],
  );
});

test("빈 목록", () => {
  assert.deepEqual(r.rankEntries([]), []);
});
