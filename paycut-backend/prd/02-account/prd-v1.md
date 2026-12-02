# 수취 계좌 PRD v1

- 문서 버전: v1
- 상위 문서: [제품 PRD](../00-product/prd-v1.md)

## 1. Summary

생성자는 자주 사용하는 수취 계좌를 여러 개 등록하고, 정산마다 하나를 선택할 수 있다. 페이컷은 계좌의 소유 여부를 보증하거나 송금을 실행하지 않으며, 참여자가 정확한 계좌를 복사하도록 돕는다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 제품·백엔드 책임자 | 1인 개발자 | 계좌 UX, 암호화, 접근 통제, 삭제 |

## 3. Background

정산 메시지를 만들 때마다 은행명과 계좌번호를 찾아 붙이는 일은 반복적이다. 여러 모임에서 다른 계좌를 사용할 수도 있다. 계좌번호는 민감한 금융정보이므로 평문 DB, 로그, 분석 이벤트에 남겨서는 안 된다.

## 4. Objective

### 목표

- 생성자가 30초 안에 계좌를 등록하고 정산에 선택한다.
- 참여자가 오류 없이 은행명, 계좌번호, 예금주를 복사한다.
- 계좌 원문은 소유자와 해당 정산 참여자에게 필요한 순간에만 노출한다.

### Key Results

- 계좌 등록 성공률 95% 이상
- 송금 요청 생성 시 계좌 미선택 오류 0건
- 로그·분석 시스템의 계좌 원문 노출 0건
- 계좌 삭제 후 새 정산에서 재사용되는 사례 0건

## 5. Market Segments

- 모임마다 다른 은행 계좌를 사용하는 생성자
- 송금할 계좌를 빠르게 복사하려는 참여자

## 6. Value Propositions

- 생성자는 등록 계좌 중 하나만 선택하면 된다.
- 참여자는 개인 송금 요청에서 금액과 계좌를 따로 찾지 않는다.
- 서비스는 계좌 검증이나 자금 이동을 하지 않아 금융 기능 범위를 제한한다.

## 7. Solution

### 7.1 Account Data

| 필드 | 규칙 |
|---|---|
| accountId | 서버가 생성한 TSID |
| bankCode | 페이컷이 관리하는 국내 은행 코드 |
| bankName | bankCode로 표시하며 사용자 자유 입력 금지 |
| accountNumber | 공백·하이픈 제거 후 암호화 저장 |
| accountNumberLast4 | 목록 표시용 4자리 |
| holderName | 2~20자, 앞뒤 공백 제거 |
| label | 선택 입력, 예: 모임용 |
| isDefault | 회원당 최대 하나 |

### 7.2 Encryption

- 암호화: AES-256-GCM
- 키: GCP Secret Manager에서 Cloud Run service account로 읽음
- 암호문과 함께 key version, nonce, authentication tag 저장
- 응답 목록에는 전체 번호를 반환하지 않고 마지막 4자리만 반환
- 정산에 선택된 계좌의 원문은 소유자와 유효한 참여자 세션에만 반환
- ERROR 로그에도 계좌번호, 암호문, nonce를 기록하지 않음

### 7.3 Behavior

- 첫 계좌는 기본 계좌가 된다.
- 기본 계좌를 삭제하면 가장 최근 사용 계좌를 기본으로 지정한다.
- OPEN 정산은 선택 계좌를 변경할 수 있다.
- FINALIZED 이후 계좌 변경은 허용하지 않는다.
- 정산은 계좌 원문의 snapshot을 저장하지 않고 account 참조와 표시 snapshot을 보관한다.
- OPEN 또는 FINALIZED 정산이 참조하는 계좌는 삭제할 수 없다. COMPLETED·CANCELED 정산만 참조하면 계좌를 삭제하고 과거 정산에는 마지막 4자리와 은행명만 남긴다.

### 7.4 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| GET | `/api/v1/accounts` | 내 계좌 목록 조회 |
| POST | `/api/v1/accounts` | 계좌 등록 |
| PATCH | `/api/v1/accounts/{accountId}` | 예금주, label, 기본 여부 수정 |
| DELETE | `/api/v1/accounts/{accountId}` | 계좌 삭제 |
| PUT | `/api/v1/settlements/{settlementId}/receiving-account` | 정산 수취 계좌 선택 |

### 7.5 Validation and Errors

- 지원 은행 코드가 아니면 `ACCOUNT_UNSUPPORTED_BANK`를 반환한다.
- 숫자가 아니거나 은행별 허용 길이를 벗어나면 `ACCOUNT_INVALID_NUMBER`를 반환한다.
- 같은 회원이 동일 은행·계좌번호를 중복 등록하면 기존 계좌를 안내한다.
- 다른 회원의 accountId를 선택하면 존재 여부를 노출하지 않는 `404`를 반환한다.
- 선택 계좌 없이 정산 확정을 요청하면 `SETTLEMENT_RECEIVING_ACCOUNT_REQUIRED`를 반환한다.
- 진행 중 정산이 참조하는 계좌 삭제는 `ACCOUNT_IN_USE`를 반환한다.

### 7.6 Assumptions

- v1은 계좌 실명과 소유권을 외부 API로 검증하지 않는다.
- 국내 원화 계좌만 지원한다.
- 참여자는 계좌번호를 자신의 기기에서 복사해 외부 은행 앱에 붙여넣는다.

## 8. Release

### v1

국내 계좌 등록, 기본 계좌, 정산별 선택, 암호화, 복사를 제공한다.

### v2

- 금융기관 공식 API가 확보될 경우 계좌 유효성 확인
- 네이티브 앱의 은행 앱 열기
- 여러 결제자 지원 시 참여자별 수취 계좌

### Acceptance Criteria

- DB dump만으로 계좌 원문을 복구할 수 없다.
- 계좌 목록에는 마지막 4자리만 노출된다.
- 생성자는 등록 계좌 중 하나를 정산에 선택할 수 있다.
- FINALIZED 정산의 수취 계좌는 변경할 수 없다.
- 삭제된 계좌는 새 정산에서 선택할 수 없다.
