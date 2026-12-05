package econ.item;

import econ.Config;
import econ.data.Prices;
import econ.item.Book.Section;
import econ.shop.PriceText;
import econ.util.Format;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.world.item.component.WrittenBookContent;

/** 가이드북 3종의 내용 (실제 가격 데이터와 명령어 이름으로 만들어요) */
public final class Guidebooks {
    private Guidebooks() {}

    public static WrittenBookContent content(String econId) {
        return switch (econId) {
            case "econ:guide_commands" -> Book.make("명령어 북", commandBook());
            case "econ:guide_shop" -> Book.make("상점 북", shopBook());
            case "econ:guide_items" -> Book.make("특별 아이템 설명서", itemBook());
            case Prices.ADMIN_GUIDE_ID -> econ.admin.AdminGuide.content();
            default -> Book.make(econId, List.of());
        };
    }

    private static String shopPos(Config.ShopType type) {
        Config.ShopSpot s = Config.shop(type);
        return "(" + s.x() + ", " + s.z() + ")";
    }

    private static List<Section> commandBook() {
        int refund = (int) Math.round(Prices.LAND_REFUND_RATE * 100);
        return List.of(
            Section.of("/집", String.join("\n",
                "§l명령어: /집§r §8(안 되면 /home)§r",
                "",
                "오버월드에서만 쓸 수 있어요. 내 땅 목록이 열리고, 땅을 고르면 아래 메뉴가 나와요.",
                "",
                "- 순간이동: 그 땅 안에 이름이 '집'인 갑옷 거치대로 이동해요.",
                "- 경계 보기: 땅 경계를 30초 동안 불꽃으로 보여줘요. (나에게만 보여요)",
                "- 허락: 그 사람도 이 땅에서 상호작용할 수 있어요.",
                "- 허락 취소",
                "- 이름 바꾸기",
                "- 땅 합치기: 붙어 있는 내 다른 땅과 하나로 합쳐요. (무료)",
                "- 땅 포기: 땅이 삭제되고 땅값의 " + refund + "%를 돌려받아요. 수수료는 돌려받지 않아요.")),
            Section.of("/송금 <닉네임> <돈>", String.join("\n",
                "§l명령어: /송금 <닉네임> <돈>§r §8(안 되면 /send)§r",
                "",
                "다른 플레이어에게 돈을 보내요.",
                "예: /송금 Steve 1000",
                "",
                "- 받는 사람이 접속해 있어야 해요.",
                "- 1 이상의 정수만 보낼 수 있어요.",
                "- 내 잔액보다 많이 보낼 수 없어요.")),
            Section.of("/순위", String.join("\n",
                "§l명령어: /순위§r §8(안 되면 /rank)§r",
                "",
                "한 번이라도 접속한 모든 사람의 돈 순위를 보여줘요.",
                "돈이 같으면 같은 등수예요.")));
    }

    private static List<Section> shopBook() {
        List<String> special = new ArrayList<>();
        special.add("위치: " + shopPos(Config.ShopType.SPECIAL) + " (아기 주민)");
        special.add("");
        for (Prices.Special e : Prices.specials()) special.add(e.name + ": " + Format.won(e.buy));
        special.add("");
        special.add("땅값은 따로 1칸에 " + Format.won(Prices.LAND_PRICE_PER_BLOCK) + "이에요. 땅 소유권 값은 수수료예요.");

        List<Section> buy = new ArrayList<>();
        for (Prices.Category<Prices.BuyEntry> c : Prices.BUY_CATEGORIES) {
            buy.add(Section.of(c.name, "위치: " + shopPos(Config.ShopType.BUY) + " · 구매가 (1개 값)\n\n" + PriceText.buyList(c)));
        }
        List<Section> sell = new ArrayList<>();
        for (Prices.Category<Prices.SellEntry> c : Prices.SELL_CATEGORIES) {
            sell.add(Section.of(c.name, "위치: " + shopPos(Config.ShopType.SELL) + " · 판매가 (새것 1개 값)\n\n" + PriceText.sellList(c)));
        }
        List<String> rare = new ArrayList<>();
        for (Prices.Named r : Prices.RARE_ITEMS) rare.add(r.name);
        return List.of(
            Section.of("특별 상점", String.join("\n", special)),
            Section.group("구매 상점", buy),
            Section.group("판매 상점", sell),
            Section.of("거래 규칙", String.join("\n",
                "- 닳은 장비는 남은 내구도만큼 값이 깎여요.",
                "- 마법부여는 레벨 1당 +20%예요. (모든 마법부여 레벨을 더해요)",
                "- 구매 상점에서 산 장비에는 '구매품' 표시가 붙고, 마법부여 보너스를 받지 못해요.",
                "- 거래할 수 없는 희귀 아이템: " + String.join(", ", rare),
                "- 팔 수 없는 것: 마법부여 책, 물병, 우유 양동이, 물약, 원목·판자 같은 나무 종류, 목록에 없는 아이템",
                "- 구매가 = 판매가 × 1.25 (반올림)",
                "- 갑옷 칸과 왼손에 든 물건은 팔리지 않아요.",
                "- 산 물건이 인벤토리에 다 안 들어가면 발밑에 떨어져요.")));
    }

