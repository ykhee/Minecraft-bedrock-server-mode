// 땅 보호 규칙 판단 (마인크래프트 API를 쓰지 않아요)
import { Rect, rectsContain } from "./geometry.js";

/** 스폰지역: (-23,-23) ~ (23,23), 오버월드 전체 높이 */
export const SPAWN_RECT: Rect = { x1: -23, z1: -23, x2: 23, z2: 23 };

export interface LandInfo {
  id: number;
  ownerId: string;
  /** 허락받은 사람 닉네임 (소문자) */
  allowed: string[];
  rects: Rect[];
}

export type Zone =
  | { kind: "wild" }
  | { kind: "spawn" }
  | { kind: "land"; land: LandInfo };

export const WILD: Zone = { kind: "wild" };
export const SPAWN: Zone = { kind: "spawn" };

/** 위치가 어떤 구역인지. 땅과 스폰지역은 오버월드에만 있어요. */
export function zoneAt(
  dimensionId: string,
  x: number,
  z: number,
  lands: readonly LandInfo[],
): Zone {
  if (dimensionId !== "minecraft:overworld" && dimensionId !== "overworld") return WILD;
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  if (rectsContain([SPAWN_RECT], bx, bz)) return SPAWN;
  for (const land of lands) {
    if (rectsContain(land.rects, bx, bz)) return { kind: "land", land };
  }
  return WILD;
}

export function sameZone(a: Zone, b: Zone): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "land" && b.kind === "land") return a.land.id === b.land.id;
  return true;
}

/** 블록 부수기·놓기·상호작용, 동물 공격 등을 해도 되는지 */
export function canUse(zone: Zone, playerId: string, playerName: string): boolean {
  if (zone.kind === "wild") return true;
  if (zone.kind === "spawn") return false;
  return zone.land.ownerId === playerId || zone.land.allowed.includes(playerName.toLowerCase());
}

/** PvP 규칙: 공격자와 피해자가 둘 다 '누구의 땅도 아닌 곳' 또는 '공격자 본인의 땅'에 있어야 해요 */
export function pvpAllowed(attackerId: string, attackerZone: Zone, victimZone: Zone): boolean {
  const ok = (z: Zone) => z.kind === "wild" || (z.kind === "land" && z.land.ownerId === attackerId);
  return ok(attackerZone) && ok(victimZone);
}

/** 폭발이 어디서 시작됐는지 */
export interface ExplosionOrigin {
  /** 폭발 중심의 구역 */
  center: Zone;
  /**
   * TNT·TNT 카트처럼 불붙은 곳이 따로 기록된 폭발이면 그 구역.
   * 기록이 없으면 undefined (폭발 중심으로 판단).
   */
  ignitedIn?: Zone;
}

/**
 * 폭발이 target 구역의 블록·엔티티에 피해를 줘도 되는지.
 * - 야생: 항상 피해
 * - 스폰지역 블록: 절대 안 부서짐 (blocksOnly=true일 때)
 * - 땅: TNT면 그 땅에서 불붙었을 때만, 다른 폭발은 폭발 중심이 그 땅 안일 때만
 */
export function explosionMayAffect(target: Zone, origin: ExplosionOrigin, isBlock: boolean): boolean {
  if (target.kind === "wild") return true;
  if (target.kind === "spawn") {
    if (isBlock) return false;
    return (origin.ignitedIn ?? origin.center).kind === "spawn";
  }
  const from = origin.ignitedIn ?? origin.center;
  return from.kind === "land" && from.land.id === target.land.id;
}

/** 구역을 글자로 저장해요 (TNT가 불붙은 구역 기록용): "wild" | "spawn" | "land:<id>" */
export function encodeZone(z: Zone): string {
  if (z.kind === "land") return "land:" + z.land.id;
  return z.kind;
}

/** 저장한 글자를 구역으로. 없어진 땅이면 야생으로 봐요. */
export function decodeZone(s: string, lands: readonly LandInfo[]): Zone {
  if (s === "spawn") return SPAWN;
  if (s.startsWith("land:")) {
    const id = Number(s.slice(5));
    const land = lands.find((l) => l.id === id);
    return land ? { kind: "land", land } : WILD;
  }
  return WILD;
}

/** 몬스터처럼 어디서든 공격해도 되는 엔티티 (땅 주인이 아니어도) */
export const ALWAYS_ATTACKABLE = new Set([
  "minecraft:enderman",
  "minecraft:piglin",
  "minecraft:piglin_brute",
  "minecraft:zombie_pigman",
  "minecraft:hoglin",
  "minecraft:zoglin",
  "minecraft:slime",
  "minecraft:magma_cube",
  "minecraft:ghast",
  "minecraft:phantom",
  "minecraft:shulker",
  "minecraft:guardian",
  "minecraft:elder_guardian",
  "minecraft:ender_dragon",
  "minecraft:wither",
  "minecraft:warden",
  "minecraft:breeze",
  "minecraft:creaking",
  "minecraft:bogged",
  "minecraft:endermite",
  "minecraft:silverfish",
  "minecraft:vex",
]);
