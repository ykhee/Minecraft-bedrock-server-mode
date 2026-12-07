# 코드 구조 (자바 에디션)

> 모드를 고치거나 이어서 만들 사람을 위한 안내예요. 게임 규칙 자체는 [기능 명세서](../규칙/기능명세서.md)가 기준이에요.

---

## 1. 전체 흐름

```
mod/src/main/java/econ/*.java  ──(./gradlew dist)──▶  dist/EconomyServer.jar
bedrock-edition 가격 데이터 ──(tools/make_prices_json.mjs)──▶  mod/src/main/resources/data/econ/prices.json
```

- **Fabric 모드**예요. 마인크래프트 자바 에디션 26.3, Fabric Loader 0.20.1, Fabric API 0.169.0+26.3, Loom 1.19.7, Gradle 9.9.3, JDK 25로 만들었어요. (`mod/gradle.properties`)
- 26.3은 난독화되지 않은 공식(Mojang) 이름을 그대로 써요. 그래서 `Identifier`, `ServerPlayer`처럼 게임 코드의 이름이 그대로 나와요.
- **서버에서만 도는 모드**예요. 새 블록·아이템·몹·화면을 등록하지 않고, 원래 있는 것(종이, 글이 쓰인 책, 주민, 상자 창)에 데이터를 붙여 써요. 그래서 친구들은 모드 없이 들어올 수 있어요.
- 시작점은 `EconMod.java`의 `onInitialize()`예요. 여기서 `Features.register()`가 이벤트를 연결하고, 서버가 켜지면 `Features.onServerStarted()`가 각 기능의 `setup()`을 차례로 불러요.

## 2. 폴더와 파일

### `mod/src/main/java/econ/`

| 파일 | 하는 일 |
|---|---|
| `EconMod.java` | 모드 시작점. 서버 참조, 접속한 플레이어 찾기 |
| `Features.java` | 모든 이벤트 연결 (블록·아이템·엔티티 사용, 공격, 피해, 죽음, 접속·퇴장, 채팅 입력) |
| `Config.java` | 관리자 태그·관리자 목록, 상점 위치·NPC 모습 |
| `State.java` | 저장하는 데이터 전부 (돈, 이름, 땅, 기록, 관리자 상태, 스폰 건설 여부). 월드 폴더의 `econ_data.json` |
| `Money.java` | 돈 더하기·빼기(거래로는 음수 금지, 관리자 빼기만 음수 허용), 화면 아래 보유 금액 표시 |
| `Log.java` | 거래 기록 남기기 (최근 300개) |
| `Tasks.java` | 몇 틱 뒤에 하기, 주기적으로 하기, 한 틱에 하나씩 나눠 하기 |
| `Commands.java` | `/집` `/송금` `/순위` `/관리` (영어 이름도 함께) |
| `ui/Ui.java`, `ui/EconMenu.java` | 상자 모양 메뉴(버튼 목록, 확인, 안내, 개수 고르기), 채팅창 글자 입력 |
| `data/Prices.java` | `prices.json` 읽기, 가격 찾기 |
| `shop/Shops.java` | 판매·구매·특별 상점 화면 |
| `shop/Npc.java` | 상점 NPC 만들기·지키기·다시 만들기 |
| `shop/Valuation.java` | 장비 판매가(내구도, 마법부여, 구매품), 구매가 = 판매가 × 1.25 |
| `shop/PriceText.java` | 상점 북·가격표 글 |
| `spawn/Spawn.java` | 스폰 광장·상점 짓기, 스폰지역 몬스터 없애기 |
| `land/Rect.java`, `land/Geometry.java` | 직사각형, 겹침·붙어 있음, 경계 칸 |
| `land/Rules.java` | 구역(야생·스폰·땅), 누가 쓸 수 있나, PvP, 폭발 규칙 |
| `land/Land.java` | 땅 데이터 |
| `land/Ticket.java` | 땅 소유권으로 땅 사기 |
| `land/Home.java` | `/집` 메뉴 (순간이동, 경계 보기, 허락, 이름, 합치기, 포기) |
| `land/Protect.java` | 땅·스폰지역 보호 (블록, 상자, 양동이, 동물, 아이템 줍기, PvP, 폭발, TNT, TNT 카트) |
| `land/FireGuard.java` | 불이 번질 때 어디서 왔는지 기억 (믹스인에서 써요) |
| `item/EconItems.java` | 특별 아이템 만들기 (종이에 `econ_id` 데이터), 구매품 표시 |
| `item/ReturnTicket.java` | 귀환권 |
| `item/Death.java` | 인벤토리 저장권, 물건·경험치 떨어뜨리기, 플레이어 머리 |
| `item/Book.java`, `item/Guidebooks.java` | 가이드북 3권 (글이 쓰인 책, 목차에서 쪽으로 이동) |
| `admin/AdminAccess.java`, `admin/AdminRules.java` | 관리자 목록에 따라 태그 지우기·다시 붙이기 |
| `admin/AdminMenu.java` | `/관리` 메뉴 |
| `admin/AdminGuide.java` | 관리자 가이드북 (주고·빼기, 보관함 잠그기, 독서대 막기) |
| `util/*` | 아이템 ID, 인벤토리, 입자, 돈 표시 모양, 순위, 기록 시간 |

