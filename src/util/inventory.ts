// 인벤토리 도우미
import { Container, EntityComponentTypes, ItemStack, Player } from "@minecraft/server";

/** 플레이어 인벤토리 (핫바 + 가방 36칸) */
export function inventoryOf(player: Player): Container | undefined {
  return player.getComponent(EntityComponentTypes.Inventory)?.container;
}

/** 아이템을 주고, 인벤토리에 다 안 들어가면 남은 것을 발밑에 떨어뜨려요. 떨어뜨린 개수를 돌려줘요. */
export function giveStack(player: Player, stack: ItemStack): number {
  const inv = inventoryOf(player);
  let left: ItemStack | undefined = stack;
  if (inv) left = inv.addItem(stack);
  if (left && left.amount > 0) {
    player.dimension.spawnItem(left, player.location);
    return left.amount;
  }
  return 0;
}

/** 같은 아이템을 여러 개 줘요. make()가 한 묶음(최대 쌓기 수까지)을 만들어요. */
export function giveMany(player: Player, total: number, make: (amount: number) => ItemStack): number {
  let dropped = 0;
  let remaining = total;
  while (remaining > 0) {
    const probe = make(1);
    const per = Math.max(1, probe.maxAmount);
    const n = Math.min(per, remaining);
    dropped += giveStack(player, n === 1 ? probe : make(n));
    remaining -= n;
  }
  return dropped;
}

/** 인벤토리에서 조건에 맞는 아이템 개수 */
export function countItems(player: Player, match: (s: ItemStack) => boolean): number {
  const inv = inventoryOf(player);
  if (!inv) return 0;
  let n = 0;
  for (let i = 0; i < inv.size; i++) {
    const s = inv.getItem(i);
    if (s && match(s)) n += s.amount;
  }
  return n;
}

/** 인벤토리에서 조건에 맞는 아이템을 amount개 없애요. 실제로 없앤 개수를 돌려줘요. */
export function removeItems(player: Player, match: (s: ItemStack) => boolean, amount: number): number {
  const inv = inventoryOf(player);
  if (!inv) return 0;
  let left = amount;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const s = inv.getItem(i);
    if (!s || !match(s)) continue;
    if (s.amount <= left) {
      left -= s.amount;
      inv.setItem(i, undefined);
    } else {
      s.amount -= left;
      inv.setItem(i, s);
      left = 0;
    }
  }
  return amount - left;
}
