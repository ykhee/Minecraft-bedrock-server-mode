package econ.admin;

import econ.Config;
import econ.EconMod;
import econ.Tasks;
import econ.data.Prices;
import econ.item.Book;
import econ.item.Book.Section;
import econ.item.EconItems;
import econ.ui.Ui;
import econ.util.Inv;
import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.WrittenBookContent;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.ChestBlock;
import net.minecraft.world.level.block.LecternBlock;
import net.minecraft.world.level.block.entity.BlockEntity;

/**
 * 관리자 가이드북: 관리자에게만 저절로 생기고, 관리자가 아니게 되면 사라져요.
 * 다른 사람 손에 들어가면 지우고, 바닥에 떨어지면 바로 없애고, 이 책이 든 상자·수레 등은 아무도 열 수 없어요.
 * 태그를 붙이는 방법은 책에 넣지 않아요 (GitHub 문서에만 있어요).
 */
public final class AdminGuide {
    private AdminGuide() {}

    private static final String TITLE = "관리자 가이드북";

    public static boolean isBook(ItemStack s) {
        return EconItems.is(s, Prices.ADMIN_GUIDE_ID);
    }

    public static WrittenBookContent content() {
        long refund = Math.round(Prices.LAND_REFUND_RATE * 100);
        List<Section> cmd = List.of(
            Section.of("여는 법", String.join("\n",
                "§l/관리§r  §8(안 되면 /admin)§r",
                "",
                "관리자만 메뉴가 열려요.",
                "관리자 = 이 서버의 관리자 목록에 있고 태그도 있는 사람이에요.",
                "명령어 이름은 모두에게 보이지만, 관리자가 아닌 사람이 쓰면 아무 일도 일어나지 않아요.",
                "운영자(OP) 권한은 필요 없어요.")),
            Section.of("돈 관리", String.join("\n",
                "한 번이라도 접속한 사람을 골라서:",
                "- 돈 주기: 입력한 만큼 더해요.",
                "- 돈 빼기: 입력한 만큼 빼요. 잔액보다 많이 빼면 음수가 돼요.",
                "  (음수인 사람은 0원 이상이 될 때까지 살 수도, 보낼 수도 없어요)",
                "- 돈 정하기: 입력한 금액으로 바꿔요.",
                "",
                "그 사람이 접속해 있으면 '관리자가 돈을 바꿨어요' 알림이 가요.",
                "모든 변경은 거래 기록에 남아요.")),
            Section.of("거래 기록", String.join("\n",
                "송금, 상점 구매·판매, 땅 구매·포기, 관리자의 돈 변경·땅 삭제·스폰 다시 짓기가 남아요.",
                "",
                "- 전체 최근 기록 또는 사람별 기록을 골라요.",
                "- 새것부터 40개까지 보여줘요. 시간은 한국 시간이에요.",
                "- 최근 300개까지 저장되고, 그보다 오래된 것은 지워져요.")),
            Section.of("땅 관리", String.join("\n",
                "서버의 모든 땅이 주인 이름 순서로 나와요. 땅을 고르면:",
                "- 순간이동: 그 땅의 '집' 거치대나 가운데로 가요.",
                "- 경계 보기: 30초 동안 경계를 불꽃으로 보여줘요. (나에게만 보여요)",
                "- 땅 삭제: 땅값의 " + refund + "%를 주인에게 돌려주거나, 돌려주지 않고 지워요.",
                "",
                "지운 땅의 블록은 그대로 남고, 누구의 땅도 아닌 곳이 돼요.",
                "주인이 접속해 있으면 알림이 가요.")),
            Section.of("스폰·상점 복구", String.join("\n",
                "- 상점 NPC 다시 만들기: 상점 주인 3명을 지우고 새로 만들어요. 스폰지역 근처에서 해야 해요.",
                "- 스폰 광장 다시 짓기: 스폰지역 (-23,-23)~(23,23) 안의 바닥 위 블록을 §4모두 지우고§r 처음처럼 광장과 상점을 지어요.",
                "  스폰지역 안에 있던 사람은 광장 가운데로 옮겨져요.")),
            Section.of("크리에이티브 모드", String.join("\n",
                "- 크리에이티브 모드로 바꾸기 / 서바이벌 모드로 바꾸기: 나의 게임 모드를 바꿔요.",
                "  치트는 필요 없어요.",
                "",
                "크리에이티브 모드는 §l관리자만§r 쓸 수 있어요.",
                "관리자가 아닌 사람은 운영자여도 /gamemode나 F3+F4로 바꿀 수 없고,",
                "크리에이티브 모드인 채로 있으면 1초 안에 서바이벌 모드로 바뀌어요.",
                "관리자 권한이 없어지면 나도 서바이벌 모드로 바뀌어요.")),
            Section.of("관리자 권한", String.join("\n",
                "관리자 권한을 뺄 수 있는 사람에게만 이 메뉴가 보여요.",
                "",
                "- 관리자가 될 수 있는 사람의 목록과 지금 관리자인지가 나와요.",
                "- 관리자를 고르면 권한을 뺄 수 있어요. 나 자신도 뺄 수 있어요.",
                "- 접속하지 않은 사람은 다음에 접속할 때 빠져요.",
                "",
                "관리자 권한은 §l이 메뉴로만§r 뺄 수 있어요.",
                "다른 방법으로 태그가 빠지면 1초 안에 다시 생겨요.")));
        return Book.make(TITLE, List.of(
            Section.group("/관리 명령어", cmd),
            Section.of("관리자가 되면", String.join("\n",
                "§l관리자 목록에 있고 " + Config.ADMIN_TAG + " 태그가 있으면§r",
                "",
                "- /관리 메뉴를 쓸 수 있어요.",
                "- 스폰지역과 모든 땅에서 보호를 받지 않아요:",
                "  블록 부수기·놓기, 상자·문·버튼 등 사용, 양동이,",
                "  동물·주민·갑옷 거치대 공격, 떨어진 아이템 줍기",
                "- 이 관리자 가이드북이 저절로 생겨요. 권한이 없어지면 사라져요.",
                "- 크리에이티브 모드를 쓸 수 있어요.",
                "- 이름 앞에 [관리자]가 붙어요.",
                "",
                "§l관리자 목록§r",
                "- 목록에 없는 사람에게 태그가 붙으면 1초 안에 지워져요.",
                "- 관리자의 태그가 /관리 메뉴가 아닌 방법으로 빠지면 다시 붙어요.",
                "",
                "§l그대로인 것§r",
                "- PvP 규칙 (스폰지역·남의 땅 PvP는 똑같이 막혀요)",
                "- 돈, 땅, 상점 가격")),
            Section.of("비밀 지키기", String.join("\n",
                "관리자 기능은 다른 가이드북이나 상점 어디에도 나오지 않아요.",
                "",
                "- 이 책은 관리자에게만 생겨요.",
                "- 다른 사람에게 주거나 바닥에 버리면 바로 없어져요.",
                "- 이 책을 상자에 넣으면 그 상자는 §4아무도 열 수 없게§r 돼요 (나도요).",
                "  상자를 부수면 책은 사라지고 나머지 물건은 떨어져요.",
                "- 독서대에는 올릴 수 없어요.",
                "- 관리자가 아닌 사람은 이 책을 열 수 없어요.",
                "- 책을 잃어버려도 관리자면 1초 안에 다시 생겨요."))));
    }

