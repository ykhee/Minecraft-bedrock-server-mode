import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const g = await load("land/geometry.js");
const R = (x1, z1, x2, z2) => g.makeRect(x1, z1, x2, z2);

test("두 꼭짓점 순서와 상관없이 같은 직사각형", () => {
  assert.deepEqual(R(9, 9, 0, 0), { x1: 0, z1: 0, x2: 9, z2: 9 });
});

test("넓이는 양 끝 칸을 포함해요: (0,0)~(9,9) = 100칸", () => {
  assert.equal(g.rectArea(R(0, 0, 9, 9)), 100);
  assert.equal(g.rectArea(R(5, 5, 5, 5)), 1);
  assert.equal(g.rectArea(R(-3, 0, 3, 0)), 7);
});

test("겹침", () => {
  assert.ok(g.rectsOverlap(R(0, 0, 5, 5), R(5, 5, 9, 9))); // 한 칸 겹침
  assert.ok(!g.rectsOverlap(R(0, 0, 5, 5), R(6, 0, 9, 5)));
});

test("붙어 있음: 변이 맞닿아야 하고 꼭짓점만 닿으면 안 돼요", () => {
  assert.ok(g.rectsTouch(R(0, 0, 5, 5), R(6, 0, 9, 5)));
  assert.ok(g.rectsTouch(R(0, 0, 5, 5), R(2, 6, 3, 8)));
  assert.ok(!g.rectsTouch(R(0, 0, 5, 5), R(6, 6, 9, 9))); // 꼭짓점만
  assert.ok(!g.rectsTouch(R(0, 0, 5, 5), R(7, 0, 9, 5))); // 한 칸 띄움
  assert.ok(!g.rectsTouch(R(0, 0, 5, 5), R(5, 0, 9, 5))); // 겹침
});

test("합친 땅(직사각형 여러 개)끼리 붙어 있는지", () => {
  const a = [R(0, 0, 4, 4), R(5, 0, 9, 2)];
  assert.ok(g.landsTouch(a, [R(10, 0, 12, 1)]));
  assert.ok(!g.landsTouch(a, [R(10, 3, 12, 5)])); // (9,2)와 (10,3)은 꼭짓점만
});

test("경계 칸: 합친 땅의 안쪽 이음매는 경계가 아니에요", () => {
  assert.equal(g.borderCells([R(0, 0, 2, 2)]).length, 12);
  const merged = [R(0, 0, 1, 1), R(2, 0, 3, 1)];
  const cells = g.borderCells(merged);
  assert.equal(cells.length, 12); // 4×2 직사각형과 같아요
  for (const c of cells) assert.ok(!g.rectsContain(merged, c.ox, c.oz));
});

test("가까운 둘레 점: 작은 땅은 둘레 전체", () => {
  const pts = g.outlinePointsNear(R(0, 0, 1, 1), 0, 0, 20);
  assert.equal(pts.length, 8);
  for (const p of pts) assert.ok(p.x === 0 || p.x === 2 || p.z === 0 || p.z === 2);
});

test("가까운 둘레 점: 큰 땅은 가까운 부분만", () => {
  const pts = g.outlinePointsNear(R(0, 0, 999, 999), 500, 0, 10);
  assert.ok(pts.length > 0 && pts.length <= 21);
  for (const p of pts) assert.ok(Math.abs(p.x - 500) <= 10);
});

test("가장 가까운 땅 밖 칸", () => {
  const land = [R(0, 0, 9, 9)];
  assert.deepEqual(g.nearestOutside(land, 1, 5), { x: -1, z: 5 });
  assert.deepEqual(g.nearestOutside(land, 8, 5), { x: 10, z: 5 });
  assert.deepEqual(g.nearestOutside(land, 20, 20), { x: 20, z: 20 });
  const merged = [R(0, 0, 9, 9), R(10, 0, 19, 9)];
  const out = g.nearestOutside(merged, 9, 5);
  assert.ok(!g.rectsContain(merged, out.x, out.z));
});
