# 결제 내역 PRD v1

- 문서 버전: v1
- 상위 문서: [정산 주제 PRD](../03-settlement-topic/prd-v1.md)

## 1. Summary

결제 내역은 영수증 한 장 또는 한 번의 수기 결제를 나타낸다. 생성자는 여러 내역을 한 정산 주제에 추가하고, 각 내역 안의 품목과 조정 금액을 검토한 뒤 참여자를 배분한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 제품·백엔드 책임자 | 1인 개발자 | 결제 내역 규칙, 총액 검증, 입력 UX 계약 |

## 3. Background

같은 모임에서도 식당, 카페, 택시처럼 여러 번 결제할 수 있다. 영수증 OCR이 실패하거나 영수증이 없는 결제도 있으므로 OCR만으로 제품 흐름을 구성할 수 없다. OCR과 수기는 동일한 결제 내역 모델로 합쳐야 한다.

## 4. Objective

### 목표

- OCR과 수기가 동일한 후속 검토·분배 흐름을 사용한다.
- 결제 금액과 품목 합계의 차이를 확정 전에 발견한다.
- 항목별 참여자가 달라도 내역과 주제의 총합을 정확하게 계산한다.

### Key Results

- 수기 결제 내역 등록 완료율 95% 이상
- 총액 불일치 상태로 확정된 내역 0건
- 결제 내역 저장 후 원인 불명의 금액 변경 0건

## 5. Market Segments

- 종이 영수증을 가진 생성자
- 배달, 계좌이체, 택시처럼 영수증 없이 수기로 입력하는 생성자
- 영수증 품목마다 참여 여부가 다른 모임

## 6. Value Propositions

- 입력 출처와 관계없이 같은 화면에서 품목을 확인한다.
- 내역마다 모든 참여자를 다시 입력하지 않는다.
- 총액이 맞지 않으면 차이를 정확히 보여준다.

## 7. Solution

### 7.1 Data Model

| 필드 | 규칙 |
|---|---|
| expenseId | 서버가 생성한 TSID |
| settlementId | 소속 정산 주제 |
| source | `MANUAL` 또는 `OCR` |
| merchantName | 1~100자, 선택 입력 |
| paidAt | 결제 일시, 선택 입력 |
| paidAmount | 1원 이상, KRW |
| payerParticipantId | v1에서는 생성자 participant로 고정 |
| memo | 최대 300자 |
| receiptId | OCR 출처일 때 선택 연결 |
| version | 낙관적 잠금 값 |

### 7.2 Item Types

| 유형 | 설명 | 금액 규칙 |
|---|---|---|
| PRODUCT | 음식, 술, 교통 등 일반 품목 | 0원 이상 |
| SURCHARGE | 서비스비, 배달비 등 추가 금액 | 1원 이상 |
| DISCOUNT | 쿠폰, 할인 등 차감 금액 | 음수 |

품목은 이름, 수량, 단가, 최종 금액을 갖는다. 계산에는 최종 금액을 사용하고 수량·단가는 설명용이다.

### 7.3 Participant Defaults

- 새 결제 내역에는 현재 정산 주제 참여자를 모두 기본 선택한다.
- 생성자는 내역 또는 품목에서 참여자를 제외할 수 있다.
- 주제 명단에 없는 사람을 내역에서 추가하면 주제 참여자로 먼저 생성한다.
- 이후 새 결제 내역에서는 새 참여자도 기본 선택된다.
- 기존 결제 내역의 참여자 선택은 자동으로 바뀌지 않는다.

### 7.4 Total Reconciliation

```text
품목 합계 = PRODUCT + SURCHARGE + DISCOUNT
불일치 금액 = paidAmount - 품목 합계
```

- 불일치가 0원이 아니면 내역 상태를 `NEEDS_REVIEW`로 표시한다.
- 생성자는 품목 수정, 조정 항목 추가, paidAmount 수정 중 하나를 선택한다.
- 시스템이 임의로 `기타` 항목을 만들거나 차이를 숨기지 않는다.
- `NEEDS_REVIEW` 내역이 있으면 정산을 확정할 수 없다.

### 7.5 Manual Creation Flow

1. 가맹점명과 총 결제 금액을 입력한다.
2. 품목 없이 총액 한 줄로 시작하거나 여러 품목을 직접 추가한다.
3. 품목이 한 줄이면 기본 이름은 가맹점명 또는 `결제 금액`이다.
4. 참여자와 분배 규칙을 선택한다.
5. 합계 검증 후 저장한다.

### 7.6 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| POST | `/api/v1/settlements/{settlementId}/expenses` | 수기 결제 내역 생성 |
| GET | `/api/v1/settlements/{settlementId}/expenses` | 결제 내역 목록 조회 |
| GET | `/api/v1/settlements/{settlementId}/expenses/{expenseId}` | 품목과 분배 포함 상세 조회 |
| PATCH | `/api/v1/settlements/{settlementId}/expenses/{expenseId}` | 결제 기본정보 수정 |
| POST | `/api/v1/settlements/{settlementId}/expenses/{expenseId}/items` | 품목·조정 추가 |
| PATCH | `/api/v1/settlements/{settlementId}/expenses/{expenseId}/items/{itemId}` | 품목 수정 |
| DELETE | `/api/v1/settlements/{settlementId}/expenses/{expenseId}/items/{itemId}` | 품목 삭제 |
| DELETE | `/api/v1/settlements/{settlementId}/expenses/{expenseId}` | 내역 삭제 |

모든 수정 요청은 현재 `version`을 포함한다.

### 7.7 Errors

- FINALIZED 이후 수정: `SETTLEMENT_NOT_EDITABLE`
- 생성자가 아닌 payer 지정: `EXPENSE_PAYER_NOT_SUPPORTED`
- 총액 0원 이하: `EXPENSE_INVALID_PAID_AMOUNT`
- 품목 합계 불일치: 저장은 허용하되 `NEEDS_REVIEW`; 확정은 차단
- 오래된 version: `409 EXPENSE_VERSION_CONFLICT`

### 7.8 Assumptions

- v1의 모든 결제는 생성자가 지불했다.
- 한 결제 내역은 한 통화만 가진다.
- 부분 취소와 환불은 음수 조정 항목으로 직접 입력한다.

## 8. Release

### v1

수기·OCR 공통 결제 내역, 품목·조정, 총액 검증, 참여자 기본 선택을 제공한다.

### v2

- 여러 결제자
- 결제 문자·알림 붙여넣기
- 자주 쓰는 품목과 배분 복사
- 부분 환불 전용 흐름

### Acceptance Criteria

- OCR과 수기로 만든 내역이 같은 상세 응답 형식을 사용한다.
- 새 내역에는 현재 주제 참여자가 기본 선택된다.
- 새 참여자를 내역에서 추가하면 주제 명단에도 추가된다.
- 기존 내역의 참여자는 주제 명단 변경으로 자동 변경되지 않는다.
- paidAmount와 품목 합계가 다르면 확정할 수 없다.
