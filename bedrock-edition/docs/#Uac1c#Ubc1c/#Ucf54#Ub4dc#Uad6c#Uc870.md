# 코드 구조

> 애드온을 고치거나 이어서 만들 사람을 위한 안내예요. 게임 규칙 자체는 [기능 명세서](../규칙/기능명세서.md)가 기준이에요.

---

## 1. 전체 흐름

```
src/*.ts  ──(npm run build: TypeScript 빌드)──▶  addon/behavior_pack/scripts/*.js
addon/behavior_pack + addon/resource_pack  ──(npm run package)──▶  dist/EconomyServer.mcaddon
```

- 기능은 거의 모두 **스크립트 API**(`@minecraft/server`, `@minecraft/server-ui`)로 만들었어요. 정식(stable) API만 쓰기 때문에 월드에서 실험 기능을 켤 필요가 없어요.
- `addon/behavior_pack/scripts/`는 빌드 결과물이에요. **직접 고치지 말고 `src/`를 고친 뒤 빌드하세요.** (빌드 결과도 저장소에 올려 두어서, 빌드 없이 `addon/` 폴더를 바로 써도 돼요.)
- 스크립트 시작점은 `src/main.ts`예요. 월드가 열리면 각 기능의 `setup...()` 함수를 차례로 불러요.

## 2. 폴더와 파일

### `src/` 스크립트 원본

