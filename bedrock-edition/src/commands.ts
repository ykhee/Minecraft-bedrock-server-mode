// 명령어: /집 (/home), /송금 (/send), /순위 (/rank)
// /관리 (/admin): 명령어 목록에는 모두에게 보이지만, econ_admin 태그가 없으면 아무 일도 일어나지 않아요.
// /econ:tag: 치트(명령어 허용)가 꺼져 있어도 관리자 목록(ADMIN_NAMES)에 있는 사람은 태그를 붙이고 뺄 수 있어요.
// 한글 이름이 등록되지 않으면 영어 이름만 쓰게 돼요. 영어 이름은 항상 등록해요.
import {
  CommandPermissionLevel,
  CustomCommand,
  CustomCommandOrigin,
  CustomCommandParamType,
  CustomCommandRegistry,
  CustomCommandResult,
  CustomCommandStatus,
  Entity,
  Player,
  system,
} from "@minecraft/server";
import { ADMIN_NAMES } from "./config.js";
import { nameIn } from "./util/adminRules.js";
import { addMoney, getMoney, trySpend } from "./money.js";
import { addLog } from "./log.js";
import { won } from "./util/format.js";

const NAMESPACE = "econ";

/** 실제로 등록된 명령어 이름 (가이드북에 보여줘요) */
export const commandNames = {
  home: "/home",
  send: "/send",
  rank: "/rank",
  koreanHome: false,
  koreanSend: false,
  koreanRank: false,
};

export interface CommandHandlers {
  openHome(player: Player): void;
  openRanking(player: Player): void;
  openAdmin(player: Player): void;
}

function tryRegister(
  reg: CustomCommandRegistry,
  cmd: CustomCommand,
  cb: (origin: CustomCommandOrigin, ...args: any[]) => CustomCommandResult | undefined,
): boolean {
  try {
    reg.registerCommand(cmd, cb);
    return true;
  } catch (e) {
    console.warn(`[econ] 명령어 ${cmd.name} 등록 실패: ${e}`);
    return false;
  }
}

function playerOf(origin: CustomCommandOrigin): Player | undefined {
  const e = origin.sourceEntity;
  return e && e.typeId === "minecraft:player" ? (e as Player) : undefined;
}

export function registerCommands(reg: CustomCommandRegistry, handlers: CommandHandlers): void {
  // /집 ---------------------------------------------------------
  const homeCb = (origin: CustomCommandOrigin): CustomCommandResult => {
    const player = playerOf(origin);
    if (!player) return { status: CustomCommandStatus.Failure, message: "플레이어만 쓸 수 있어요." };
    system.run(() => handlers.openHome(player));
    return { status: CustomCommandStatus.Success };
  };
  const homeBase = {
    description: "내 땅 목록과 관리 메뉴 (오버월드에서만)",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
  };
  commandNames.koreanHome = tryRegister(reg, { ...homeBase, name: `${NAMESPACE}:집` }, homeCb);
  tryRegister(reg, { ...homeBase, name: `${NAMESPACE}:home` }, homeCb);

  // /송금 <닉네임> <돈> -------------------------------------------
  const sendCb = (origin: CustomCommandOrigin, targets: unknown, amount: unknown): CustomCommandResult => {
    const player = playerOf(origin);
    if (!player) return { status: CustomCommandStatus.Failure, message: "플레이어만 쓸 수 있어요." };
    const list = (Array.isArray(targets) ? targets : targets ? [targets] : []).filter(
      (t): t is Player => !!t && (t as Player).typeId === "minecraft:player",
    );
    if (list.length === 0) return { status: CustomCommandStatus.Failure, message: "받는 사람이 접속해 있지 않아요." };
    if (list.length > 1) return { status: CustomCommandStatus.Failure, message: "한 사람에게만 보낼 수 있어요." };
    const target = list[0];
    const n = typeof amount === "number" ? amount : NaN;
    if (!Number.isInteger(n) || n < 1) {
      return { status: CustomCommandStatus.Failure, message: "1 이상의 정수만 보낼 수 있어요." };
    }
    if (target.id === player.id) return { status: CustomCommandStatus.Failure, message: "자기 자신에게는 보낼 수 없어요." };
    // 명령어 콜백 안에서는 월드를 바꿀 수 없어서 다음 틱에 처리해요.
    system.run(() => transfer(player, target, n));
    return { status: CustomCommandStatus.Success };
  };

  const ko = { ...sendBase(), name: `${NAMESPACE}:송금` };
  commandNames.koreanSend =
    tryRegister(reg, {
      ...ko,
      mandatoryParameters: [
        { name: "닉네임", type: CustomCommandParamType.PlayerSelector },
        { name: "돈", type: CustomCommandParamType.Integer },
      ],
    }, sendCb) || tryRegister(reg, ko, sendCb);
  tryRegister(reg, { ...sendBase(), name: `${NAMESPACE}:send` }, sendCb);

  // /순위 -------------------------------------------------------
  const rankCb = (origin: CustomCommandOrigin): CustomCommandResult => {
    const player = playerOf(origin);
    if (!player) return { status: CustomCommandStatus.Failure, message: "플레이어만 쓸 수 있어요." };
    system.run(() => handlers.openRanking(player));
    return { status: CustomCommandStatus.Success };
  };
  const rankBase = {
    description: "돈 순위 보기",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
  };
  commandNames.koreanRank = tryRegister(reg, { ...rankBase, name: `${NAMESPACE}:순위` }, rankCb);
  tryRegister(reg, { ...rankBase, name: `${NAMESPACE}:rank` }, rankCb);

  // /관리 -------------------------------------------------------
  // 누구나 실행할 수 있게 등록하고, 태그는 메뉴를 열 때 확인해요. 태그가 없으면 조용히 끝나요.
  const adminCb = (origin: CustomCommandOrigin): CustomCommandResult => {
    const player = playerOf(origin);
    if (player) system.run(() => handlers.openAdmin(player));
    return { status: CustomCommandStatus.Success };
  };
  const adminBase = {
    description: "관리 메뉴",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
  };
  tryRegister(reg, { ...adminBase, name: `${NAMESPACE}:관리` }, adminCb);
  tryRegister(reg, { ...adminBase, name: `${NAMESPACE}:admin` }, adminCb);

  // /econ:tag <대상> <add|remove|list> [태그] -----------------------
  // 원래 게임의 /tag는 치트가 켜져 있어야 해요. 이 명령어는 치트 없이도 되지만, 관리자 목록에 있는 사람만 쓸 수 있어요.
  try {
    reg.registerEnum(`${NAMESPACE}:tagaction`, ["add", "remove", "list"]);
    tryRegister(
      reg,
      {
        name: `${NAMESPACE}:tag`,
        description: "태그 붙이기·빼기·보기 (치트 없이)",
        permissionLevel: CommandPermissionLevel.Any,
        cheatsRequired: false,
        mandatoryParameters: [
          { name: "targets", type: CustomCommandParamType.EntitySelector },
          { name: `${NAMESPACE}:tagaction`, type: CustomCommandParamType.Enum },
        ],
        optionalParameters: [{ name: "name", type: CustomCommandParamType.String }],
      },
      tagCb,
    );
  } catch (e) {
    console.warn(`[econ] 명령어 ${NAMESPACE}:tag 등록 실패: ${e}`);
  }

  if (commandNames.koreanHome) commandNames.home = "/집";
  if (commandNames.koreanRank) commandNames.rank = "/순위";
  if (commandNames.koreanSend) commandNames.send = "/송금";
}

