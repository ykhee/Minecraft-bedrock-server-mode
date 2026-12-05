package econ;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import econ.land.Rect;
import econ.land.Rules;
import econ.land.Rules.Kind;
import econ.land.Rules.Zone;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 땅 보호 규칙 (베드락 test/rules.test.mjs 와 같은 내용) */
class RulesTest {
    record L(int id, String ownerId, List<String> allowed, List<Rect> rects) implements Rules.LandInfo {}

    static final L A = new L(1, "alice", List.of("bob"), List.of(Rect.of(100, 100, 109, 109)));
    static final L C = new L(2, "carol", List.of(), List.of(Rect.of(110, 100, 119, 109)));
    static final List<L> LANDS = List.of(A, C);

    static Zone zone(double x, double z, boolean overworld) {
        return Rules.zoneAt(overworld, (int) Math.floor(x), (int) Math.floor(z), LANDS);
    }

    static Zone zone(double x, double z) { return zone(x, z, true); }

    static final Zone LAND_A = zone(105, 105);
    static final Zone LAND_C = zone(115, 105);
    static final Zone WILD = zone(0, 500);
    static final Zone SPAWN = zone(0, 0);

    @Test @DisplayName("스폰지역은 (-23,-23)~(23,23) 블록")
    void spawnArea() {
        assertEquals(Kind.SPAWN, zone(23.9, -23).kind());
        assertEquals(Kind.WILD, zone(24, 0).kind());
        assertEquals(Kind.WILD, zone(-23.5, 0).kind()); // 블록 -24
        assertEquals(Kind.SPAWN, zone(-22.5, 0).kind());
    }

    @Test @DisplayName("땅과 스폰지역은 오버월드에만 있어요")
    void overworldOnly() {
        assertEquals(Kind.WILD, zone(0, 0, false).kind());
        assertEquals(Kind.WILD, zone(105, 105, false).kind());
        assertEquals(Kind.LAND, LAND_A.kind());
    }

    @Test @DisplayName("누가 쓸 수 있나")
    void canUse() {
        assertTrue(Rules.canUse(LAND_A, "alice", "Alice"));
        assertTrue(Rules.canUse(LAND_A, "bob-id", "BOB")); // 닉네임 대소문자 무시
        assertFalse(Rules.canUse(LAND_A, "carol", "Carol"));
        assertFalse(Rules.canUse(SPAWN, "alice", "Alice"));
        assertTrue(Rules.canUse(WILD, "carol", "Carol"));
    }

    @Test @DisplayName("PvP 규칙")
    void pvp() {
        assertTrue(Rules.pvpAllowed("alice", WILD, WILD));
        assertTrue(Rules.pvpAllowed("alice", LAND_A, WILD)); // 공격자 본인 땅 → 야생
        assertTrue(Rules.pvpAllowed("alice", WILD, LAND_A)); // 피해자가 공격자 땅에
        assertFalse(Rules.pvpAllowed("carol", WILD, LAND_A)); // 남의 땅에 있는 사람
        assertFalse(Rules.pvpAllowed("bob", LAND_A, LAND_A)); // 허락받은 친구도 남의 땅에서는 안 돼요
        assertFalse(Rules.pvpAllowed("alice", SPAWN, WILD));
        assertFalse(Rules.pvpAllowed("alice", WILD, SPAWN));
    }

    @Test @DisplayName("폭발: 땅 밖에서 터진 크리퍼는 땅을 부수지 않아요")
    void blastOutside() {
        assertFalse(Rules.explosionMayAffect(LAND_A, WILD, null, true));
        assertTrue(Rules.explosionMayAffect(WILD, WILD, null, true));
    }

    @Test @DisplayName("폭발: 땅 안으로 들어와서 터진 크리퍼는 그 땅을 부숴요")
    void blastInside() {
        assertTrue(Rules.explosionMayAffect(LAND_A, LAND_A, null, true));
        assertTrue(Rules.explosionMayAffect(WILD, LAND_A, null, true));
        assertFalse(Rules.explosionMayAffect(LAND_C, LAND_A, null, true));
        assertFalse(Rules.explosionMayAffect(SPAWN, LAND_A, null, true));
    }

    @Test @DisplayName("폭발: 밖에서 불붙은 TNT가 땅으로 밀려 들어와도 피해 없음")
    void tntPushedIn() {
        assertFalse(Rules.explosionMayAffect(LAND_A, LAND_A, WILD, true));
    }

    @Test @DisplayName("폭발: 주인이 자기 땅에서 불붙인 TNT는 그 땅과 야생만")
    void tntOwn() {
        assertTrue(Rules.explosionMayAffect(LAND_A, LAND_A, LAND_A, true));
        assertTrue(Rules.explosionMayAffect(WILD, LAND_A, LAND_A, true));
        assertFalse(Rules.explosionMayAffect(LAND_C, LAND_A, LAND_A, true));
        // 밖으로 밀려나가서 터져도 같아요
        assertTrue(Rules.explosionMayAffect(LAND_A, WILD, LAND_A, true));
    }

    @Test @DisplayName("폭발: 스폰지역 블록은 절대 안 부서져요")
    void spawnBlocks() {
        assertFalse(Rules.explosionMayAffect(SPAWN, SPAWN, null, true));
        assertTrue(Rules.explosionMayAffect(SPAWN, SPAWN, null, false));
        assertFalse(Rules.explosionMayAffect(SPAWN, WILD, null, false));
    }

    @Test @DisplayName("구역 저장과 불러오기")
    void encode() {
        assertEquals("land:1", LAND_A.encode());
        assertEquals(Kind.LAND, Rules.decode("land:1", LANDS).kind());
        assertEquals(Kind.WILD, Rules.decode("land:99", LANDS).kind()); // 없어진 땅
        assertEquals(Kind.SPAWN, Rules.decode("spawn", LANDS).kind());
        assertEquals(Kind.WILD, Rules.decode("wild", LANDS).kind());
    }
}