### `mod/src/main/java/econ/mixin/` 믹스인

Fabric API 이벤트로 막을 수 없는 것만 게임 코드에 끼워 넣어 막아요. (`mod/src/main/resources/econ.mixins.json`)

| 파일 | 막는 것 |
|---|---|
| `ServerExplosionMixin` | 폭발로 부서질 블록 거르기 |
| `FlowingFluidMixin` | 물·용암이 다른 구역으로 흘러 들어가기 |
| `FireBlockMixin` | 불이 다른 구역으로 번지거나 태우기 |
| `LavaFluidMixin` | 용암이 다른 구역 블록에 불 붙이기 |
| `ItemEntityMixin` | 남의 땅에 떨어진 아이템 줍기 |
| `ProjectileMixin` | 허락 없는 사람의 화살로 TNT·모닥불 등 건드리기 |
| `VehicleEntityMixin` | 남의 땅의 보트·수레 부수기 |
| `ItemStackMixin` | 귀환권을 다 썼을 때 (먹는 동작이 끝날 때) |
| `MountInventoryMixin`, `*InventoryAccessor` | 관리자 가이드북이 든 말·당나귀·앵무조개·상자 보트를 탄 채로 열기 |
| `ServerPlayerMixin` | 관리자가 아닌 사람이 크리에이티브 모드로 바꾸기 (`/gamemode`, F3+F4) |
| `TagCommandMixin` | `/tag`를 쓸 수 있는 조건에 '관리자 목록에 있는 플레이어'를 더해요 (치트·운영자 없이) |

### 그 밖의 폴더

| 폴더·파일 | 내용 |
|---|---|
| `mod/src/main/resources/fabric.mod.json` | 모드 정보 (이름, 버전, 필요한 것) |
| `mod/src/main/resources/data/econ/prices.json` | 가격 데이터 (직접 고치지 않아요, 아래 '가격 바꾸기') |
| `mod/src/test/java/econ/` | 자동 테스트 (JUnit): 보호 규칙, 땅 모양, 가격, 장비 값, 순위, 관리자 목록, 기록, 가이드북에 관리자 기능이 없는지 |
| `tools/make_prices_json.mjs` | 베드락 가격 데이터 → `prices.json` |
| `tools/make_prompt.py` | 명세서 + 가격표 → `docs/개발/프롬프트.md` |
| `dist/EconomyServer.jar` | 완성된 모드 파일 |

## 3. 데이터는 어디에 저장되나요

월드 폴더의 **`econ_data.json`** 한 파일에 저장해요 (5초마다, 그리고 서버가 꺼질 때).

| 항목 | 내용 |
|---|---|
| `money` | 플레이어 ID(UUID) → 돈 |
| `names` | 플레이어 ID → 마지막으로 본 닉네임 |
| `seen` | 한 번이라도 접속한 사람 (환영 메시지를 한 번만 보내려고) |
| `lands`, `nextLandId` | 땅 목록 (주인, 이름, 직사각형들, 허락 목록, 낸 땅값) |
| `logs` | 거래 기록 (최근 300개) |
| `adminState` | 관리자 목록에 있는 사람의 상태 (켜짐·꺼짐·빼는 중) |
| `spawnBuilt`, `floorY` | 스폰 광장을 지었는지, 광장 높이 |

- 아이템에 붙는 데이터(귀환권 좌표, 구매품 표시 등)는 아이템의 `custom_data`에 들어 있어요.
- 상점 NPC는 태그(`econ_npc`, `econ_shop_…`)로 찾아요.

## 4. 자주 하는 수정

