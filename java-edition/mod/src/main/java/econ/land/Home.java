package econ.land;

import econ.EconMod;
import econ.Log;
import econ.Money;
import econ.State;
import econ.Tasks;
import econ.data.Prices;
import econ.ui.Ui;
import econ.ui.Ui.Button;
import econ.util.Format;
import econ.util.Inv;
import econ.util.Particles;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.Relative;
import net.minecraft.world.entity.decoration.ArmorStand;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;

/** /집: 내 땅 목록과 관리 메뉴 (오버월드에서만) */
public final class Home {
    private Home() {}

    private static final String HOME_NAME = Prices.HOME_STAND_NAME;

    /** 내 땅이 맞으면 최신 정보를 돌려줘요 */
    private static Land mine(ServerPlayer p, int id) {
        Land l = State.land(id);
        return l != null && l.ownerId.equals(Money.id(p)) ? l : null;
    }

    private static String xyz(double[] v) {
        return "(" + (int) Math.floor(v[0]) + ", " + (int) Math.floor(v[1]) + ", " + (int) Math.floor(v[2]) + ")";
    }

    public static String infoText(Land land) {
        List<String> lines = new ArrayList<>();
        lines.add("크기: " + Format.comma(land.area()) + "칸 · 땅값 " + Format.won(land.paid));
        lines.add("범위:");
        for (Rect r : land.rects) lines.add("  (" + r.x1() + ", " + r.z1() + ") ~ (" + r.x2() + ", " + r.z2() + ")");
        lines.add("허락한 사람: " + (land.allowed.isEmpty() ? "없음" : String.join(", ", land.allowed)));
        lines.add(land.home != null ? "집 위치: " + xyz(land.home) : "집 위치: §7아직 몰라요 (이름이 '집'인 갑옷 거치대)");
        return String.join("\n", lines);
    }

    // ── '집' 갑옷 거치대 찾기 ───────────────────────────────────

    private static List<? extends ArmorStand> loadedHomeStands() {
        ServerLevel level = EconMod.overworld();
        return level.getEntities(EntityTypes.ARMOR_STAND,
            e -> e.isAlive() && e.getCustomName() != null && e.getCustomName().getString().equals(HOME_NAME));
    }

    private static List<ArmorStand> standsIn(Land land, List<? extends ArmorStand> stands) {
        List<ArmorStand> out = new ArrayList<>();
        for (ArmorStand s : stands) {
            if (s.isAlive() && Geometry.contains(land.rects, (int) Math.floor(s.getX()), (int) Math.floor(s.getZ()))) out.add(s);
        }
        return out;
    }

    private static double dist(double[] a, double x, double y, double z) {
        return Math.sqrt((a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y) + (a[2] - z) * (a[2] - z));
    }

    private static boolean loaded(double[] at) {
        ServerLevel level = EconMod.overworld();
        return level.areEntitiesLoaded(ChunkPos.containing(net.minecraft.core.BlockPos.containing(at[0], at[1], at[2])).pack());
    }

    /** 멀리 있어서 불러오지 않은 곳은 잠깐 불러와서 찾아봐요 (최대 5초) */
    private static void findFar(Land land, double[] at, java.util.function.Consumer<double[]> found) {
        ServerLevel level = EconMod.overworld();
        ChunkPos cp = ChunkPos.containing(net.minecraft.core.BlockPos.containing(at[0], at[1], at[2]));
        boolean wasForced = level.getForceLoadedChunks().contains(cp.pack());
        if (!wasForced) level.setChunkForced(cp.x(), cp.z(), true);
        tryFind(land, cp, wasForced, 0, found);
    }

    private static void tryFind(Land land, ChunkPos cp, boolean wasForced, int tries, java.util.function.Consumer<double[]> found) {
        ServerLevel level = EconMod.overworld();
        if (level.areEntitiesLoaded(cp.pack())) {
            List<ArmorStand> in = standsIn(land, loadedHomeStands());
            if (!in.isEmpty() || tries >= 20) {
                if (!wasForced) level.setChunkForced(cp.x(), cp.z(), false);
                found.accept(in.isEmpty() ? null : new double[] {in.get(0).getX(), in.get(0).getY(), in.get(0).getZ()});
                return;
            }
        }
        if (tries >= 20) {
            if (!wasForced) level.setChunkForced(cp.x(), cp.z(), false);
            found.accept(null);
            return;
        }
        Tasks.later(5, () -> tryFind(land, cp, wasForced, tries + 1, found));
    }

