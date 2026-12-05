// 가격 데이터 (docs/가격표.md v0.6 과 같은 값)
// 이 파일은 마인크래프트 API를 쓰지 않는 순수 데이터라서 Node 테스트에서도 불러올 수 있어요.

/** 판매 상점 분류 */
export type SellCategoryId = "mineral" | "crop" | "monster" | "weapon" | "food" | "misc" | "guide";
/** 구매 상점 분류 */
export type BuyCategoryId = "crop" | "weapon" | "food" | "guide";

export interface SellEntry {
  /** 아이템 ID (예: "minecraft:coal") */
  id: string;
  /** 상점에 보이는 한글 이름 */
  name: string;
  /** 판매가 (원) */
  sell: number;
  /** 목록에서 묶어서 보여줄 소분류 이름 */
  group: string;
}

export interface BuyEntry {
  id: string;
  name: string;
  /** 구매가 (원) */
  buy: number;
  group: string;
  /** 특별한 방법으로 만드는 아이템 */
  special?: "water_bottle" | "suspicious_stew";
}

export interface Category<T> {
  id: string;
  name: string;
  items: T[];
}

// ─────────────────────────────────────────────────────────────
// 기본 규칙
// ─────────────────────────────────────────────────────────────

/** 구매가 = 판매가 × 1.25 를 반올림 (정수 계산으로 오차 없이) */
export function buyPriceFromSell(sell: number): number {
  return Math.floor((sell * 125 + 50) / 100);
}

/** 땅 1칸 가격 */
export const LAND_PRICE_PER_BLOCK = 3000;
/** 땅을 포기할 때 돌려받는 비율 (땅값만, 수수료 제외) */
export const LAND_REFUND_RATE = 0.75;
/** 마법부여 레벨 1당 판매가 보너스 */
export const ENCHANT_BONUS_PER_LEVEL = 0.2;

export const SPECIAL_ITEMS = {
  returnTicket: { id: "econ:return_ticket", name: "귀환권", buy: 30000 },
  inventoryTicket: { id: "econ:inventory_ticket", name: "인벤토리 저장권", buy: 90000 },
  landTicket: { id: "econ:land_ticket", name: "땅 소유권", buy: 30000 },
} as const;

/** 저장된 귀환권 (상점에서 팔지 않음) */
export const SAVED_RETURN_TICKET_ID = "econ:return_ticket_saved";

export const GUIDEBOOKS = [
  { id: "econ:guide_commands", name: "명령어 북" },
  { id: "econ:guide_shop", name: "상점 북" },
  { id: "econ:guide_items", name: "특별 아이템 설명서" },
] as const;

/** 관리자 가이드북: 상점에 없고, econ_admin 태그가 있는 사람에게만 저절로 생겨요 */
export const ADMIN_GUIDE_ID = "econ:guide_admin";

/** 사지도 팔지도 못하는 희귀 아이템 */
export const RARE_ITEMS = [
  { id: "minecraft:elytra", name: "겉날개" },
  { id: "minecraft:dragon_egg", name: "드래곤 알" },
  { id: "minecraft:dragon_head", name: "드래곤 머리" },
  { id: "minecraft:enchanted_golden_apple", name: "마법이 부여된 황금 사과" },
] as const;

// ─────────────────────────────────────────────────────────────
// 판매 상점
// ─────────────────────────────────────────────────────────────

function mc(id: string): string {
  return "minecraft:" + id;
}

function rows(group: string, list: [string, string, number][]): SellEntry[] {
  return list.map(([id, name, sell]) => ({ id: id.includes(":") ? id : mc(id), name, sell, group }));
}