| 파일 | 하는 일 |
|---|---|
| `main.ts` | 시작점. 명령어 등록, 각 기능 시작, 처음 들어온 사람 안내 |
| `config.ts` | 상점 위치·이름, 저장할 때 쓰는 속성 이름 등 공통 설정 |
| `money.ts` | 돈 읽기·더하기·빼기(거래로는 음수 방지, 관리자 빼기만 음수 허용), 화면 아래 돈 표시 |
| `commands.ts` | `/집`·`/송금`·`/순위` 등록 (한글 이름이 안 되면 `/home`·`/send`·`/rank`만) |
| `admin.ts` | `/관리` 관리자 메뉴 (돈 관리, 거래 기록, 땅 관리, 스폰·상점 복구, 관리자 권한) |
| `adminAccess.ts` | 관리자인지 확인(태그 + 관리자 목록). 목록에 없는 사람의 태그 지우기, 메뉴 밖에서 빠진 관리자 태그 다시 붙이기, 권한 빼기 |
| `adminGuide.ts` | 관리자 가이드북: 태그가 있는 사람에게 주고, 없는 사람에게서 지우고, 바닥에 떨어지면 없애요 |
| `log.ts` | 거래 기록 저장·읽기 (최근 300개) |
| `ranking.ts` | `/순위` 화면 (접속한 적 있는 모든 사람의 돈 순위) |
| **data/** | |
| `data/prices.ts` | **모든 가격 데이터**: 판매·구매 목록, 특별 아이템, 희귀 아이템, 땅값 |
| **shop/** | |
| `shop/npc.ts` | 상점 NPC를 누르거나 치면 상점 열기, NPC 무적 |
| `shop/shops.ts` | 판매·구매·특별 상점 화면 (분류 → 물건 → 개수 → 확인, 모두 팔기) |
| `shop/valuation.ts` | 장비 판매가 계산 (내구도, 마법부여 보너스) |
| **spawn/** | |
| `spawn/spawn.ts` | 새 월드에서 스폰 광장·상점 건물 짓기, NPC 제자리 지키기, 스폰지역 몬스터 막기 |
| **items/** | |
| `items/specialItems.ts` | 특별 아이템과 가이드북 아이템 만들기 |
| `items/returnTicket.ts` | 귀환권 (꾹 눌러 저장·이동, 진행 막대, 움직이면 취소) |
| `items/death.ts` | 죽었을 때: 인벤토리 저장권 처리, 충전된 크리퍼에게 죽으면 플레이어 머리 |
| `items/guidebooks.ts` | 가이드북 3권의 목차와 내용 (실제 가격·명령어로 만들어요) |
| **land/** | |
| `land/store.ts` | 땅 데이터 저장·불러오기, 땅 추가·삭제·합치기 |
| `land/ticket.ts` | 땅 소유권으로 꼭짓점 고르기 → 확인 → 이름 → 땅 만들기, 경계 입자 표시 |
| `land/home.ts` | `/집` 메뉴 (순간이동, 경계 보기, 허락, 이름, 합치기, 포기) |
| `land/protect.ts` | 땅·스폰지역 보호 (블록, 상자, 양동이, 동물, 아이템 줍기, PvP, 폭발, TNT, TNT 카트) |
| `land/border.ts` | 경계로 흘러드는 물·용암 지우기, 번져 오는 불 끄기 |
| `land/rules.ts` | 보호 규칙 판단 (누가 무엇을 할 수 있는지, PvP, 폭발) |
| `land/geometry.ts` | 땅 모양 계산 (겹침, 붙어 있음, 넓이, 경계 점) |
| `land/lists.ts` | 보호에 쓰는 목록 (상호작용 블록, 써도 되는 아이템 등) |
| **util/** | |
| `util/format.ts` | 숫자(1,234원)·좌표 표시 |
| `util/forms.ts` | 화면 창(폼) 도우미: 메뉴, 확인, 글자 입력, 한 번에 한 창만 |
| `util/logFormat.ts` | 거래 기록 표시 (한국 시간), 오래된 기록 버리기 |
| `util/rank.ts` | 순위 매기기 (같은 돈은 같은 등수) |
| `util/adminRules.ts` | 관리자 목록 규칙: 태그를 붙일지·지울지 정하기 |
| `util/inventory.ts` | 아이템 세기·빼기·주기 (가득 차면 발밑에 떨어뜨리기) |
| `types/console.d.ts` | `console` 타입 선언 |

`data/prices.ts`, `land/rules.ts`, `land/geometry.ts`, `land/lists.ts`, `shop/valuation.ts`, `util/format.ts`, `util/rank.ts`, `util/logFormat.ts`, `util/adminRules.ts`는 **마인크래프트 API를 쓰지 않아서** 게임 없이 자동 테스트할 수 있어요.

### `addon/` 팩

| 파일 | 하는 일 |
|---|---|
| `behavior_pack/manifest.json` | 행동 팩 정보, 스크립트 시작 파일, 스크립트 API 버전, 리소스 팩 연결 |
| `behavior_pack/entities/shop_npc.json` | 상점 NPC (`econ:shop_npc`): 움직이지 않음, 무적, '상점 열기' 버튼 |
| `behavior_pack/items/*.json` | 특별 아이템 7종 (귀환권, 저장된 귀환권, 저장권, 땅 소유권, 가이드북 3권) |
| `resource_pack/entity/`, `render_controllers/` | 상점 NPC를 바닐라 평원 주민 모습으로 보이게 |
| `resource_pack/textures/item_texture.json` | 특별 아이템 그림 (바닐라 종이·책 그림을 씀) |
| `resource_pack/texts/*.lang` | NPC 이름, '상점 열기' 버튼 문구 |

### `test/`, `tools/`

| 파일 | 하는 일 |
|---|---|
| `test/*.test.mjs` | 자동 테스트: 가격 규칙(구매가 ≥ 판매가, 정수 등), 장비 가격, 땅 모양·경계, 보호 규칙, 순위, 표시 형식 |
| `tools/check_addon.mjs` | 공식 JSON 스키마 검사, 모든 `minecraft:` ID가 실제 게임에 있는지 검사 (`@minecraft/vanilla-data`) |
| `tools/package_addon.py` | 두 팩을 `dist/EconomyServer.mcaddon` 하나로 묶기 |
| `tools/make_icons.py` | 팩 아이콘 그리기 (Pillow 필요, 아이콘을 바꿀 때만) |
| `tools/make_prompt.py` | 명세서+가격표로 `docs/개발/프롬프트.md` 만들기 |

## 3. 데이터는 어디에 저장되나요

모두 **월드 안**(동적 속성)에 저장돼요. 월드 파일을 옮기면 돈과 땅도 함께 옮겨져요. 이름은 `src/config.ts`의 `PROP`에 있어요.

| 저장 이름 | 내용 |
|---|---|
| `econ:money:<플레이어ID>` | 그 사람의 돈 |
| `econ:name:<플레이어ID>` | 닉네임 (땅 주인 이름 표시용) |
| `econ:seen:<플레이어ID>` | 처음 접속 안내를 했는지 |
| `econ:lands_n`, `econ:lands_<번호>` | 모든 땅 (JSON을 8,000자씩 나눠 저장) |
| `econ:land_next_id` | 다음 땅 번호 |
| `econ:spawn_built`, `econ:floor_y` | 스폰지역을 지었는지, 광장 바닥 높이 |
| `econ:log_n`, `econ:log_<번호>` | 거래 기록 최근 300개 (JSON을 8,000자씩 나눠 저장) |
| `econ:barriers` | 1.0.0이 놓은 방벽 위치 (1.1.0부터는 치우기만 해요) |

아이템에는 구매품 표시와 귀환권 저장 위치가, TNT에는 불붙은 구역(`econ:origin`)이 저장돼요.

## 4. 자주 하는 수정

### 가격 바꾸기
1. `src/data/prices.ts`에서 판매가를 고쳐요. 구매가는 `buyPriceFromSell()`이 **판매가 × 1.25 반올림**으로 저절로 계산해요.
2. [가격표](../규칙/가격표.md)의 숫자도 똑같이 고쳐요. (두 곳이 같아야 해요)
3. `npm test`로 가격 규칙(구매가 ≥ 판매가 등)을 확인하고, `npm run package`로 다시 묶어요.
4. 가이드북의 가격표는 데이터에서 만들어지므로 따로 고칠 필요가 없어요.

### 땅값·환불 비율·마법부여 보너스
`src/data/prices.ts`의 `LAND_PRICE_PER_BLOCK`(3,000), `LAND_REFUND_RATE`(0.75), `ENCHANT_BONUS_PER_LEVEL`(0.2)

### 스폰지역 범위·상점 위치
- 범위: `src/land/rules.ts`의 `SPAWN_RECT` (-23 ~ 23)
- 상점: `src/config.ts`의 `SHOPS`
- 이미 지어진 월드에서는 바뀌지 않아요. 새 월드에서 적용돼요.

### 보호에서 '써도 되는 아이템'이나 '항상 공격 가능한 몹' 바꾸기
`src/land/lists.ts`(아이템·블록 목록), `src/land/rules.ts`의 `ALWAYS_ATTACKABLE`

### 관리자
태그 `관리자`(`src/config.ts`의 `ADMIN_TAG`)가 있고 관리자 목록(`ADMIN_NAMES`)에 있는 사람이 관리자예요(`src/adminAccess.ts`). 권한을 뺄 수 있는 사람은 `ADMIN_REMOVERS`예요. `/tag`로 붙인 `econ_admin`(`GRANT_TAG`)은 1초마다 확인할 때 `관리자` 태그로 바꿔요. 같은 확인에서 관리자가 아닌 사람의 크리에이티브 모드를 서바이벌로 돌리고, `world.beforeEvents.playerGameModeChange`로 크리에이티브 모드로 바꾸는 것을 막아요. `/econ:tag`(`src/commands.ts`)는 치트 없이 태그를 붙이고 빼는 명령어로, 관리자 목록에 있는 사람만 쓸 수 있어요. 가이드북 화면의 글자는 `src/util/bookText.ts`의 `blackText`로 모두 검정색으로 바꿔요. 관리자는 보호를 받지 않고(`src/land/protect.ts`), `/관리` 메뉴를 쓰고(`src/admin.ts`), 관리자 가이드북을 받아요(`src/adminGuide.ts`). `/관리` 명령어는 누구나 실행할 수 있게 등록하고 메뉴를 열 때 태그를 확인해요. 관리자 가이드북 내용은 `adminGuide.ts`에만 두고, 모두가 보는 `items/guidebooks.ts`에는 넣지 않아요 (`npm run check`가 확인해요). 켜는 방법은 [관리자 폴더](../관리자/README.md)에 있어요 (방장만 보는 문서예요).

## 새 버전 내기

1. 코드를 고치고 `npm test`, `npm run package`가 통과하는지 확인해요.
2. **두 팩의 `manifest.json` 버전을 올려요.** `header.version`, `modules`의 `version`, 행동 팩 `dependencies`의 리소스 팩 `version`을 모두 같은 숫자로 올려요. 버전이 같으면 이미 설치한 게임이 새 파일로 바꾸지 않아요.
3. `package.json`의 `version`도 맞추고, `npm run package`로 `dist/`를 다시 만들어요.
4. [변경 기록](../변경기록.md)과 관련 문서(명세서, 체크리스트)를 고쳐요. 명세서·가격표를 고쳤으면 `npm run prompt`도 실행해요.
