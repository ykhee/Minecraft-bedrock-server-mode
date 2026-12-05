package econ;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import econ.admin.AdminRules;
import econ.land.Land;
import econ.land.Rules;
import econ.util.LogFormat;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 월드에 저장하는 경제 서버 데이터 전부 (돈, 이름, 땅, 거래 기록, 관리자 상태, 스폰).
 * 월드 폴더의 econ_data.json 에 저장해요.
 */
public final class State {
    /** 플레이어 UUID → 돈 */
    public Map<String, Long> money = new HashMap<>();
    /** 플레이어 UUID → 닉네임 (한 번이라도 접속한 사람) */
    public Map<String, String> names = new HashMap<>();
    /** 환영 메시지를 본 사람 */
    public Set<String> seen = new HashSet<>();
    public List<Land> lands = new ArrayList<>();
    public int nextLandId = 1;
    public List<LogFormat.Entry> logs = new ArrayList<>();
    /** 소문자 닉네임 → 관리자 상태 */
    public Map<String, AdminRules.State> adminState = new HashMap<>();
    public boolean spawnBuilt;
    public Integer floorY;

    // ── 불러오기·저장 ───────────────────────────────────────────

    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();
    private static State current = new State();
    private static Path file;
    private static boolean dirty;

    public static State get() { return current; }

    public static void markDirty() { dirty = true; }

    static void load(Path worldDir) {
        file = worldDir.resolve("econ_data.json");
        current = new State();
        if (Files.exists(file)) {
            try (Reader r = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                State s = GSON.fromJson(r, State.class);
                if (s != null) current = s;
            } catch (Exception e) {
                EconMod.LOG.error("[econ] econ_data.json 을 읽지 못했어요. 새로 시작해요.", e);
                try {
                    Files.copy(file, worldDir.resolve("econ_data.broken.json"), StandardCopyOption.REPLACE_EXISTING);
                } catch (Exception ignored) {
                    // 무시
                }
            }
        }
        current.fixNulls();
        dirty = false;
    }

    private void fixNulls() {
        if (money == null) money = new HashMap<>();
        if (names == null) names = new HashMap<>();
        if (seen == null) seen = new HashSet<>();
        if (lands == null) lands = new ArrayList<>();
        if (logs == null) logs = new ArrayList<>();
        if (adminState == null) adminState = new HashMap<>();
        lands.removeIf(l -> l == null || l.rects == null || l.rects.isEmpty() || l.ownerId == null);
        for (Land l : lands) {
            if (l.allowed == null) l.allowed = new ArrayList<>();
            if (l.name == null) l.name = "땅 " + l.id;
            if (l.ownerName == null) l.ownerName = "?";
            nextLandId = Math.max(nextLandId, l.id + 1);
        }
    }

    static void saveIfDirty() {
        if (dirty) save();
    }

    static void save() {
        if (file == null) return;
        try {
            Path tmp = file.resolveSibling("econ_data.json.tmp");
            try (Writer w = Files.newBufferedWriter(tmp, StandardCharsets.UTF_8)) {
                GSON.toJson(current, w);
            }
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            dirty = false;
        } catch (Exception e) {
            EconMod.LOG.error("[econ] econ_data.json 저장 실패", e);
        }
    }

    // ── 땅 ──────────────────────────────────────────────────────

    public static Land land(int id) {
        for (Land l : current.lands) if (l.id == id) return l;
        return null;
    }

    public static List<Land> landsOf(String ownerId) {
        return current.lands.stream().filter(l -> l.ownerId.equals(ownerId)).toList();
    }

    public static Rules.Zone zoneAt(boolean overworld, int bx, int bz) {
        return Rules.zoneAt(overworld, bx, bz, current.lands);
    }

    public static Land addLand(Land land) {
        land.id = current.nextLandId++;
        current.lands.add(land);
        markDirty();
        return land;
    }

    public static void removeLand(int id) {
        current.lands.removeIf(l -> l.id == id);
        markDirty();
    }

    /** keep 땅에 absorb 땅을 합쳐요. 이름과 허락 목록은 keep 것을 써요 */
    public static void mergeLands(Land keep, Land absorb) {
        keep.rects.addAll(absorb.rects);
        keep.paid += absorb.paid;
        if (keep.home == null && absorb.home != null) keep.home = absorb.home;
        current.lands.removeIf(l -> l.id == absorb.id);
        markDirty();
    }
}
