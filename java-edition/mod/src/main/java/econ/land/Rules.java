package econ.land;

import java.util.List;
import java.util.Set;

/** 땅 보호 규칙 판단 (마인크래프트 코드를 쓰지 않아요. 자동 테스트 가능) */
public final class Rules {
    private Rules() {}

    /** 스폰지역: (-23,-23) ~ (23,23), 오버월드 전체 높이 */
    public static final Rect SPAWN_RECT = new Rect(-23, -23, 23, 23);

    /** 규칙 판단에 필요한 땅 정보 */
    public interface LandInfo {
        int id();
        String ownerId();
        /** 허락받은 사람 닉네임 (소문자) */
        List<String> allowed();
        List<Rect> rects();
    }

    public enum Kind { WILD, SPAWN, LAND }

    /** 구역: 야생 / 스폰지역 / 땅 */
    public record Zone(Kind kind, LandInfo land) {
        public static final Zone WILD = new Zone(Kind.WILD, null);
        public static final Zone SPAWN = new Zone(Kind.SPAWN, null);

        public static Zone of(LandInfo land) { return new Zone(Kind.LAND, land); }
        public boolean isWild() { return kind == Kind.WILD; }
        public boolean isSpawn() { return kind == Kind.SPAWN; }
        public boolean isLand() { return kind == Kind.LAND; }

        public boolean same(Zone o) {
            if (kind != o.kind) return false;
            return kind != Kind.LAND || land.id() == o.land.id();
        }

        /** 글자로 저장 (TNT가 불붙은 구역 기록용): "wild" | "spawn" | "land:<id>" */
        public String encode() {
            return switch (kind) {
                case WILD -> "wild";
                case SPAWN -> "spawn";
                case LAND -> "land:" + land.id();
            };
        }
    }

    /** 위치의 구역. 땅과 스폰지역은 오버월드에만 있어요 */
    public static Zone zoneAt(boolean overworld, int bx, int bz, List<? extends LandInfo> lands) {
        if (!overworld) return Zone.WILD;
        if (SPAWN_RECT.contains(bx, bz)) return Zone.SPAWN;
        for (LandInfo l : lands) if (Geometry.contains(l.rects(), bx, bz)) return Zone.of(l);
        return Zone.WILD;
    }

    /** 저장한 글자를 구역으로. 없어진 땅이면 야생 */
    public static Zone decode(String s, List<? extends LandInfo> lands) {
        if ("spawn".equals(s)) return Zone.SPAWN;
        if (s != null && s.startsWith("land:")) {
            try {
                int id = Integer.parseInt(s.substring(5));
                for (LandInfo l : lands) if (l.id() == id) return Zone.of(l);
            } catch (NumberFormatException ignored) {
                // 야생으로 봐요
            }
        }
        return Zone.WILD;
    }

    /** 블록 부수기·놓기·상호작용, 동물 공격 등을 해도 되는지 */
    public static boolean canUse(Zone zone, String playerId, String playerName) {
        return switch (zone.kind()) {
            case WILD -> true;
            case SPAWN -> false;
            case LAND -> zone.land().ownerId().equals(playerId) || zone.land().allowed().contains(playerName.toLowerCase());
        };
    }

    /** PvP: 공격자와 피해자가 둘 다 '누구의 땅도 아닌 곳' 또는 '공격자 본인의 땅'에 있어야 해요 */
    public static boolean pvpAllowed(String attackerId, Zone attackerZone, Zone victimZone) {
        return pvpOk(attackerId, attackerZone) && pvpOk(attackerId, victimZone);
    }

    private static boolean pvpOk(String attackerId, Zone z) {
        return z.isWild() || (z.isLand() && z.land().ownerId().equals(attackerId));
    }

    /**
     * 폭발이 target 구역에 피해를 줘도 되는지.
     * center: 폭발 중심 구역, ignitedIn: TNT·TNT 카트가 불붙은 구역 (없으면 null).
     */
    public static boolean explosionMayAffect(Zone target, Zone center, Zone ignitedIn, boolean isBlock) {
        Zone from = ignitedIn != null ? ignitedIn : center;
        return switch (target.kind()) {
            case WILD -> true;
            case SPAWN -> !isBlock && from.isSpawn();
            case LAND -> from.isLand() && from.land().id() == target.land().id();
        };
    }

    /** 몬스터처럼 어디서든 공격해도 되는 엔티티 (몬스터 분류 말고도) */
    public static final Set<String> ALWAYS_ATTACKABLE = Set.of(
        "minecraft:enderman", "minecraft:piglin", "minecraft:piglin_brute", "minecraft:zombified_piglin",
        "minecraft:hoglin", "minecraft:zoglin", "minecraft:slime", "minecraft:magma_cube", "minecraft:ghast",
        "minecraft:phantom", "minecraft:shulker", "minecraft:guardian", "minecraft:elder_guardian",
        "minecraft:ender_dragon", "minecraft:wither", "minecraft:warden", "minecraft:breeze", "minecraft:creaking",
        "minecraft:bogged", "minecraft:endermite", "minecraft:silverfish", "minecraft:vex");
}
