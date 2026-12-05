package econ.mixin;

import econ.admin.AdminGuide;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.animal.equine.AbstractHorse;
import net.minecraft.world.entity.animal.nautilus.AbstractNautilus;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.vehicle.boat.AbstractChestBoat;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 탄 채로 E를 눌러 보관함을 여는 것도 막아요 (관리자 가이드북이 들어 있으면 아무도 못 열어요) */
@Mixin({AbstractHorse.class, AbstractNautilus.class, AbstractChestBoat.class})
abstract class MountInventoryMixin {
    @Inject(method = "openCustomInventoryScreen", at = @At("HEAD"), cancellable = true)
    private void econ$lockAdminBook(Player player, CallbackInfo ci) {
        if (player instanceof ServerPlayer p && AdminGuide.entityHasBook((Entity) (Object) this)) {
            AdminGuide.locked(p);
            ci.cancel();
        }
    }
}