// 광물 ---------------------------------------------------------
const MINERALS = rows("광물", [
  ["coal", "석탄", 200],
  ["raw_copper", "구리 원석", 150],
  ["copper_ingot", "구리 주괴", 170],
  ["raw_iron", "철 원석", 500],
  ["iron_ingot", "철 주괴", 580],
  ["raw_gold", "금 원석", 1500],
  ["gold_ingot", "금 주괴", 1730],
  ["gold_nugget", "금 조각", 175],
  ["iron_nugget", "철 조각", 59],
  ["copper_nugget", "구리 조각", 17],
  ["diamond", "다이아몬드", 6000],
  ["emerald", "에메랄드", 1000],
  ["lapis_lazuli", "청금석", 200],
  ["redstone", "레드스톤 가루", 150],
  ["quartz", "네더 석영", 150],
  ["amethyst_shard", "자수정 조각", 200],
  ["ancient_debris", "고대 잔해", 10000],
  ["netherite_scrap", "네더라이트 조각", 11500],
  ["netherite_ingot", "네더라이트 주괴", 60860],
  ["flint", "부싯돌", 80],
]);

const ORES = rows("광석 블록", [
  ["coal_ore", "석탄 광석", 200],
  ["deepslate_coal_ore", "심층암 석탄 광석", 200],
  ["copper_ore", "구리 광석", 500],
  ["deepslate_copper_ore", "심층암 구리 광석", 500],
  ["iron_ore", "철 광석", 500],
  ["deepslate_iron_ore", "심층암 철 광석", 500],
  ["gold_ore", "금 광석", 1500],
  ["deepslate_gold_ore", "심층암 금 광석", 1500],
  ["diamond_ore", "다이아몬드 광석", 6000],
  ["deepslate_diamond_ore", "심층암 다이아몬드 광석", 6000],
  ["emerald_ore", "에메랄드 광석", 1000],
  ["deepslate_emerald_ore", "심층암 에메랄드 광석", 1000],
  ["lapis_ore", "청금석 광석", 1200],
  ["deepslate_lapis_ore", "심층암 청금석 광석", 1200],
  ["redstone_ore", "레드스톤 광석", 700],
  ["deepslate_redstone_ore", "심층암 레드스톤 광석", 700],
  ["nether_gold_ore", "네더 금 광석", 1500],
  ["quartz_ore", "네더 석영 광석", 150],
]);

const MINERAL_BLOCKS = rows("광물 블록", [
  ["coal_block", "석탄 블록", 1980],
  ["iron_block", "철 블록", 5740],
  ["gold_block", "금 블록", 17130],
  ["copper_block", "구리 블록", 1680],
  ["exposed_copper", "약간 산화된 구리 블록", 1680],
  ["weathered_copper", "풍화된 구리 블록", 1680],
  ["oxidized_copper", "산화된 구리 블록", 1680],
  ["waxed_copper", "밀랍칠한 구리 블록", 1680],
  ["waxed_exposed_copper", "밀랍칠한 약간 산화된 구리 블록", 1680],
  ["waxed_weathered_copper", "밀랍칠한 풍화된 구리 블록", 1680],
  ["waxed_oxidized_copper", "밀랍칠한 산화된 구리 블록", 1680],
  ["diamond_block", "다이아몬드 블록", 59400],
  ["emerald_block", "에메랄드 블록", 9900],
  ["lapis_block", "청금석 블록", 1980],
  ["redstone_block", "레드스톤 블록", 1490],
  ["netherite_block", "네더라이트 블록", 602510],
  ["amethyst_block", "자수정 블록", 880],
  ["raw_iron_block", "철 원석 블록", 4950],
  ["raw_gold_block", "금 원석 블록", 14850],
  ["raw_copper_block", "구리 원석 블록", 1490],
]);

const TERRACOTTA_COLORS: [string, string][] = [
  ["white", "하얀색"], ["orange", "주황색"], ["magenta", "자홍색"], ["light_blue", "하늘색"],
  ["yellow", "노란색"], ["lime", "연두색"], ["pink", "분홍색"], ["gray", "회색"],
  ["light_gray", "회백색"], ["cyan", "청록색"], ["purple", "보라색"], ["blue", "파란색"],
  ["brown", "갈색"], ["green", "초록색"], ["red", "빨간색"], ["black", "검은색"],
];