    private static void rememberHome(Land land, double[] at) {
        if (land.home == null || dist(land.home, at[0], at[1], at[2]) > 0.5) {
            land.home = at.clone();
            State.markDirty();
        }
    }

    private static void teleportHome(ServerPlayer p, Land land, Runnable failed) {
        if (p.level().dimension() != Level.OVERWORLD) {
            Ui.notice(p, "순간이동", "§c오버월드에서만 쓸 수 있어요.", failed);
            return;
        }
        List<ArmorStand> near = standsIn(land, loadedHomeStands());
        if (!near.isEmpty()) {
            finishTeleport(p, land.id, new double[] {near.get(0).getX(), near.get(0).getY(), near.get(0).getZ()}, failed);
        } else if (land.home != null && !loaded(land.home)) {
            p.sendSystemMessage(Ui.text("§7집을 찾고 있어요..."));
            findFar(land, land.home, at -> finishTeleport(p, land.id, at, failed));
        } else {
            finishTeleport(p, land.id, null, failed);
        }
    }

    private static void finishTeleport(ServerPlayer p, int landId, double[] target, Runnable failed) {
        if (p.isRemoved()) return;
        Land fresh = mine(p, landId);
        if (fresh == null) return;
        if (target == null) {
            if (fresh.home != null && loaded(fresh.home)) {
                fresh.home = null;
                State.markDirty();
            }
            Ui.notice(p, "순간이동", "이 땅 안에서 이름이 '집'인 갑옷 거치대를 찾지 못했어요.\n\n"
                + "모루에서 이름표에 '집'이라고 쓰고, 땅 안의 갑옷 거치대에 쓰면 돼요.\n"
                + "§7(멀리 있는 땅은 거치대 근처에 한 번 가 보면 위치를 기억해요.)", failed);
            return;
        }
        rememberHome(fresh, target);
        p.teleportTo(EconMod.overworld(), target[0], target[1], target[2], Set.<Relative>of(), p.getYRot(), p.getXRot(), true);
        p.sendSystemMessage(Ui.text("§a'" + fresh.name + "'의 집으로 왔어요."));
        Tasks.later(2, () -> Inv.sound(p, SoundEvents.ENDERMAN_TELEPORT, 0.8f, 1f));
    }

    /** 불러와져 있는 '집' 거치대 위치를 땅 정보에 기억해 둬요 (멀리서 순간이동할 때 써요) */
    private static final Map<Integer, Integer> missing = new HashMap<>();

    private static void refreshHomes() {
        List<? extends ArmorStand> stands = loadedHomeStands();
        for (Land land : State.get().lands) {
            List<ArmorStand> in = standsIn(land, stands);
            boolean same = false;
            if (land.home != null) for (ArmorStand s : in) if (dist(land.home, s.getX(), s.getY(), s.getZ()) < 1.5) same = true;
            if (same) {
                missing.remove(land.id);
                continue;
            }
            if (!in.isEmpty()) {
                land.home = new double[] {in.get(0).getX(), in.get(0).getY(), in.get(0).getZ()};
                missing.remove(land.id);
                State.markDirty();
                continue;
            }
            // 기억한 곳이 불러와져 있는데 두 번 연속 거치대가 없으면 잊어요
            if (land.home != null && loaded(land.home)) {
                int n = missing.merge(land.id, 1, Integer::sum);
                if (n >= 2) {
                    land.home = null;
                    missing.remove(land.id);
                    State.markDirty();
                }
            }
        }
    }

    // ── 메뉴 ────────────────────────────────────────────────────

