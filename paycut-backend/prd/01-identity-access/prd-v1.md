# 인증·인가 PRD v1

- 문서 버전: v1
- 상위 문서: [제품 PRD](../00-product/prd-v1.md)

## 1. Summary

이 문서는 카카오 OIDC 로그인, 페이컷 자체 토큰, 회원과 게스트의 권한을 정의한다. 표준 인증과 보안 방어는 Spring Security에 맡기고, 페이컷은 회원 매핑과 토큰 생명주기만 구현한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 보안·백엔드 책임자 | 1인 개발자 | 인증 설계, 키 관리, 권한 검증, 사고 대응 |
| 외부 인증 제공자 | Kakao Developers | OIDC 인가, ID Token, 공개키 제공 |

## 3. Background

OAuth 2.0은 권한 위임 표준이고 OIDC는 그 위에서 사용자 인증 규칙을 추가한다. 페이컷은 카카오 Authorization Code 흐름과 OIDC ID Token을 사용해 사용자를 식별한다. 카카오 access token을 페이컷 API 인증에 재사용하지 않는다.

자체 필터로 인증을 구현하면 필터 순서, 보안 컨텍스트, 예외 변환, CSRF, 세션 고정 공격 같은 요소를 빠뜨릴 위험이 크다. Spring Security의 표준 필터 체인을 사용하고 필요한 지점만 확장한다.

참고 자료:

- [카카오 로그인 REST API](https://developers.kakao.com/docs/ko/kakaologin/rest-api)
- [카카오 OIDC](https://developers.kakao.com/docs/ko/kakaologin/utilize)
- [Spring Security JWT](https://docs.spring.io/spring-security/reference/7.0/servlet/oauth2/resource-server/jwt.html)

## 4. Objective

### 목표

- 카카오 계정으로 안전하게 로그인하고 페이컷 회원을 복구한다.
- 탈취된 access token의 유효 시간을 짧게 제한한다.
- refresh token을 회전해 재사용 공격을 탐지한다.
- 회원, 편집자, 개인 링크 게스트가 허용된 데이터만 다룬다.

### Key Results

- 인증이 필요한 API의 미인증 접근 차단률 100%
- 만료·위조 JWT 수락 0건
- 회전된 refresh token 재사용 탐지율 100%
- 원본 refresh token과 초대 토큰 로그 노출 0건
- 인증 통합 테스트의 필수 시나리오 통과율 100%

## 5. Market Segments

- 정산을 생성하고 히스토리를 보관하는 카카오 회원
- 링크로 접근해 자신의 정산만 확인하는 비회원 참여자
- 생성자가 공동 편집 권한을 준 로그인 회원

## 6. Value Propositions

- 생성자는 별도 비밀번호 없이 로그인하고 정산 소유권을 복구한다.
- 참여자는 회원가입 없이 개인 보안 링크로 접근한다.
- 서비스는 카카오 비밀번호를 다루지 않는다.
- 권한 변경과 토큰 폐기가 즉시 반영된다.

## 7. Solution

### 7.1 Login Flow

1. 웹이 `GET /api/v1/auth/kakao/authorize`로 이동한다.
2. Spring Security가 state, nonce, PKCE를 만들고 카카오 인가 화면으로 보낸다.
3. 카카오가 등록된 callback으로 authorization code를 전달한다.
4. Spring Security OAuth2 Client가 code를 token으로 교환한다.
5. OIDC Provider가 ID Token 서명, issuer, audience, nonce, 만료를 검증한다.
6. 페이컷이 `issuer + subject`로 회원을 조회하거나 생성한다.
7. 서버가 refresh token을 HttpOnly 쿠키로 설정하고 프론트 경로로 이동한다.
8. 웹이 refresh endpoint를 호출해 access JWT를 메모리에 받는다.
9. 이후 API는 `Authorization: Bearer` access JWT를 사용한다.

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
- 서버 저장: SHA-256 해시, 회원 ID, 만료 시각, 폐기 시각, 교체 토큰 ID, token family ID
- 정책: 사용 시 기존 토큰을 폐기하고 새 토큰으로 교체
- 재사용: 폐기된 토큰이 다시 제출되면 같은 family의 활성 토큰을 모두 폐기

### 7.3 Spring Security Deep Dive Boundary

| 책임 | 담당 |
|---|---|
| OAuth redirect, state, nonce, callback filter | Spring Security OAuth2 Client |
| ID Token 검증과 Authentication 생성 | Spring Security OIDC Provider |
| Bearer token 추출과 JWT 검증 | Spring Security Resource Server |
| SecurityContext 설정과 URL 권한 | Spring Security FilterChain |
| CSRF, CORS, 인증·인가 예외 변환 | Spring Security |
| 카카오 subject와 회원 매핑 | 페이컷 |
| access JWT 발급 | 페이컷 JwtEncoder adapter |
| refresh 회전·폐기·재사용 탐지 | 페이컷 authentication domain |
| 정산 소유자·편집자·게스트 리소스 권한 | 페이컷 authorization policy |

`OncePerRequestFilter`로 자체 JWT 필터를 만들지 않는다. Spring Resource Server와 `JwtDecoder`를 사용한다.

### 7.4 Authorization Roles

| 주체 | 권한 |
|---|---|
| MEMBER | 자신의 계좌와 정산 생성·조회 |
| SETTLEMENT_OWNER | 정산 전체 수정, 편집자 지정, 확정, 입금 확인, 삭제 |
| SETTLEMENT_EDITOR | OPEN 상태의 참여자·결제 내역·분배 수정 |
| GUEST_PARTICIPANT | 개인 금액 조회, 확인, 이의제기, 보냄 보고 |

역할 이름만으로 리소스 접근을 허용하지 않는다. 모든 정산 API는 현재 사용자와 정산의 관계를 함께 검증한다.

### 7.5 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| GET | `/api/v1/auth/kakao/authorize` | 카카오 로그인 시작 |
| POST | `/api/v1/auth/token` | refresh cookie로 access 발급 |
| POST | `/api/v1/auth/refresh` | refresh 회전과 access 재발급 |
| POST | `/api/v1/auth/logout` | 현재 refresh family 폐기 |
| GET | `/api/v1/me` | 현재 회원과 권한 조회 |
| POST | `/api/v1/guest/session` | 개인 링크 토큰을 단기 guest session으로 교환 |

웹의 token·logout endpoint는 CSRF token과 Origin 검증을 요구한다. 인증 실패는 RFC 9457 Problem Details 형식으로 응답한다.

### 7.6 Error Handling

- 카카오 로그인 취소: 로그인 화면으로 돌아가고 재시도 동작을 제공한다.
- state·nonce 불일치: 인증을 즉시 중단하고 WARN 보안 이벤트를 기록한다.
- 만료 access token: `401`과 표준 Bearer 오류를 반환한다.
- 권한 부족: 리소스 존재 여부를 과도하게 노출하지 않는 `403`을 반환한다.
- refresh 재사용: token family 전체 폐기 후 다시 로그인하도록 한다.
- 카카오 장애: 시스템 오류와 사용자 취소를 구분한다.

### 7.7 Assumptions

- 서비스 도메인과 `/api`가 same-site로 배포된다.
- 카카오 OIDC subject는 회원의 불변 외부 식별자로 사용할 수 있다.
- 닉네임 외 추가 개인정보는 필수 동의로 요구하지 않는다.
- 네이티브 앱에서는 refresh token을 OS secure storage에 저장하도록 별도 설계한다.

## 8. Release

### v1

카카오 OIDC, access JWT, refresh 회전, 로그아웃, 회원·편집자·게스트 권한을 제공한다.

### v2

- 네이티브 앱 PKCE와 app link callback
- 로그인 기기 목록과 원격 로그아웃
- 비정상 로그인 탐지와 사용자 알림
- JWT signing key 자동 회전과 JWKS 공개

### Acceptance Criteria

- 변조·만료·잘못된 audience JWT가 모두 거부된다.
- refresh token 한 번 사용 후 같은 원문을 재사용하면 family 전체가 폐기된다.
- 게스트는 다른 참여자와 생성자의 API를 조회할 수 없다.
- 편집자는 계좌 변경, 최종 확정, 정산 삭제를 할 수 없다.
- Swagger UI에 OAuth callback을 제외한 공개 API와 Bearer security scheme이 표시된다.
