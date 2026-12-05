package econ.admin;

import econ.EconMod;
import econ.Log;
import econ.Money;
import econ.State;
import econ.data.Prices;
import econ.land.Home;
import econ.land.Land;
import econ.land.Rect;
import econ.shop.Npc;
import econ.spawn.Spawn;
import econ.ui.Ui;
import econ.ui.Ui.Button;
import econ.util.Format;
import econ.util.LogFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Relative;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.levelgen.Heightmap;

/**
 * 관리자 메뉴 (/관리, /admin): 관리자만 열 수 있어요. 관리자가 아니면 아무 일도 일어나지 않아요.
 * 돈 관리 · 거래 기록 · 땅 관리 · 스폰·상점 복구 · 크리에이티브 모드 · 관리자 권한(ADMIN_REMOVERS에 있는 사람만)
 */
public final class AdminMenu {
    private AdminMenu() {}

    private static final String TITLE = "관리자";
    private static final int LOG_LIMIT = 40;

    private record Known(String id, String name) {}

    /** 한 번이라도 접속한 사람들 (이름 순서) */
    private static List<Known> knownPlayers() {
        List<Known> out = new ArrayList<>();
        for (Map.Entry<String, String> e : State.get().names.entrySet()) out.add(new Known(e.getKey(), e.getValue()));
        out.sort(Comparator.comparing(Known::name, String.CASE_INSENSITIVE_ORDER));
        return out;
    }

    private static ServerPlayer online(String id) {
        try {
            return EconMod.player(java.util.UUID.fromString(id));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static void tell(String id, String text) {
        ServerPlayer p = online(id);
        if (p != null) p.sendSystemMessage(Ui.text(text));
    }

    /** 숫자 입력 (쉼표 허용). min 이상의 정수가 아니면 null */
    private static void askWon(ServerPlayer admin, String title, String label, long min, Consumer<Long> answer) {
        Ui.text(admin, title, label + " §7예: 10000", null, raw -> {
            if (raw == null) {
                answer.accept(null);
                return;
            }
            try {
                long n = Long.parseLong(raw.replaceAll("[,\\s원]", ""));
                if (n >= min && n <= 9_000_000_000_000_000L) {
                    answer.accept(n);
                    return;
                }
            } catch (NumberFormatException ignored) {
                // 아래에서 안내
            }
            Ui.notice(admin, title, "§c" + min + " 이상의 정수만 쓸 수 있어요.§r 입력한 값: " + (raw.isEmpty() ? "(빈칸)" : raw), () -> answer.accept(null));
        });
    }

    // ── 돈 관리 ─────────────────────────────────────────────────

    private static void moneyMenu(ServerPlayer admin) {
        List<Known> people = knownPlayers();
        List<Button> bs = new ArrayList<>();
        for (Known k : people) bs.add(Button.of(Items.PLAYER_HEAD, "§f" + k.name, "§8" + Format.won(Money.get(k.id)) + (online(k.id) != null ? " · 접속 중" : "")));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - 돈 관리", "돈을 고칠 사람을 고르세요.", bs, sel -> {
            if (sel == null) return;
            if (sel >= people.size()) {
                open(admin);
                return;
            }
            moneyOf(admin, people.get(sel));
        });
    }

