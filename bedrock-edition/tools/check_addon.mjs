// 애드온 파일 검사 (게임 없이 할 수 있는 것만)
// 1) JSON 형식  2) 공식 JSON 스키마  3) 아이템·블록·엔티티 ID가 실제로 있는지  4) 파일끼리 이름이 맞는지
// 실행: npm run check
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Ajv from "ajv";
import * as vanilla from "@minecraft/vanilla-data";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "addon/behavior_pack");
const RP = path.join(ROOT, "addon/resource_pack");
const SCHEMAS = path.join(ROOT, "node_modules/@minecraft/bedrock-schemas/schemas");

let errors = 0;
const fail = (msg) => {
  errors++;
  console.error("✗ " + msg);
};
const ok = (msg) => console.log("✓ " + msg);
const rel = (f) => path.relative(ROOT, f);

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

// ── 1) JSON 형식 ───────────────────────────────────────────────
const docs = new Map();
for (const f of walk(path.join(ROOT, "addon")).filter((f) => f.endsWith(".json"))) {
  try {
    docs.set(f, JSON.parse(fs.readFileSync(f, "utf8")));
  } catch (e) {
    fail(`${rel(f)}: JSON 형식 오류 - ${e.message}`);
  }
}
ok(`JSON 파일 ${docs.size}개를 읽었어요.`);

// ── 2) 공식 스키마 (@minecraft/bedrock-schemas) ────────────────
const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });
const refTargets = new Set();
function collectRefs(o, base) {
  if (Array.isArray(o)) o.forEach((v) => collectRefs(v, base));
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      if (k === "$ref" && typeof v === "string" && !v.startsWith("#")) refTargets.add(new URL(v.split("#")[0], base).href);
      else collectRefs(v, base);
    }
  }
}
const added = new Set();
for (const f of walk(SCHEMAS).filter((f) => f.endsWith(".json") && !f.endsWith("catalog.json"))) {
  const s = JSON.parse(fs.readFileSync(f, "utf8"));
  s.$id = pathToFileURL(f).href; // 상대 경로 $ref가 파일 위치로 풀리게
  collectRefs(s, s.$id);
  try {
    ajv.addSchema(s);
    added.add(s.$id);
  } catch {
    // 같은 스키마가 두 번 있으면 무시
  }
}
// 스키마 패키지 안에서 빠진 파일을 가리키는 $ref는 '무엇이든 통과'로 채워요.
for (const t of refTargets) if (!added.has(t)) ajv.addSchema({ $id: t });

function validate(files, schemaRel) {
  const validator = ajv.getSchema(pathToFileURL(path.join(SCHEMAS, schemaRel)).href);
  if (!validator) {
    fail(`스키마를 찾지 못했어요: ${schemaRel}`);
    return;
  }
  for (const f of files) {
    if (!docs.has(f)) continue;
    if (validator(docs.get(f))) ok(`${rel(f)}: 스키마 통과`);
    else {
      for (const err of validator.errors.slice(0, 5)) fail(`${rel(f)}: ${err.instancePath || "/"} ${err.message}`);
    }
  }
}
const inDir = (dir) => [...docs.keys()].filter((f) => f.startsWith(dir + path.sep));
validate(inDir(path.join(BP, "entities")), "bp/entities/index.schema.json");
validate(inDir(path.join(BP, "items")), "bp/items/index.schema.json");
validate(inDir(path.join(RP, "entity")), "rp/entity/index.schema.json");
validate(inDir(path.join(RP, "render_controllers")), "rp/render_controllers/index.schema.json");
validate([path.join(RP, "textures/item_texture.json")], "rp/textures/item_texture.schema.json");
// languages.json은 언어 코드 배열이에요 (스키마 패키지의 정의가 잘못돼 있어서 직접 확인해요).
{
  const langs = docs.get(path.join(RP, "texts/languages.json"));
  if (!Array.isArray(langs) || !langs.every((l) => typeof l === "string")) fail("texts/languages.json은 언어 코드 배열이어야 해요.");
  else ok("addon/resource_pack/texts/languages.json: 형식 통과");
}

// ── 3) 컴파일된 스크립트 불러오기 (마인크래프트 API를 쓰지 않는 파일만) ──
const scripts = path.join(BP, "scripts");
const load = (p) => import(pathToFileURL(path.join(scripts, p)).href);
const prices = await load("data/prices.js");
const config = await load("config.js");
const rules = await load("land/rules.js");
const lists = await load("land/lists.js");

const items = new Set(Object.values(vanilla.MinecraftItemTypes));
const blocks = new Set(Object.values(vanilla.MinecraftBlockTypes));
const entities = new Set(Object.values(vanilla.MinecraftEntityTypes));
const others = new Set([
  ...Object.values(vanilla.MinecraftDimensionTypes),
  ...Object.values(vanilla.MinecraftEnchantmentTypes),
  ...Object.values(vanilla.MinecraftPotionEffectTypes),
  // 입자 (바닐라 리소스 팩의 particles 목록에서 확인한 이름)
  "minecraft:villager_happy",
  "minecraft:basic_flame_particle",
]);

