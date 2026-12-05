package econ.land;

/** 땅 직사각형 (블록 좌표, 양 끝 칸 포함). x1 ≤ x2, z1 ≤ z2 */
public record Rect(int x1, int z1, int x2, int z2) {
    /** 두 꼭짓점으로 직사각형 만들기 */
    public static Rect of(int ax, int az, int bx, int bz) {
        return new Rect(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
    }

    public int width() { return x2 - x1 + 1; }
    public int depth() { return z2 - z1 + 1; }
    /** 넓이 (양 끝 칸 포함) */
    public long area() { return (long) width() * depth(); }

    public boolean contains(int x, int z) { return x >= x1 && x <= x2 && z >= z1 && z <= z2; }

    public boolean overlaps(Rect b) { return x1 <= b.x2 && b.x1 <= x2 && z1 <= b.z2 && b.z1 <= z2; }

    /** 변을 맞대고 붙어 있는지 (꼭짓점만 닿는 것은 아니에요) */
    public boolean touches(Rect b) {
        if (overlaps(b)) return false;
        boolean zOverlap = z1 <= b.z2 && b.z1 <= z2;
        boolean xOverlap = x1 <= b.x2 && b.x1 <= x2;
        if (zOverlap && (x2 + 1 == b.x1 || b.x2 + 1 == x1)) return true;
        return xOverlap && (z2 + 1 == b.z1 || b.z2 + 1 == z1);
    }
}
