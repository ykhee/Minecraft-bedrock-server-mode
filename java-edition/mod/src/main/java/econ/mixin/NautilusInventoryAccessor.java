package econ.mixin;

import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.animal.nautilus.AbstractNautilus;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** 앵무조개의 보관함 (관리자 가이드북 잠금 확인용) */
@Mixin(AbstractNautilus.class)
public interface NautilusInventoryAccessor {
    @Accessor("inventory")
    SimpleContainer econ$getInventory();
}
