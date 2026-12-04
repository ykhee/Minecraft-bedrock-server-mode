import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const l = await load("land/lists.js");

test("누르면 무언가 일어나는 블록", () => {
  for (const id of ["chest", "trapped_chest", "barrel", "wooden_door", "iron_trapdoor", "oak_fence_gate", "stone_button", "lever", "bed", "furnace", "lit_furnace", "hopper", "standing_sign", "frame", "glow_frame", "cake", "respawn_anchor", "tnt"]) {
    assert.ok(l.INTERACTIVE_BLOCK.test("minecraft:" + id), id);
  }
});

test("땅 블록은 '누르면 무언가 일어나는 블록'이 아니에요", () => {
  for (const id of ["grass_block", "dirt", "stone", "sand", "sandstone", "water", "oak_log", "oak_leaves", "short_grass", "snow_layer", "bedrock", "stone_bricks", "deepslate"]) {
    assert.ok(!l.INTERACTIVE_BLOCK.test("minecraft:" + id), id);
  }
});

test("안전한 물건 판단", () => {
  assert.equal(l.safeItemKind("econ:return_ticket"), true);
  assert.equal(l.safeItemKind("econ:return_ticket_saved"), true);
  assert.equal(l.safeItemKind("econ:guide_shop"), true);
  assert.equal(l.safeItemKind("minecraft:iron_sword"), true);
  assert.equal(l.safeItemKind("minecraft:carrot"), false); // 심어져요
  assert.equal(l.safeItemKind("minecraft:dirt"), undefined); // 음식이 아니면 안전하지 않아요
  assert.equal(l.safeItemKind("econ:land_ticket"), undefined);
  assert.ok(l.BUCKETS.has("minecraft:water_bucket") && !l.BUCKETS.has("minecraft:milk_bucket"));
});
