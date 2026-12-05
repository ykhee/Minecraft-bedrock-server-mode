package econ.mixin;

import econ.admin.AdminAccess;
import java.util.function.Predicate;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.server.commands.TagCommand;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;

/** /tag: 치트(명령어 허용)가 꺼져 있거나 운영자가 아니어도, 관리자 목록에 있는 사람은 쓸 수 있어요 */
@Mixin(TagCommand.class)
abstract class TagCommandMixin {
    @ModifyArg(method = "register", at = @At(value = "INVOKE",
        target = "Lcom/mojang/brigadier/builder/LiteralArgumentBuilder;requires(Ljava/util/function/Predicate;)Lcom/mojang/brigadier/builder/ArgumentBuilder;"))
    private static Predicate<CommandSourceStack> econ$allowListed(Predicate<CommandSourceStack> original) {
        return source -> original.test(source) || AdminAccess.canUseTag(source);
    }
}
