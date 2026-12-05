package econ;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import econ.land.Geometry;
import econ.land.Geometry.Point;
import econ.land.Rect;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 땅 모양 계산 (베드락 test/geometry.test.mjs 와 같은 내용) */
class GeometryTest {
    static Rect r(int x1, int z1, int x2, int z2) { return Rect.of(x1, z1, x2, z2); }

    @Test @DisplayName("두 꼭짓점 순서와 상관없이 같은 직사각형")
    void order() {
        assertEquals(new Rect(0, 0, 9, 9), r(9, 9, 0, 0));
    }

    @Test @DisplayName("넓이는 양 끝 칸을 포함해요: (0,0)~(9,9) = 100칸")
    void area() {
        assertEquals(100, r(0, 0, 9, 9).area());
        assertEquals(1, r(5, 5, 5, 5).area());
        assertEquals(7, r(-3, 0, 3, 0).area());
    }

    @Test @DisplayName("겹침")
    void overlap() {
        assertTrue(r(0, 0, 5, 5).overlaps(r(5, 5, 9, 9))); // 한 칸 겹침
        assertFalse(r(0, 0, 5, 5).overlaps(r(6, 0, 9, 5)));
    }

    @Test @DisplayName("붙어 있음: 변이 맞닿아야 하고 꼭짓점만 닿으면 안 돼요")
    void touch() {
        assertTrue(r(0, 0, 5, 5).touches(r(6, 0, 9, 5)));
        assertTrue(r(0, 0, 5, 5).touches(r(2, 6, 3, 8)));
        assertFalse(r(0, 0, 5, 5).touches(r(6, 6, 9, 9))); // 꼭짓점만
        assertFalse(r(0, 0, 5, 5).touches(r(7, 0, 9, 5))); // 한 칸 띄움
        assertFalse(r(0, 0, 5, 5).touches(r(5, 0, 9, 5))); // 겹침
    }

    @Test @DisplayName("합친 땅(직사각형 여러 개)끼리 붙어 있는지")
    void landsTouch() {
        List<Rect> a = List.of(r(0, 0, 4, 4), r(5, 0, 9, 2));
        assertTrue(Geometry.landsTouch(a, List.of(r(10, 0, 12, 1))));
        assertFalse(Geometry.landsTouch(a, List.of(r(10, 3, 12, 5)))); // (9,2)와 (10,3)은 꼭짓점만
    }

    @Test @DisplayName("경계 칸: 합친 땅의 안쪽 이음매는 경계가 아니에요")
    void borderCells() {
        assertEquals(12, Geometry.borderCells(List.of(r(0, 0, 2, 2))).size());
        List<Rect> merged = List.of(r(0, 0, 1, 1), r(2, 0, 3, 1));
        List<Geometry.BorderCell> cells = Geometry.borderCells(merged);
        assertEquals(12, cells.size()); // 4×2 직사각형과 같아요
        for (Geometry.BorderCell c : cells) assertFalse(Geometry.contains(merged, c.ox(), c.oz()));
    }

    @Test @DisplayName("가까운 둘레 점: 작은 땅은 둘레 전체")
    void outlineSmall() {
        List<Point> pts = Geometry.outlinePointsNear(r(0, 0, 1, 1), 0, 0, 20);
        assertEquals(8, pts.size());
        for (Point p : pts) assertTrue(p.x() == 0 || p.x() == 2 || p.z() == 0 || p.z() == 2);
    }

    @Test @DisplayName("가까운 둘레 점: 큰 땅은 가까운 부분만")
    void outlineBig() {
        List<Point> pts = Geometry.outlinePointsNear(r(0, 0, 999, 999), 500, 0, 10);
        assertTrue(!pts.isEmpty() && pts.size() <= 21);
        for (Point p : pts) assertTrue(Math.abs(p.x() - 500) <= 10);
    }

    @Test @DisplayName("가장 가까운 땅 밖 칸")
    void nearestOutside() {
        List<Rect> land = List.of(r(0, 0, 9, 9));
        assertEquals(new Point(-1, 5), Geometry.nearestOutside(land, 1, 5));
        assertEquals(new Point(10, 5), Geometry.nearestOutside(land, 8, 5));
        assertEquals(new Point(20, 20), Geometry.nearestOutside(land, 20, 20));
        List<Rect> merged = List.of(r(0, 0, 9, 9), r(10, 0, 19, 9));
        Point out = Geometry.nearestOutside(merged, 9, 5);
        assertFalse(Geometry.contains(merged, out.x(), out.z()));
    }

    @Test @DisplayName("경계 보기: 한 직사각형의 바깥 경계 점")
    void landOutline() {
        List<Point> pts = Geometry.landOutlineNear(List.of(r(0, 0, 1, 1)), 0, 0, 100);
        assertEquals(8, pts.size()); // 3×3 점 중 가운데 (1,1)만 빠져요
        assertFalse(pts.contains(new Point(1, 1)));
    }

    @Test @DisplayName("경계 보기: 합친 땅의 안쪽 이음매는 그리지 않아요")
    void landOutlineMerged() {
        List<Point> pts = Geometry.landOutlineNear(List.of(r(0, 0, 1, 1), r(2, 0, 3, 1)), 0, 0, 100);
        assertFalse(pts.contains(new Point(2, 1))); // 이음매 가운데
        assertTrue(pts.contains(new Point(2, 0))); // 바깥 변 위의 점
        assertEquals(12, pts.size());
    }

    @Test @DisplayName("경계 보기: 멀리 있는 경계는 그리지 않아요")
    void landOutlineFar() {
        assertEquals(0, Geometry.landOutlineNear(List.of(r(1000, 1000, 1010, 1010)), 0, 0, 32).size());
    }
}