const STONES = rows("자연 돌", [
  ["stone", "돌", 60],
  ["cobblestone", "조약돌", 50],
  ["mossy_cobblestone", "이끼 낀 조약돌", 60],
  ["granite", "화강암", 50],
  ["diorite", "섬록암", 50],
  ["andesite", "안산암", 50],
  ["deepslate", "심층암", 90],
  ["cobbled_deepslate", "심층암 조약돌", 80],
  ["tuff", "응회암", 60],
  ["calcite", "방해석", 80],
  ["dripstone_block", "점적석 블록", 60],
  ["pointed_dripstone", "뾰족한 점적석", 60],
  ["obsidian", "흑요석", 400],
  ["crying_obsidian", "우는 흑요석", 800],
  ["netherrack", "네더랙", 20],
  ["basalt", "현무암", 50],
  ["blackstone", "흑암", 60],
  ["end_stone", "엔드 스톤", 80],
  ["magma", "마그마 블록", 150],
  ["sandstone", "사암", 100],
  ["red_sandstone", "붉은 사암", 100],
  ["hardened_clay", "테라코타", 100],
  ...TERRACOTTA_COLORS.map(([c, ko]) => [c + "_terracotta", ko + " 테라코타", 100] as [string, string, number]),
  ["glowstone", "발광석", 200],
]);

const DIRTS = rows("흙 종류", [
  ["dirt", "흙", 30],
  ["coarse_dirt", "거친 흙", 30],
  ["dirt_with_roots", "뿌리 내린 흙", 40],
  ["grass_block", "잔디 블록", 50],
  ["podzol", "회백토", 50],
  ["mycelium", "균사체", 60],
  ["mud", "진흙", 30],
  ["sand", "모래", 30],
  ["red_sand", "붉은 모래", 30],
  ["gravel", "자갈", 30],
  ["clay_ball", "점토 덩어리", 40],
  ["clay", "점토 블록", 140],
  ["soul_sand", "영혼 모래", 40],
  ["soul_soil", "영혼 흙", 40],
  ["moss_block", "이끼 블록", 30],
]);

// 농작물 -------------------------------------------------------
const CROPS = rows("농작물", [
  ["wheat", "밀", 70],
  ["carrot", "당근", 50],
  ["potato", "감자", 50],
  ["poisonous_potato", "독이 있는 감자", 20],
  ["beetroot", "비트", 60],
  ["melon_slice", "수박 조각", 30],
  ["melon_block", "수박", 250],
  ["pumpkin", "호박", 150],
  ["chorus_fruit", "코러스 열매", 60],
  ["sugar_cane", "사탕수수", 40],
  ["bamboo", "대나무", 10],
  ["cactus", "선인장", 30],
  ["cocoa_beans", "코코아 콩", 40],
  ["nether_wart", "네더 사마귀", 40],
  ["sweet_berries", "달콤한 열매", 30],
  ["glow_berries", "발광 열매", 40],
  ["apple", "사과", 150],
]);

const SEEDS = rows("씨앗", [
  ["wheat_seeds", "밀 씨앗", 10],
  ["beetroot_seeds", "비트 씨앗", 10],
  ["melon_seeds", "수박 씨앗", 10],
  ["pumpkin_seeds", "호박 씨앗", 10],
  ["torchflower_seeds", "횃불꽃 씨앗", 300],
  ["pitcher_pod", "Pitcher Pod", 300],
]);

