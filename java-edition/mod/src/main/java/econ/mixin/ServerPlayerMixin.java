package econ.mixin;

import econ.admin.AdminAccess;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.GameType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 관리자가 아닌 사람은 크리에이티브 모드로 바꿀 수 없어요 (/gamemode, F3+F4, 운영자여도요) */
@Mixin(ServerPlayer.class)
abstract class ServerPlayerMixin {
    @Inject(method = "setGameMode", at = @At("HEAD"), cancellable = true)
    private void econ$blockCreative(GameType mode, CallbackInfoReturnable<Boolean> cir) {
        ServerPlayer p = (ServerPlayer) (Object) this;
        if (mode == GameType.CREATIVE && !AdminAccess.isAdmin(p)) {
            AdminAccess.creativeBlocked(p);
            cir.setReturnValue(false);
        }
    }
}
