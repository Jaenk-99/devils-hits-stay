# Devil's Hits Stay

> **지금 바로 플레이하기**: https://devils-hits-stay.web.app

《데블스 플랜 3》에서 영감을 받아 제작된 비공식 팬메이드 실시간 멀티플레이어 카드 게임 **Devil's Hits Stay (데블스플랜3 히트 스테이 · Hit, Stay)** 웹 애플리케이션입니다.

> 비영리·팬심 목적으로 제작되었으며, 원작 프로그램 및 관련 명칭·게임 규칙에 대한 어떠한 저작권이나 권리도 주장하지 않습니다. 모든 권리는 원저작권자에게 귀속됩니다.

## 주요 기능

- **실시간 멀티플레이어 (2~5인)**: 6자리 방 코드 및 초대 링크 공유, 방장 시작 칩 설정(기본 30칩)
- **홀덤바 스타일 한 화면 테이블 UI**: Black & Red 말굽형 펠트 테이블, 딜러 & 플레이어 기하학적 아바타, 5~12 8면 주사위(d8) 굴림 애니메이션
- **비공개 패 3장 동시 호버 엿보기**: 데스크톱 웹에서 내 패 영역에 마우스를 올릴 때만 3D 플립으로 비공개 카드 3장과 합계를 확인 (모바일에서는 즉시 앞면 표시)
- **실시간 5종 이모지 소통**: 대기실 및 인게임에서 `😄 😢 😡 😜 👍` 이모지 말풍선 전송
- **Firebase 연동**: Realtime Database 실시간 동기화, Firebase Hosting 정적 배포, Firebase Analytics(GA4) 이벤트 추적

## 기술 스택

- **Framework**: Next.js 16 (App Router, TypeScript, Static Export)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`)
- **Realtime & Hosting**: Firebase Realtime Database, Firebase Hosting, Firebase Analytics

## 게임 룰 요약

- **인원**: 2~5명 (게임 시작 시 순서를 랜덤 배정, 라운드마다 선 플레이어 순환)
- **덱 구성 (총 35장, 매 라운드 재셔플)**: `7`(1), `6`(2), `5`(3), `4`(4), `3`(5), `2`(6), `1`(7), `-1`(7)
- **칩 & 기본 베팅**: 플레이어당 기본 30칩(방 생성 시 조정 가능), 라운드 시작 시 기본 베팅 1칩 제출(10라운드마다 +1 증가, 부족 시 남은 칩 전액 올인 참가)
- **한계 숫자**: 매 라운드 5~12가 적힌 8면 주사위 랜덤 추첨
- **진행**: 3장 지급 → 1장 동시 공개 → 1차 베팅 → Hit/Stay(추가 공개 카드) → 2차 베팅 → 쇼다운
- **승패 판정**: 한계 숫자 초과 시 최하위, 이하 중 합이 높은 플레이어 승리 (동점 시 보유 카드 수 많은 쪽 승, 완전 동점/전원 버스트 시 무승부 균등 분배 및 남은 칩은 선 플레이어 근접 순 지급, 전원 포기 승리 시 승자 비공개 패 미노출)

## 로컬 개발 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (http://localhost:3000)
npm run dev

# 타입 체크 (next typegen + tsc)
npm run typecheck

# 린트 검사
npm run lint

# 프로덕션 정적 빌드 (out/ 폴더 생성)
npm run build
```

> **팁 (Firebase 연동 전 로컬 테스트)**: `.env.local`이 없어도 `npm run dev` 실행 후 같은 브라우저에서 탭을 2개 이상 열어 동일한 방 코드로 입장하면 로컬 멀티탭 모드로 바로 테스트할 수 있습니다.

## 환경변수 설정 (`.env.local`)

`.env.example`을 복사해 `.env.local`을 만들고 본인의 Firebase 웹 앱 설정값을 입력합니다. (`.env.local`은 `.gitignore`에 의해 Git 커밋에서 제외됩니다.)

```bash
cp .env.example .env.local
```

## Firebase Hosting & DB 규칙 배포

```bash
# 1. Firebase CLI 로그인
npx firebase-tools login

# 2. .firebaserc에 프로젝트 연결
npx firebase-tools use --add

# 3. 빌드 및 배포
npm run deploy
```