    private static void allow(ServerPlayer p, Land land, Runnable back) {
        List<String> online = new ArrayList<>();
        for (ServerPlayer o : EconMod.players()) {
            if (o != p && !land.allowed.contains(Money.name(o).toLowerCase())) online.add(Money.name(o));
        }
        List<Button> bs = new ArrayList<>();
        for (String n : online) bs.add(Button.of(Items.PLAYER_HEAD, "§f" + n, "§8접속 중"));
        bs.add(Button.of(Items.NAME_TAG, "§e닉네임 직접 입력"));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(p, "허락", "'" + land.name + "'을(를) 함께 쓸 사람을 고르세요.", bs, sel -> {
            if (sel == null) return;
            if (sel > online.size()) {
                back.run();
                return;
            }
            if (sel < online.size()) {
                doAllow(p, land.id, online.get(sel), back);
            } else {
                Ui.text(p, "허락", "허락할 사람의 닉네임", null, typed -> {
                    if (typed == null) {
                        back.run();
                        return;
                    }
                    doAllow(p, land.id, typed, back);
                });
            }
        });
    }

    private static void doAllow(ServerPlayer p, int landId, String raw, Runnable back) {
        String n = raw.replaceFirst("^@", "").replace("\"", "").trim();
        if (n.isEmpty()) {
            Ui.notice(p, "허락", "닉네임을 입력해 주세요.", back);
            return;
        }
        String lower = n.toLowerCase();
        if (lower.equals(Money.name(p).toLowerCase())) {
            Ui.notice(p, "허락", "내 땅이라서 허락하지 않아도 돼요.", back);
            return;
        }
        Land fresh = mine(p, landId);
        if (fresh == null) return;
        if (fresh.allowed.contains(lower)) {
            Ui.notice(p, "허락", n + "님은 이미 허락했어요.", back);
            return;
        }
        fresh.allowed.add(lower);
        State.markDirty();
        p.sendSystemMessage(Ui.text("§a" + n + "님이 '" + fresh.name + "'을(를) 함께 쓸 수 있게 허락했어요."));
        ServerPlayer other = EconMod.playerByName(lower);
        if (other != null) other.sendSystemMessage(Ui.text("§a" + Money.name(p) + "님이 땅 '" + fresh.name + "'을(를) 함께 쓸 수 있게 허락했어요."));
        back.run();
    }

    private static void revoke(ServerPlayer p, Land land, Runnable back) {
        if (land.allowed.isEmpty()) {
            Ui.notice(p, "허락 취소", "허락한 사람이 없어요.", back);
            return;
        }
        List<String> list = new ArrayList<>(land.allowed);
        List<Button> bs = new ArrayList<>();
        for (String n : list) bs.add(Button.of(Items.PLAYER_HEAD, "§f" + n));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(p, "허락 취소", "'" + land.name + "'에서 허락을 취소할 사람을 고르세요.", bs, sel -> {
            if (sel == null) return;
            if (sel >= list.size()) {
                back.run();
                return;
            }
            Land fresh = mine(p, land.id);
            if (fresh == null) return;
            fresh.allowed.remove(list.get(sel));
            State.markDirty();
            p.sendSystemMessage(Ui.text("§e" + list.get(sel) + "님의 허락을 취소했어요."));
            back.run();
        });
    }

    private static void rename(ServerPlayer p, Land land, Runnable back) {
        Ui.text(p, "이름 바꾸기", "새 이름 (최대 24자)", land.name, typed -> {
            if (typed == null) {
                back.run();
                return;
            }
            String name = Ticket.cleanName(typed);
            if (name.isEmpty()) {
                Ui.notice(p, "이름 바꾸기", "이름을 입력해 주세요.", back);
                return;
            }
            Land fresh = mine(p, land.id);
            if (fresh == null) return;
            String old = fresh.name;
            fresh.name = name;
            State.markDirty();
            p.sendSystemMessage(Ui.text("§a'" + old + "'의 이름을 '" + name + "'(으)로 바꿨어요."));
            back.run();
        });
    }

