// 돈: 정수만. 거래로는 음수가 되지 않아요 (관리자가 뺄 때만 음수가 될 수 있어요). 플레이어 ID별로 월드에 저장해요.
import { Player, system, world } from "@minecraft/server";
import { PROP } from "./config.js";
import { won } from "./util/format.js";

export function getMoney(playerId: string): number {
  const v = world.getDynamicProperty(PROP.money(playerId));
  if (typeof v !== "number" || !isFinite(v)) return 0;
  return Math.floor(v);
}

/** 잔액을 정해요. 음수는 관리자가 돈을 뺄 때만 생겨요 (거래로는 음수가 되지 않아요) */
export function setMoney(playerId: string, amount: number): void {
  world.setDynamicProperty(PROP.money(playerId), Math.round(amount));
}

/** 돈을 더해요 (amount는 0 이상). 더한 뒤 잔액을 돌려줘요. */
export function addMoney(playerId: string, amount: number): number {
  const add = Math.max(0, Math.round(amount));
  const next = getMoney(playerId) + add;
  setMoney(playerId, next);
  return next;
}

/** 잔액이 충분할 때만 돈을 빼요. 성공하면 true */
export function trySpend(playerId: string, amount: number): boolean {
  const cost = Math.round(amount);
  if (cost < 0) return false;
  const cur = getMoney(playerId);
  if (cur < cost) return false;
  setMoney(playerId, cur - cost);
  return true;
}

// ── 화면 표시 (액션바) ──────────────────────────────────────────

const overrides = new Map<string, { text: string; until: number }>();

/** 잠깐 동안 돈 대신 다른 글자를 액션바에 보여줘요 (귀환권 진행 표시 등) */
export function flashActionBar(player: Player, text: string, ticks = 40): void {
  overrides.set(player.id, { text, until: system.currentTick + ticks });
  try {
    player.onScreenDisplay.setActionBar(text);
  } catch {
    // 플레이어가 막 나간 경우
  }
}

export function clearActionBarOverride(player: Player): void {
  overrides.delete(player.id);
}

function moneyText(player: Player): string {
  return `§e보유 금액 §f${won(getMoney(player.id))}`;
}

export function startMoneyHud(): void {
  system.runInterval(() => {
    const now = system.currentTick;
    for (const p of world.getAllPlayers()) {
      const o = overrides.get(p.id);
      let text: string;
      if (o && o.until > now) text = o.text;
      else {
        if (o) overrides.delete(p.id);
        text = moneyText(p);
      }
      try {
        p.onScreenDisplay.setActionBar(text);
      } catch {
        // 무시
      }
    }
  }, 10);
}

// ── 플레이어 이름 기록 (땅 주인 이름 표시용) ─────────────────────

export function rememberName(player: Player): void {
  world.setDynamicProperty(PROP.playerName(player.id), player.name);
}

export function nameOf(playerId: string): string | undefined {
  const v = world.getDynamicProperty(PROP.playerName(playerId));
  return typeof v === "string" ? v : undefined;
}
