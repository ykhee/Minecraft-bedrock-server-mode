package econ.mixin;

import econ.land.Protect;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.projectile.Projectile;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 남의 땅에서는 불화살로 TNT·모닥불에 불을 붙이거나, 화살로 항아리 등을 깰 수 없어요 */
@Mixin(Projectile.class)
abstract class ProjectileMixin {
    @Inject(method = "mayInteract", at = @At("RETURN"), cancellable = true)
    private void econ$mayInteract(ServerLevel level, BlockPos pos, CallbackInfoReturnable<Boolean> cir) {
        if (!cir.getReturnValueZ()) return;
        if (((Projectile) (Object) this).getOwner() instanceof ServerPlayer p && !Protect.mayUseAt(p, level, pos)) cir.setReturnValue(false);
    }
}