    private static void merge(ServerPlayer p, Land land, Runnable back) {
        List<Land> others = new ArrayList<>();
        for (Land l : State.landsOf(Money.id(p))) if (l.id != land.id && Geometry.landsTouch(land.rects, l.rects)) others.add(l);
        if (others.isEmpty()) {
            Ui.notice(p, "땅 합치기", "이 땅과 붙어 있는 내 다른 땅이 없어요.\n§7(변이 맞닿아 있어야 해요. 꼭짓점만 닿으면 합칠 수 없어요.)", back);
            return;
        }
        List<Button> bs = new ArrayList<>();
        for (Land l : others) bs.add(Button.of(Items.GRASS_BLOCK, "§f" + l.name, "§8" + Format.comma(l.area()) + "칸"));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(p, "땅 합치기", "'" + land.name + "'에 합칠 땅을 고르세요.\n이름과 허락 목록은 '" + land.name + "' 것을 써요. 무료예요.", bs, sel -> {
            if (sel == null) return;
            if (sel >= others.size()) {
                back.run();
                return;
            }
            Land other = others.get(sel);
            Ui.confirm(p, "땅 합치기", "'" + land.name + "' + '" + other.name + "' → '" + land.name + "'\n\n"
                + "합친 뒤 넓이: " + Format.comma(land.area() + other.area()) + "칸\n"
                + "'" + other.name + "'의 이름과 허락 목록은 없어져요.", "§2합치기", ok -> {
                if (!ok) {
                    back.run();
                    return;
                }
                Land a = mine(p, land.id);
                Land b = mine(p, other.id);
                if (a == null || b == null || !Geometry.landsTouch(a.rects, b.rects)) {
                    Ui.notice(p, "땅 합치기", "§c합칠 수 없어요. 땅 정보가 바뀌었어요.", back);
                    return;
                }
                State.mergeLands(a, b);
                p.sendSystemMessage(Ui.text("§a'" + b.name + "'을(를) '" + a.name + "'에 합쳤어요. §7(" + Format.comma(a.area()) + "칸)"));
                back.run();
            });
        });
    }

    private static void abandon(ServerPlayer p, Land land, Runnable back, Runnable gone) {
        long refund = Format.roundWon(land.paid * Prices.LAND_REFUND_RATE);
        Ui.confirm(p, "땅 포기", "'" + land.name + "'을(를) 포기할까요?\n\n"
            + "땅이 지워지고 누구의 땅도 아닌 곳이 돼요. 블록은 그대로 남아요.\n"
            + "땅값 " + Format.won(land.paid) + "의 " + Math.round(Prices.LAND_REFUND_RATE * 100) + "% = §e" + Format.won(refund) + "§r을 돌려받아요.\n"
            + "땅 소유권 값(수수료)은 돌려받지 않아요.", "§c포기하기", "§7취소", ok -> {
            if (!ok) {
                back.run();
                return;
            }
            Land fresh = mine(p, land.id);
            if (fresh == null) {
                gone.run();
                return;
            }
            State.removeLand(fresh.id);
            Money.add(Money.id(p), refund);
            Log.add("땅 포기", List.of(Money.name(p)), Money.name(p) + ": '" + fresh.name + "' 포기 +" + Format.won(refund));
            p.sendSystemMessage(Ui.text("§e'" + fresh.name + "'을(를) 포기하고 " + Format.won(refund) + "을 돌려받았어요."));
            gone.run();
        });
    }

    // ── 경계 보기: 그 사람에게만 땅 경계를 불꽃 입자로 30초 동안 보여줘요 ──

    private static final int BORDER_SECONDS = 30;
    /** 플레이어 주변 이만큼(블록) 안의 경계만 그려요 */
    private static final int BORDER_RADIUS = 32;

    private record View(int landId, long until) {}

    private static final Map<UUID, View> borderViews = new HashMap<>();

