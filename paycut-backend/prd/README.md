# Paycut PRD

페이컷 제품과 도메인 요구사항을 관리한다. 현재 제품 기준은 앱인토스 전환을 반영한 v2다.

## Product Direction

> 영수증 품목별 예외까지 반영하고, 토스 앱 안에서 함께 확인하는 일회성 정산

현재 정산 도메인 범위는 생성자 한 명이 모든 비용을 결제한 한국 원화 정산이다. 여러 영수증을 품목별로 분배하고 정산 주제 전체에서 참여자별 송금액을 한 번 계산한다.
v2는 배포 채널을 일반 웹/PWA에서 앱인토스 WebView 미니앱으로 바꾸고, 토스 로그인과 토스 앱 공유 링크를 사용한다.

## Documents

| 순서 | 도메인 | 문서 | 핵심 책임 |
|---:|---|---|---|
| 0 | Product | [prd-v2](./00-product/prd-v2.md) | 앱인토스 전환 제품 방향, 전체 흐름, KPI, 기술 스택 |
| 1 | Identity & Access | [prd-v2](./01-identity-access/prd-v2.md) | 토스 로그인, JWT, refresh token, 권한 |
| 2 | Account | [prd-v1](./02-account/prd-v1.md) | 생성자 수취 계좌 등록·암호화·선택 |
| 3 | Settlement Topic | [prd-v1](./03-settlement-topic/prd-v1.md) | 일회성 정산 aggregate, 상태, revision |
| 4 | Expense | [prd-v1](./04-expense/prd-v1.md) | OCR·수기 결제 내역, 품목, 총액 검증 |
| 5 | Receipt OCR | [prd-v1](./05-receipt-ocr/prd-v1.md) | CLOVA, Cloud Vision fallback, GCS, Cloud Tasks |
| 6 | Participant & Invitation | [prd-v2](./06-participant-invitation/prd-v2.md) | 주제 명단, 앱인토스 딥링크, 개인 보안 링크, guest session |
| 7 | Allocation | [prd-v1](./07-allocation/prd-v1.md) | 균등·가중치·직접 금액, 100원 올림 |
| 8 | Confirmation & Collaboration | [prd-v1](./08-confirmation-collaboration/prd-v1.md) | 확인, 이의제기, 편집자, 변경 이력 |
| 9 | Payment Request | [prd-v2](./09-payment-request/prd-v2.md) | 송금 요청, 보냄 보고, 수동 입금 확인, 자동 대조 보류 |

## Shared Vocabulary

| 용어 | 정의 |
|---|---|
| 정산 주제 | 여행·회식처럼 한 번 완료되는 최상위 정산 단위 |
| 생성자 | 정산을 만들고 현재 범위의 모든 비용을 먼저 결제한 회원 |
| 참여자 | 주제의 비용을 부담하는 사람. 생성자도 참여자에 포함 |
| 결제 내역 | 영수증 한 장 또는 한 번의 수기 결제 |
| 품목 | 결제 내역 안에서 참여자별로 나누는 최소 금액 단위 |
| 조정 항목 | 할인, 서비스비, 배달비처럼 총액을 맞추는 명시적 품목 |
| 원래 부담액 | 모든 품목을 분배한 뒤 참여자가 부담해야 하는 원 단위 금액 |
| 최종 송금액 | 원래 부담액을 주제 전체에서 한 번 100원 단위 올림한 금액 |
| 개인 보안 링크 | 특정 참여자 범위로만 접근할 수 있는 난수 링크 |
| revision | 참여자가 어떤 계산 결과를 확인했는지 구분하는 정산 계산 버전 |

## Global Decisions

