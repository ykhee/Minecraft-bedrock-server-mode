import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const f = await load("util/format.js");

test("돈 표시", () => {
  assert.equal(f.won(0), "0원");
  assert.equal(f.won(1234567), "1,234,567원");
  assert.equal(f.comma(-3000), "-3,000");
});

test("좌표와 차원", () => {
  assert.equal(f.xyz({ x: 1.7, y: -0.2, z: -3.5 }), "(1, -1, -4)");
  assert.equal(f.dimName("minecraft:the_end"), "엔드");
});