// 가격표의 모든 아이템
const priceIds = new Set();
for (const c of prices.SELL_CATEGORIES) for (const e of c.items) priceIds.add(e.id);
for (const c of prices.BUY_CATEGORIES) for (const e of c.items) priceIds.add(e.id);
for (const r of prices.RARE_ITEMS) priceIds.add(r.id);
let missing = [...priceIds].filter((id) => id.startsWith("minecraft:") && !items.has(id));
if (missing.length) fail(`가격표에 없는 아이템 ID: ${missing.join(", ")}`);
else ok(`가격표 아이템 ID ${[...priceIds].filter((i) => i.startsWith("minecraft:")).length}개가 모두 바닐라에 있어요.`);

// 보호 규칙 목록
missing = [...lists.SAFE_ITEM_IDS, ...lists.PLANTABLE_FOOD, ...lists.BUCKETS].filter(
  (id) => id.startsWith("minecraft:") && !items.has(id),
);
if (missing.length) fail(`보호 규칙 아이템 목록에 없는 ID: ${missing.join(", ")}`);
else ok("보호 규칙 아이템 목록 ID가 모두 바닐라에 있어요.");
missing = [...rules.ALWAYS_ATTACKABLE].filter((id) => !entities.has(id));
if (missing.length) fail(`'항상 공격 가능' 목록에 없는 엔티티 ID: ${missing.join(", ")}`);
else ok("'항상 공격 가능' 엔티티 ID가 모두 바닐라에 있어요.");

// 스크립트 안의 모든 "minecraft:..." 글자
const literal = /["'`](minecraft:[a-z0-9_]+)["'`]/g;
const unknown = new Map();
for (const f of walk(scripts).filter((f) => f.endsWith(".js"))) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(literal)) {
    const id = m[1];
    if (items.has(id) || blocks.has(id) || entities.has(id) || others.has(id)) continue;
    unknown.set(id, rel(f));
  }
}
if (unknown.size) for (const [id, f] of unknown) fail(`${f}: 바닐라에 없는 ID ${id}`);
else ok("스크립트에 쓴 minecraft: ID가 모두 바닐라에 있어요.");

// ── 4) 파일끼리 맞는지 ─────────────────────────────────────────
// 커스텀 아이템
const itemDefs = new Map();
for (const f of inDir(path.join(BP, "items"))) {
  const d = docs.get(f)?.["minecraft:item"];
  if (d) itemDefs.set(d.description.identifier, { file: f, comps: d.components ?? {} });
}
const econItems = [
  prices.SPECIAL_ITEMS.returnTicket.id,
  prices.SPECIAL_ITEMS.inventoryTicket.id,
  prices.SPECIAL_ITEMS.landTicket.id,
  prices.SAVED_RETURN_TICKET_ID,
  ...prices.GUIDEBOOKS.map((g) => g.id),
  prices.ADMIN_GUIDE_ID,
];
for (const id of econItems) if (!itemDefs.has(id)) fail(`아이템 파일이 없어요: ${id}`);
const itemTex = docs.get(path.join(RP, "textures/item_texture.json"))?.texture_data ?? {};
for (const [id, d] of itemDefs) {
  const icon = d.comps["minecraft:icon"];
  const key = typeof icon === "string" ? icon : icon?.textures?.default ?? icon?.texture;
  if (!key || !itemTex[key]) fail(`${id}: 아이콘 '${key}'이 item_texture.json에 없어요.`);
}
// 상점 데이터의 이름과 아이템 파일의 이름
for (const e of [prices.SPECIAL_ITEMS.returnTicket, prices.SPECIAL_ITEMS.inventoryTicket, prices.SPECIAL_ITEMS.landTicket, ...prices.GUIDEBOOKS]) {
  const name = itemDefs.get(e.id)?.comps["minecraft:display_name"]?.value;
  if (name !== e.name) fail(`${e.id}: 아이템 이름 '${name}'과 상점 이름 '${e.name}'이 달라요.`);
}
ok(`커스텀 아이템 ${itemDefs.size}개 확인`);

