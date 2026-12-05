// 명령어: /집 (/home), /송금 (/send), /순위 (/rank), 관리자 /관리 (/admin)
// 한글 이름이 등록되지 않으면 영어 이름만 쓰게 돼요. 영어 이름은 항상 등록해요.
import {
  CommandPermissionLevel,
  CustomCommand,
  CustomCommandOrigin,
  CustomCommandParamType,
  CustomCommandRegistry,
  CustomCommandResult,
  CustomCommandStatus,
  Player,
  system,
} from "@minecraft/server";
import { addMoney, getMoney, trySpend } from "./money.js";
import { addLog } from "./log.js";
import { won } from "./util/format.js";

const NAMESPACE = "econ";

/** 실제로 등록된 명령어 이름 (가이드북에 보여줘요) */
export const commandNames = {
  home: "/home",
  send: "/send",
  rank: "/rank",
  admin: "/admin",
  koreanHome: false,
  koreanSend: false,
  koreanRank: false,
  koreanAdmin: false,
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

  // /관리 (방장·운영자만) ----------------------------------------
  const adminCb = (origin: CustomCommandOrigin): CustomCommandResult => {
    const player = playerOf(origin);
    if (!player) return { status: CustomCommandStatus.Failure, message: "플레이어만 쓸 수 있어요." };
    system.run(() => handlers.openAdmin(player));
    return { status: CustomCommandStatus.Success };
  };
  const adminBase = {
    description: "관리자 메뉴 (방장·운영자만): 돈, 거래 기록, 땅, 스폰 복구",
    permissionLevel: CommandPermissionLevel.GameDirectors,
    cheatsRequired: false,
  };
  commandNames.koreanAdmin = tryRegister(reg, { ...adminBase, name: `${NAMESPACE}:관리` }, adminCb);
  tryRegister(reg, { ...adminBase, name: `${NAMESPACE}:admin` }, adminCb);

  if (commandNames.koreanHome) commandNames.home = "/집";
  if (commandNames.koreanAdmin) commandNames.admin = "/관리";
  if (commandNames.koreanRank) commandNames.rank = "/순위";
  if (commandNames.koreanSend) commandNames.send = "/송금";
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