### 가격 바꾸기
두 에디션의 가격을 똑같이 맞추려고, **가격은 베드락 쪽에서 고쳐요.**
1. `bedrock-edition/src/data/prices.ts`를 고치고 `bedrock-edition`에서 `npm run build`를 해요.
2. `java-edition`에서 `node tools/make_prices_json.mjs`를 실행하면 `prices.json`이 다시 만들어져요.
3. 두 에디션의 [가격표](../규칙/가격표.md)를 똑같이 고쳐요.
4. `mod` 폴더에서 `./gradlew test`, `./gradlew dist`를 해요.

### 땅값·환불 비율·마법부여 보너스
베드락 `prices.ts`의 `LAND_PRICE_PER_BLOCK`(3,000), `LAND_REFUND_RATE`(0.75), `ENCHANT_BONUS_PER_LEVEL`(0.2) → 위와 같이 `prices.json`으로 옮겨요.

### 스폰지역 범위·상점 위치
- 범위: `land/Rules.java`의 `SPAWN_RECT` (-23 ~ 23)
- 상점: `Config.java`의 `SHOPS`
- 이미 지어진 월드에서는 바뀌지 않아요. 새 월드에서 적용돼요 (또는 `/관리` → 스폰 광장 다시 짓기).

### 보호에서 '써도 되는 아이템'이나 '항상 공격 가능한 몹' 바꾸기
`land/Protect.java`의 `SAFE_ITEM_IDS`, `SAFE_ITEM_PATTERN`, `INTERACTIVE_BLOCK`, `land/Rules.java`의 `ALWAYS_ATTACKABLE`

### 관리자
태그 `관리자`(`Config.java`의 `ADMIN_TAG`)가 있고 관리자 목록(`ADMIN_NAMES`)에 있는 사람이 관리자예요(`admin/AdminAccess.java`). 권한을 뺄 수 있는 사람은 `ADMIN_REMOVERS`예요. 자바의 `/tag`는 한글을 입력할 수 없어서, `/tag`로 붙인 `econ_admin`(`GRANT_TAG`)을 1초마다 확인할 때 `관리자` 태그로 바꿔요. 관리자 목록에 있는 사람은 `mixin/TagCommandMixin` 덕분에 치트 없이 `/tag`를 쓸 수 있어요. 같은 확인에서 관리자가 아닌 사람의 크리에이티브 모드를 서바이벌로 돌리고, `mixin/ServerPlayerMixin`이 `ServerPlayer.setGameMode`에서 크리에이티브 모드로 바꾸는 것을 막아요(`/gamemode`, F3+F4 모두 이 함수를 거쳐요). 관리자 가이드북 내용은 `admin/AdminGuide.java`에만 두고, 모두가 보는 `item/Guidebooks.java`에는 넣지 않아요. 켜는 방법은 [관리자 폴더](../관리자/README.md)에 있어요 (방장만 보는 문서예요).

## 5. 베드락과 다르게 만든 것

| 기능 | 베드락 애드온 | 자바 모드 |
|---|---|---|
| 화면 | 폼(버튼·슬라이더·글자 칸) | 상자 모양 메뉴 + 채팅창 입력 |
| 가이드북 | 폼으로 목차 → 내용 → [뒤로] | 글이 쓰인 책 (목차를 누르면 쪽 이동) |
| 상점 NPC | 주민 모습의 새 몹 (리소스 팩) | 원래 주민 (인공지능 끔, 무적) |
| 특별 아이템 | 새 아이템 등록 | 종이 + `custom_data` |
| 물·용암·불 | 0.5초마다 경계에서 지움 | 믹스인으로 처음부터 못 넘어오게 막음 |
| 플레이어 머리 | 기본 얼굴 | 그 사람의 스킨 정보를 넣음 |
| 명령어 | `/econ:` 붙인 이름도 있음 | `/집`·`/home` 등 짧은 이름만 |
| 데이터 저장 | 월드 동적 속성 | 월드 폴더 `econ_data.json` |
| 관리자 가이드북 | 독서대: 해당 없음 | 독서대에 올릴 수 없음 |

## 새 버전 내기

1. 코드를 고치고 `mod` 폴더에서 `./gradlew test`가 통과하는지 확인해요.
2. `mod/gradle.properties`의 `mod_version`을 올려요. (베드락과 같은 기능 버전 번호를 써요)
3. `./gradlew dist`로 `dist/EconomyServer.jar`를 다시 만들어요.
4. 가능하면 `./gradlew runServer`로 시험 서버를 켜서 오류가 없는지 봐요.
5. [변경 기록](../변경기록.md)과 관련 문서(명세서, 체크리스트)를 고쳐요. 명세서·가격표를 고쳤으면 `python3 tools/make_prompt.py`도 실행해요.
