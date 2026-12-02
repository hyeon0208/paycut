# 참여자·초대 PRD v2

- 문서 버전: v2
- 상위 문서: [정산 주제 PRD](../03-settlement-topic/prd-v1.md)
- 이전 버전: [v1](./prd-v1.md)
- 변경 이유: 공유 채널을 일반 웹 링크/Web Share API에서 앱인토스 토스 공유 링크와 `intoss://` 딥링크로 변경한다.
- 호환성: participant, invitation token, guest session 보안 모델은 유지한다.

## 1. Summary

참여자는 정산 금액이 계산되는 사람이다. 생성자는 주제 전체 참여자 명단을 관리하고, 각 참여자에게 본인 데이터만 다룰 수 있는 개인 보안 링크를 발급한다. v2에서는 프론트가 이 개인 경로를 앱인토스 토스 공유 링크로 변환해 공유한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 제품·보안 책임자 | 1인 개발자 | 참여자 식별, 링크 보안, 게스트 권한, 앱인토스 공유 UX |
| 외부 플랫폼 | Apps in Toss | 토스 앱 공유 링크, 딥링크 실행, 샌드박스 테스트 스킴 |

## 3. Background

공용 링크에서 이름만 선택하게 하면 다른 사람의 이름으로 확인하거나 이의제기할 수 있다. 반대로 모든 참여자에게 로그인을 요구하면 간편한 정산이라는 가치가 약해진다. v2는 참여자마다 다른 고엔트로피 token을 유지하고, 앱인토스 `getTossShareLink()`로 토스 앱 안의 개인 화면을 열도록 한다.

출시 전에는 정식 `intoss://{appName}` 스킴 대신 업로드 번들별 테스트 스킴을 사용한다. 정식 출시 후에는 `intoss://` 스킴을 사용한다.

참고 자료:

