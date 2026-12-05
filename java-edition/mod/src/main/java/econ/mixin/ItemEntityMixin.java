package econ.mixin;

import econ.land.Protect;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 남의 땅에 떨어진 아이템은 주인과 허락받은 사람만 주울 수 있어요 */
@Mixin(ItemEntity.class)
abstract class ItemEntityMixin {
    @Inject(method = "playerTouch", at = @At("HEAD"), cancellable = true)
    private void econ$pickup(Player player, CallbackInfo ci) {
        if (player instanceof ServerPlayer p && Protect.blockPickup(p, (ItemEntity) (Object) this)) ci.cancel();
    }
}