    public static void showBorder(ServerPlayer p, Land land) {
        borderViews.put(p.getUUID(), new View(land.id, Tasks.now() + BORDER_SECONDS * 20L));
        Rect b = Geometry.bounding(land.rects);
        double x = p.getX();
        double z = p.getZ();
        boolean far = x < b.x1() - BORDER_RADIUS || x > b.x2() + 1 + BORDER_RADIUS || z < b.z1() - BORDER_RADIUS || z > b.z2() + 1 + BORDER_RADIUS;
        p.sendSystemMessage(Ui.text("§e'" + land.name + "' 경계를 " + BORDER_SECONDS + "초 동안 불꽃으로 보여줘요. §7(나에게만 보여요)"));
        if (far) p.sendSystemMessage(Ui.text("§7지금은 멀리 있어요. 땅 가운데 " + land.centerText() + " 근처로 가면 보여요."));
    }

    private static void drawBorders() {
        long now = Tasks.now();
        borderViews.entrySet().removeIf(en -> {
            ServerPlayer p = EconMod.player(en.getKey());
            Land land = State.land(en.getValue().landId());
            if (p == null || land == null || now > en.getValue().until()) return true;
            if (p.level().dimension() != Level.OVERWORLD) return false;
            double y = Math.floor(p.getY()) + 1.2;
            for (Geometry.Point pt : Geometry.landOutlineNear(land.rects, p.getX(), p.getZ(), BORDER_RADIUS)) {
                Particles.show(p, ParticleTypes.FLAME, pt.x(), y, pt.z());
            }
            return false;
        });
    }

    private static void landMenu(ServerPlayer p, int id) {
        Land land = mine(p, id);
        if (land == null) {
            landList(p);
            return;
        }
        Runnable back = () -> landMenu(p, id);
        List<Button> bs = List.of(
            Button.of(Items.ENDER_PEARL, "§f순간이동", "이름이 '집'인 갑옷 거치대로 이동"),
            Button.of(Items.BLAZE_POWDER, "§f경계 보기", "30초 동안 불꽃으로 (나에게만)"),
            Button.of(Items.PLAYER_HEAD, "§f허락", "친구가 이 땅을 함께 쓸 수 있게"),
            Button.of(Items.SKELETON_SKULL, "§f허락 취소"),
            Button.of(Items.NAME_TAG, "§f이름 바꾸기"),
            Button.of(Items.SLIME_BALL, "§f땅 합치기", "붙어 있는 내 땅과 하나로 (무료)"),
            Button.of(Items.TNT, "§c땅 포기"),
            Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(p, land.name, infoText(land), bs, sel -> {
            if (sel == null) return;
            switch (sel) {
                case 0 -> teleportHome(p, land, back);
                case 1 -> showBorder(p, land);
                case 2 -> allow(p, land, back);
                case 3 -> revoke(p, land, back);
                case 4 -> rename(p, land, back);
                case 5 -> merge(p, land, back);
                case 6 -> abandon(p, land, back, () -> landList(p));
                default -> landList(p);
            }
        });
    }

    private static void landList(ServerPlayer p) {
        List<Land> lands = State.landsOf(Money.id(p));
        if (lands.isEmpty()) {
            Ui.notice(p, "내 땅", "아직 땅이 없어요.\n\n특별 상점에서 땅 소유권을 사서 땅을 만들 수 있어요.", null);
            return;
        }
        List<Button> bs = new ArrayList<>();
        for (Land l : lands) bs.add(Button.of(Items.GRASS_BLOCK, "§f" + l.name, "§8" + Format.comma(l.area()) + "칸 · " + l.centerText()));
        bs.add(Button.of(Items.BARRIER, "§7닫기"));
        Ui.menu(p, "내 땅", "땅 " + lands.size() + "개 · 관리할 땅을 고르세요.", bs, sel -> {
            if (sel == null || sel >= lands.size()) return;
            landMenu(p, lands.get(sel).id);
        });
    }

    /** /집 명령어 */
    public static void open(ServerPlayer p) {
        if (p.level().dimension() != Level.OVERWORLD) {
            p.sendSystemMessage(Ui.text("§c/집은 오버월드에서만 쓸 수 있어요."));
            return;
        }
        landList(p);
    }

    public static void onLeave(ServerPlayer p) {
        borderViews.remove(p.getUUID());
    }

    public static void setup() {
        Tasks.every(100, Home::refreshHomes);
        Tasks.every(10, Home::drawBorders);
    }
}