- [앱인토스 토스앱 공유 링크](https://developers-apps-in-toss.toss.im/bedrock/reference/framework/%EA%B3%B5%EC%9C%A0/getTossShareLink.html)
- [앱인토스 비게임 출시 가이드](https://developers-apps-in-toss.toss.im/checklist/app-nongame.html)

## 4. Objective

### 목표

- Paycut 계정 없이 개인 정산에 접근한다.
- 게스트가 다른 참여자의 상태를 변경하지 못한다.
- 주제 명단을 재사용하면서 품목별 참여자를 다르게 구성한다.
- 링크 분실·노출 시 생성자가 즉시 폐기하고 다시 발급한다.
- 토스 앱 공유 링크로 참여자 개인 화면을 바로 연다.

### Key Results

- 게스트 간 수평 권한 상승 성공 0건
- 원본 초대 token DB·로그 저장 0건
- 토스 공유 링크 발급 후 첫 열람 성공률 95% 이상
- 폐기된 링크의 API 접근 차단률 100%
- `intoss-private://` 링크가 실제 공유 메시지에 포함된 사례 0건

## 5. Market Segments

- 토스 공유 링크로 정산을 공유하는 생성자
- Paycut 회원가입 없이 확인하려는 참여자
- 로그인 후 편집에 참여하려는 기존 Paycut 회원

## 6. Value Propositions

- 생성자는 참여자마다 금액을 다시 설명하지 않고 개인 링크를 보낸다.
- 참여자는 토스 앱에서 링크를 누르면 자신의 금액과 내역만 바로 본다.
- 회원 참여자는 같은 초대를 계정에 연결해 여러 기기에서 볼 수 있다.

## 7. Solution

### 7.1 Participant Model

| 필드 | 규칙 |
|---|---|
| participantId | 서버가 생성한 TSID |
| settlementId | 소속 정산 주제 |
| displayName | 주제 안에서 1~20자, 중복 불가 |
| linkedMemberId | 로그인 계정 연결 시 설정 |
| isOwner | 생성자 participant 여부 |
| role | `PARTICIPANT` 또는 `EDITOR` |
| status | `ACTIVE` 또는 `REMOVED` |

생성자도 참여자 한 명으로 포함한다. 항목에서 생성자의 소비 여부를 선택할 수 있지만 결제자는 항상 생성자다.

### 7.2 Roster Rules

- 정산 생성 시 생성자를 자동으로 참여자에 추가한다.
- 주제 참여자는 모든 새 결제 내역과 품목의 기본 후보가 된다.
- 품목에서는 주제 참여자의 선택을 해제할 수 있다.
- 품목 작성 중 새 이름을 추가하면 주제 명단에도 ACTIVE 참여자로 생성한다.
- 이후 생성되는 품목에는 새 참여자가 기본 선택된다.
- 기존 품목의 선택 상태는 자동으로 바뀌지 않는다.
- 금액이 배분된 참여자를 제거하려면 먼저 모든 품목에서 제외하거나 재배분해야 한다.

### 7.3 Invitation Token

- 원문: 256-bit 이상의 CSPRNG 난수
- 미니앱 내부 경로: `/i/{rawToken}`
- 정식 딥링크: `intoss://{appName}/i/{rawToken}`
- 출시 전 테스트 딥링크: 앱인토스 업로드 번들의 테스트 스킴과 `_deploymentId` 사용
- DB 저장: SHA-256 hash만 저장
- 권한 범위: settlementId와 participantId 한 쌍
- 기본 만료: 정산 COMPLETED 후 90일
- 즉시 만료: 생성자 폐기, 참여자 제거, 정산 취소·삭제
- 재발급: 기존 token 폐기 후 새 token 발급
- 로그: URL path의 token 구간을 `[REDACTED]`로 마스킹

`appName`은 앱인토스 콘솔 등록 값과 `granite.config.ts` 설정 값이 확정된 뒤 문서에 고정한다.

### 7.4 Guest Session Exchange

1. 참여자가 토스 공유 링크를 연다.
2. 토스 앱이 Paycut 미니앱의 `/i/{token}` 화면을 연다.
3. 프론트가 원문 token을 `POST /api/v1/guest/session` body로 한 번 전달한다.
4. 서버가 hash를 조회하고 만료·폐기 여부를 검증한다.
5. 서버가 participant 범위의 단기 guest session을 발급한다.
6. 이후 API는 URL token이 아니라 guest session을 사용한다.

guest session은 30분 동안 유효하고 갱신하지 않는다. 링크를 다시 열면 새 session을 받을 수 있다.

### 7.5 Sharing

- 프론트는 `getTossShareLink()`로 `intoss://{appName}/i/{rawToken}`을 토스 공유 링크로 변환한다.
- 공유 실행은 앱인토스 `share()` 또는 플랫폼에서 허용된 공유 UI를 사용한다.
- 메시지에는 서비스명, 정산 제목, 참여자 이름, 토스 공유 링크만 포함한다.
- 확정 전에는 금액을 메시지 본문에 넣지 않아 변경된 금액이 채팅에 남지 않게 한다.
- 전체 계좌번호는 공유 메시지에 넣지 않고 개인 화면에서만 보여준다.
- 출시 전 테스트 스킴인 `intoss-private://` 링크는 실제 사용자 공유 메시지에 포함하지 않는다.

### 7.6 Member Linking and Editor Role

- 링크를 연 사용자가 토스 로그인하면 해당 participant를 member에 연결할 수 있다.
- 이미 다른 member와 연결된 participant는 생성자의 해제 없이 바꿀 수 없다.
- 생성자만 연결된 member participant를 EDITOR로 승격하거나 해제한다.
- EDITOR는 OPEN 상태의 참여자·내역·분배만 수정할 수 있다.

### 7.7 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| GET | `/api/v1/settlements/{settlementId}/participants` | 주제 참여자 목록 |
| POST | `/api/v1/settlements/{settlementId}/participants` | 참여자 추가 |
| PATCH | `/api/v1/settlements/{settlementId}/participants/{participantId}` | 이름·역할 수정 |
| DELETE | `/api/v1/settlements/{settlementId}/participants/{participantId}` | 참여자 제거 |
| POST | `/api/v1/settlements/{settlementId}/participants/{participantId}/invitation` | 링크 발급·재발급 |
| DELETE | `/api/v1/settlements/{settlementId}/participants/{participantId}/invitation` | 링크 폐기 |
| POST | `/api/v1/guest/session` | 링크를 guest session으로 교환 |
| POST | `/api/v1/guest/link-member` | 로그인 회원과 participant 연결 |

토스 공유 링크 생성은 프론트 책임이다. 백엔드는 원문 invitation token과 참여자별 공유 메시지에 필요한 안전한 metadata만 반환한다.

### 7.8 Errors

- 중복 이름: `PARTICIPANT_NAME_DUPLICATED`
- 배분이 남은 참여자 제거: `PARTICIPANT_HAS_ALLOCATIONS`
- 만료 링크: `INVITATION_EXPIRED`
- 폐기 링크: `INVITATION_REVOKED`
- 다른 회원 연결: `PARTICIPANT_ALREADY_LINKED`
- guest scope 밖 접근: `403 GUEST_SCOPE_DENIED`

### 7.9 Assumptions

- 생성자가 참여자별 링크를 각각 보내는 수고를 감수한다.
- 링크를 전달받은 사람이 해당 참여자라는 사회적 신뢰를 이용하되 링크 노출에 대비한다.
- 전화번호와 연락처 접근 권한은 수집하지 않는다.
- 토스 앱 미설치자는 스토어 이동 또는 토스 설치 유도 흐름을 겪을 수 있다.

## 8. Release

### v2

주제 명단, 품목별 선택, 개인 보안 링크, 앱인토스 딥링크, guest session, 링크 재발급, 회원 연결과 편집자 역할을 제공한다.

### v3 후보

- 토스 앱 알림 동의 기반 리마인더
- 연락처를 서버에 업로드하지 않는 기기 내 선택
- QR 초대

### Acceptance Criteria

- 새 품목에는 현재 ACTIVE 참여자가 기본 선택된다.
- 품목에서 추가한 새 사람은 주제 명단에도 나타난다.
- 한 참여자의 링크로 다른 참여자 확인 상태를 바꿀 수 없다.
- 원문 token은 DB와 애플리케이션 로그에 남지 않는다.
- 재발급 직후 기존 링크는 사용할 수 없다.
- 생성된 공유 링크는 정식 출시 후 `intoss://` 기반이고, 출시 전에는 QR 테스트 스킴으로 검증된다.
