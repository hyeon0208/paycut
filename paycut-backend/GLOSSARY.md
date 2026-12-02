# Paycut Glossary

이 문서는 Paycut 코드에서 사용할 유비쿼터스 언어, 영문 이름, aggregate 경계의 기준이다. PRD는 제품 요구사항의 원천이고, 이 문서는 코드 용어의 원천이다. 현재 모듈 토폴로지는 `ARCHITECTURE.md`를 따른다. 요구사항이나 용어가 바뀌면 같은 변경에서 관련 문서를 함께 갱신한다.

## Member Module

| 코드명 | 한국어 용어 | 정의 |
|---|---|---|
| `Member` | 회원 | 카카오 로그인으로 식별되며 정산을 생성하거나 회원 참여자로 연결되는 사용자 |
| `ExternalIdentity` | 외부 인증 식별자 | Kakao OIDC issuer와 subject를 회원에 연결하는 aggregate |
| `RefreshTokenFamily` | refresh token family | 한 로그인에서 회전하는 refresh token 묶음. 폐기된 token 재사용이 탐지되면 family 전체를 폐기한다. |
| `ReceivingAccount` | 수취 계좌 | 정산 생성자가 송금을 받을 등록 계좌 |
| `ReceivingAccountUsage` | 수취 계좌 사용 | 활성 정산이 계좌를 사용 중임을 `member` 모듈에 기록하여 삭제를 막는 예약 모델 |

## Settlement Module

| 코드명 | 한국어 용어 | 정의 |
|---|---|---|
| `Settlement` | 정산 주제 | 여행·회식처럼 한 번 완료되는 최상위 정산 단위 |
| `Participant` | 참여자 | 정산 주제에서 비용을 부담하는 사람 |
| `Invitation` | 초대 | 특정 참여자 범위로 접근하는 개인 보안 링크의 발급·폐기 정보 |
| `Expense` | 결제 내역 | 영수증 한 장 또는 한 번의 수기 결제 |
| `ExpenseItem` | 품목 | 결제 내역 안에서 참여자별로 나누는 최소 금액 단위 |
| `Allocation` | 분배 | 품목 금액을 참여자에게 균등·가중치·직접 금액으로 할당한 결과 |
| `ParticipantConfirmation` | 참여자 확인 | 참여자가 특정 revision의 계산 결과를 확인한 상태 |
| `Dispute` | 이의제기 | 참여자가 계산 결과에 제기한 이의와 해결 기록 |
| `PaymentRequest` | 송금 요청 | 확정된 revision을 기준으로 참여자가 생성자에게 보낼 금액과 상태 |
| `ReceiptOcrJob` | 영수증 OCR 작업 | 업로드된 영수증을 OCR provider로 처리하고 수정 가능한 초안을 만드는 작업 |

## Shared Technical Terms

| 용어 | 정의 |
|---|---|
| `revision` | 참여자가 어떤 계산 결과를 확인했는지 구분하는 정산 계산 버전 |
| `TSID` | 서버가 생성하는 13자리 시간 정렬 식별자. DB에는 `BIGINT`, HTTP/OpenAPI에는 문자열로 표현한다. |
| Provider `requestId` | CLOVA OCR 호출을 식별하는 UUID. Paycut 도메인 ID인 `ReceiptOcrJobId` TSID와 다르다. |
