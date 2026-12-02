# 송금 요청·입금 확인 PRD v1

- 문서 버전: v1
- 상위 문서: [금액 분배 PRD](../07-allocation/prd-v1.md)

## 1. Summary

송금 요청은 확정된 참여자별 금액과 생성자의 수취 계좌를 보여준다. 페이컷은 송금을 실행하지 않고, 참여자의 보냄 보고와 생성자의 실제 입금 확인을 분리해 완료 상태를 관리한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 제품·백엔드 책임자 | 1인 개발자 | 요청 snapshot, 상태 전이, 계좌 노출, 완료 처리 |

## 3. Background

정산 메시지를 보낸 뒤에는 누가 실제로 송금했는지 다시 확인해야 한다. 참여자의 `보냈다`는 말과 수취인의 실제 입금 확인은 다르므로 한 상태로 합치면 안 된다. 금융 API를 연결하지 않는 v1에서는 두 사람의 명시적인 동작을 기록한다.

## 4. Objective

### 목표

- 참여자에게 바뀌지 않는 확정 금액과 계좌를 제공한다.
- 보냄 보고와 입금 확인을 구분한다.
- 모든 요청의 입금 확인 후 정산을 자동 완료한다.
- 송금 API 없이도 복사와 공유만으로 흐름을 마친다.

### Key Results

- 확정 snapshot과 송금 요청 금액 불일치 0건
- 참여자당 활성 송금 요청 중복 0건
- 모든 입금 확인 후 완료 전환 누락 0건
- 서비스가 자금을 보관하거나 송금한 사례 0건

## 5. Market Segments

- 카카오톡으로 금액과 계좌를 전달하는 생성자
- 기존 은행·송금 앱을 그대로 이용하려는 참여자
- 입금 여부를 한 화면에서 확인하려는 모임 결제자

## 6. Value Propositions

- 참여자는 자신의 최종 금액과 계좌를 한 번에 복사한다.
- 생성자는 보냈다고 한 사람과 실제 입금된 사람을 구분한다.
- 서비스 내 결제 가입이나 새로운 지갑이 필요 없다.

## 7. Solution

### 7.1 Request Creation

FINALIZED 전환 트랜잭션에서 생성자를 제외하고 `requestedAmount > 0`인 참여자마다 한 건을 만든다.

송금 요청 snapshot:

- settlementId와 finalized revision
- participantId
- rawPayable
- roundingAdjustment
- requestedAmount
- bankCode와 bankName
- 암호화된 accountNumber 참조
- accountNumberLast4와 holderName
- 생성 시각

### 7.2 State Model

```text
PENDING -> SENT_REPORTED -> RECEIVED
   |                         ^
   +-------------------------+
```

| 상태 | 변경 주체 | 의미 |
|---|---|---|
| PENDING | 시스템 | 아직 보냄 보고가 없음 |
| SENT_REPORTED | 해당 참여자 | 외부 송금 앱에서 보냈다고 표시 |
| RECEIVED | 생성자 | 실제 계좌 입금을 확인 |

생성자는 PENDING 상태를 바로 RECEIVED로 바꿀 수 있다. 참여자는 RECEIVED를 변경할 수 없다.

### 7.3 Participant View

- 정산 제목과 생성자 표시 이름
- 자신의 품목별 계산 근거
- rawPayable, 100원 올림 차액, requestedAmount
- 은행명, 전체 계좌번호, 예금주
- 금액 복사, 계좌번호 복사
- `보냈어요` 버튼
- 생성자의 입금 확인 여부

계좌 원문은 유효한 개인 링크·guest session 또는 연결된 회원에게만 반환한다.

### 7.4 Sharing and Reminders

- 최초 개인 링크는 참여자·초대 도메인에서 공유한다.
- FINALIZED 이후 같은 링크에서 송금 요청을 확인한다.
- 생성자는 PENDING·SENT_REPORTED 참여자별로 공유 메시지를 다시 만들 수 있다.
- v1은 SMS, 카카오 친구 메시지 API, 자동 알림을 사용하지 않는다.
- 공유 메시지는 금액, 은행명, 예금주, 개인 링크를 포함하고 전체 계좌번호는 링크 안에서 확인하게 한다.

### 7.5 Completion

- 각 RECEIVED 전환 후 같은 정산의 미수 요청 수를 계산한다.
- 모든 요청이 RECEIVED이면 정산을 COMPLETED로 전환한다.
- 요청이 한 건도 없는 정산은 FINALIZED 직후 COMPLETED로 전환한다.
- COMPLETED 이후 상태를 되돌리지 않는다.
- 잘못된 입금 확인 취소와 보정 정산은 v2 범위다. 생성 전 확인 dialog로 실수를 줄인다.

### 7.6 Reopen Interaction

- 모든 요청이 PENDING이면 생성자는 사유를 남기고 정산을 재개할 수 있다.
- SENT_REPORTED 또는 RECEIVED가 하나라도 있으면 재개를 차단한다.
- 재개 시 기존 PENDING 요청은 취소 snapshot으로 보존하고 새 확정 때 다시 생성한다.

### 7.7 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| GET | `/api/v1/guest/payment-request` | 개인 송금 요청 조회 |
| POST | `/api/v1/guest/payment-request/sent` | 보냄 보고 |
| DELETE | `/api/v1/guest/payment-request/sent` | RECEIVED 전 보냄 보고 취소 |
| GET | `/api/v1/settlements/{settlementId}/payment-requests` | 생성자용 전체 상태 조회 |
| POST | `/api/v1/settlements/{settlementId}/payment-requests/{requestId}/received` | 입금 확인 |

모든 상태 변경은 idempotent하게 처리한다.

### 7.8 Errors

- FINALIZED 전 조회: `PAYMENT_REQUEST_NOT_AVAILABLE`
- 다른 participant 요청 접근: `403 GUEST_SCOPE_DENIED`
- RECEIVED 후 보냄 취소: `PAYMENT_REQUEST_ALREADY_RECEIVED`
- 중복 입금 확인: 성공 상태를 그대로 반환
- 삭제된 계좌 참조: 활성 송금 요청이 있으면 계좌 삭제 자체를 차단

### 7.9 Assumptions

- 외부 송금 성공 여부는 생성자의 확인 전까지 보장하지 않는다.
- 계좌번호 복사 후 발생한 오송금에 대해 페이컷이 금융기관 역할을 하지 않는다.
- 송금 기한과 자동 독촉은 v1에 포함하지 않는다.

## 8. Release

### v1

송금 요청 snapshot, 금액·계좌 복사, 보냄 보고, 입금 확인, 자동 완료를 제공한다.

### v2

- 입금 확인 취소와 보정 흐름
- 송금 기한과 푸시 알림
- 공식 딥링크 정책이 있는 송금 앱 연결
- 여러 결제자의 수취 요청
- 금융기관 공식 API 기반 자동 입금 대조

### Acceptance Criteria

- 참여자당 확정 revision의 활성 요청은 한 건이다.
- 참여자는 자신의 요청만 보고 `보냈어요`를 처리한다.
- 생성자만 RECEIVED로 변경할 수 있다.
- 모든 요청이 RECEIVED면 정산이 COMPLETED가 된다.
- 송금 상태가 시작된 정산은 재개할 수 없다.
