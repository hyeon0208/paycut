# 정산 주제 PRD v1

- 문서 버전: v1
- 상위 문서: [제품 PRD](../00-product/prd-v1.md)

## 1. Summary

정산 주제는 여행이나 회식 한 건을 나타내는 최상위 업무 단위다. 참여자, 결제 내역, 확정 revision, 송금 요청을 하나로 묶고 일회성 정산의 시작부터 완료까지 상태를 관리한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 제품·백엔드 책임자 | 1인 개발자 | 상태 모델, 소유권, 변경 이력, 삭제 |

## 3. Background

영수증 한 장만 계산하는 도구로는 여행처럼 여러 결제 내역이 생기는 상황을 처리하기 어렵다. 반대로 상시 모임 장부를 v1에 포함하면 회차, 월별 마감, 여러 결제자까지 필요해진다. 페이컷 v1은 여러 내역을 한 번에 합쳐 종료하는 일회성 주제에 집중한다.

## 4. Objective

### 목표

- 생성자가 여러 결제 내역을 한 주제에서 관리한다.
- 현재 수정 가능 여부와 정산 진행 상태가 명확하다.
- 확정 후 변경이 조용히 덮어써지지 않는다.
- 주제 삭제 시 관련 개인정보와 영수증을 함께 삭제한다.

### Key Results

- 상태 규칙을 우회한 수정 성공 0건
- 확정 전 총액 불일치가 남은 정산 0건
- 변경 revision 누락 0건
- 삭제 요청 후 GCS 원본 잔존 0건

## 5. Market Segments

- 여행, 회식, 술자리처럼 끝나는 시점이 있는 모임의 결제자
- 한 주제 안에서 여러 영수증의 최종 합계를 확인하는 참여자

## 6. Value Propositions

- 여러 영수증을 하나의 이름과 참여자 명단 아래 모은다.
- 최종적으로 참여자 한 명당 송금 한 건만 만든다.
- 변경과 확정의 경계를 보여줘 확인한 금액이 몰래 바뀌지 않는다.

## 7. Solution

### 7.1 Aggregate Boundary

정산 주제가 소유하는 정보:

- 생성자와 편집자
- 제목, 메모, 기준 통화 KRW
- 전체 참여자 명단
- 여러 결제 내역과 품목 분배
- 선택한 수취 계좌
- 현재 revision과 상태
- 참여자 확인·이의제기
- 송금 요청과 입금 상태

결제 내역, 품목, 참여자는 정산 주제 밖으로 이동할 수 없다.

### 7.2 State Model

```text
DRAFT -> OPEN -> FINALIZED -> COMPLETED
  |        |          |
  +--------+----------+-> CANCELED
             ^
             |
      reopen(reason)
```

| 상태 | 의미 | 허용 동작 |
|---|---|---|
| DRAFT | 아직 공유하지 않은 작성 중 상태 | 전체 수정, 삭제 |
| OPEN | 개인 링크가 발급된 검토 상태 | 수정, 확인, 이의제기, 편집자 지정, 확정 |
| FINALIZED | 금액과 계좌가 잠긴 송금 상태 | 송금 보고, 입금 확인, 조건부 재개 |
| COMPLETED | 모든 송금 요청이 입금 확인됨 | 읽기, 삭제 |
| CANCELED | 생성자가 취소한 종료 상태 | 읽기, 삭제 |

### 7.3 Revision Rules

- 생성 시 revision은 1이다.
- OPEN에서 금액에 영향을 주는 변경을 저장할 때 revision을 증가시킨다.
- 영향받은 참여자의 확인 상태만 `PENDING`으로 되돌린다.
- FINALIZED를 재개하려면 사유가 필요하다.
- 송금 요청에 `SENT_REPORTED` 또는 `RECEIVED`가 하나라도 있으면 재개할 수 없다.
- 재개하면 기존 확정 snapshot을 보존하고 상태를 OPEN으로 바꾼다.
- 확정 시 적용된 revision, 참여자별 금액, 계좌 표시 정보, 확정 사유를 snapshot으로 보존한다.

