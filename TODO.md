# TODO - Brain Implement

## Phase 1: 프로젝트 초기 설정

- [V] Vite 6.x + React 19 + TypeScript 5.x 프로젝트 스캐폴딩
- [V] Tailwind CSS 4.x 설정
- [V] shadcn/ui 초기 설정 및 기본 컴포넌트 설치
- [V] ESLint 9.x 설정
- [V] 프로젝트 디렉토리 구조 생성
  ```
  src/
    components/    # 공용 UI 컴포넌트
    features/      # 기능별 모듈 (mindmap, mandal-art, scamper 등)
    stores/        # Zustand 스토어
    hooks/         # 공용 커스텀 훅
    lib/           # 유틸리티, DB, LLM 클라이언트
    types/         # 공용 타입 정의
  server/          # Hono 프록시 서버
  ```
- [V] 기본 라우팅 구조 설정 (React Router 또는 단순 상태 기반)

---

## Phase 2: 데이터 레이어

- [V] Dexie.js 스키마 설계 및 초기화
  - [V] `sessions` 테이블 (멀티 노트/세션 관리)
  - [V] `nodes` 테이블 (마인드맵 노드)
  - [V] `edges` 테이블 (노드 간 연결)
  - [V] `notes` 테이블 (노드에 첨부되는 노트)
  - [V] `llm_responses` 테이블 (LLM 응답 영속 저장)
- [V] Zustand 스토어 구성 (IndexedDB 영속 저장 — Dexie 기반 custom storage)
  - [V] `sessionStore` — 세션 CRUD, 현재 세션 선택
  - [V] `mindmapStore` — 노드/엣지 상태, React Flow 연동
  - [V] `llmRequestStore` — 요청 큐 (pending/streaming/done/error)
  - [V] `settingsStore` — API Key 관리, LLM Provider 설정
- [V] JSON 내보내기/가져오기 유틸리티

---

## Phase 3: LLM 프록시 서버 (Hono)

- [V] Hono 서버 기본 구조 세팅
- [V] BYOK API Key 관리 엔드포인트
  - [V] `POST /api/keys` — Key 등록
  - [V] `GET /api/keys` — 등록된 Provider 목록 (Key 값 미노출)
  - [V] `DELETE /api/keys/:provider` — Key 삭제
- [V] LLM 프록시 엔드포인트
  - [V] `POST /api/llm/chat` — 일반 채팅 (스트리밍)
  - [V] `POST /api/llm/generate-object` — 구조화 응답 (Zod 스키마 기반)
- [V] `/api/count-tokens` 엔드포인트 (OpenAI/Claude/Gemini 각각)
- [V] Vite dev server와 프록시 통합 설정
- [V] 프로덕션 빌드: 정적 파일 서빙 + API 프록시 단일 서버

---

## Phase 4: LLM 통합 (클라이언트)

- [V] `useLLMRequest()` 공용 훅 구현
  - [V] 요청 발행 → 즉시 리턴 (비동기/논블로킹)
  - [V] 스트리밍 수신 및 상태 업데이트
  - [V] 완료 시 Dexie `llm_responses`에 저장
- [V] 알림 시스템 구현
  - [V] `document.hasFocus()` 기반 분기
  - [V] 포커스 시: sonner 토스트 ([결과 보기] 액션 포함)
  - [V] 비포커스 시: Notification API (OS 알림)
- [V] 상단 바 알림 아이콘 + 진행중/완료 요청 목록 드롭다운
- [V] LLM Provider별 설정 UI (API Key 입력, 기법별 LLM 지정)

---

## Phase 5: 마인드맵 (핵심 기능)

- [V] React Flow 기반 마인드맵 캔버스 구현
  - [V] 커스텀 노드 컴포넌트 (텍스트 + 노트 표시)
  - [V] 커스텀 엣지 컴포넌트
  - [V] 줌/팬/미니맵 컨트롤
- [V] 노드 CRUD
  - [V] 노드 추가 (클릭/단축키)
  - [V] 노드 편집 (인라인 텍스트 편집)
  - [V] 노드 삭제
  - [V] 드래그로 위치 변경
- [V] 노트 기능
  - [V] 노드 클릭 시 노트 패널 표시
  - [V] 노트 입력/수정/삭제
- [V] LLM 연동
  - [V] 선택된 노드 기반 노드 확장 (LLM 요청)
  - [V] 선택된 노드 기반 노트 자동 생성 (LLM 요청)
- [V] 마크다운 내보내기
  - [V] 노드 트리 DFS 순회 → 마크다운 문자열 생성
  - [V] 파일 다운로드
- [V] 멀티 세션 관리
  - [V] 세션 목록 사이드바
  - [V] 세션 생성/삭제/이름 변경
  - [V] 세션 간 전환

---

## Phase 6: 만다라트 (Mandal-Art)

- [ ] 3×3 격자 UI 구현 (React Flow 커스텀 노드 또는 전용 그리드)
- [ ] 중앙 목표 입력 → 주변 8칸 하위 요소 배치
- [ ] 하위 요소 클릭 → 해당 요소의 3×3 확장 격자 표시
- [ ] LLM 빈 칸 자동 제안 기능
- [ ] 마크다운 문서 내보내기

