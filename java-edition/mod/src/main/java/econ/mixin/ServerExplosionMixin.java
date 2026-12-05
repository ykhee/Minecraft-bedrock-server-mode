package econ.mixin;

import econ.land.Protect;
import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.ServerExplosion;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 폭발: 땅 밖에서 생긴 폭발은 땅 안을 부수거나 다치게 하지 않아요 */
@Mixin(ServerExplosion.class)
abstract class ServerExplosionMixin {
    @Shadow @Final private ServerLevel level;
    @Shadow @Final private Vec3 center;
    @Shadow @Final private Entity source;

    @Inject(method = "explode", at = @At("HEAD"))
    private void econ$begin(CallbackInfoReturnable<Integer> cir) {
        Protect.beginExplosion(this.level, this.center, this.source);
    }

    @Inject(method = "explode", at = @At("RETURN"))
    private void econ$end(CallbackInfoReturnable<Integer> cir) {
        Protect.endExplosion();
    }

    @Inject(method = "calculateExplodedPositions", at = @At("RETURN"), cancellable = true)
    private void econ$filter(CallbackInfoReturnable<List<BlockPos>> cir) {
        List<BlockPos> kept = Protect.filterExplodedBlocks(this.level, cir.getReturnValue());
        if (kept != cir.getReturnValue()) cir.setReturnValue(kept);
    }
}