const FLOWERS = rows("꽃", [
  ["torchflower", "횃불꽃", 300],
  ["pitcher_plant", "Pitcher Plant", 300],
  ["wither_rose", "위더 장미", 200],
  ["dandelion", "민들레", 20],
  ["poppy", "양귀비", 20],
  ["blue_orchid", "파란 난초", 20],
  ["allium", "파꽃", 20],
  ["azure_bluet", "선애기별꽃", 20],
  ["red_tulip", "빨간색 튤립", 20],
  ["orange_tulip", "주황색 튤립", 20],
  ["white_tulip", "하얀색 튤립", 20],
  ["pink_tulip", "분홍색 튤립", 20],
  ["oxeye_daisy", "데이지", 20],
  ["cornflower", "수레국화", 20],
  ["lily_of_the_valley", "은방울꽃", 20],
  ["sunflower", "해바라기", 20],
  ["lilac", "라일락", 20],
  ["rose_bush", "장미 덤불", 20],
  ["peony", "작약", 20],
  ["pink_petals", "분홍 꽃잎", 20],
  ["wildflowers", "들꽃", 20],
  ["open_eyeblossom", "눈꽃 (열림)", 20],
  ["closed_eyeblossom", "눈꽃 (닫힘)", 20],
  ["cactus_flower", "선인장 꽃", 20],
  ["golden_dandelion", "황금 민들레", 20],
  ["spore_blossom", "포자 꽃", 20],
]);

const SAPLINGS = rows("묘목", [
  ["oak_sapling", "참나무 묘목", 20],
  ["spruce_sapling", "가문비나무 묘목", 20],
  ["birch_sapling", "자작나무 묘목", 20],
  ["jungle_sapling", "정글 나무 묘목", 20],
  ["acacia_sapling", "아카시아나무 묘목", 20],
  ["dark_oak_sapling", "짙은 참나무 묘목", 20],
  ["cherry_sapling", "벚나무 묘목", 20],
  ["pale_oak_sapling", "창백한 참나무 묘목", 20],
  ["poplar_sapling", "포플러 묘목", 20],
  ["mangrove_propagule", "맹그로브 번식체", 20],
]);

// 몬스터 -------------------------------------------------------
const MONSTER_DROPS = rows("몬스터", [
  ["rotten_flesh", "썩은 살점", 50],
  ["spider_eye", "거미 눈", 150],
  ["gunpowder", "화약", 250],
  ["bone", "뼈", 100],
  ["string", "실", 80],
  ["bow", "활", 280],
  ["arrow", "화살 (물약 화살 포함)", 30],
  ["ghast_tear", "가스트 눈물", 1500],
  ["blaze_rod", "블레이즈 막대", 600],
  ["blaze_powder", "블레이즈 가루", 350],
  ["breeze_rod", "브리즈 막대", 500],
  ["slime_ball", "슬라임 볼", 150],
  ["magma_cream", "마그마 크림", 580],
  ["ender_pearl", "엔더 진주", 400],
  ["phantom_membrane", "팬텀 막", 300],
  ["shulker_shell", "셜커 껍데기", 2000],
  ["totem_of_undying", "불사의 토템", 4000],
  ["nether_star", "네더의 별", 50000],
  ["prismarine_shard", "프리즈머린 조각", 100],
  ["prismarine_crystals", "프리즈머린 수정", 100],
  ["nautilus_shell", "앵무조개 껍데기", 600],
]);

const HEADS = rows("머리", [
  ["zombie_head", "좀비 머리", 3000],
  ["creeper_head", "크리퍼 머리", 3000],
  ["piglin_head", "피글린 머리", 3000],
  ["skeleton_skull", "스켈레톤 해골", 3000],
  ["wither_skeleton_skull", "위더 스켈레톤 해골", 5000],
  ["player_head", "플레이어 머리", 3000],
]);

// 무기 ---------------------------------------------------------
/** 장비 재료 */
export const GEAR_MATERIALS = [
  { key: "wooden", name: "나무" },
  { key: "stone", name: "돌" },
  { key: "leather", name: "가죽" },
  { key: "chainmail", name: "사슬" },
  { key: "copper", name: "구리" },
  { key: "iron", name: "철" },
  { key: "golden", name: "황금" },
  { key: "diamond", name: "다이아몬드" },
  { key: "netherite", name: "네더라이트" },
] as const;
export type GearMaterial = (typeof GEAR_MATERIALS)[number]["key"];

