import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const r = await load("util/adminRules.js");

test("닉네임 목록은 대소문자를 가리지 않는다", () => {
  assert.equal(r.nameIn(["Ykhee0215"], "ykhee0215"), true);
  assert.equal(r.nameIn(["Ykhee0215"], "Ykhee02155"), false);
});

test("목록에 없는 사람의 태그는 지운다", () => {
  assert.deepEqual(r.decideAdmin(false, true, undefined), { tag: "remove", state: undefined, event: "not_listed" });
  assert.deepEqual(r.decideAdmin(false, false, undefined), { tag: "keep", state: undefined });
});

test("목록에 있는 사람이 태그를 받으면 관리자가 된다", () => {
  assert.deepEqual(r.decideAdmin(true, true, undefined), { tag: "keep", state: "on", event: "granted" });
  assert.deepEqual(r.decideAdmin(true, true, "off"), { tag: "keep", state: "on", event: "granted" });
  assert.deepEqual(r.decideAdmin(true, true, "on"), { tag: "keep", state: "on" });
});

test("관리자의 태그가 메뉴 밖에서 빠지면 다시 붙인다", () => {
  assert.deepEqual(r.decideAdmin(true, false, "on"), { tag: "add", state: "on", event: "restored" });
});

test("메뉴로 뺀 사람은 태그가 없는 채로 남는다", () => {
  assert.deepEqual(r.decideAdmin(true, false, "off"), { tag: "keep", state: "off" });
  assert.deepEqual(r.decideAdmin(true, false, undefined), { tag: "keep", state: undefined });
});

test("접속하지 않은 동안 뺀 사람은 접속하면 태그를 지운다", () => {
  assert.deepEqual(r.decideAdmin(true, true, "pending"), { tag: "remove", state: "off", event: "removed" });
  assert.deepEqual(r.decideAdmin(true, false, "pending"), { tag: "keep", state: "off", event: "removed" });
});
