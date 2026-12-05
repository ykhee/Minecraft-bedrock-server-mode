package econ.mixin;

import econ.land.FireGuard;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.material.FluidState;
import net.minecraft.world.level.material.LavaFluid;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 용암 옆에서 생기는 불도 땅·스폰지역 밖에서 안으로는 생기지 않아요 */
@Mixin(LavaFluid.class)
abstract class LavaFluidMixin {
    @Inject(method = "randomTick", at = @At("HEAD"))
    private void econ$begin(ServerLevel level, BlockPos pos, FluidState fluidState, RandomSource random, CallbackInfo ci) {
        FireGuard.begin(level, pos);
    }

    @Inject(method = "randomTick", at = @At("RETURN"))
    private void econ$end(ServerLevel level, BlockPos pos, FluidState fluidState, RandomSource random, CallbackInfo ci) {
        FireGuard.end();
    }

    @Inject(method = "hasFlammableNeighbours", at = @At("HEAD"), cancellable = true)
    private void econ$neighbours(LevelReader level, BlockPos pos, CallbackInfoReturnable<Boolean> cir) {
        if (FireGuard.blocked(pos)) cir.setReturnValue(false);
    }

    @Inject(method = "isFlammable", at = @At("HEAD"), cancellable = true)
    private void econ$flammable(LevelReader level, BlockPos pos, CallbackInfoReturnable<Boolean> cir) {
        if (FireGuard.blocked(pos)) cir.setReturnValue(false);
    }
}