    /** 관리자에게는 책 1권, 아닌 사람에게서는 책을 없애요 */
    private static void syncBooks() {
        for (ServerPlayer p : EconMod.players()) {
            int has = countAll(p);
            if (AdminAccess.isAdmin(p)) {
                if (has == 0) {
                    Inv.give(p, EconItems.guidebook(Prices.ADMIN_GUIDE_ID));
                    p.sendSystemMessage(Ui.text("§e" + TITLE + "을(를) 받았어요."));
                } else if (has > 1) {
                    removeAll(p, has - 1);
                }
            } else if (has > 0) {
                removeAll(p, has);
            }
        }
    }

    /** 인벤토리·갑옷·왼손·커서(들고 있는 것)까지 */
    private static int countAll(ServerPlayer p) {
        int n = 0;
        for (int i = 0; i < p.getInventory().getContainerSize(); i++) if (isBook(p.getInventory().getItem(i))) n += p.getInventory().getItem(i).getCount();
        if (isBook(p.containerMenu.getCarried())) n += p.containerMenu.getCarried().getCount();
        return n;
    }

    private static void removeAll(ServerPlayer p, int amount) {
        int left = amount;
        if (left > 0 && isBook(p.containerMenu.getCarried())) {
            p.containerMenu.setCarried(ItemStack.EMPTY);
            left--;
        }
        for (int i = 0; i < p.getInventory().getContainerSize() && left > 0; i++) {
            if (isBook(p.getInventory().getItem(i))) {
                p.getInventory().setItem(i, ItemStack.EMPTY);
                left--;
            }
        }
        p.containerMenu.broadcastChanges();
        p.inventoryMenu.broadcastChanges();
    }

