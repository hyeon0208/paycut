# 확인·공동 편집 PRD v1

- 문서 버전: v1
- 상위 문서: [참여자·초대 PRD](../06-participant-invitation/prd-v1.md)

## 1. Summary

참여자는 자신의 계산 결과를 확인하거나 구체적인 이의제기를 남긴다. 생성자는 확인 상태와 관계없이 정산을 확정할 수 있지만, 미확인 또는 이의제기가 남으면 사유를 기록해야 한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 제품·도메인 책임자 | 1인 개발자 | 확인 상태, 이의제기, 변경 이력, 공동 편집 충돌 |

## 3. Background

단체 채팅에서 정산 의견을 받으면 어떤 금액에 동의했는지 남지 않는다. 전원 동의를 강제하면 응답하지 않는 한 명 때문에 정산이 멈춘다. 페이컷은 참여자 반응을 기록하되 최종 결정권은 생성자에게 둔다.

## 4. Objective

### 목표

- 참여자가 자신이 확인한 revision과 금액을 알 수 있다.
- 금액 변경 시 필요한 사람만 다시 확인한다.
- 이의제기가 어떤 품목과 이유에 대한 것인지 남는다.
- 공동 편집 충돌이 다른 사용자의 변경을 덮어쓰지 않는다.

### Key Results

- 변경된 금액에 이전 확인 상태가 유지되는 사례 0건
- 이의제기 대상·내용 누락 0건
- 동시 수정으로 인한 무통보 데이터 유실 0건
- 사유 없는 미확인·이의제기 포함 확정 0건

## 5. Market Segments

- 계산 근거를 확인하고 바로 동의하려는 참여자
- 특정 품목의 포함 여부나 금액을 수정 요청하는 참여자
- 생성자와 함께 영수증을 정리하는 로그인 회원

## 6. Value Propositions

- 참여자는 단체 채팅 대신 자신의 금액에서 바로 의견을 남긴다.
- 생성자는 누구의 어떤 금액을 다시 검토해야 하는지 본다.
- 편집자는 변경 충돌을 인지하고 최신 상태에서 다시 수정한다.

## 7. Solution

### 7.1 Confirmation State

| 상태 | 의미 |
|---|---|
| PENDING | 현재 revision 금액을 확인하지 않음 |
| CONFIRMED | 현재 revision과 금액에 동의 |
| DISPUTED | 하나 이상의 열린 이의제기가 있음 |

확인 기록은 participantId, settlement revision, rawPayable, requestedAmount, 확인 시각을 보관한다.

### 7.2 Confirmation Flow

- 게스트와 연결된 회원 모두 자신의 금액만 확인할 수 있다.
- `확인했어요`는 현재 revision과 계산 hash를 함께 제출한다.
- 서버의 최신 revision과 다르면 `409 CONFIRMATION_STALE_REVISION`을 반환한다.
- CONFIRMED 상태에서도 새 이의제기를 만들면 DISPUTED가 된다.

### 7.3 Dispute

이의제기는 다음 정보를 가진다.

- 대상: 전체 금액, 결제 내역 또는 품목
- 내용: 5~500자
- 생성 시 revision과 당시 참여자 부담액
- 상태: `OPEN`, `RESOLVED`, `WITHDRAWN`
- 해결 답변과 해결한 회원

참여자는 자신의 OPEN 이의제기를 철회할 수 있다. 생성자와 편집자는 해결 답변을 남길 수 있지만, 해결만으로 참여자 상태를 CONFIRMED로 바꾸지 않는다.

### 7.4 Change Invalidation

금액 관련 변경 전후 계산 결과를 비교한다.

- requestedAmount 또는 계산 근거가 바뀐 참여자만 PENDING으로 변경한다.
- 금액이 같아도 포함 품목이 바뀌면 재확인한다.
- 영향 없는 참여자의 CONFIRMED 상태는 유지한다.
- 변경 전후 rawPayable, requestedAmount, revision을 audit event에 기록한다.
- 기존 이의제기는 자동 삭제하지 않는다. 대상이 삭제되면 `RESOLVED_BY_CHANGE`로 종료한다.

### 7.5 Editor Collaboration

- 생성자는 연결된 회원 참여자만 EDITOR로 지정한다.
- 편집자는 OPEN 상태에서 참여자, 결제 내역, 품목, 분배를 수정한다.
- 편집자는 수취 계좌 변경, 역할 변경, 확정, 재개, 취소, 삭제를 할 수 없다.
- 모든 수정은 aggregate version을 제출한다.
- version 충돌 시 `409`와 최신 summary를 반환하며 자동 merge하지 않는다.

### 7.6 Finalization with Pending Responses

- 생성자는 PENDING 또는 DISPUTED가 남아도 확정할 수 있다.
- 남은 상태가 하나라도 있으면 10~500자의 확정 사유가 필수다.
- 확정 화면은 미확인자와 열린 이의제기 수를 명확히 표시한다.
- 확정 snapshot에는 각 참여자의 확인 상태와 열린 이의제기를 보존한다.
- FINALIZED 이후 확인·새 이의제기는 받지 않는다.

### 7.7 Audit Events

- participant confirmed
- dispute opened, withdrawn, resolved
- editor granted, revoked
- allocation changed
- confirmation invalidated
- settlement finalized with pending responses
- settlement reopened

로그 메시지는 한국어로 작성하되 이의제기 본문과 이름 같은 개인정보는 애플리케이션 로그에 넣지 않는다.

### 7.8 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| POST | `/api/v1/guest/confirmation` | 자신의 현재 금액 확인 |
| POST | `/api/v1/guest/disputes` | 이의제기 등록 |
| DELETE | `/api/v1/guest/disputes/{disputeId}` | 자신의 이의제기 철회 |
| GET | `/api/v1/settlements/{settlementId}/confirmations` | 생성자·편집자용 상태 목록 |
| POST | `/api/v1/settlements/{settlementId}/disputes/{disputeId}/resolve` | 답변과 해결 처리 |
| GET | `/api/v1/settlements/{settlementId}/audit-events` | 변경 이력 조회 |

### 7.9 Assumptions

- 참여자 확인은 법적 전자서명이 아니다.
- 생성자가 최종 책임을 지고 미응답 상태에서도 정산을 진행한다.
- v1은 실시간 공동 편집이 아니라 저장 시 충돌 감지를 제공한다.

## 8. Release

### v1

확인, 이의제기, 영향받은 참여자 재확인, 편집자, 낙관적 잠금, 강제 확정 사유와 audit을 제공한다.

### v2

- 변경 사항 실시간 알림
- 이의제기 댓글 대화
- 품목별 승인
- 실시간 공동 편집과 presence

### Acceptance Criteria

- 오래된 revision은 확인할 수 없다.
- 금액이나 포함 품목이 바뀐 참여자만 PENDING으로 돌아간다.
- 편집자는 확정과 계좌 변경을 할 수 없다.
- PENDING·DISPUTED가 남은 확정에는 사유가 필수다.
- FINALIZED 이후 새 확인과 이의제기는 거부된다.
