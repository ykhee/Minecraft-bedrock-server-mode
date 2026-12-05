package econ;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** 틱 단위로 나중에 하거나 반복하는 일 (모두 서버 스레드에서 돌아요) */
public final class Tasks {
    private Tasks() {}

    private record Job(Runnable run, int interval, long[] next) {}

    private static final List<Job> repeating = new ArrayList<>();
    private static final List<Job> later = new ArrayList<>();
    private static long tick = 0;

    /** 지금까지 지난 틱 (서버가 켜진 뒤) */
    public static long now() { return tick; }

    /** interval 틱마다 반복 */
    public static void every(int interval, Runnable r) {
        repeating.add(new Job(r, interval, new long[] {tick + interval}));
    }

    /** delay 틱 뒤에 한 번 */
    public static void later(int delay, Runnable r) {
        later.add(new Job(r, 0, new long[] {tick + Math.max(1, delay)}));
    }

    /** 한 틱에 한 단계씩 차례로 하고, 다 끝나면 done */
    public static void steps(List<Runnable> steps, Runnable done) {
        stepFrom(new ArrayList<>(steps), 0, done);
    }

    private static void stepFrom(List<Runnable> steps, int i, Runnable done) {
        if (i >= steps.size()) {
            if (done != null) safe(done);
            return;
        }
        later(1, () -> {
            safe(steps.get(i));
            stepFrom(steps, i + 1, done);
        });
    }

    /** 서버 틱 끝에 불러요 */
    static void onTick() {
        tick++;
        for (Job j : List.copyOf(repeating)) {
            if (tick >= j.next()[0]) {
                j.next()[0] = tick + j.interval();
                safe(j.run());
            }
        }
        if (!later.isEmpty()) {
            List<Job> due = new ArrayList<>();
            for (Iterator<Job> it = later.iterator(); it.hasNext(); ) {
                Job j = it.next();
                if (tick >= j.next()[0]) {
                    due.add(j);
                    it.remove();
                }
            }
            for (Job j : due) safe(j.run());
        }
    }

    static void clear() {
        repeating.clear();
        later.clear();
    }

    private static void safe(Runnable r) {
        try {
            r.run();
        } catch (Throwable t) {
            EconMod.LOG.warn("[econ] 작업 실패", t);
        }
    }
}
