# 🏮 복셀 섬 (Voxel Island)

> 블록을 캐고 쌓아 불 꺼진 등대섬을 되살리는 무료 3D 웹 게임
> 끊어진 부두를 고치고, 다리를 놓고, 등대에 불을 켠 다음 마지막 해일에서 마을을 지키세요. 설치도 API 키도 필요 없습니다.

**🔗 바로 플레이:** https://djai32521.github.io/Voxel_Island/

![복셀 섬 게임 화면](docs/game_ko.png)

## 주요 기능

| 기능 | 설명 |
|---|---|
| 🧱 캐고 쌓는 3D 섬 | 64×64칸 섬에서 흙, 모래, 돌, 나무, 잎, 바다유리, 등불석을 캐서 원하는 곳에 쌓기 |
| 📜 의뢰 5개 | 부두 수리 → 별 보기 → 다리 놓기 → 등대 복구 → 해일 막기, 걸린 시간에 따라 별 1~3개 |
| 🌉 정답 없는 건축 | 다리는 실제로 걸어서 건널 수 있는지, 둑은 물이 새는 곳이 없는지를 게임이 계산해 판정 |
| 🌊 해일 시뮬레이션 | 바닷물이 두 칸 차오르며 빈틈을 따라 번지고, 모래와 잎은 쓸려 감. 실패하면 새는 곳을 알려 줌 |
| ⭐ 별조개 12개 | 섬 곳곳과 동굴, ✕ 표시 아래에 숨은 수집품 |
| 📐 자유 건축과 설계도 | 블록 무제한 모드. 반투명 설계도를 따라 짓거나, Gemini에게 새 설계도를 부탁(선택, 본인 API 키) |
| 📱 PC·모바일 조작 | 키보드·마우스와 화면 스틱·버튼 모두 지원, 이동하면서 캐기와 쌓기 동시 입력, 3인칭·1인칭 전환 |
| 💾 자동 저장 | 진행 상황과 최고 기록을 브라우저에 저장, 한국어·영어 지원 |

## 조작

| 동작 | PC | 모바일 |
|---|---|---|
| 이동 / 점프 | WASD·방향키 / Space | 왼쪽 스틱 / 점프 버튼 |
| 시점 | 드래그 또는 Q·E | 화면 드래그 |
| 캐기 | 곡괭이를 들고 클릭, 또는 R | 블록 탭, 또는 캐기 버튼 |
| 놓기 | 블록을 들고 클릭, 또는 F | 탭, 또는 앞에 놓기 버튼 |
| 발밑에 쌓기 | C | 발밑에 쌓기 버튼 |
| 1인칭 전환 | V | 시점 버튼 |

## AI 설계도 (선택)

`자유롭게 짓기 → 설계도 고르기`에서 주제를 적으면 Gemini가 7×7×7칸 설계도를 구조화 출력(JSON)으로 만들고, 앱이 좌표와 재료를 검사한 뒤 광장에 띄웁니다. API 키는 이 브라우저의 localStorage에만 저장됩니다. `?demo`로 열면 키 없이 **사전 준비된 예시** 설계도를 볼 수 있습니다.

## 로컬 실행

```bash
git clone https://github.com/djai32521/Voxel_Island.git
cd Voxel_Island
npx serve .
```

## 파일 구조

```
index.html   화면 구조, three.js 0.160.0 importmap
world.js     지형 생성, 다리 길 찾기, 해일 침수 판정 (순수 로직)
scene.js     블록 메시, 하늘·바다, 등장인물, 입자
app.js       이동·캐기·쌓기, 의뢰, 저장, 터치 조작, AI 설계도
core.js      한/영 문구, Gemini REST 호출, 키 대화상자, 효과음
```

## 라이선스

MIT

---

**English** — A free 3D browser game about digging and stacking blocks to bring a dark lighthouse island back to life: repair the dock, bridge the strait, rebuild the lighthouse and wall off a storm surge. Works on desktop and touch without an API key; Gemini blueprints are optional.