---

## Phase 7: SCAMPER

- [ ] 7가지 관점 체크리스트 UI (대체/결합/응용/변형/다용도/제거/반전)
- [ ] 아이디어 입력 → LLM이 각 항목별 변형 아이디어 생성
- [ ] 마인드맵 노드에 SCAMPER 결과 자동 연결 기능

---

## Phase 8: 프리라이팅 (Freewriting)

- [ ] 타이머 UI + 편집 제한 (되돌리기 불가) 모드
- [ ] 제한 시간 종료 후 LLM 요청
  - [ ] 핵심 키워드 추출
  - [ ] 구조화된 요약 생성
- [ ] 추출된 키워드 → 마인드맵 노드 자동 변환

---

## Phase 9: 역발상 (Reverse Brainstorming)

- [ ] 문제 입력 UI
- [ ] LLM에 실패 시나리오 생성 요청
- [ ] 각 시나리오의 반전(해결책) 자동 생성
- [ ] "문제 → 해결" 쌍으로 마인드맵 시각화

---

## Phase 10: 5 Whys

- [ ] 대화형 UI (문제 입력 → LLM이 "왜?" 질문 연쇄)
- [ ] 사용자 답변 기반 다음 질문 자동 생성
- [ ] 최종 근본 원인 도출 → 마인드맵 노드 연결

---

## Phase 11: 모포로지컬 분석 (Morphological Analysis)

- [ ] 속성(열) × 변형요소(행) 매트릭스 UI
- [ ] LLM 속성 분해 및 유효 조합 추천
- [ ] 유망한 조합 → 마인드맵 노드 생성

---

## Phase 12: Embedding Vector 기반 아이디어 추천

- [ ] Transformers.js (all-MiniLM-L6-v2) 브라우저 내 로딩
- [ ] 노드/노트 텍스트 임베딩 생성 및 Dexie 저장
- [ ] 코사인 유사도 기반 가까운 아이디어 추천 UI

---

## Phase 13: 5W1H 도우미

- [ ] 한 줄 아이디어 입력 UI
- [ ] LLM이 Who/What/When/Where/Why/How 순차 질문 제시
- [ ] 답변 종합 → Elevator Pitch 자동 생성
- [ ] 6W1H 확장 모드 (How Much 추가) 토글
- [ ] 완성된 프레임 → 마인드맵 노드 변환
- [ ] 5 Whys 연계: Why 항목에서 5 Whys 모드 전환

---

## Phase 14: MD → MindMap 변환

- [ ] 마크다운 에디터 UI (직접 입력 + .md 드래그&드롭)
- [ ] Provider별 토큰 카운터 표시
  - [ ] OpenAI: js-tiktoken (WASM)
  - [ ] Claude/Gemini: `/api/count-tokens` 호출
  - [ ] Fallback: 문자수 ÷ 4 근사치
- [ ] LLM 요청 → 문서 요약 + 핵심 개념 추출 + 계층 구조화
- [ ] React Flow 노드/엣지로 렌더링
- [ ] 기존 마인드맵 병합 / 새 마인드맵 생성 선택

---

## Phase 15: 마크다운 인라인 어시스턴트

- [ ] 마크다운 편집기 내 자유 범위 드래그 선택
- [ ] 플로팅 툴바 ([확장/수정/질문])
- [ ] 레이어 팝업 (프롬프트 입력 + LLM 선택 + 컨텍스트 범위 토글)
- [ ] LLM 응답 → 구조화된 목록 + 체크박스 취사선택
- [ ] Replace(대체) / Insert(삽입) 반영
- [ ] 선택 항목 종합 → LLM으로 자연스러운 문단 합성
- [ ] 버전관리: 반영 시마다 자동 스냅샷, 시간순 복원
- [ ] Diff Viewer: 두 스냅샷 간 인라인 diff (GitHub 스타일)

---

## Phase 16: 러버덕 모드

- [ ] 대화형 인터페이스 UI
- [ ] LLM이 사용자 설명의 논리적 빈틈 지적
- [ ] 대화 기록 저장 및 마인드맵 연결 옵션

---

## Phase 17: 배포 및 서빙

- [ ] Dockerfile 작성
- [ ] `npm run start` — Hono 단일 서버 (정적 파일 + API)
- [ ] Docker Compose 설정 (선택)

---

## Phase 18 (미래): Tauri 데스크톱 앱

- [ ] 모노레포 구조 전환 (`packages/ui`, `packages/core`, `apps/web`, `apps/desktop`)
- [ ] Tauri 2.x 프로젝트 설정
- [ ] IndexedDB → SQLite 마이그레이션 (tauri-plugin-sql)
- [ ] Hono 프록시 → Tauri Rust Command로 전환
- [ ] API Key 보관 → OS Keychain (tauri-plugin-stronghold)
- [ ] OS 네이티브 알림 → tauri-plugin-notification
- [ ] 빌드 및 배포 (.msi / .dmg / .AppImage)
