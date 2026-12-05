# 경제 서버 (마인크래프트)

친구 6명이 함께 하는 **경제 서버**예요. 물건을 팔아 돈을 벌고, 그 돈으로 물건과 땅을 사고, 산 땅은 다른 사람이 건드리지 못하게 보호돼요.

마인크래프트 에디션에 따라 폴더를 나눴어요. **두 폴더의 기능·규칙·가격·문서는 같고, 게임에서 실행하는 파일만 달라요.**

| 폴더 | 게임 | 게임에서 실행하는 파일 | 친구는 |
|---|---|---|---|
| [**bedrock-edition/**](bedrock-edition/README.md) | 베드락 에디션 26.66 (PC·폰 등) | **애드온** [`EconomyServer.mcaddon`](bedrock-edition/dist/EconomyServer.mcaddon) | 폰으로도 들어올 수 있어요 (팩은 자동으로 받아요) |
| [**java-edition/**](java-edition/README.md) | 자바 에디션 26.3 (PC) | **Fabric 모드** [`EconomyServer.jar`](java-edition/dist/EconomyServer.jar) | PC 자바 에디션으로 들어와요 (모드 설치 필요 없음) |

## 어느 쪽을 쓰나요?

- 친구들이 **폰**이나 PC의 **베드락 에디션**(Minecraft for Windows)으로 한다면 → **베드락**
- 친구들이 모두 **PC의 자바 에디션**으로 한다면 → **자바**
- 베드락과 자바 플레이어는 한 월드에 같이 들어올 수 없어요. 모두 같은 에디션을 써야 해요.

## 시작하기

| | 베드락 | 자바 |
|---|---|---|
| 설치 방법 | [bedrock-edition/docs/안내/설치방법.md](bedrock-edition/docs/안내/설치방법.md) | [java-edition/docs/안내/설치방법.md](java-edition/docs/안내/설치방법.md) |
| 게임 규칙 | [기능 명세서](bedrock-edition/docs/규칙/기능명세서.md) | [기능 명세서](java-edition/docs/규칙/기능명세서.md) |
| 가격표 | [가격표](bedrock-edition/docs/규칙/가격표.md) | [가격표](java-edition/docs/규칙/가격표.md) (같은 가격) |
| 테스트 체크리스트 | [체크리스트](bedrock-edition/docs/안내/테스트체크리스트.md) | [체크리스트](java-edition/docs/안내/테스트체크리스트.md) |
| 방장만 | [관리자 안내](bedrock-edition/docs/관리자/README.md) | [관리자 안내](java-edition/docs/관리자/README.md) |

⚠️ 두 에디션 모두 **게임 안에서는 아직 시험해 보지 않았어요.** 각 폴더의 테스트 체크리스트로 확인하는 중이에요.

## 폴더 구조

```
.
├── bedrock-edition/    베드락 애드온 (addon/ src/ test/ tools/ dist/ docs/)
└── java-edition/       자바 Fabric 모드 (mod/ tools/ dist/ docs/)
```

- 가격은 베드락 쪽 데이터(`bedrock-edition/src/data/prices.ts`)가 기준이고, 자바 쪽 `prices.json`은 그 데이터에서 자동으로 만들어요. 그래서 두 에디션의 가격이 항상 같아요.
