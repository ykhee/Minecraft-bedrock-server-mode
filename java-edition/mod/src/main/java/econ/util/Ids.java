package econ.util;

import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;

/** 아이템·블록·엔티티를 "minecraft:stone" 같은 ID로 다뤄요 */
public final class Ids {
    private Ids() {}

    public static Item item(String id) {
        return BuiltInRegistries.ITEM.getValue(Identifier.parse(id));
    }

    public static ItemStack stack(String id, int count) {
        return new ItemStack(item(id), count);
    }

    public static Block block(String id) {
        return BuiltInRegistries.BLOCK.getValue(Identifier.parse(id));
    }

    public static BlockState state(String id) {
        return block(id).defaultBlockState();
    }

    public static String of(Item item) {
        return BuiltInRegistries.ITEM.getKey(item).toString();
    }

    public static String of(ItemStack stack) {
        return of(stack.getItem());
    }

    public static String of(Block block) {
        return BuiltInRegistries.BLOCK.getKey(block).toString();
    }

    public static String of(BlockState state) {
        return of(state.getBlock());
    }

    public static String of(Entity e) {
        return BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()).toString();
    }

    /** 이 ID의 아이템이 실제로 있는지 (없으면 공기로 바뀌어요) */
    public static boolean itemExists(String id) {
        return BuiltInRegistries.ITEM.containsKey(Identifier.parse(id));
    }
}
