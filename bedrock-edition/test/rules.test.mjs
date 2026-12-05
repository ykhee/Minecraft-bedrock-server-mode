import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const r = await load("land/rules.js");
const g = await load("land/geometry.js");
const OW = "minecraft:overworld";
const A = { id: 1, ownerId: "alice", allowed: ["bob"], rects: [g.makeRect(100, 100, 109, 109)] };
const C = { id: 2, ownerId: "carol", allowed: [], rects: [g.makeRect(110, 100, 119, 109)] };
const lands = [A, C];
const zone = (x, z, dim = OW) => r.zoneAt(dim, x, z, lands);
const landA = zone(105, 105);
const landC = zone(115, 105);
const wild = zone(0, 500);
const spawn = zone(0, 0);

test("스폰지역은 (-23,-23)~(23,23) 블록", () => {
  assert.equal(zone(23.9, -23).kind, "spawn");
  assert.equal(zone(24, 0).kind, "wild");
  assert.equal(zone(-23.5, 0).kind, "wild"); // 블록 -24
  assert.equal(zone(-22.5, 0).kind, "spawn");
});

test("땅과 스폰지역은 오버월드에만 있어요", () => {
  assert.equal(zone(0, 0, "minecraft:nether").kind, "wild");
  assert.equal(zone(105, 105, "minecraft:the_end").kind, "wild");
  assert.equal(landA.kind, "land");
});

test("누가 쓸 수 있나", () => {
  assert.ok(r.canUse(landA, "alice", "Alice"));
  assert.ok(r.canUse(landA, "bob-id", "BOB")); // 닉네임 대소문자 무시
  assert.ok(!r.canUse(landA, "carol", "Carol"));
  assert.ok(!r.canUse(spawn, "alice", "Alice"));
  assert.ok(r.canUse(wild, "carol", "Carol"));
});

test("PvP 규칙", () => {
  assert.ok(r.pvpAllowed("alice", wild, wild));
  assert.ok(r.pvpAllowed("alice", landA, wild)); // 공격자 본인 땅 → 야생
  assert.ok(r.pvpAllowed("alice", wild, landA)); // 피해자가 공격자 땅에
  assert.ok(!r.pvpAllowed("carol", wild, landA)); // 남의 땅에 있는 사람
  assert.ok(!r.pvpAllowed("bob", landA, landA)); // 허락받은 친구도 남의 땅에서는 안 돼요
  assert.ok(!r.pvpAllowed("alice", spawn, wild));
  assert.ok(!r.pvpAllowed("alice", wild, spawn));
});

test("폭발: 땅 밖에서 터진 크리퍼는 땅을 부수지 않아요", () => {
  const o = { center: wild };
  assert.ok(!r.explosionMayAffect(landA, o, true));
  assert.ok(r.explosionMayAffect(wild, o, true));
});

test("폭발: 땅 안으로 들어와서 터진 크리퍼는 그 땅을 부숴요", () => {
  const o = { center: landA };
  assert.ok(r.explosionMayAffect(landA, o, true));
  assert.ok(r.explosionMayAffect(wild, o, true));
  assert.ok(!r.explosionMayAffect(landC, o, true));
  assert.ok(!r.explosionMayAffect(spawn, o, true));
});

test("폭발: 밖에서 불붙은 TNT가 땅으로 밀려 들어와도 피해 없음", () => {
  assert.ok(!r.explosionMayAffect(landA, { center: landA, ignitedIn: wild }, true));
});

test("폭발: 주인이 자기 땅에서 불붙인 TNT는 그 땅과 야생만", () => {
  const o = { center: landA, ignitedIn: landA };
  assert.ok(r.explosionMayAffect(landA, o, true));
  assert.ok(r.explosionMayAffect(wild, o, true));
  assert.ok(!r.explosionMayAffect(landC, o, true));
  // 밖으로 밀려나가서 터져도 같아요
  assert.ok(r.explosionMayAffect(landA, { center: wild, ignitedIn: landA }, true));
});

test("폭발: 스폰지역 블록은 절대 안 부서져요", () => {
  assert.ok(!r.explosionMayAffect(spawn, { center: spawn }, true));
  assert.ok(r.explosionMayAffect(spawn, { center: spawn }, false));
  assert.ok(!r.explosionMayAffect(spawn, { center: wild }, false));
});

test("구역 저장과 불러오기", () => {
  assert.equal(r.encodeZone(landA), "land:1");
  assert.equal(r.decodeZone("land:1", lands).kind, "land");
  assert.equal(r.decodeZone("land:99", lands).kind, "wild"); // 없어진 땅
  assert.equal(r.decodeZone("spawn", lands).kind, "spawn");
  assert.equal(r.decodeZone("wild", lands).kind, "wild");
});
