package econ;

import econ.ui.Ui;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;

/** 기능을 모두 연결해요 */
final class Features {
    private Features() {}

    /** 모드가 불러와질 때 (이벤트·명령어 등록) */
    static void register() {
    }

    /** 서버(월드)가 켜졌을 때 */
    static void onServerStarted(MinecraftServer s) {
        Tasks.every(100, State::saveIfDirty);
        Money.startHud();
        Ui.setup();
    }

    static void onJoin(ServerPlayer p) {
        Money.rememberName(p);
    }

    static void onLeave(ServerPlayer p) {
        Ui.onLeave(p);
    }
}
