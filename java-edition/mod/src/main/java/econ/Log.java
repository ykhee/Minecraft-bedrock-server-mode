package econ;

import econ.util.LogFormat;
import java.util.ArrayList;
import java.util.List;

/** 거래 기록: 송금·상점·땅·관리자 변경을 최근 300개까지 저장해요 */
public final class Log {
    private Log() {}

    private static final int MAX = 300;

    public static void add(String kind, List<String> who, String message) {
        List<LogFormat.Entry> logs = State.get().logs;
        logs.add(new LogFormat.Entry(System.currentTimeMillis(), kind, who, message));
        if (logs.size() > MAX) State.get().logs = new ArrayList<>(LogFormat.trim(logs, MAX));
        State.markDirty();
    }

    /** 최근 기록 (새것부터). name을 주면 그 사람과 관련된 것만 */
    public static List<LogFormat.Entry> recent(int limit, String name) {
        List<LogFormat.Entry> all = State.get().logs;
        List<LogFormat.Entry> out = new ArrayList<>();
        for (int i = all.size() - 1; i >= 0 && out.size() < limit; i--) {
            LogFormat.Entry e = all.get(i);
            if (name == null || e.who().contains(name)) out.add(e);
        }
        return out;
    }
}
