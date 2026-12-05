package econ.util;

import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import net.minecraft.server.level.ServerPlayer;

/** 그 사람에게만 보이는 입자 */
public final class Particles {
    private Particles() {}

    public static void show(ServerPlayer p, ParticleOptions particle, double x, double y, double z) {
        p.connection.send(new ClientboundLevelParticlesPacket(particle, true, true, x, y, z, 0f, 0f, 0f, 0f, 1));
    }
}