// 상점 NPC
const bpNpc = inDir(path.join(BP, "entities")).map((f) => docs.get(f)?.["minecraft:entity"]).find(Boolean);
const rpNpc = inDir(path.join(RP, "entity")).map((f) => docs.get(f)?.["minecraft:client_entity"]).find(Boolean);
if (bpNpc?.description.identifier !== config.NPC_TYPE) fail("행동 팩 NPC ID가 스크립트와 달라요.");
if (rpNpc?.description.identifier !== config.NPC_TYPE) fail("리소스 팩 NPC ID가 스크립트와 달라요.");
if (!bpNpc?.events?.["econ:become_baby"]) fail("NPC에 econ:become_baby 이벤트가 없어요.");
const rcNames = new Set();
for (const f of inDir(path.join(RP, "render_controllers"))) {
  for (const k of Object.keys(docs.get(f)?.render_controllers ?? {})) rcNames.add(k);
}
for (const rc of rpNpc?.description.render_controllers ?? []) {
  const name = typeof rc === "string" ? rc : Object.keys(rc)[0];
  if (!rcNames.has(name)) fail(`렌더 컨트롤러가 없어요: ${name}`);
}
// 번역 키
const interactKey = bpNpc?.components?.["minecraft:interact"]?.interactions?.[0]?.interact_text;
for (const lang of docs.get(path.join(RP, "texts/languages.json")) ?? []) {
  const file = path.join(RP, "texts", lang + ".lang");
  if (!fs.existsSync(file)) {
    fail(`언어 파일이 없어요: ${rel(file)}`);
    continue;
  }
  const keys = new Set(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => l.split("=")[0]),
  );
  for (const k of [`entity.${config.NPC_TYPE}.name`, interactKey]) if (!keys.has(k)) fail(`${rel(file)}에 '${k}'가 없어요.`);
}
ok("상점 NPC 파일 확인");

// 매니페스트
const bpMan = docs.get(path.join(BP, "manifest.json"));
const rpMan = docs.get(path.join(RP, "manifest.json"));
const uuids = [bpMan.header.uuid, ...bpMan.modules.map((m) => m.uuid), rpMan.header.uuid, ...rpMan.modules.map((m) => m.uuid)];
if (new Set(uuids).size !== uuids.length) fail("매니페스트 UUID가 겹쳐요.");
if (!bpMan.dependencies.some((d) => d.uuid === rpMan.header.uuid)) fail("행동 팩이 리소스 팩을 의존하지 않아요.");
const script = bpMan.modules.find((m) => m.type === "script");
if (!script || !fs.existsSync(path.join(BP, script.entry))) fail("스크립트 시작 파일이 없어요.");
for (const dep of bpMan.dependencies.filter((d) => d.module_name)) {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules", dep.module_name, "package.json"), "utf8"));
  if (pkg.version !== dep.version) fail(`${dep.module_name}: 매니페스트 ${dep.version} ≠ 설치된 ${pkg.version}`);
}
ok("매니페스트 확인");

// 관리자 기능은 econ_admin 태그가 있는 사람만 알 수 있어야 해요: 모두가 보는 가이드북 글, 아이템·NPC
// 이름·설명, 언어 파일을 모두 뒤져서 혹시라도 들어갔는지 확인해요. (관리자 가이드북 아이템은 빼요)
const ADMIN_BOOK_FILE = path.join(BP, "items/guide_admin.json");
const FORBIDDEN = [/econ_admin/, /관리자/, /GameDirectors/];
function scanText(file, text) {
  for (const re of FORBIDDEN) {
    if (re.test(text)) fail(`${rel(file)}에 관리자 관련 글자(${re})가 있어요 (게임 안에 보이면 안 돼요).`);
  }
}
const GUIDEBOOK_JS = path.join(BP, "scripts/items/guidebooks.js");
if (fs.existsSync(GUIDEBOOK_JS)) scanText(GUIDEBOOK_JS, fs.readFileSync(GUIDEBOOK_JS, "utf8"));
for (const lang of docs.get(path.join(RP, "texts/languages.json")) ?? []) {
  const file = path.join(RP, "texts", lang + ".lang");
  if (fs.existsSync(file)) scanText(file, fs.readFileSync(file, "utf8"));
}
for (const dir of [path.join(BP, "items"), path.join(BP, "entities")]) {
  if (!fs.existsSync(dir)) continue;
  for (const f of walk(dir)) if (f.endsWith(".json") && f !== ADMIN_BOOK_FILE) scanText(f, fs.readFileSync(f, "utf8"));
}
// 관리자 가이드북은 크리에이티브 인벤토리에 보이면 안 돼요.
if (docs.get(ADMIN_BOOK_FILE)?.["minecraft:item"]?.description?.menu_category?.category !== "none") {
  fail("관리자 가이드북의 menu_category가 none이 아니에요 (크리에이티브 인벤토리에 보여요).");
}
// econ_admin이 되는 방법(/tag)은 관리자 가이드북에도 넣지 않아요 (GitHub 문서에만 있어요).
const ADMIN_GUIDE_JS = path.join(BP, "scripts/adminGuide.js");
if (fs.existsSync(ADMIN_GUIDE_JS) && /\/tag\b/.test(fs.readFileSync(ADMIN_GUIDE_JS, "utf8"))) {
  fail(`${rel(ADMIN_GUIDE_JS)}에 태그 붙이는 법(/tag)이 있어요.`);
}
ok("관리자 기능이 게임 안 글자에 없는지 확인");

if (errors > 0) {
  console.error(`\n문제 ${errors}개`);
  process.exit(1);
}
console.log("\n모든 검사를 통과했어요.");
