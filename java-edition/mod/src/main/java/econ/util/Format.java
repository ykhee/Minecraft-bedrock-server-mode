package econ.util;

/** 숫자·좌표 표시 (마인크래프트 코드를 쓰지 않아요) */
public final class Format {
    private Format() {}

    /** 1234567 → "1,234,567" */
    public static String comma(long n) {
        return String.format("%,d", n);
    }

    /** 1234 → "1,234원" */
    public static String won(long n) {
        return comma(n) + "원";
    }

    /** 차원 ID → 한글 이름 */
    public static String dimName(String id) {
        return switch (id) {
            case "minecraft:overworld" -> "오버월드";
            case "minecraft:the_nether" -> "네더";
            case "minecraft:the_end" -> "엔드";
            default -> id;
        };
    }

    /** 반올림해서 정수로 (부동소수 오차 보정) */
    public static long roundWon(double v) {
        return Math.round(v + 1e-9);
    }
}
