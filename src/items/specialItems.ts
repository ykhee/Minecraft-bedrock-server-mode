// 특별 아이템(귀환권, 인벤토리 저장권, 땅 소유권, 가이드북) 만들기
import { ItemStack } from "@minecraft/server";

/** 애드온 아이템 만들기. 겹쳐지는 아이템은 amount개 한 묶음으로 */
export function makeSpecialItem(id: string, amount = 1): ItemStack {
  const probe = new ItemStack(id, 1);
  const n = Math.max(1, Math.min(amount, probe.maxAmount));
  return n === 1 ? probe : new ItemStack(id, n);
}