function tagCb(origin: CustomCommandOrigin, targets: unknown, action: unknown, name: unknown): CustomCommandResult {
  const player = playerOf(origin);
  if (!player || !nameIn(ADMIN_NAMES, player.name)) {
    return { status: CustomCommandStatus.Failure, message: "이 명령어를 쓸 수 없어요." };
  }
  const list = (Array.isArray(targets) ? targets : targets ? [targets] : []) as Entity[];
  if (list.length === 0) return { status: CustomCommandStatus.Failure, message: "대상을 찾지 못했어요." };
  const tag = typeof name === "string" ? name.trim() : "";
  if (action !== "list" && !tag) return { status: CustomCommandStatus.Failure, message: "태그 이름을 써 주세요. 예: /econ:tag @s add 태그이름" };
  // 명령어 콜백 안에서는 월드를 바꿀 수 없어서 다음 틱에 처리해요.
  system.run(() => runTag(player, list, String(action), tag));
  return { status: CustomCommandStatus.Success };
}

function entityName(e: Entity): string {
  return e.typeId === "minecraft:player" ? (e as Player).name : e.nameTag || e.typeId.replace("minecraft:", "");
}

function runTag(player: Player, list: Entity[], action: string, tag: string): void {
  if (!player.isValid) return;
  const lines: string[] = [];
  for (const e of list) {
    if (!e.isValid) continue;
    const who = entityName(e);
    if (action === "list") {
      const tags = e.getTags();
      lines.push(tags.length ? `${who}의 태그 ${tags.length}개: ${tags.join(", ")}` : `${who}에게는 태그가 없어요.`);
    } else if (action === "add") {
      lines.push(e.addTag(tag) ? `${who}에게 태그 '${tag}'를 붙였어요.` : `${who}에게는 이미 태그 '${tag}'가 있어요.`);
    } else if (action === "remove") {
      lines.push(e.removeTag(tag) ? `${who}의 태그 '${tag}'를 뺐어요.` : `${who}에게는 태그 '${tag}'가 없어요.`);
    }
  }
  if (lines.length > 0) player.sendMessage(lines.join("\n"));
}

function sendBase(): CustomCommand {
  return {
    name: "",
    description: "다른 플레이어에게 돈 보내기",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
    mandatoryParameters: [
      { name: "player", type: CustomCommandParamType.PlayerSelector },
      { name: "amount", type: CustomCommandParamType.Integer },
    ],
  };
}

function transfer(from: Player, to: Player, amount: number): void {
  if (!from.isValid) return;
  if (!to.isValid) {
    from.sendMessage("§c받는 사람이 접속해 있지 않아요.");
    return;
  }
  if (!trySpend(from.id, amount)) {
    from.sendMessage(`§c잔액이 모자라요. (보유 ${won(getMoney(from.id))})`);
    return;
  }
  addMoney(to.id, amount);
  addLog("송금", [from.name, to.name], `${from.name} → ${to.name} ${won(amount)}`);
  from.sendMessage(`§a${to.name}님에게 ${won(amount)}을 보냈어요. §7(남은 돈 ${won(getMoney(from.id))})`);
  to.sendMessage(`§a${from.name}님이 ${won(amount)}을 보냈어요. §7(보유 ${won(getMoney(to.id))})`);
}
