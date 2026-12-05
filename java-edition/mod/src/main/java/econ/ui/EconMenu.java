package econ.ui;

import econ.Tasks;
import java.util.HashMap;
import java.util.Map;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.inventory.MenuType;
import net.minecraft.world.item.ItemStack;

/** 버튼만 있는 상자 창. 아이템을 꺼내거나 넣을 수 없고, 누르면 정해 둔 일을 해요 */
public final class EconMenu extends ChestMenu {
    interface Builder {
        EconMenu make(int id, Inventory inv, SimpleContainer box, int rows);
    }

    private final SimpleContainer box;
    private final Map<Integer, Runnable> actions = new HashMap<>();
    private final Runnable onClose;
    private boolean done;

    EconMenu(int id, Inventory inv, SimpleContainer box, int rows, Runnable onClose) {
        super(typeFor(rows), id, inv, box, rows);
        this.box = box;
        this.onClose = onClose;
    }

    private static MenuType<?> typeFor(int rows) {
        return switch (rows) {
            case 1 -> MenuType.GENERIC_9x1;
            case 2 -> MenuType.GENERIC_9x2;
            case 3 -> MenuType.GENERIC_9x3;
            case 4 -> MenuType.GENERIC_9x4;
            case 5 -> MenuType.GENERIC_9x5;
            default -> MenuType.GENERIC_9x6;
        };
    }

    void set(int slot, ItemStack icon, Runnable action) {
        if (slot < 0 || slot >= box.getContainerSize()) return;
        box.setItem(slot, icon);
        if (action != null) actions.put(slot, action);
    }

    @Override
    public void clicked(int slotIndex, int buttonNum, ContainerInput input, Player player) {
        // 아이템은 움직이지 않아요. 고른 버튼의 일은 다음 틱에 해요.
        if (done || !(player instanceof ServerPlayer sp)) return;
        Runnable action = actions.get(slotIndex);
        if (action == null) return;
        done = true;
        Tasks.later(1, () -> {
            action.run();
            // 다른 창을 열지 않았으면 이 창을 닫아요.
            if (sp.containerMenu == this) sp.closeContainer();
        });
    }

    @Override
    public ItemStack quickMoveStack(Player player, int slotIndex) {
        return ItemStack.EMPTY;
    }

    @Override
    public boolean stillValid(Player player) {
        return true;
    }

    @Override
    public void removed(Player player) {
        super.removed(player);
        if (!done) {
            done = true;
            Tasks.later(1, onClose);
        }
    }
}
