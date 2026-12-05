package econ.land;

import java.util.ArrayList;
import java.util.List;

/** 땅 하나 (저장되는 데이터) */
public final class Land implements Rules.LandInfo {
    public int id;
    public String ownerId;
    public String ownerName;
    public String name;
    public List<Rect> rects = new ArrayList<>();
    /** 허락받은 사람 닉네임 (소문자) */
    public List<String> allowed = new ArrayList<>();
    /** 땅값으로 낸 돈 (수수료 제외) */
    public long paid;
    /** 마지막으로 찾은 '집' 갑옷 거치대 위치 */
    public double[] home;

    @Override public int id() { return id; }
    @Override public String ownerId() { return ownerId; }
    @Override public List<String> allowed() { return allowed; }
    @Override public List<Rect> rects() { return rects; }

    public long area() { return Geometry.totalArea(rects); }

    /** 땅 가운데 (첫 직사각형의 가운데) "(x, z)" */
    public String centerText() {
        Rect r = rects.get(0);
        return "(" + Math.floorDiv(r.x1() + r.x2(), 2) + ", " + Math.floorDiv(r.z1() + r.z2(), 2) + ")";
    }
}
