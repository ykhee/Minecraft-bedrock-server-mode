package econ.item;

import econ.data.Prices;
import econ.ui.Ui;
import econ.util.Ids;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.core.component.DataComponents;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemUseAnimation;
import net.minecraft.world.item.component.Consumable;
import net.minecraft.world.item.component.CustomData;
import net.minecraft.world.item.component.ItemLore;

/**
 * 경제 서버 특별 아이템. Java에는 모드 없이 새 아이템을 넣을 수 없어서,
 * 종이·책에 이름과 표시(custom_data의 econ_id)를 붙여서 만들어요.
 */
public final class EconItems {
    private EconItems() {}

    public static final String KEY = "econ_id";
    public static final String PURCHASED = "econ_purchased";
    public static final String PURCHASED_LORE = "§7구매품 (마법부여 보너스 없음)";

    /** 이 아이템의 경제 서버 ID ("econ:return_ticket" 등). 일반 아이템이면 마인크래프트 ID */
    public static String idOf(ItemStack s) {
        if (s.isEmpty()) return "minecraft:air";
        CustomData d = s.get(DataComponents.CUSTOM_DATA);
        if (d != null) {
            String id = d.copyTag().getStringOr(KEY, "");
            if (!id.isEmpty()) return id;
        }
        return Ids.of(s);
    }

    public static boolean is(ItemStack s, String econId) {
        return econId.equals(idOf(s));
    }

    public static CompoundTag data(ItemStack s) {
        CustomData d = s.get(DataComponents.CUSTOM_DATA);
        return d == null ? new CompoundTag() : d.copyTag();
    }

    private static ItemStack base(String vanilla, String econId, String name, int count, List<String> lore) {
        ItemStack s = Ids.stack(vanilla, count);
        CompoundTag tag = new CompoundTag();
        tag.putString(KEY, econId);
        s.set(DataComponents.CUSTOM_DATA, CustomData.of(tag));
        s.set(DataComponents.CUSTOM_NAME, Ui.text("§e" + name));
        List<Component> lines = new ArrayList<>();
        for (String l : lore) lines.add(Ui.text("§7" + l));
        s.set(DataComponents.LORE, new ItemLore(lines));
        return s;
    }

    private static Consumable hold(float seconds) {
        return Consumable.builder().consumeSeconds(seconds).animation(ItemUseAnimation.EAT).hasConsumeParticles(false).build();
    }

    /** 귀환권 (저장 전) */
    public static ItemStack returnTicket(int count) {
        ItemStack s = base("minecraft:paper", Prices.RETURN_TICKET.id, Prices.RETURN_TICKET.name, count,
            List.of("3초 꾹 누르면 이 자리를 저장해요", "저장한 뒤 1.5초 꾹 누르면 그곳으로 이동 (1회용)"));
        s.set(DataComponents.CONSUMABLE, hold(3f));
        return s;
    }

    /** 저장된 귀환권 */
    public static ItemStack savedReturnTicket(String dimId, double x, double y, double z, String where) {
        ItemStack s = base("minecraft:paper", Prices.SAVED_RETURN_TICKET_ID, "저장된 귀환권", 1,
            List.of("저장 위치: §f" + where, "1.5초 꾹 누르면 이곳으로 이동해요 (1회용)"));
        CustomData.update(DataComponents.CUSTOM_DATA, s, tag -> {
            tag.putString("econ_dim", dimId);
            tag.putDouble("econ_x", x);
            tag.putDouble("econ_y", y);
            tag.putDouble("econ_z", z);
        });
        s.set(DataComponents.MAX_STACK_SIZE, 1);
        s.set(DataComponents.ENCHANTMENT_GLINT_OVERRIDE, true);
        s.set(DataComponents.CONSUMABLE, hold(1.5f));
        return s;
    }

    public static ItemStack inventoryTicket(int count) {
        return base("minecraft:paper", Prices.INVENTORY_TICKET.id, Prices.INVENTORY_TICKET.name, count,
            List.of("갖고만 있으면 죽을 때 인벤토리·갑옷·경험치를 지켜줘요", "쓰면 1장이 사라져요"));
    }

    public static ItemStack landTicket(int count) {
        return base("minecraft:paper", Prices.LAND_TICKET.id, Prices.LAND_TICKET.name, count,
            List.of("오버월드에서 들고 블록 두 곳을 누르면", "그 직사각형 땅을 살 수 있어요 (1칸에 3,000원)", "웅크리고 누르면 다시 고르기"));
    }

    /** 특별 상점의 '집' 갑옷 거치대: 원래 게임의 갑옷 거치대에 이름 '집'을 붙인 것. 놓으면 거치대 이름도 '집'이 돼요 */
    public static ItemStack homeStand(int count) {
        ItemStack s = Ids.stack(Prices.HOME_STAND.id, count);
        s.set(DataComponents.CUSTOM_NAME, Component.literal(Prices.HOME_STAND_NAME).withStyle(st -> st.withItalic(false)));
        s.set(DataComponents.LORE, new ItemLore(List.of(Ui.text("§7내 땅 안에 놓으면 /집 순간이동 위치가 돼요"))));
        return s;
    }

    /** 가이드북 (글이 쓰인 책) */
    public static ItemStack guidebook(String econId) {
        ItemStack s = base("minecraft:written_book", econId, Prices.guideName(econId), 1, List.of("들고 누르면 열려요"));
        s.set(DataComponents.WRITTEN_BOOK_CONTENT, Guidebooks.content(econId));
        s.set(DataComponents.MAX_STACK_SIZE, 1);
        return s;
    }

    /** econ: 로 시작하는 ID의 아이템 만들기 (상점용) */
    public static ItemStack make(String econId, int count) {
        if (econId.equals(Prices.RETURN_TICKET.id)) return returnTicket(count);
        if (econId.equals(Prices.INVENTORY_TICKET.id)) return inventoryTicket(count);
        if (econId.equals(Prices.LAND_TICKET.id)) return landTicket(count);
        if (econId.equals(Prices.HOME_STAND.id)) return homeStand(count);
        for (Prices.Named g : Prices.GUIDEBOOKS) if (g.id.equals(econId)) return guidebook(econId);
        throw new IllegalArgumentException("모르는 아이템: " + econId);
    }

    // ── 구매품 표시 ─────────────────────────────────────────────

    /** 장비(내구도가 있는 아이템)에 '구매품' 표시 */
    public static ItemStack markPurchased(ItemStack s) {
        if (!s.has(DataComponents.MAX_DAMAGE)) return s;
        CustomData.update(DataComponents.CUSTOM_DATA, s, tag -> tag.putBoolean(PURCHASED, true));
        s.set(DataComponents.LORE, new ItemLore(List.of(Ui.text(PURCHASED_LORE))));
        return s;
    }

    public static boolean isPurchased(ItemStack s) {
        return data(s).getBooleanOr(PURCHASED, false);
    }
}
