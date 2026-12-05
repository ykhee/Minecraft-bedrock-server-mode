package econ.mixin;

import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.animal.equine.AbstractHorse;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** 말·당나귀·노새·라마의 보관함 (관리자 가이드북 잠금 확인용) */
@Mixin(AbstractHorse.class)
public interface HorseInventoryAccessor {
    @Accessor("inventory")
    SimpleContainer econ$getInventory();
}
