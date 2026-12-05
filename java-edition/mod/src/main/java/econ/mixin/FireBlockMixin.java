package econ.mixin;

import econ.land.FireGuard;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.block.FireBlock;
import net.minecraft.world.level.block.state.BlockState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 불은 땅·스폰지역 밖에서 안으로 번지거나 블록을 태울 수 없어요 */
@Mixin(FireBlock.class)
abstract class FireBlockMixin {
    @Inject(method = "tick", at = @At("HEAD"))
    private void econ$begin(BlockState state, ServerLevel level, BlockPos pos, RandomSource random, CallbackInfo ci) {
        FireGuard.begin(level, pos);
    }

    @Inject(method = "tick", at = @At("RETURN"))
    private void econ$end(BlockState state, ServerLevel level, BlockPos pos, RandomSource random, CallbackInfo ci) {
        FireGuard.end();
    }

    /** 옆 블록을 태우기 */
    @Inject(method = "checkBurnOut", at = @At("HEAD"), cancellable = true)
    private void econ$burn(Level level, BlockPos pos, int chance, RandomSource random, int age, CallbackInfo ci) {
        if (FireGuard.blocked(pos)) ci.cancel();
    }

    /** 주변 빈칸으로 번지기 */
    @Inject(method = "getIgniteOdds(Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)I", at = @At("HEAD"), cancellable = true)
    private void econ$spread(LevelReader level, BlockPos pos, CallbackInfoReturnable<Integer> cir) {
        if (FireGuard.blocked(pos)) cir.setReturnValue(0);
    }
}