    private static boolean containerHasBook(Container c) {
        for (int i = 0; i < c.getContainerSize(); i++) if (isBook(c.getItem(i))) return true;
        return false;
    }

    private static boolean blockHasBook(Level level, BlockPos pos) {
        BlockEntity be = level.getBlockEntity(pos);
        return be instanceof Container c && containerHasBook(c);
    }

    /** 이 블록(큰 상자면 붙은 옆 칸까지)에 관리자 가이드북이 들어 있는지 */
    public static boolean storageHasBook(Level level, BlockPos pos) {
        if (blockHasBook(level, pos)) return true;
        if (!(level.getBlockState(pos).getBlock() instanceof ChestBlock)) return false;
        for (Direction d : Direction.Plane.HORIZONTAL) {
            BlockPos n = pos.relative(d);
            if (level.getBlockState(n).getBlock() == level.getBlockState(pos).getBlock() && blockHasBook(level, n)) return true;
        }
        return false;
    }

    public static boolean entityHasBook(Entity e) {
        if (e instanceof Player) return false;
        if (e instanceof Container c) return containerHasBook(c);
        // 말·당나귀·라마·앵무조개의 보관함
        if (e instanceof net.minecraft.world.entity.animal.equine.AbstractHorse h) return containerHasBook(((econ.mixin.HorseInventoryAccessor) h).econ$getInventory());
        if (e instanceof net.minecraft.world.entity.animal.nautilus.AbstractNautilus n) return containerHasBook(((econ.mixin.NautilusInventoryAccessor) n).econ$getInventory());
        return false;
    }

    public static void locked(ServerPlayer p) {
        econ.Money.flash(p, "§c열 수 없어요.", 30);
    }

    /** 블록을 누를 때. 막아야 하면 true */
    public static boolean blockUse(ServerPlayer p, Level level, BlockPos pos, ItemStack held) {
        if (storageHasBook(level, pos)) {
            locked(p);
            return true;
        }
        // 독서대에 올리면 누구나 읽을 수 있어서 막아요
        if (isBook(held) && level.getBlockState(pos).getBlock() instanceof LecternBlock) {
            p.sendSystemMessage(Ui.text("§c관리자 가이드북은 독서대에 올릴 수 없어요."));
            return true;
        }
        return false;
    }

    /** 책을 펼 때. 관리자가 아니면 막아요 */
    public static boolean blockRead(ServerPlayer p, ItemStack held) {
        return isBook(held) && !AdminAccess.isAdmin(p);
    }

    /** 바닥에 떨어진 관리자 가이드북은 바로 없애요 */
    public static void onEntityLoad(Entity e) {
        if (e instanceof ItemEntity item && isBook(item.getItem())) e.discard();
    }

    public static void setup() {
        Tasks.every(20, AdminGuide::syncBooks);
    }
}
