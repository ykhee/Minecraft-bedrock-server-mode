// 보호 규칙에서 쓰는 블록·아이템 목록 (마인크래프트 API를 쓰지 않아요)
import { ADMIN_GUIDE_ID, GUIDEBOOKS, SAVED_RETURN_TICKET_ID, SPECIAL_ITEMS } from "../data/prices.js";
/** 손에 든 물건과 상관없이 누르면 무언가 일어나는 블록 (열기, 켜기, 눕기 등). ID에 이 글자가 들어 있으면 해당해요. */
export const INTERACTIVE_BLOCK = /(chest|barrel|shulker_box|furnace|smoker|hopper|dispenser|dropper|crafter|door|trapdoor|fence_gate|button|lever|bed$|crafting_table|anvil|enchanting_table|brewing_stand|beacon|cauldron|composter|jukebox|noteblock|note_block|repeater|comparator|daylight_detector|lectern|loom|cartography_table|grindstone|stonecutter|smithing_table|fletching_table|bell|campfire|cake|candle|flower_pot|frame|respawn_anchor|lodestone|bookshelf|decorated_pot|vault|trial_spawner|sign|bee_nest|beehive|cave_vines|sweet_berry_bush|dragon_egg|end_portal_frame|tnt|copper_bulb|redstone_ore|pumpkin|command_block|structure_block|jigsaw|sculk_sensor|shelf)/;
/** 손에 들고 블록을 눌러도 블록을 바꾸지 않는 물건 (먹기, 읽기, 던지기 등) */
export const SAFE_ITEM_IDS = new Set([
    SPECIAL_ITEMS.returnTicket.id,
    SAVED_RETURN_TICKET_ID,
    SPECIAL_ITEMS.inventoryTicket.id,
    ...GUIDEBOOKS.map((g) => g.id),
    ADMIN_GUIDE_ID,
    "minecraft:potion",
    "minecraft:milk_bucket",
    "minecraft:honey_bottle",
    "minecraft:ender_pearl",
    "minecraft:snowball",
    "minecraft:egg",
    "minecraft:blue_egg",
    "minecraft:brown_egg",
    "minecraft:bow",
    "minecraft:crossbow",
    "minecraft:trident",
    "minecraft:shield",
    "minecraft:compass",
    "minecraft:recovery_compass",
    "minecraft:clock",
    "minecraft:empty_map",
    "minecraft:filled_map",
    "minecraft:spyglass",
    "minecraft:goat_horn",
    "minecraft:writable_book",
    "minecraft:splash_potion",
    "minecraft:lingering_potion",
    "minecraft:experience_bottle",
    "minecraft:wind_charge",
]);
/** 먹을 수 있지만 땅에 심어지는 것 (안전한 물건이 아니에요) */
export const PLANTABLE_FOOD = new Set([
    "minecraft:carrot",
    "minecraft:potato",
    "minecraft:sweet_berries",
    "minecraft:glow_berries",
]);
/** 칼·갑옷은 블록을 바꾸지 않아요 */
export const SAFE_ITEM_PATTERN = /_(sword|helmet|chestplate|leggings|boots)$/;
/** 물·용암을 뜨거나 붓는 양동이 */
export const BUCKETS = new Set([
    "minecraft:bucket",
    "minecraft:water_bucket",
    "minecraft:lava_bucket",
    "minecraft:powder_snow_bucket",
    "minecraft:cod_bucket",
    "minecraft:salmon_bucket",
    "minecraft:pufferfish_bucket",
    "minecraft:tropical_fish_bucket",
    "minecraft:axolotl_bucket",
    "minecraft:tadpole_bucket",
]);
/**
 * 손에 든 물건이 '안전한 물건'인지 (음식 여부는 게임에서 따로 확인해요).
 * true: 안전, false: 안전하지 않음, undefined: 음식이면 안전
 */
export function safeItemKind(typeId) {
    if (SAFE_ITEM_IDS.has(typeId))
        return true;
    if (PLANTABLE_FOOD.has(typeId))
        return false;
    if (SAFE_ITEM_PATTERN.test(typeId))
        return true;
    return undefined;
}
