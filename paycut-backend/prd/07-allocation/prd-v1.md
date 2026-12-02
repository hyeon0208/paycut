# 금액 분배 PRD v1

- 문서 버전: v1
- 상위 문서: [결제 내역 PRD](../04-expense/prd-v1.md)

## 1. Summary

금액 분배는 각 품목을 실제 참여자에게 나누고 주제 전체의 개인별 부담액을 계산한다. 균등, 가중치, 직접 금액을 지원하며 모든 중간 계산과 최종 100원 올림을 설명할 수 있어야 한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 도메인·테스트 책임자 | 1인 개발자 | 계산 규칙, 정밀도, 불변식, 사례 테스트 |

## 3. Background

단순 1/N은 술을 마시지 않은 사람, 일부만 먹은 사람, 개인 메뉴 가격이 다른 상황을 처리하지 못한다. 계산이 맞더라도 최종 금액만 보여주면 참여자는 왜 그 금액인지 알기 어렵다. 페이컷은 계산 결과와 근거를 함께 제공한다.

## 4. Objective

### 목표

- 모든 품목 금액이 참여자 부담액으로 정확히 보존된다.
- 같은 입력은 항상 같은 결과를 만든다.
- 최종 100원 올림 전후와 생성자에게 귀속되는 차액을 공개한다.
- 사용자가 손으로 다시 계산하지 않아도 예외를 표현한다.

### Key Results

- 금액 보존 불변식 실패 0건
- 같은 입력의 비결정적 결과 0건
- 계산 property test 필수 조합 통과율 100%
- 참여자 상세 화면의 계산 근거 누락 0건

## 5. Market Segments

- 일부 품목을 먹지 않은 사람이 있는 술자리
- 사람마다 먹은 양이 다른 모임
- 개인 메뉴 가격을 정확히 부담시키려는 식사

## 6. Value Propositions

- 사람을 제외하려고 별도 계산기를 쓰지 않는다.
- 반몫과 두 몫을 가중치로 반복 계산하지 않는다.
- 최종 송금액이 원금보다 커진 이유를 확인한다.

## 7. Solution

### 7.1 Allocation Modes

#### EQUAL

선택된 참여자가 같은 비율로 품목 금액을 부담한다. 한 명 이상을 선택해야 한다.

#### WEIGHTED

선택된 참여자마다 0보다 큰 weight를 입력한다. 기본 weight는 1이며 UI는 0.5, 1, 1.5, 2 preset과 양수 직접 입력을 제공한다.

```text
이론 부담액 = 품목 금액 × 개인 weight / 전체 weight
```

#### EXACT

참여자별 원 단위 금액을 직접 입력한다. 입력 합계가 품목 금액과 정확히 같아야 한다.

### 7.2 Integer Won Distribution

KRW는 정수 원으로 저장한다. EQUAL과 WEIGHTED의 소수 결과에는 largest remainder 방식을 적용한다.

1. 양수 품목은 금액을, 음수 조정 항목은 절댓값을 기준으로 이론 부담액을 `BigDecimal`로 계산한다.
2. 각 부담액의 정수 부분을 우선 배정한다.
3. 남은 원 수만큼 소수 나머지가 큰 참여자에게 1원씩 배정한다.
4. 나머지가 같으면 participantId 오름차순으로 결정한다.
5. 음수 조정 항목이면 최종 배정액에 음수 부호를 적용한다.

이 규칙으로 품목 금액과 개인별 부담액 합계가 항상 같고 결과가 결정적이다.

### 7.3 Topic Aggregation and Rounding

1. 참여자별로 모든 품목의 정수 부담액을 합산한다.
2. 생성자를 제외한 참여자의 최종 송금액을 100원 단위로 올린다.
3. 생성자는 송금 요청을 받지 않는다.

```text
rawPayable = 참여자의 주제 전체 품목 부담액 합계
requestedAmount = ceil(rawPayable / 100) × 100
roundingAdjustment = requestedAmount - rawPayable
```

