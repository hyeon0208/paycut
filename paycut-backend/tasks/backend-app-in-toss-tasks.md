# 앱인토스 전환 백엔드 Task 정의

- 작성일: 2026-07-20
- 기준 PRD:
  - [인증·인가 PRD v2](../prd/01-identity-access/prd-v2.md)
  - [참여자·초대 PRD v2](../prd/06-participant-invitation/prd-v2.md)
  - [송금 요청·입금 확인 PRD v2](../prd/09-payment-request/prd-v2.md)
- 전체 전환 task: [app-in-toss-transition-tasks.md](./app-in-toss-transition-tasks.md)
- 원칙: 테스트를 먼저 작성하고, 각 task의 acceptance criteria가 통과할 때만 완료한다.

## 1. Architecture Boundaries

| 영역 | 위치 | 책임 |
|---|---|---|
| Toss login command/result | `com.example.paycut.member` 루트 공개 계약 | 다른 모듈이 참조 가능한 인증 결과 |
| Authentication application service | `member/internal/application` | login, refresh, logout use case |
| Member domain | `member/internal/domain` | Member, ExternalIdentity, RefreshTokenFamily |
| Toss API client | `member/internal/infrastructure` | 앱인토스 token exchange, user info 조회 |
| Auth API | `member/internal/api` | `/api/v1/auth/toss/login`, token, refresh, logout |
| Guest session | `settlement/internal/application` 또는 기존 invitation area | invitation token 교환과 guest scope |
| Problem Details, correlation ID, SSL config | `support/internal` | 도메인 의미 없는 기술 공통 |

`settlement`가 `member/internal`을 참조하지 않는다. `settlement -> member` 의존은 `member` 루트 공개 계약만 사용한다.

## 2. Implementation Order

| ID | Task | 선행 | 완료 검증 |
|---|---|---|---|
| BE-AIT-01 | 모듈 skeleton과 Modulith 검증 추가 | 없음 | `ApplicationModules.verify()` 통과 |
| BE-AIT-02 | Toss external identity domain 추가 | BE-AIT-01 | domain BehaviorSpec 통과 |
| BE-AIT-03 | Refresh token family 구현 | BE-AIT-01 | 재사용 탐지 테스트 통과 |
| BE-AIT-04 | JWT 발급·검증 구성 | BE-AIT-03 | 만료·위조 JWT 거부 |
| BE-AIT-05 | Apps in Toss mTLS RestClient 구성 | BE-AIT-01 | SSL bundle 설정 테스트 |
| BE-AIT-06 | Toss token exchange client | BE-AIT-05 | fake server 계약 테스트 |
| BE-AIT-07 | Toss user info client | BE-AIT-06 | 암호화 응답 처리 테스트 |
| BE-AIT-08 | Toss login use case | BE-AIT-02~07 | login integration test |
| BE-AIT-09 | Auth API와 Problem Details | BE-AIT-08 | MockMvc test |
| BE-AIT-10 | Guest session API | BE-AIT-01 | token hash·scope test |
| BE-AIT-11 | Invitation token과 공유 metadata | BE-AIT-10 | 재발급·폐기 test |
| BE-AIT-12 | Payment request 수동 상태 전이 | BE-AIT-01 | 상태 전이 test |
| BE-AIT-13 | OpenAPI 문서와 contract test | API 완료 후 | Swagger annotation·contract 통과 |
| BE-AIT-14 | 로그·민감정보 검증 | 전 task | 민감정보 로그 0건 |
| BE-AIT-15 | Infra secret wiring | BE-AIT-05 | 로컬·Cloud Run 설정 검증 |

## 3. BE-AIT-01 Modulith Skeleton

목표:

- `member`, `settlement`, `support` 모듈의 패키지 경계를 만든다.
- `@ApplicationModule(allowedDependencies = [...])`를 명시한다.
- CI에서 Spring Modulith 검증을 실행한다.

테스트 먼저:

- `ApplicationModules.of(PaycutApplication::class.java).verify()` 테스트를 추가한다.
- 다른 모듈의 `internal` 접근이 있으면 실패하는 구조를 확인한다.

구현:

- `member/package-info.kt`
- `settlement/package-info.kt`
- `support/package-info.kt`
- Modulith dependency 추가가 필요하면 `build.gradle.kts`에 추가한다.

검증:

- `./gradlew test`
- Modulith verify 통과

## 4. BE-AIT-02 Toss External Identity Domain

목표:

- 토스 사용자 불변 식별자를 Paycut 회원에 연결한다.

테스트 먼저:

- given 토스 식별자가 처음 들어오면 when 로그인 처리 then 새 회원과 external identity가 생성된다.
- given 기존 토스 식별자가 있으면 when 로그인 처리 then 기존 회원이 반환된다.
- given 같은 providerSubject를 다른 회원에 연결하려 하면 then 충돌 예외가 발생한다.

구현:

- `Member`
- `ExternalIdentity`
- `ExternalIdentityProvider.TOSS`
- `MemberRepository`
- `ExternalIdentityRepository`
- `MemberId`, `ExternalIdentityId` TSID wrapper

검증:

- DB unique constraint: `(provider, providerSubject)`
- providerSubject, 토스 token, 인가 코드는 로그에 남기지 않는다.

## 5. BE-AIT-03 Refresh Token Family

목표:

- Paycut refresh token 회전과 재사용 탐지를 구현한다.

테스트 먼저:

- given 활성 refresh token when refresh then 기존 token은 폐기되고 새 token이 발급된다.
- given 폐기된 token when 재사용 then 같은 family의 활성 token이 모두 폐기된다.
- given 만료 token when refresh then 인증 실패가 반환된다.

구현:

- `RefreshTokenFamily`
- refresh token hash 저장
- token family revoke
- `Clock` 주입

검증:

- 원본 refresh token DB 저장 없음
- 원본 refresh token 로그 없음
- 동시 refresh 충돌 처리

## 6. BE-AIT-04 JWT 발급·검증

목표:

- Paycut access JWT를 발급하고 Spring Security Resource Server로 검증한다.

테스트 먼저:

- given 로그인 성공 when access token 사용 then 보호 API가 성공한다.
- given 만료 token when 보호 API 호출 then 401이 반환된다.
- given 잘못된 audience token when 보호 API 호출 then 401이 반환된다.

구현:

- `JwtIssuer`
- `SecurityConfig`
- `JwtEncoder`, `JwtDecoder`
- role claim mapping

검증:

- `OncePerRequestFilter`로 자체 JWT 필터를 만들지 않는다.
- JWT private key는 Secret Manager 또는 환경별 secret source에서 주입한다.

## 7. BE-AIT-05 Apps in Toss mTLS RestClient

목표:

- 앱인토스 서버 API 호출용 mTLS `RestClient`를 구성한다.

테스트 먼저:

- given SSL bundle 설정 누락 when Toss client bean 생성 then fail-fast한다.
- given sandbox referrer when token exchange then sandbox endpoint 또는 sandbox 설정을 사용한다.

구현:

- `TossLoginProperties`
- `TossRestClientConfiguration`
- Spring SSL bundle 설정
- connect/read timeout
- correlation ID header propagation

검증:

- 인증서, private key, client secret 로그 없음
- timeout이 무제한이 아님
- 장애 시 원인 보존한 system exception으로 변환

## 8. BE-AIT-06 Toss Token Exchange Client

목표:

- `authorizationCode`와 `referrer`를 Apps in Toss token API로 교환한다.

테스트 먼저:

- given 정상 authorizationCode when token exchange then access token result를 반환한다.
- given 만료·재사용 code when token exchange then business exception으로 변환한다.
- given mTLS 인증 실패 when token exchange then system exception으로 변환한다.
- given timeout when token exchange then system exception으로 변환하고 재시도 정책을 따르지 않는다.

구현:

- `TossTokenExchangeClient`
- request/response DTO
- error response mapper

검증:

