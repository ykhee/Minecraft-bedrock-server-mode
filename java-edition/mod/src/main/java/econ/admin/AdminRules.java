package econ.admin;

import java.util.List;

/** 관리자 목록 규칙 (마인크래프트 코드를 쓰지 않아요) */
public final class AdminRules {
    private AdminRules() {}

    /** ON: 관리자 · OFF: 권한을 뺀 상태 · PENDING: 접속하지 않은 동안 뺐어요 (다음 접속 때 태그를 지워요) */
    public enum State { ON, OFF, PENDING }

    public enum TagAction { ADD, REMOVE, KEEP }

    public enum Event { NONE, NOT_LISTED, GRANTED, RESTORED, REMOVED }

    public record Decision(TagAction tag, State state, Event event) {}

    /** 닉네임이 목록에 있는지 (대소문자 구분 없음) */
    public static boolean nameIn(List<String> list, String name) {
        for (String x : list) if (x.equalsIgnoreCase(name)) return true;
        return false;
    }

    /**
     * 1초마다 접속한 사람마다 한 번씩 정해요.
     * - 목록에 없는 사람의 태그는 지워요.
     * - 목록에 있는 사람이 태그를 새로 받으면 관리자(ON)가 돼요.
     * - 관리자(ON)의 태그가 메뉴가 아닌 방법으로 빠지면 다시 붙여요.
     * - 접속하지 않은 동안 메뉴로 뺀 사람(PENDING)은 접속하면 태그를 지워요.
     */
    public static Decision decide(boolean listed, boolean hasTag, State state) {
        if (!listed) return hasTag ? new Decision(TagAction.REMOVE, state, Event.NOT_LISTED) : new Decision(TagAction.KEEP, state, Event.NONE);
        if (state == State.PENDING) return new Decision(hasTag ? TagAction.REMOVE : TagAction.KEEP, State.OFF, Event.REMOVED);
        if (hasTag && state != State.ON) return new Decision(TagAction.KEEP, State.ON, Event.GRANTED);
        if (!hasTag && state == State.ON) return new Decision(TagAction.ADD, State.ON, Event.RESTORED);
        return new Decision(TagAction.KEEP, state, Event.NONE);
    }
}