`rawPayable`이 0원이면 송금 요청을 만들지 않는다. 품목마다 올림하지 않는다.

### 7.4 Example

30,000원 술 품목에서 A·B·C는 1몫, D·E는 제외한다.

- weight: A=1, B=1, C=1
- 품목 부담: 각각 10,000원

같은 주제의 다른 품목까지 합친 B의 부담액이 23,341원이면:

- 원래 부담액: 23,341원
- 최종 송금액: 23,400원
- 올림 차액: 59원

참여자 화면과 생성자 요약 모두 세 값을 표시한다.

### 7.5 Calculation Explanation

참여자 상세에는 다음 순서로 표시한다.

- 결제 내역 이름과 금액
- 본인이 포함된 품목
- 품목별 분배 방식과 자신의 부담액
- 제외된 품목
- 주제 전체 원래 부담액
- 100원 올림 차액
- 최종 송금액

생성자 화면에는 전체 결제액, 생성자 원래 부담액, 참여자 원래 부담액, 총 요청액, 전체 올림 차액을 표시한다.

### 7.6 Invariants

- 각 품목: `품목 금액 = 모든 참여자 부담액 합계`
- 각 내역: `paidAmount = 품목·조정 합계`
- 각 주제: `전체 paidAmount = 모든 참여자의 원래 부담액 합계`
- 각 비생성자: `requestedAmount >= rawPayable`
- 각 비생성자: `rawPayable >= 0`
- 각 비생성자: `0 <= roundingAdjustment <= 99`
- 전체 올림 차액: 모든 비생성자 roundingAdjustment 합계

### 7.7 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| PUT | `/api/v1/settlements/{settlementId}/expenses/{expenseId}/items/{itemId}/allocation` | 분배 방식과 참여자 설정 |
| GET | `/api/v1/settlements/{settlementId}/calculation` | 생성자용 전체 계산 결과 |
| GET | `/api/v1/guest/calculation` | guest session 참여자의 계산 근거 |

분배 수정 요청은 item version을 포함하고 응답은 item 부담액과 최신 주제 계산 summary를 반환한다.

### 7.8 Errors

- 선택 인원 없음: `ALLOCATION_PARTICIPANT_REQUIRED`
- weight 0 이하: `ALLOCATION_INVALID_WEIGHT`
- EXACT 합계 불일치: `ALLOCATION_AMOUNT_MISMATCH`
- 주제 밖 참여자: `ALLOCATION_PARTICIPANT_NOT_FOUND`
- overflow: 금액 상한 검증 후 `ALLOCATION_AMOUNT_TOO_LARGE`
- 참여자 최종 부담액 음수: `ALLOCATION_NEGATIVE_PARTICIPANT_TOTAL`
- FINALIZED 수정: `SETTLEMENT_NOT_EDITABLE`

### 7.9 Assumptions

- 금액 상한은 한 결제 내역 100,000,000원, 한 정산 주제 1,000,000,000원이다.
- 가중치는 금액 자체가 아니라 상대 비율이다.
- 할인 배분으로 비생성자의 주제 전체 부담액이 음수가 되면 확정을 막고 할인 대상을 다시 선택하게 한다.
- 최종 올림으로 생성자가 실제 결제액보다 더 받을 수 있으며 이를 숨기지 않는다.

## 8. Release

### v1

EQUAL, WEIGHTED, EXACT, largest remainder, 주제 전체 합산, 최종 100원 올림과 계산 설명을 제공한다.

### v2

- 여러 결제자의 순부담 상계와 최소 송금
- 사용자 선택 반올림 단위
- 분배 규칙 복사와 즐겨찾기
- 정산 후 보정 금액

### Acceptance Criteria

- 모든 분배 모드에서 품목 금액 보존이 성립한다.
- 동일 입력은 participant 순서와 무관하게 동일 결과를 만든다.
- 100원 올림은 참여자별 주제 전체 합계에 한 번만 적용된다.
- 참여자는 최종 금액과 올림 차액을 모두 볼 수 있다.
- 임의 금액·인원·weight property test에서 불변식이 유지된다.
