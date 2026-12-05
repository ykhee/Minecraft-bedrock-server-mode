// 돈 순위: 한 번이라도 접속한 모든 사람을 돈이 많은 순서로 보여줘요.
import { world } from "@minecraft/server";
import { PROP } from "./config.js";
import { getMoney } from "./money.js";
import { won } from "./util/format.js";
import { notice, runExclusive } from "./util/forms.js";
import { rankEntries } from "./util/rank.js";
const NAME_PREFIX = PROP.playerName("");
export function openRanking(player) {
    runExclusive(player, async () => {
        const online = new Set(world.getAllPlayers().map((p) => p.id));
        const entries = world
            .getDynamicPropertyIds()
            .filter((key) => key.startsWith(NAME_PREFIX))
            .map((key) => {
            const id = key.slice(NAME_PREFIX.length);
            const name = world.getDynamicProperty(key);
            return { id, name: typeof name === "string" ? name : "?", money: getMoney(id) };
        });
        const lines = rankEntries(entries).map((e) => {
            const me = e.id === player.id;
            const dot = online.has(e.id) ? "§a●" : "§8●";
            const text = `${e.rank}위  ${e.name}  ${won(e.money)}`;
            return `${dot} ${me ? "§e§l" + text + " (나)" : "§f" + text}§r`;
        });
        await notice(player, "돈 순위", (lines.length ? lines.join("\n") : "아직 아무도 없어요.") + "\n\n§a●§r 접속 중  §8●§r 접속 안 함");
    });
}