- 정산은 품목별로 계산하되 송금 요청은 주제 전체 합산으로 만든다.
- 최종 송금액은 참여자별 합계에서 한 번만 100원 단위 올림한다.
- 생성자는 참여자 확인 여부와 관계없이 확정할 수 있다. 미확인·이의제기가 남으면 사유가 필수다.
- Paycut 비회원은 개인 링크로 확인·이의제기·보냄 보고를 할 수 있다.
- 금융 송금 API와 자금 보관은 현재 버전에 포함하지 않는다.
- 토스 결제·송금 내역 자동 조회와 자동 입금 확인은 공식 API와 정책 승인이 확인될 때까지 포함하지 않는다.
- 앱인토스 미니앱은 CSR 또는 SSG 방식으로 구현하고 SSR 구조로 출시하지 않는다.
- OCR 순서는 CLOVA, Google Cloud Vision, 수기 입력이다.
- CLOVA·Cloud Vision 무료량과 승인된 월 예산을 넘으면 자동 과금을 중단한다.
- 프론트엔드 코드는 이 저장소에 구현하지 않는다.

## Architecture References

- 현재 모듈 토폴로지와 의존 방향: [`ARCHITECTURE.md`](../ARCHITECTURE.md)
- 코드 용어와 aggregate 경계: [`GLOSSARY.md`](../GLOSSARY.md)
- PRD 문서 단위는 요구사항을 나누는 단위이며 Modulith module이나 aggregate 경계와 같지 않다.

## Identifier Policy

- Paycut이 생성하는 도메인 ID는 TSID를 사용한다.
- DB에는 `BIGINT`, HTTP API와 OpenAPI에는 JavaScript 정밀도 손실을 피하기 위해 13자리 문자열로 표현한다.
- CLOVA OCR의 `requestId` UUID는 provider 호출 ID이며 Paycut 내부 OCR job TSID와 구분한다.

## Technology Baseline

- Java 25, Kotlin 2.3.21, Spring Boot 4.1.0
- Spring MVC, Spring Security, JPA, MySQL 8.4, Flyway
- Spring Modulith 2.1.0, TSID 도메인 ID
- Kotest 6.2.1 BehaviorSpec, Testcontainers, MockMvc
- OpenAPI 3, springdoc-openapi 3.0.3, Swagger UI
- Java virtual threads for blocking I/O
- GCP Cloud Run, Cloud SQL, GCS, Cloud Tasks, Cloud Vision
- NAVER Cloud CLOVA General OCR V2
- Terraform, Artifact Registry, Secret Manager
- 프론트 명세: React 19.2, TypeScript, Vite, Apps in Toss WebView SDK 2.x, TDS Mobile, CSR 또는 SSG, `.ait` 번들

## Versioning

- 도메인별 현재 기준 문서는 위 Documents 표를 따른다.
- 확정된 요구사항을 크게 변경할 때 기존 문서를 덮어쓰지 않고 `prd-v2.md`를 추가한다.
- 오탈자, 링크 수정, 의미가 바뀌지 않는 설명 보완은 현재 버전에 반영할 수 있다.
- 새 버전은 변경 이유, 이전 버전과의 차이, 데이터·API 호환성을 문서 첫 부분에 기록한다.

## Source References

- [앱인토스 WebView SDK](https://developers-apps-in-toss.toss.im/tutorials/webview.html)
- [앱인토스 토스 로그인](https://developers-apps-in-toss.toss.im/login/develop.html)
- [앱인토스 비게임 출시 가이드](https://developers-apps-in-toss.toss.im/checklist/app-nongame.html)
- [앱인토스 토스앱 공유 링크](https://developers-apps-in-toss.toss.im/bedrock/reference/framework/%EA%B3%B5%EC%9C%A0/getTossShareLink.html)
- [앱인토스 디자인 도구](https://developers-apps-in-toss.toss.im/design/prepare/design.html)
- [Spring Security](https://docs.spring.io/spring-security/reference/7.0/)
- [CLOVA OCR](https://api.ncloud-docs.com/docs/en/ai-application-service-ocr)
- [Cloud Vision OCR](https://docs.cloud.google.com/vision/docs/ocr)
- [Cloud Vision Pricing](https://cloud.google.com/vision/pricing)
- [Cloud Run](https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run)
- [Kotest Spring](https://kotest.io/docs/6.0/extensions/spring.html)
- [springdoc-openapi](https://springdoc.org/v4/)
