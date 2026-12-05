package econ.land;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** 땅 모양 계산 (마인크래프트 코드를 쓰지 않아요. 자동 테스트 가능) */
public final class Geometry {
    private Geometry() {}

    /** 땅 경계 안쪽 칸 (x, z)과 바로 바깥 칸 (ox, oz) */
    public record BorderCell(int x, int z, int ox, int oz) {}

    /** 점 (블록 모서리 좌표) */
    public record Point(int x, int z) {}

    public static long totalArea(List<Rect> rects) {
        long s = 0;
        for (Rect r : rects) s += r.area();
        return s;
    }

    public static boolean contains(List<Rect> rects, int x, int z) {
        for (Rect r : rects) if (r.contains(x, z)) return true;
        return false;
    }

    public static boolean anyOverlap(List<Rect> a, List<Rect> b) {
        for (Rect ra : a) for (Rect rb : b) if (ra.overlaps(rb)) return true;
        return false;
    }

    /** 두 땅이 붙어 있는지 (겹치지 않고 변을 맞댐) */
    public static boolean landsTouch(List<Rect> a, List<Rect> b) {
        if (anyOverlap(a, b)) return false;
        for (Rect ra : a) for (Rect rb : b) if (ra.touches(rb)) return true;
        return false;
    }

    /** 땅 전체를 감싸는 직사각형 */
    public static Rect bounding(List<Rect> rects) {
        int x1 = Integer.MAX_VALUE, z1 = Integer.MAX_VALUE, x2 = Integer.MIN_VALUE, z2 = Integer.MIN_VALUE;
        for (Rect r : rects) {
            x1 = Math.min(x1, r.x1());
            z1 = Math.min(z1, r.z1());
            x2 = Math.max(x2, r.x2());
            z2 = Math.max(z2, r.z2());
        }
        return new Rect(x1, z1, x2, z2);
    }

    /** 땅의 바깥 경계를 이루는 칸 (합친 땅의 안쪽 이음매는 빠져요) */
    public static List<BorderCell> borderCells(List<Rect> rects) {
        List<BorderCell> out = new ArrayList<>();
        for (Rect r : rects) {
            for (int x = r.x1(); x <= r.x2(); x++) {
                push(out, rects, x, r.z1(), x, r.z1() - 1);
                push(out, rects, x, r.z2(), x, r.z2() + 1);
            }
            for (int z = r.z1(); z <= r.z2(); z++) {
                push(out, rects, r.x1(), z, r.x1() - 1, z);
                push(out, rects, r.x2(), z, r.x2() + 1, z);
            }
        }
        return out;
    }

    private static void push(List<BorderCell> out, List<Rect> rects, int x, int z, int ox, int oz) {
        if (!contains(rects, ox, oz)) out.add(new BorderCell(x, z, ox, oz));
    }

    /** 직사각형 둘레 중 (cx, cz)에서 radius 안의 부분만 1칸 간격의 점으로 (블록 모서리 좌표) */
    public static List<Point> outlinePointsNear(Rect r, double cx, double cz, double radius) {
        int x1 = r.x1(), x2 = r.x2() + 1, z1 = r.z1(), z2 = r.z2() + 1;
        List<Point> pts = new ArrayList<>();
        for (int z : new int[] {z1, z2}) {
            if (Math.abs(z - cz) > radius) continue;
            int lo = Math.max(x1, (int) Math.ceil(cx - radius));
            int hi = Math.min(x2, (int) Math.floor(cx + radius));
            for (int x = lo; x <= hi; x++) pts.add(new Point(x, z));
        }
        for (int x : new int[] {x1, x2}) {
            if (Math.abs(x - cx) > radius) continue;
            int lo = Math.max(z1 + 1, Math.max(z1, (int) Math.ceil(cz - radius)));
            int hi = Math.min(z2 - 1, Math.min(z2, (int) Math.floor(cz + radius)));
            for (int z = lo; z <= hi; z++) pts.add(new Point(x, z));
        }
        return pts;
    }

    /** 여러 직사각형으로 된 땅의 바깥 경계 점들 (cx, cz) 근처만. 안쪽 이음매는 빼요 */
    public static List<Point> landOutlineNear(List<Rect> rects, double cx, double cz, double radius) {
        Set<Point> seen = new HashSet<>();
        List<Point> out = new ArrayList<>();
        int[][] around = {{-1, -1}, {0, -1}, {-1, 0}, {0, 0}};
        for (Rect r : rects) {
            for (Point p : outlinePointsNear(r, cx, cz, radius)) {
                if (!seen.add(p)) continue;
                int inside = 0;
                for (int[] d : around) if (contains(rects, p.x() + d[0], p.z() + d[1])) inside++;
                if (inside > 0 && inside < 4) out.add(p);
            }
        }
        return out;
    }

    /** 땅 안의 칸에서 가장 가까운 땅 밖 칸 (TNT 카트를 내보낼 때). 땅 밖이면 그대로 */
    public static Point nearestOutside(List<Rect> rects, int x, int z) {
        Point best = new Point(x, z);
        int bestD = Integer.MAX_VALUE;
        List<Point> frontier = List.of(new Point(x, z));
        for (int step = 0; step < 8; step++) {
            List<Point> next = new ArrayList<>();
            for (Point p : frontier) {
                if (!contains(rects, p.x(), p.z())) {
                    int d = Math.abs(p.x() - x) + Math.abs(p.z() - z);
                    if (d < bestD) {
                        bestD = d;
                        best = p;
                    }
                    continue;
                }
                for (Rect r : rects) {
                    if (!r.contains(p.x(), p.z())) continue;
                    next.add(new Point(r.x1() - 1, p.z()));
                    next.add(new Point(r.x2() + 1, p.z()));
                    next.add(new Point(p.x(), r.z1() - 1));
                    next.add(new Point(p.x(), r.z2() + 1));
                }
            }
            final int bd = bestD;
            if (bestD < Integer.MAX_VALUE && next.stream().allMatch(p -> Math.abs(p.x() - x) + Math.abs(p.z() - z) >= bd)) break;
            frontier = next;
        }
        return best;
    }
}