- authorizationCode는 INFO/WARN/ERROR 로그에 남지 않는다.
- 4xx는 다른 provider fallback을 시도하지 않는다.

## 9. BE-AIT-07 Toss User Info Client

목표:

- 토스 사용자 정보를 조회하고 Paycut external identity로 정규화한다.

테스트 먼저:

- given 정상 token when user info 조회 then providerSubject가 반환된다.
- given 암호화 응답 when 복호화 then 필요한 식별자만 domain result로 반환된다.
- given 복호화 실패 when user info 조회 then system exception으로 변환한다.

구현:

- `TossUserInfoClient`
- 응답 복호화 adapter
- `TossUserProfile`

검증:

- 사용자 정보 원문 응답 로그 없음
- 저장 필드는 providerSubject와 최소 consent metadata만 포함

## 10. BE-AIT-08 Toss Login Use Case

목표:

- 토스 인가 코드를 Paycut session으로 교환한다.

테스트 먼저:

- given 최초 토스 사용자 when login then 회원 생성, refresh cookie, access JWT 발급
- given 기존 토스 사용자 when login then 기존 회원 session 발급
- given invalid authorizationCode when login then Problem Details `TOSS_AUTH_CODE_INVALID`
- given Toss API 장애 when login then 503 Problem Details

구현:

- `TossLoginCommand`
- `TossLoginResult`
- `AuthenticateWithTossService`
- transaction boundary

검증:

- 로그인 성공 로그는 한국어 구조화 로그로 작성하고 민감정보 제외
- 회원 생성과 external identity 생성은 같은 transaction에서 처리

## 11. BE-AIT-09 Auth API

목표:

- 앱인토스 프론트가 사용할 인증 API를 제공한다.

테스트 먼저:

- `POST /api/v1/auth/toss/login` 정상 요청
- authorizationCode 누락 시 400
- referrer 값이 허용 범위를 벗어나면 400
- refresh cookie 없이 `/api/v1/auth/token` 호출 시 401
- logout은 idempotent

구현:

- `TossAuthApi`
- `TossAuthController`
- request DTO nullable field + Bean Validation
- response DTO companion `from`
- Swagger annotation은 `*Api` interface에만 작성

검증:

- OpenAPI에 200, 400, 401, 403, 500, 503 응답이 문서화된다.
- RFC 9457 Problem Details 형식을 따른다.

## 12. BE-AIT-10 Guest Session API

목표:

- 개인 invitation token을 guest session으로 교환한다.

테스트 먼저:

- given 유효 token when session exchange then participant scope session 발급
- given 폐기 token when exchange then `INVITATION_REVOKED`
- given 만료 token when exchange then `INVITATION_EXPIRED`
- given 다른 participant API 접근 when guest session 사용 then 403

구현:

- `GuestSession`
- `GuestSessionIssuer`
- invitation token hash lookup
- guest role mapping

검증:

- raw token DB 저장 없음
- URL token logging masking
- guest session 만료 30분

## 13. BE-AIT-11 Invitation Token And Share Metadata

목표:

- 참여자별 raw invitation token과 공유용 metadata를 안전하게 제공한다.

테스트 먼저:

- given owner when invitation 발급 then raw token은 응답에 한 번 반환되고 DB에는 hash만 저장된다.
- given 재발급 when 기존 token 사용 then 실패한다.
- given removed participant when invitation 발급 then 실패한다.
- given non-owner when invitation 발급 then 403

구현:

- `IssueInvitationService`
- `RevokeInvitationService`
- share metadata result: settlement title, participant displayName, path

검증:

- 백엔드는 `getTossShareLink()`를 호출하지 않는다.
- 백엔드는 토스 공유 링크가 아니라 미니앱 내부 경로와 raw token만 제공한다.
- 전체 계좌번호는 공유 metadata에 포함하지 않는다.

## 14. BE-AIT-12 Payment Request Manual State

목표:

- 수동 송금 보고와 생성자 입금 확인을 유지한다.

테스트 먼저:

