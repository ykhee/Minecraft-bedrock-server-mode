// 땅 데이터 저장소: 월드 동적 속성에 JSON으로 나눠서 저장해요.
import { world } from "@minecraft/server";
import { PROP } from "../config.js";
import { Rect, totalArea } from "./geometry.js";
import { LandInfo, Zone, zoneAt as pureZoneAt } from "./rules.js";

export interface Land extends LandInfo {
  ownerName: string;
  name: string;
  /** 땅값으로 낸 돈 (수수료 제외) */
  paid: number;
  /** 마지막으로 찾은 '집' 갑옷 거치대 위치 */
  home?: { x: number; y: number; z: number };
}

/** 한 칸에 담는 글자 수 (한글이 3바이트라도 32KB 한도를 넘지 않게) */
const CHUNK = 8000;

let lands: Land[] = [];

function isRect(r: unknown): r is Rect {
  const o = r as Rect;
  return !!o && [o.x1, o.z1, o.x2, o.z2].every((n) => typeof n === "number" && isFinite(n));
}

function sanitize(raw: unknown): Land[] {
  if (!Array.isArray(raw)) return [];
  const out: Land[] = [];
  for (const l of raw as Partial<Land>[]) {
    if (!l || typeof l.id !== "number" || typeof l.ownerId !== "string" || !Array.isArray(l.rects)) continue;
    const rects = l.rects.filter(isRect);
    if (rects.length === 0) continue;
    out.push({
      id: l.id,
      ownerId: l.ownerId,
      ownerName: typeof l.ownerName === "string" ? l.ownerName : "?",
      name: typeof l.name === "string" ? l.name : "땅 " + l.id,
      rects,
      allowed: Array.isArray(l.allowed) ? l.allowed.filter((a): a is string => typeof a === "string") : [],
      paid: typeof l.paid === "number" ? Math.max(0, Math.round(l.paid)) : 0,
      home: l.home && typeof l.home.x === "number" ? l.home : undefined,
    });
  }
  return out;
}

/** 월드가 열린 뒤 한 번 불러와요 */
export function loadLands(): void {
  const n = world.getDynamicProperty(PROP.landsCount);
  if (typeof n !== "number" || n <= 0) {
    lands = [];
    return;
  }
  let json = "";
  for (let i = 0; i < n; i++) {
    const part = world.getDynamicProperty(PROP.landsChunk(i));
    if (typeof part === "string") json += part;
  }
  try {
    lands = sanitize(JSON.parse(json));
  } catch (e) {
    console.warn("[econ] 땅 데이터를 읽지 못했어요: " + e);
    lands = [];
  }
}

function saveLands(): void {
  const json = JSON.stringify(lands);
  const old = world.getDynamicProperty(PROP.landsCount);
  const parts: string[] = [];
  for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
  for (let i = 0; i < parts.length; i++) world.setDynamicProperty(PROP.landsChunk(i), parts[i]);
  if (typeof old === "number") {
    for (let i = parts.length; i < old; i++) world.setDynamicProperty(PROP.landsChunk(i), undefined);
  }
  world.setDynamicProperty(PROP.landsCount, parts.length);
}

export function allLands(): readonly Land[] {
  return lands;
}

export function landsOf(ownerId: string): Land[] {
  return lands.filter((l) => l.ownerId === ownerId);
}

export function getLand(id: number): Land | undefined {
  return lands.find((l) => l.id === id);
}

/** 위치의 구역 (야생 / 스폰지역 / 땅) */
export function zoneAt(dimensionId: string, x: number, z: number): Zone {
  return pureZoneAt(dimensionId, x, z, lands);
}

function nextId(): number {
  const v = world.getDynamicProperty(PROP.landNextId);
  const id = typeof v === "number" ? v : lands.reduce((m, l) => Math.max(m, l.id), 0) + 1;
  world.setDynamicProperty(PROP.landNextId, id + 1);
  return id;
}

export function addLand(data: Omit<Land, "id">): Land {
  const land: Land = { ...data, id: nextId() };
  lands.push(land);
  saveLands();
  return land;
}

/** 땅 정보를 바꾼 뒤 저장해요 */
export function saveLand(_land: Land): void {
  saveLands();
}

export function removeLand(id: number): void {
  lands = lands.filter((l) => l.id !== id);
  saveLands();
}

/** keep 땅에 absorb 땅을 합쳐요. 이름과 허락 목록은 keep 것을 써요. */
export function mergeLands(keep: Land, absorb: Land): void {
  keep.rects = [...keep.rects, ...absorb.rects];
  keep.paid += absorb.paid;
  if (!keep.home && absorb.home) keep.home = absorb.home;
  lands = lands.filter((l) => l.id !== absorb.id);
  saveLands();
}

export function landArea(land: Land): number {
  return totalArea(land.rects);
}

/** 주인이 이름을 바꿨으면 땅 정보의 주인 이름도 고쳐요 */
export function refreshOwnerName(ownerId: string, name: string): void {
  let changed = false;
  for (const l of lands) {
    if (l.ownerId === ownerId && l.ownerName !== name) {
      l.ownerName = name;
      changed = true;
    }
  }
  if (changed) saveLands();
}