### 7.4 Creation and Editing

- 필수 입력: 제목 1~50자
- 선택 입력: 메모 500자, 모임 시작일·종료일
- 통화: KRW 고정
- 생성자만 주제를 삭제하거나 확정한다.
- 지정된 편집자는 OPEN 상태에서 참여자, 결제 내역, 분배를 수정한다.
- 동시 수정은 `version` 기반 낙관적 잠금으로 검증한다.
- 오래된 version의 수정 요청은 `409 SETTLEMENT_VERSION_CONFLICT`와 최신 version을 반환한다.

### 7.5 Finalization Preconditions

- 결제 내역이 한 개 이상이어야 한다.
- 생성자 외 송금 대상 참여자가 한 명 이상이어야 한다.
- 모든 결제 내역의 결제 금액과 품목·조정 합계가 일치해야 한다.
- 모든 품목의 배분 합계가 품목 금액과 일치해야 한다.
- 수취 계좌가 선택돼야 한다.
- OCR 작업이 처리 중이면 안 된다.
- 미확인 또는 열린 이의제기가 남아 있어도 확정할 수 있다.
- 미확인 또는 이의제기가 남아 있으면 10~500자의 확정 사유가 필수다.

### 7.6 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| POST | `/api/v1/settlements` | 정산 주제 생성 |
| GET | `/api/v1/settlements` | 내 정산 목록 조회 |
| GET | `/api/v1/settlements/{settlementId}` | 상세와 계산 상태 조회 |
| PATCH | `/api/v1/settlements/{settlementId}` | 제목·메모·기간 수정 |
| POST | `/api/v1/settlements/{settlementId}/open` | 링크 발급이 가능한 OPEN 전환 |
| POST | `/api/v1/settlements/{settlementId}/finalize` | 현재 revision 확정 |
| POST | `/api/v1/settlements/{settlementId}/reopen` | 사유를 남기고 확정 취소 |
| POST | `/api/v1/settlements/{settlementId}/cancel` | 정산 취소 |
| DELETE | `/api/v1/settlements/{settlementId}` | 정산과 관련 데이터 삭제 |

목록 기본 정렬은 최근 수정 순이며 cursor pagination을 사용한다.

### 7.7 Deletion

1. 소유자 권한을 확인한다.
2. DB에서 삭제 상태와 GCS object key 목록을 기록한다.
3. Cloud Tasks로 GCS 삭제 작업을 요청한다.
4. 파일 삭제 성공 후 업무 데이터를 hard delete한다.
5. 실패 시 지수 backoff로 재시도하고 ERROR 알림을 만든다.

원본 계좌번호, 영수증 OCR 원문, 링크 토큰은 삭제 로그에 남기지 않는다.

### 7.8 Assumptions

- 한 주제는 하나의 일회성 모임만 표현한다.
- v1에서는 주제를 복제하거나 템플릿으로 저장하지 않는다.
- 송금이 시작된 뒤 금액 수정은 별도 보정 정산이 필요하므로 v2로 미룬다.

## 8. Release

### v1

일회성 주제, 상태 전이, revision, 낙관적 잠금, 확정·재개·완료·삭제를 제공한다.

### v2

- 정산 회차와 반복 모임
- 여러 결제자
- 송금 후 차액 보정 정산
- 주제 복제와 참여자 템플릿

### Acceptance Criteria

- DRAFT와 OPEN에서만 금액 관련 수정이 가능하다.
- 송금 보고가 시작된 FINALIZED 정산은 재개할 수 없다.
- 충돌한 수정이 기존 데이터를 덮어쓰지 않는다.
- 미확인 참여자가 남은 확정에는 사유가 반드시 저장된다.
- 모든 입금 확인 후에만 COMPLETED로 전환된다.
