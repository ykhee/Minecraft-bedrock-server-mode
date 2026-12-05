package econ.mixin;

import econ.land.Protect;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.vehicle.VehicleEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 남의 땅의 보트·수레는 화살이나 밖에서 생긴 폭발로 부술 수 없어요 */
@Mixin(VehicleEntity.class)
abstract class VehicleEntityMixin {
    @Inject(method = "hurtServer", at = @At("HEAD"), cancellable = true)
    private void econ$hurt(ServerLevel level, DamageSource source, float damage, CallbackInfoReturnable<Boolean> cir) {
        if (!Protect.allowVehicleDamage((VehicleEntity) (Object) this, source)) cir.setReturnValue(false);
    }
}
