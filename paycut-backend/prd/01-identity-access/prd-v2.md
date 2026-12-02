# 인증·인가 PRD v2

- 문서 버전: v2
- 상위 문서: [제품 PRD v2](../00-product/prd-v2.md)
- 이전 버전: [v1](./prd-v1.md)
- 변경 이유: 앱인토스 전환으로 생성자·회원 로그인 제공자를 Kakao OIDC에서 Toss Login으로 변경한다.
- 호환성: Paycut access JWT, refresh token 회전, guest session, 리소스 권한 모델은 유지한다.

## 1. Summary

이 문서는 앱인토스 토스 로그인, 페이컷 자체 토큰, 회원과 게스트의 권한을 정의한다. 토스 앱 인증 흐름은 앱인토스 SDK와 토스 로그인 API를 사용하고, 페이컷은 토스 사용자 식별자와 회원 매핑, Paycut token 생명주기만 구현한다.

토스 access token과 refresh token은 Paycut API 인증에 재사용하지 않는다. Paycut API는 Paycut이 발급한 access JWT와 refresh token만 신뢰한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 보안·백엔드 책임자 | 1인 개발자 | 인증 설계, mTLS, 키 관리, 권한 검증, 사고 대응 |
| 외부 인증 제공자 | Apps in Toss | 토스 로그인 인가 코드, 토큰 API, 사용자 정보 API |

## 3. Background

앱인토스 WebView 미니앱에서는 클라이언트가 SDK의 `appLogin()`으로 인가 코드를 받는다. 토큰 교환과 사용자 정보 조회는 반드시 서버에서 처리한다. 인가 코드는 일회성이며 유효 시간이 짧으므로 클라이언트에 장기간 저장하지 않는다.

앱인토스 로그인 토큰 발급 API는 mTLS 인증서가 필요하다. 백엔드는 인증서와 비밀키를 Secret Manager에 보관하고, Spring `RestClient`를 SSL bundle로 구성해 서버 간 호출을 수행한다.

참고 자료:

- [앱인토스 토스 로그인](https://developers-apps-in-toss.toss.im/login/develop.html)
- [앱인토스 SDK 2.x 마이그레이션](https://developers-apps-in-toss.toss.im/bedrock/reference/framework/%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0/SDK2.0.1.html)
- [Spring Security JWT](https://docs.spring.io/spring-security/reference/7.0/servlet/oauth2/resource-server/jwt.html)

## 4. Objective

### 목표

- 토스 계정으로 안전하게 로그인하고 페이컷 회원을 복구한다.
- 토스 인가 코드와 토스 token을 클라이언트와 로그에 남기지 않는다.
- 탈취된 Paycut access token의 유효 시간을 짧게 제한한다.
- refresh token을 회전해 재사용 공격을 탐지한다.
- 회원, 편집자, 개인 링크 게스트가 허용된 데이터만 다룬다.

### Key Results

- 토스 로그인 시작 대비 Paycut session 발급 성공률 95% 이상
- 인증이 필요한 API의 미인증 접근 차단률 100%
- 만료·위조 JWT 수락 0건
- 회전된 refresh token 재사용 탐지율 100%
- 원본 refresh token, 초대 토큰, 토스 인가 코드 로그 노출 0건
- 인증 통합 테스트의 필수 시나리오 통과율 100%

## 5. Market Segments

- 정산을 생성하고 히스토리를 보관하는 토스 로그인 회원
- 토스 공유 링크로 접근해 자신의 정산만 확인하는 참여자
- 생성자가 공동 편집 권한을 준 로그인 회원

## 6. Value Propositions

- 생성자는 별도 Paycut 비밀번호 없이 토스 앱 안에서 로그인한다.
- 참여자는 Paycut 회원가입 없이 개인 보안 링크로 접근한다.
- 서비스는 토스 비밀번호와 토스 앱 인증 수단을 다루지 않는다.
- 권한 변경과 token 폐기가 즉시 반영된다.

## 7. Solution

### 7.1 Login Flow

1. 미니앱이 `appLogin()`을 호출한다.
2. 토스 앱 인증 흐름이 성공하면 `authorizationCode`와 `referrer`가 반환된다.
3. 미니앱이 `POST /api/v1/auth/toss/login`으로 `authorizationCode`와 `referrer`를 전달한다.
4. 백엔드가 mTLS로 앱인토스 토큰 API를 호출해 토스 access token을 발급받는다.
5. 백엔드가 토스 사용자 정보 API를 호출해 Paycut 외부 식별자를 얻는다.
6. Paycut이 `provider = TOSS`, `providerSubject`로 회원을 조회하거나 생성한다.
7. 백엔드가 Paycut refresh token을 HttpOnly cookie로 설정하고 access JWT를 반환한다.
8. 이후 API는 `Authorization: Bearer` Paycut access JWT를 사용한다.

토스 access token과 사용자 정보 응답은 회원 매핑에 필요한 최소 시간만 메모리에서 사용하고 저장하지 않는다. 저장이 필요한 값은 토스 사용자 불변 식별자와 필요한 동의 상태뿐이다.

### 7.2 Token Policy

#### Access Token

- 형식: JWT
- 서명: RS256
- 만료: 발급 후 15분
- 필수 claim: `iss`, `sub`, `aud`, `iat`, `exp`, `jti`, `roles`
- 저장 위치: 브라우저 메모리
- 금지 위치: localStorage, URL query, 로그

#### Refresh Token

- 형식: 256-bit 이상의 암호학적 난수 opaque token
- 만료: 발급 후 30일
- 클라이언트 저장: `HttpOnly`, `Secure`, `SameSite=Lax` cookie
- 서버 저장: SHA-256 hash, 회원 ID, 만료 시각, 폐기 시각, 교체 token ID, token family ID
- 정책: 사용 시 기존 token을 폐기하고 새 token으로 교체
- 재사용: 폐기된 token이 다시 제출되면 같은 family의 활성 token을 모두 폐기

### 7.3 External Identity

| 필드 | 규칙 |
|---|---|
| provider | `TOSS` |
| providerSubject | 토스 사용자 불변 식별자 |
| firstSeenAt | 최초 연결 시각 |
| lastLoginAt | 마지막 로그인 성공 시각 |
| consentVersion | 토스 로그인 약관 동의 버전이 제공될 때 저장 |

기존 Kakao provider는 앱인토스 v2의 필수 범위가 아니다. 외부 웹 fallback을 유지하기로 별도 결정하기 전까지 신규 구현하지 않는다.

### 7.4 Spring Security Boundary

| 책임 | 담당 |
|---|---|
| `appLogin()` 호출과 인가 코드 획득 | 앱인토스 SDK |
| 인가 코드 전달 | 프론트 미니앱 |
| 토큰 교환과 사용자 정보 조회 | Paycut 백엔드 |
| mTLS 인증서 적용 | Paycut 백엔드 인프라 |
| Bearer token 추출과 JWT 검증 | Spring Security Resource Server |
| SecurityContext 설정과 URL 권한 | Spring Security FilterChain |
| CSRF, CORS, 인증·인가 예외 변환 | Spring Security |
| 토스 식별자와 회원 매핑 | Paycut member module |
| access JWT 발급 | Paycut JwtEncoder adapter |
| refresh 회전·폐기·재사용 탐지 | Paycut authentication domain |
| 정산 소유자·편집자·게스트 리소스 권한 | Paycut authorization policy |

`OncePerRequestFilter`로 자체 JWT 필터를 만들지 않는다. Spring Resource Server와 `JwtDecoder`를 사용한다.

### 7.5 Authorization Roles

| 주체 | 권한 |
|---|---|
| MEMBER | 자신의 계좌와 정산 생성·조회 |
| SETTLEMENT_OWNER | 정산 전체 수정, 편집자 지정, 확정, 입금 확인, 삭제 |
| SETTLEMENT_EDITOR | OPEN 상태의 참여자·결제 내역·분배 수정 |
| GUEST_PARTICIPANT | 개인 금액 조회, 확인, 이의제기, 보냄 보고 |

역할 이름만으로 리소스 접근을 허용하지 않는다. 모든 정산 API는 현재 사용자와 정산의 관계를 함께 검증한다.

### 7.6 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| POST | `/api/v1/auth/toss/login` | 토스 인가 코드를 Paycut session으로 교환 |
| POST | `/api/v1/auth/token` | refresh cookie로 access 발급 |
| POST | `/api/v1/auth/refresh` | refresh 회전과 access 재발급 |
| POST | `/api/v1/auth/logout` | 현재 refresh family 폐기 |
| GET | `/api/v1/me` | 현재 회원과 권한 조회 |
| POST | `/api/v1/guest/session` | 개인 링크 token을 단기 guest session으로 교환 |

웹의 token·logout endpoint는 CSRF token과 Origin 검증을 요구한다. 인증 실패는 RFC 9457 Problem Details 형식으로 응답한다.

### 7.7 Error Handling

- 토스 로그인 취소: 미니앱 로그인 화면으로 돌아가고 재시도 동작을 제공한다.
- 만료·재사용 인가 코드: `TOSS_AUTH_CODE_INVALID`
- 앱인토스 token API 인증 실패: `TOSS_LOGIN_CLIENT_AUTH_FAILED`
- 앱인토스 API 장애: 시스템 오류와 사용자 취소를 구분한다.
- 만료 access token: `401`과 표준 Bearer 오류를 반환한다.
- 권한 부족: 리소스 존재 여부를 과도하게 노출하지 않는 `403`을 반환한다.
- refresh 재사용: token family 전체 폐기 후 다시 로그인하도록 한다.

### 7.8 Assumptions

- 미니앱은 토스 앱 또는 샌드박스 앱에서 실행된다.
- 토스 사용자 불변 식별자는 Paycut 회원의 외부 식별자로 사용할 수 있다.
- 앱인토스 API 호출에 필요한 mTLS 인증서는 콘솔 또는 파트너 지원 채널에서 발급받는다.
- 닉네임 외 추가 개인정보는 필수 동의로 요구하지 않는다.

## 8. Release

### v2

토스 로그인, Paycut access JWT, refresh 회전, 로그아웃, 회원·편집자·게스트 권한을 제공한다.

### v3 후보

- 외부 웹 fallback을 위한 Kakao OIDC 병행
- 로그인 기기 목록과 원격 로그아웃
- 비정상 로그인 탐지와 사용자 알림
- JWT signing key 자동 회전과 JWKS 공개

### Acceptance Criteria

- 토스 인가 코드는 한 번만 사용할 수 있고 서버 로그에 남지 않는다.
- 앱인토스 token API 호출은 mTLS 인증서 없이 성공하지 않는다.
- 변조·만료·잘못된 audience JWT가 모두 거부된다.
- refresh token 한 번 사용 후 같은 원문을 재사용하면 family 전체가 폐기된다.
- 게스트는 다른 참여자와 생성자의 API를 조회할 수 없다.
- 편집자는 계좌 변경, 최종 확정, 정산 삭제를 할 수 없다.
- Swagger UI에 Toss login endpoint와 Bearer security scheme이 표시된다.