    private static List<Section> itemBook() {
        return List.of(
            Section.of("귀환권", String.join("\n",
                "가격: " + Format.won(Prices.RETURN_TICKET.buy),
                "",
                "처음 3초 꾹 누르면(오른쪽 버튼을 누르고 있으면) 그 자리가 귀환 지점으로 저장돼요.",
                "저장된 귀환권에는 좌표와 차원이 적혀 있고, 다른 귀환권과 겹쳐지지 않아요.",
                "저장된 귀환권을 1.5초 꾹 누르면 그곳으로 이동하고 귀환권은 사라져요.",
                "오버월드·네더·엔드 어디서든 쓸 수 있어요.",
                "누르는 동안 움직이면 취소되고, 귀환권은 돌려받아요.")),
            Section.of("인벤토리 저장권", String.join("\n",
                "가격: " + Format.won(Prices.INVENTORY_TICKET.buy),
                "",
                "인벤토리에 갖고만 있으면 돼요.",
                "죽었을 때 인벤토리, 갑옷, 왼손, 경험치를 지켜주고 1장이 사라져요.",
                "저장권이 없으면 원래 게임처럼 물건과 경험치를 떨어뜨려요.")),
            Section.of("땅 소유권", String.join("\n",
                "가격(수수료): " + Format.won(Prices.LAND_TICKET.buy),
                "",
                "1. 오버월드에서 소유권을 들고 블록을 눌러(오른쪽 버튼) 첫 번째 꼭짓점을 정해요.",
                "2. 다시 블록을 눌러 두 번째 꼭짓점을 정해요. 고르는 동안 경계가 입자로 보여요.",
                "3. 가격 확인: 넓이(양 끝 칸 포함) × " + Format.won(Prices.LAND_PRICE_PER_BLOCK),
                "   예: (0,0)~(9,9)는 10×10 = 100칸 → 300,000원",
                "4. 확인하고 이름을 입력하면 내 땅이 되고, 소유권 1장이 사라져요.",
                "",
                "땅은 맨 아래부터 맨 위까지 전부예요. 여러 개 가질 수 있고 크기 제한은 없어요.",
                "다른 땅이나 스폰지역과 겹치거나, 돈이 모자라거나, 네더·엔드에서 쓰면 실패하고 소유권과 돈은 그대로예요.",
                "고르기를 처음부터 다시 하려면 웅크린 채로 블록을 누르세요.")),
            Section.of("'집' 갑옷 거치대", String.join("\n",
                "특별 상점에서 " + Format.won(Prices.HOME_STAND.buy) + "에 살 수 있어요. 내 땅 안에 놓기만 하면 돼요.",
                "직접 만들려면: 모루에서 이름표에 '집'이라고 쓰고, 내 땅 안의 갑옷 거치대에 써요.",
                "그러면 /집에서 그 땅을 골라 순간이동할 수 있어요.",
                "한 땅에 여러 개 있으면 처음 찾은 하나로 이동해요.")),
            Section.of("땅 보호 규칙", String.join("\n",
                "§l남의 땅§r: 들어갈 수는 있지만 아래는 막혀요.",
                "- 블록 부수기·놓기, 상자·문·버튼·레버·침대 등 사용, 양동이 사용",
                "- 동물·주민·길들인 동물·골렘·갑옷 거치대·아이템 액자 공격",
                "- 땅 안에 떨어진 아이템 줍기",
                "몬스터·엔더맨·피글린 공격은 돼요.",
                "",
                "§l허락받은 친구§r: 주인처럼 쓸 수 있지만 그 땅에서 PvP는 못 해요.",
                "",
                "§lPvP§r: 공격하는 사람과 맞는 사람이 둘 다 '누구의 땅도 아닌 곳' 또는 '공격하는 사람 본인의 땅'에 있을 때만 돼요. 스폰지역에서는 안 돼요.",
                "",
                "§l폭발§r: 땅 밖에서 생긴 폭발과 땅 밖에서 불붙은 TNT는 땅 안에 피해를 주지 않아요. 땅 안으로 들어와서 터진 크리퍼는 피해를 줘요. TNT 카트는 땅 밖에서 들어올 수 없어요.",
                "",
                "§l물·용암·불§r: 땅 밖에서 흘러들거나 번져 올 수 없어요.",
                "",
                "§l스폰지역§r (-23,-23)~(23,23): 아무도 블록이나 물건을 건드릴 수 없고, PvP가 안 되고, 몬스터가 생기지 않아요.")));
    }
}