- given FINALIZED when payment requests 생성 then 생성자를 제외한 payable participant마다 한 건 생성
- given participant when sent report then PENDING에서 SENT_REPORTED
- given owner when received then PENDING 또는 SENT_REPORTED에서 RECEIVED
- given all received when 마지막 received then settlement COMPLETED
- given received request when participant cancels sent then `PAYMENT_REQUEST_ALREADY_RECEIVED`
- given sent or received exists when reopen then 차단

구현:

- `PaymentRequest`
- `PaymentRequestStatus`
- `ReportSentService`
- `ConfirmReceivedService`
- `PaymentRequestQueryService`

검증:

- 자동 입금 확인 source, external transaction id, Toss payment history 조회 코드가 없다.
- 상태명과 응답 문구가 자동 확인처럼 오해되지 않는다.

## 15. BE-AIT-13 OpenAPI And Contract Tests

목표:

- 앱인토스 프론트와 협업 가능한 API contract를 고정한다.

테스트 먼저:

- OpenAPI JSON 생성 테스트
- 필수 endpoint 존재 검증
- 오류 example이 RFC 9457 Problem Details 형식인지 검증

구현:

- `*Api` interface Swagger annotation
- request/response schema examples
- security scheme

검증:

- API prefix는 `/api/v1`
- Swagger UI는 `/docs`
- 성공 응답과 실제 발생 가능한 400, 401, 403, 404, 409, 422, 429, 500, 503 문서화

## 16. BE-AIT-14 Logging And Sensitive Data Audit

목표:

- 민감정보가 로그에 남지 않도록 한다.

검증 목록:

- authorizationCode
- Toss access token
- Toss refresh token
- Paycut refresh token 원문
- invitation raw token
- 계좌번호 전체
- 계좌 예금주 이름
- 영수증 OCR 원문
- OAuth/API secret
- mTLS private key

테스트:

- 주요 인증 실패와 초대 실패 시 로그 capture test를 작성한다.
- 구조화 로그 key가 한국어 메시지와 correlation ID를 포함하는지 확인한다.

완료 조건:

- 민감정보 로그 0건
- INFO는 로그인 성공, 회원 생성, 정산 상태 전이 같은 key event만 남긴다.
- WARN은 인증 실패, 권한 거부, 외부 API recoverable failure에 사용한다.
- ERROR는 운영자 확인이 필요한 failure에만 사용한다.

## 17. BE-AIT-15 Infra Secret Wiring

목표:

- 로컬, 테스트, 운영 환경에서 secret과 인증서를 안전하게 주입한다.

구현:

- `application.yaml`에 property shape 정의
- local profile은 dummy/fake Toss client 사용 가능
- production은 Secret Manager에서 값 주입
- Cloud Run service account 권한 최소화
- Terraform secret binding

검증:

- secret 누락 시 애플리케이션이 fail-fast한다.
- 운영 로그에 secret value가 출력되지 않는다.
- 테스트에서는 실제 Toss API를 호출하지 않는다.

## 18. Final Backend Verification

완료 전 실행:

- `./gradlew test`
- Modulith verify
- OpenAPI contract test
- 인증·게스트·송금 요청 통합 테스트
- 민감정보 로그 audit
- 수동 API smoke test

완료 보고에 포함할 내용:

- 변경 파일
- 통과한 테스트
- 실행하지 못한 테스트와 이유
- 앱인토스 공식 문서 참고 항목
- 남은 정책 확인 사항

## 19. References

- [앱인토스 토스 로그인](https://developers-apps-in-toss.toss.im/login/develop.html)
- [앱인토스 WebView SDK](https://developers-apps-in-toss.toss.im/tutorials/webview.html)
- [앱인토스 비게임 출시 가이드](https://developers-apps-in-toss.toss.im/checklist/app-nongame.html)
- [Spring Boot RestClient](https://docs.spring.io/spring-boot/reference/io/rest-client.html)
- [Spring Security Resource Server JWT](https://docs.spring.io/spring-security/reference/7.0/servlet/oauth2/resource-server/jwt.html)