interface GearKind {
  /** 아이템 ID 뒷부분 (예: sword → minecraft:iron_sword) */
  suffix: string;
  name: string;
  /** 재료별 판매가 (없는 재료는 팔 수 없음) */
  sell: Partial<Record<GearMaterial, number>>;
  /** 가죽 방어구 이름 (가죽 모자 등) */
  leatherName?: string;
}

export const GEAR_KINDS: GearKind[] = [
  { suffix: "sword", name: "검", sell: { wooden: 20, stone: 120, copper: 390, iron: 1330, golden: 3980, diamond: 13800, netherite: 85860 } },
  { suffix: "axe", name: "도끼", sell: { wooden: 30, stone: 170, copper: 590, iron: 2000, golden: 5970, diamond: 20700, netherite: 93790 } },
  { suffix: "pickaxe", name: "곡괭이", sell: { wooden: 30, stone: 170, copper: 590, iron: 2000, golden: 5970, diamond: 20700, netherite: 93790 } },
  { suffix: "shovel", name: "삽", sell: { wooden: 10, stone: 60, copper: 200, iron: 670, golden: 1990, diamond: 6900, netherite: 77920 } },
  { suffix: "hoe", name: "괭이", sell: { wooden: 20, stone: 120, copper: 390, iron: 1330, golden: 3980, diamond: 13800, netherite: 85860 } },
  { suffix: "spear", name: "창", sell: { wooden: 10, stone: 60, copper: 200, iron: 670, golden: 1990, diamond: 6900, netherite: 77920 } },
  { suffix: "helmet", name: "투구", leatherName: "가죽 모자", sell: { leather: 860, chainmail: 800, copper: 980, iron: 3340, golden: 9950, diamond: 34500, netherite: 109660 } },
  { suffix: "chestplate", name: "흉갑", leatherName: "가죽 튜닉", sell: { leather: 1380, chainmail: 1300, copper: 1560, iron: 5340, golden: 15920, diamond: 55200, netherite: 133470 } },
  { suffix: "leggings", name: "레깅스", leatherName: "가죽 바지", sell: { leather: 1210, chainmail: 1150, copper: 1370, iron: 4670, golden: 13930, diamond: 48300, netherite: 125530 } },
  { suffix: "boots", name: "부츠", leatherName: "가죽 장화", sell: { leather: 690, chainmail: 650, copper: 780, iron: 2670, golden: 7960, diamond: 27600, netherite: 101730 } },
  { suffix: "horse_armor", name: "말 갑옷", sell: { leather: 1210, copper: 1370, iron: 4670, golden: 13930, diamond: 48300, netherite: 125530 } },
];

/** 구매 상점에서 파는 장비 재료 (도구: 나무·구리·철·금 / 방어구·말 갑옷: 가죽·구리·철·금) */
const BUYABLE_GEAR_MATERIALS: GearMaterial[] = ["wooden", "leather", "copper", "iron", "golden"];

function gearId(material: GearMaterial, kind: GearKind): string {
  return mc(`${material}_${kind.suffix}`);
}

function gearName(material: GearMaterial, kind: GearKind): string {
  if (material === "leather" && kind.leatherName) return kind.leatherName;
  const m = GEAR_MATERIALS.find((g) => g.key === material)!;
  return `${m.name} ${kind.name}`;
}

const GEAR: SellEntry[] = [];
for (const kind of GEAR_KINDS) {
  for (const m of GEAR_MATERIALS) {
    const price = kind.sell[m.key];
    if (price === undefined) continue;
    GEAR.push({ id: gearId(m.key, kind), name: gearName(m.key, kind), sell: price, group: kind.name });
  }
}

