import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const b = await load("util/bookText.js");

test("가이드북 글자는 모두 검정", () => {
  assert.equal(b.blackText("목차"), "§0목차");
  assert.equal(b.blackText("§7(안 되면 /home)§r 끝"), "§0§0(안 되면 /home)§r§0 끝");
  assert.equal(b.blackText("§l굵게§r\n§c빨강 §a초록 §g금색"), "§0§l굵게§r§0\n§0§0빨강 §0초록 §0금색");
  // 굵게·기울임은 그대로
  assert.equal(b.blackText("§l§o글"), "§0§l§o글");
  assert.equal(b.blackText(""), "");
});
