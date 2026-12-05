package econ;

import econ.ui.Ui;
import java.util.List;
import java.util.UUID;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.message.v1.ServerMessageEvents;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.storage.LevelResource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** 경제 서버 모드 시작점 */
public final class EconMod implements ModInitializer {
    public static final Logger LOG = LoggerFactory.getLogger("econ");
    private static MinecraftServer server;

    public static MinecraftServer server() { return server; }

    public static List<ServerPlayer> players() {
        return server == null ? List.of() : server.getPlayerList().getPlayers();
    }

    public static ServerPlayer player(UUID id) {
        return server == null ? null : server.getPlayerList().getPlayer(id);
    }

    public static ServerPlayer playerByName(String name) {
        for (ServerPlayer p : players()) if (p.getPlainTextName().equalsIgnoreCase(name)) return p;
        return null;
    }

    public static ServerLevel overworld() { return server.overworld(); }

    @Override
    public void onInitialize() {
        ServerLifecycleEvents.SERVER_STARTED.register(s -> {
            server = s;
            State.load(s.getWorldPath(LevelResource.ROOT));
            Features.onServerStarted(s);
        });
        ServerLifecycleEvents.SERVER_STOPPING.register(s -> {
            State.save();
            Tasks.clear();
            server = null;
        });
        ServerTickEvents.END_SERVER_TICK.register(s -> Tasks.onTick());
        ServerMessageEvents.ALLOW_CHAT_MESSAGE.register((msg, sender, params) -> !Ui.onChat(sender, msg.signedContent()));
        ServerPlayConnectionEvents.JOIN.register((handler, sender, s) -> Features.onJoin(handler.player));
        ServerPlayConnectionEvents.DISCONNECT.register((handler, s) -> Features.onLeave(handler.player));
        Features.register();
    }
}