const OTHER_WEAPONS = rows("기타 장비", [
  ["shield", "방패", 740],
  ["crossbow", "쇠뇌", 1250],
  ["trident", "삼지창", 15000],
  ["mace", "철퇴", 58080],
  ["heavy_core", "무거운 코어", 50000],
  ["turtle_helmet", "거북 등딱지", 1500],
  ["wolf_armor", "늑대 갑옷", 600],
]);

// 음식 ---------------------------------------------------------
const FOODS = rows("음식", [
  ["beef", "날 소고기", 120],
  ["cooked_beef", "스테이크", 140],
  ["porkchop", "날 돼지고기", 120],
  ["cooked_porkchop", "익힌 돼지고기", 140],
  ["chicken", "날 닭고기", 80],
  ["cooked_chicken", "익힌 닭고기", 90],
  ["mutton", "날 양고기", 100],
  ["cooked_mutton", "익힌 양고기", 120],
  ["rabbit", "날 토끼고기", 120],
  ["cooked_rabbit", "익힌 토끼고기", 140],
  ["cod", "날 대구", 80],
  ["cooked_cod", "익힌 대구", 90],
  ["salmon", "날 연어", 100],
  ["cooked_salmon", "익힌 연어", 120],
  ["tropical_fish", "열대어", 80],
  ["pufferfish", "복어", 80],
  ["bread", "빵", 240],
  ["cookie", "쿠키", 30],
  ["cake", "케이크", 390],
  ["pumpkin_pie", "호박 파이", 260],
  ["baked_potato", "구운 감자", 60],
  ["dried_kelp", "말린 켈프", 10],
  ["golden_carrot", "황금 당근", 1668],
  ["golden_apple", "황금 사과", 16090],
  ["mushroom_stew", "버섯 스튜", 50],
  ["rabbit_stew", "토끼 스튜", 310],
  ["beetroot_soup", "비트 수프", 410],
  ["suspicious_stew", "수상한 스튜", 70],
  ["honey_bottle", "꿀이 든 병", 100],
]);

// 기타 (동물 드롭) ---------------------------------------------
const WOOL_COLORS = TERRACOTTA_COLORS;
const ANIMAL_DROPS = rows("동물 드롭", [
  ["leather", "가죽", 150],
  ["feather", "깃털", 30],
  ...WOOL_COLORS.map(([c, ko]) => [c + "_wool", ko + " 양털", 50] as [string, string, number]),
  ["egg", "달걀", 30],
  ["blue_egg", "파란 달걀", 30],
  ["brown_egg", "갈색 달걀", 30],
  ["rabbit_hide", "토끼 가죽", 40],
  ["rabbit_foot", "토끼 발", 300],
  ["ink_sac", "먹물 주머니", 50],
]);

const GUIDE_SELL: SellEntry[] = GUIDEBOOKS.map((g) => ({ id: g.id, name: g.name, sell: 0, group: "가이드북" }));

export const SELL_CATEGORIES: Category<SellEntry>[] = [
  { id: "mineral", name: "광물", items: [...MINERALS, ...ORES, ...MINERAL_BLOCKS, ...STONES, ...DIRTS] },
  { id: "crop", name: "농작물", items: [...CROPS, ...SEEDS, ...FLOWERS, ...SAPLINGS] },
  { id: "monster", name: "몬스터", items: [...MONSTER_DROPS, ...HEADS] },
  { id: "weapon", name: "무기", items: [...GEAR, ...OTHER_WEAPONS] },
  { id: "food", name: "음식", items: FOODS },
  { id: "misc", name: "기타", items: ANIMAL_DROPS },
  { id: "guide", name: "가이드북", items: GUIDE_SELL },
];

// ─────────────────────────────────────────────────────────────
// 구매 상점
// ─────────────────────────────────────────────────────────────

const SELL_BY_ID = new Map<string, SellEntry>();
for (const cat of SELL_CATEGORIES) for (const e of cat.items) SELL_BY_ID.set(e.id, e);