    private static void moneyOf(ServerPlayer admin, Known who) {
        Runnable back = () -> moneyMenu(admin);
        List<Button> bs = List.of(
            Button.of(Items.EMERALD, "§f돈 주기"),
            Button.of(Items.REDSTONE, "§f돈 빼기"),
            Button.of(Items.GOLD_INGOT, "§f돈 정하기"),
            Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - " + who.name, "보유 금액: §e" + Format.won(Money.get(who.id)), bs, sel -> {
            if (sel == null) return;
            if (sel > 2) {
                back.run();
                return;
            }
            String action = List.of("주기", "빼기", "정하기").get(sel);
            String label = sel == 2 ? "얼마로 정할까요? (원)" : "얼마를 " + (sel == 0 ? "줄까요" : "뺄까요") + "? (원)";
            askWon(admin, who.name + " 돈 " + action, label, sel == 2 ? 0 : 1, amount -> {
                if (amount == null) {
                    back.run();
                    return;
                }
                long cur = Money.get(who.id);
                long after = sel == 0 ? cur + amount : sel == 1 ? cur - amount : amount;
                String note = sel == 1 && after < 0 ? "\n§c(잔액이 음수가 돼요. 돈이 0원 이상이 될 때까지 살 수도, 보낼 수도 없어요)" : "";
                Ui.confirm(admin, "확인", who.name + ": " + Format.won(cur) + " → §e" + Format.won(after) + note, "§2바꾸기", ok -> {
                    if (!ok) {
                        back.run();
                        return;
                    }
                    long now = Money.get(who.id);
                    if (sel == 0) Money.add(who.id, amount);
                    else Money.set(who.id, sel == 1 ? now - amount : amount);
                    long result = Money.get(who.id);
                    long diff = result - now;
                    Log.add("관리자", List.of(Money.name(admin), who.name), Money.name(admin) + "이(가) " + who.name + " 돈 " + action + ": "
                        + Format.won(now) + " → " + Format.won(result));
                    admin.sendSystemMessage(Ui.text("§a" + who.name + "님의 돈: " + Format.won(now) + " → " + Format.won(result)));
                    if (!who.id.equals(Money.id(admin))) {
                        tell(who.id, "§e관리자가 돈을 " + (diff >= 0 ? "+" : "-") + Format.won(Math.abs(diff)) + " 바꿨어요. §7(보유 " + Format.won(result) + ")");
                    }
                    back.run();
                });
            });
        });
    }

    // ── 거래 기록 ───────────────────────────────────────────────

    private static void logMenu(ServerPlayer admin) {
        List<Known> people = knownPlayers();
        List<Button> bs = new ArrayList<>();
        bs.add(Button.of(Items.WRITABLE_BOOK, "§f전체 최근 기록"));
        for (Known k : people) bs.add(Button.of(Items.PLAYER_HEAD, "§f" + k.name + "의 기록"));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - 거래 기록", "송금, 상점, 땅, 관리자 돈 변경 기록이에요. (최근 300개까지 저장)", bs, sel -> {
            if (sel == null) return;
            if (sel > people.size()) {
                open(admin);
                return;
            }
            String name = sel == 0 ? null : people.get(sel - 1).name;
            List<String> lines = new ArrayList<>();
            for (LogFormat.Entry e : Log.recent(LOG_LIMIT, name)) lines.add(LogFormat.line(e));
            String body = lines.isEmpty() ? "기록이 없어요." : String.join("\n", lines);
            Ui.notice(admin, name != null ? name + "의 기록" : "전체 최근 기록", "§7(새것부터 " + LOG_LIMIT + "개까지, 한국 시간)§r\n\n" + body, "§a뒤로",
                () -> logMenu(admin));
        });
    }

    // ── 땅 관리 ─────────────────────────────────────────────────

    private static void landsMenu(ServerPlayer admin) {
        List<Land> lands = new ArrayList<>(State.get().lands);
        lands.sort(Comparator.comparing((Land l) -> l.ownerName, String.CASE_INSENSITIVE_ORDER).thenComparingInt(l -> l.id));
        if (lands.isEmpty()) {
            Ui.notice(admin, TITLE + " - 땅 관리", "아직 아무 땅도 없어요.", () -> open(admin));
            return;
        }
        List<Button> bs = new ArrayList<>();
        for (Land l : lands) bs.add(Button.of(Items.GRASS_BLOCK, "§f" + l.name, "§8" + l.ownerName + " · " + Format.comma(l.area()) + "칸 · " + l.centerText()));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - 땅 관리", "모든 땅 " + lands.size() + "개", bs, sel -> {
            if (sel == null) return;
            if (sel >= lands.size()) {
                open(admin);
                return;
            }
            landOf(admin, lands.get(sel).id);
        });
    }

    private static void landOf(ServerPlayer admin, int id) {
        Land land = State.land(id);
        if (land == null) {
            landsMenu(admin);
            return;
        }
        List<Button> bs = List.of(
            Button.of(Items.ENDER_PEARL, "§f순간이동"),
            Button.of(Items.BLAZE_POWDER, "§f경계 보기"),
            Button.of(Items.TNT, "§c땅 삭제"),
            Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - " + land.name, "주인: " + land.ownerName + "\n" + Home.infoText(land), bs, sel -> {
            if (sel == null) return;
            switch (sel) {
                case 0 -> teleportTo(admin, land);
                case 1 -> Home.showBorder(admin, land);
                case 2 -> deleteLand(admin, land);
                default -> landsMenu(admin);
            }
        });
    }

    private static void teleportTo(ServerPlayer admin, Land land) {
        ServerLevel level = EconMod.overworld();
        double x;
        double y;
        double z;
        if (land.home != null) {
            x = land.home[0];
            y = land.home[1];
            z = land.home[2];
        } else {
            Rect r = land.rects.get(0);
            int cx = Math.floorDiv(r.x1() + r.x2(), 2);
            int cz = Math.floorDiv(r.z1() + r.z2(), 2);
            x = cx + 0.5;
            z = cz + 0.5;
            // 멀리 있는 곳은 이때 불러와요
            y = level.getHeight(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, cx, cz);
        }
        admin.teleportTo(level, x, y, z, Set.<Relative>of(), admin.getYRot(), admin.getXRot(), true);
        admin.sendSystemMessage(Ui.text("§a'" + land.name + "'(" + land.ownerName + ")으로 이동했어요."));
    }

    private static void deleteLand(ServerPlayer admin, Land land) {
        long refund = Format.roundWon(land.paid * Prices.LAND_REFUND_RATE);
        List<Button> bs = List.of(
            Button.of(Items.EMERALD, "§c지우고 " + Math.round(Prices.LAND_REFUND_RATE * 100) + "% 돌려주기", "§8주인에게 " + Format.won(refund)),
            Button.of(Items.TNT, "§c지우고 돌려주지 않기"),
            Button.of(Items.ARROW, "§7취소"));
        Ui.menu(admin, "땅 삭제", "'" + land.name + "' (" + land.ownerName + ", " + Format.comma(land.area()) + "칸)을 지울까요?\n\n"
            + "땅이 지워지고 누구의 땅도 아닌 곳이 돼요. 블록은 그대로 남아요.\n"
            + "땅값: " + Format.won(land.paid), bs, sel -> {
            if (sel == null) return;
            if (sel > 1) {
                landOf(admin, land.id);
                return;
            }
            Land fresh = State.land(land.id);
            if (fresh == null) {
                landsMenu(admin);
                return;
            }
            long give = sel == 0 ? refund : 0;
            State.removeLand(fresh.id);
            if (give > 0) Money.add(fresh.ownerId, give);
            Log.add("관리자", List.of(Money.name(admin), fresh.ownerName), Money.name(admin) + "이(가) " + fresh.ownerName + "의 땅 '" + fresh.name + "' 삭제"
                + (give > 0 ? ", +" + Format.won(give) + " 환불" : ", 환불 없음"));
            admin.sendSystemMessage(Ui.text("§e'" + fresh.name + "'을(를) 지웠어요." + (give > 0 ? " " + fresh.ownerName + "님에게 " + Format.won(give) + "을 돌려줬어요." : "")));
            if (!fresh.ownerId.equals(Money.id(admin))) {
                tell(fresh.ownerId, "§e관리자가 땅 '" + fresh.name + "'을(를) 지웠어요." + (give > 0 ? " " + Format.won(give) + "을 돌려받았어요." : ""));
            }
            landsMenu(admin);
        });
    }

    // ── 스폰·상점 복구 ──────────────────────────────────────────

    private static void repairMenu(ServerPlayer admin) {
        List<Button> bs = List.of(
            Button.of(Items.VILLAGER_SPAWN_EGG, "§f상점 NPC 다시 만들기"),
            Button.of(Items.STONE_BRICKS, "§c스폰 광장 다시 짓기"),
            Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - 스폰·상점 복구", "", bs, sel -> {
            if (sel == null) return;
            if (sel == 0) {
                if (Npc.recreate()) admin.sendSystemMessage(Ui.text("§a상점 NPC 3명을 새로 만들었어요."));
                else Ui.notice(admin, "상점 NPC", "스폰지역이 불러와져 있지 않아요. 스폰 광장 근처에 가서 다시 해 주세요.", () -> repairMenu(admin));
            } else if (sel == 1) {
                if (Spawn.floorY() == null) {
                    Ui.notice(admin, "스폰 광장", "아직 스폰지역이 지어지지 않았어요. 잠시 뒤 저절로 지어져요.", () -> repairMenu(admin));
                    return;
                }
                Ui.confirm(admin, "스폰 광장 다시 짓기", "§c스폰지역 (-23, -23) ~ (23, 23) 안의 바닥 위 모든 블록을 지우고§r 처음처럼 광장과 상점을 다시 지어요.\n"
                    + "스폰지역 안에 있는 사람은 광장 가운데로 옮겨져요.", "§c다시 짓기", ok -> {
                    if (!ok) {
                        repairMenu(admin);
                        return;
                    }
                    if (Spawn.rebuild()) {
                        Log.add("관리자", List.of(Money.name(admin)), Money.name(admin) + "이(가) 스폰 광장을 다시 지음");
                        admin.sendSystemMessage(Ui.text("§e스폰 광장을 다시 짓기 시작했어요."));
                    } else {
                        admin.sendSystemMessage(Ui.text("§c이미 짓는 중이에요."));
                    }
                });
            } else {
                open(admin);
            }
        });
    }

    // ── 관리자 권한 ─────────────────────────────────────────────

    private static void accessMenu(ServerPlayer admin) {
        if (!AdminAccess.canRemoveAdmins(admin)) return;
        List<AdminAccess.Entry> list = AdminAccess.entries();
        List<Button> bs = new ArrayList<>();
        for (AdminAccess.Entry e : list) {
            bs.add(Button.of(Items.PLAYER_HEAD, "§f" + e.name(), (e.isAdmin() ? "§a관리자" : "§8관리자 아님") + (e.online() ? "§8 · 접속 중" : "")));
        }
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(admin, TITLE + " - 관리자 권한", "관리자가 될 수 있는 사람이에요. 관리자인 사람을 고르면 권한을 뺄 수 있어요.", bs, sel -> {
            if (sel == null) return;
            if (sel >= list.size()) {
                open(admin);
                return;
            }
            AdminAccess.Entry who = list.get(sel);
            if (!who.isAdmin()) {
                Ui.notice(admin, TITLE + " - " + who.name(), "지금 관리자가 아니에요.", () -> accessMenu(admin));
                return;
            }
            boolean self = who.name().equalsIgnoreCase(Money.name(admin));
            Ui.confirm(admin, who.name() + " 관리자 권한 빼기",
                (self ? "§c나 자신§r의 관리자 권한을 빼요. 이 메뉴도 바로 닫혀요.\n" : "")
                    + (who.online() ? "바로 빠져요." : "지금 접속하지 않았어요. 다음에 접속하면 빠져요."), "§c빼기", ok -> {
                if (!ok) {
                    accessMenu(admin);
                    return;
                }
                AdminAccess.remove(admin, who.name());
                admin.sendSystemMessage(Ui.text("§e" + who.name() + "의 관리자 권한을 뺐어요."));
                if (AdminAccess.isAdmin(admin)) accessMenu(admin);
            });
        });
    }

    // ── 게임 모드 ───────────────────────────────────────────────

    /** 관리자 본인의 크리에이티브 ↔ 서바이벌 (치트 없이도 돼요) */
    private static void toggleCreative(ServerPlayer admin) {
        boolean creative = admin.gameMode() == GameType.CREATIVE;
        admin.setGameMode(creative ? GameType.SURVIVAL : GameType.CREATIVE);
        admin.sendSystemMessage(Ui.text(creative ? "§e서바이벌 모드로 바꿨어요." : "§e크리에이티브 모드로 바꿨어요."));
    }

    // ── 메인 메뉴 ───────────────────────────────────────────────

    /** /관리 명령어. 관리자가 아니면 아무 일도 일어나지 않아요 */
    public static void open(ServerPlayer admin) {
        if (!AdminAccess.isAdmin(admin)) return;
        boolean remover = AdminAccess.canRemoveAdmins(admin);
        List<Button> bs = new ArrayList<>(List.of(
            Button.of(Items.GOLD_INGOT, "§f돈 관리"),
            Button.of(Items.WRITABLE_BOOK, "§f거래 기록"),
            Button.of(Items.GRASS_BLOCK, "§f땅 관리"),
            Button.of(Items.STONE_BRICKS, "§f스폰·상점 복구")));
        boolean creative = admin.gameMode() == GameType.CREATIVE;
        bs.add(creative ? Button.of(Items.IRON_SWORD, "§f서바이벌 모드로 바꾸기") : Button.of(Items.COMMAND_BLOCK, "§f크리에이티브 모드로 바꾸기"));
        if (remover) bs.add(Button.of(Items.NETHER_STAR, "§f관리자 권한"));
        bs.add(Button.of(Items.BARRIER, "§7닫기"));
        Ui.menu(admin, TITLE, "관리자만 열 수 있는 메뉴예요.", bs, sel -> {
            if (sel == null || !AdminAccess.isAdmin(admin)) return;
            switch (sel) {
                case 0 -> moneyMenu(admin);
                case 1 -> logMenu(admin);
                case 2 -> landsMenu(admin);
                case 3 -> repairMenu(admin);
                case 4 -> toggleCreative(admin);
                case 5 -> {
                    if (remover) accessMenu(admin);
                }
                default -> { }
            }
        });
    }

}