/** 판매가로부터 구매가를 계산한 구매 품목 */
function fromSell(group: string, ids: string[]): BuyEntry[] {
  return ids.map((short) => {
    const id = short.includes(":") ? short : mc(short);
    const s = SELL_BY_ID.get(id);
    if (!s) throw new Error("구매 품목에 판매가가 없어요: " + id);
    return { id, name: s.name, buy: buyPriceFromSell(s.sell), group };
  });
}

const BUY_CROP_IDS = ["carrot", "potato", "beetroot", "melon_slice", "sweet_berries", "glow_berries", "apple"];

const BUY_GEAR: BuyEntry[] = [];
for (const kind of GEAR_KINDS) {
  for (const m of BUYABLE_GEAR_MATERIALS) {
    if (kind.sell[m] === undefined) continue;
    BUY_GEAR.push(...fromSell(kind.name, [gearId(m, kind)]));
  }
}

export const BUY_CATEGORIES: Category<BuyEntry>[] = [
  { id: "crop", name: "농작물", items: fromSell("농작물", BUY_CROP_IDS) },
  { id: "weapon", name: "무기", items: [...BUY_GEAR, ...fromSell("기타 장비", ["shield", "wolf_armor"])] },
  {
    id: "food",
    name: "음식",
    items: [
      ...fromSell("음식", [
        "golden_carrot", "cooked_beef", "cooked_porkchop", "cooked_chicken", "cooked_mutton", "cooked_rabbit",
        "cooked_cod", "cooked_salmon", "bread", "cookie", "baked_potato", "golden_apple", "pumpkin_pie", "cake",
      ]),
      ...fromSell("음식", BUY_CROP_IDS),
      ...fromSell("음식", ["mushroom_stew", "rabbit_stew", "honey_bottle"]),
      { id: mc("potion"), name: "물병", buy: 20, group: "음식", special: "water_bottle" },
      { ...fromSell("음식", ["suspicious_stew"])[0], name: "수상한 스튜 (효과 랜덤)", special: "suspicious_stew" },
    ],
  },
  { id: "guide", name: "가이드북", items: GUIDEBOOKS.map((g) => ({ id: g.id, name: g.name, buy: 0, group: "가이드북" })) },
];

/**
 * 수상한 스튜 효과 9가지 (같은 확률).
 * 숫자는 베드락 /give 명령어의 데이터 값이에요.
 * 같은 '포화' 효과가 데이터 값 5와 6 두 개라서 6은 빼고 9가지만 써요.
 */
export const SUSPICIOUS_STEW_EFFECTS = [
  { data: 0, name: "야간 투시" },
  { data: 1, name: "점프 강화" },
  { data: 2, name: "나약함" },
  { data: 3, name: "실명" },
  { data: 4, name: "독" },
  { data: 5, name: "포화" },
  { data: 7, name: "화염 저항" },
  { data: 8, name: "재생" },
  { data: 9, name: "시듦" },
] as const;

// ─────────────────────────────────────────────────────────────
// 찾기 도우미
// ─────────────────────────────────────────────────────────────

/** 아이템 ID → 판매 품목 (팔 수 없으면 undefined) */
export function findSellEntry(id: string): SellEntry | undefined {
  return SELL_BY_ID.get(id);
}

/** 아이템 ID → 판매 분류 */
export function findSellCategory(id: string): Category<SellEntry> | undefined {
  return SELL_CATEGORIES.find((c) => c.items.some((e) => e.id === id));
}

/** 판매·구매 데이터에 나오는 모든 아이템 ID (검사용) */
export function allItemIds(): string[] {
  const ids = new Set<string>();
  for (const c of SELL_CATEGORIES) for (const e of c.items) ids.add(e.id);
  for (const c of BUY_CATEGORIES) for (const e of c.items) ids.add(e.id);
  return [...ids];
}
