# 앱인토스 전환 전체 Task 정의

- 작성일: 2026-07-20
- 기준 PRD: [제품 PRD v2](../prd/00-product/prd-v2.md)
- 상세 백엔드 task: [backend-app-in-toss-tasks.md](./backend-app-in-toss-tasks.md)
- 범위: Paycut을 일반 웹/PWA가 아니라 앱인토스 WebView 미니앱으로 출시하기 위한 제품, 디자인, 프론트, 백엔드, 인프라, 검수 작업

## 1. Success Criteria

- 앱인토스 콘솔에 Paycut 미니앱이 등록되고 샌드박스 앱에서 실행된다.
- 토스 로그인으로 Paycut 회원 session이 발급된다.
- 생성자가 정산 생성, 영수증 입력, 품목 분배, 확정, 공유를 완료한다.
- 참여자가 토스 공유 링크로 자신의 정산 화면을 열고 확인·이의제기·보냄 보고를 처리한다.
- 생성자가 입금 확인을 처리하고 모든 요청이 RECEIVED이면 정산이 COMPLETED가 된다.
- 앱인토스 비게임 출시 체크리스트, 보안 검증, OpenAPI 계약 검증, 핵심 도메인 테스트가 통과한다.

## 2. Non-Goals

- 토스 결제·송금 내역 자동 조회
- 서비스 내 송금 실행, 자금 보관, 자동 출금
- 여러 결제자와 최소 송금 계산
- 외부 웹/SSR 앱을 앱인토스 안에서 로드하는 우회 구조
- 프론트엔드 소스 코드를 이 백엔드 저장소에 추가

## 3. Task Overview

| ID | 영역 | Task | 산출물 | 검증 |
|---|---|---|---|---|
| AIT-01 | 제품 | 앱인토스 사전 문의 | 정책 문의 결과, 허용 범위 메모 | 정산 계산 보조·계좌 복사·수동 입금 확인이 심사 가능함 |
| AIT-02 | 제품 | PRD v2 확정 | v2 PRD 문서 | v1 대비 변경점과 non-goal이 명확함 |
| AIT-03 | 디자인 | 핵심 화면 재설계 | 앱빌더 또는 Figma TDS 시안 | 모바일 토스 앱 화면에서 CTA와 상태가 명확함 |
| AIT-04 | 프론트 | WebView SDK 2.x 적용 | `@apps-in-toss/web-framework`, `granite.config.ts`, `ait build` | 샌드박스 앱에서 미니앱 실행 |
| AIT-05 | 프론트 | 토스 로그인 UX | `appLogin()` 호출과 백엔드 login API 연동 | Paycut session 발급과 재진입 복구 |
| AIT-06 | 백엔드 | Toss login backend | 회원 매핑, mTLS client, token 발급 API | 인증 통합 테스트 통과 |
| AIT-07 | 프론트/백엔드 | 초대·공유 딥링크 | `intoss://{appName}/i/{token}` 경로, guest session | 토스 공유 링크로 개인 화면 진입 |
| AIT-08 | 백엔드 | 송금 요청 범위 고정 | 수동 입금 확인 유지, 자동 대조 보류 문서화 | 자동 대조 API·상태가 없음 |
| AIT-09 | 인프라 | Secret·인증서 관리 | Secret Manager, Cloud Run env, mTLS 설정 | 인증서 없이 Toss API 호출 실패 |
| AIT-10 | QA | 앱인토스 샌드박스 테스트 | QR 테스트 기록, 회귀 테스트 결과 | iOS/Android 샌드박스 통과 |
| AIT-11 | 출시 | 검수 요청 | `.ait` 번들, 체크리스트, 정책 답변 | 검수 제출 가능 상태 |

## 4. Phase 1: Product And Policy

### AIT-01 앱인토스 사전 문의

구현 전 확인할 질문:

- Paycut이 "정산 계산 보조, 계좌 복사, 수동 입금 확인" 서비스로 비게임 미니앱 출시 가능한가?
- 정산, 송금, 계좌번호 노출 문구에서 금지되는 표현이 있는가?
- 참여자 화면에서 은행명, 전체 계좌번호, 예금주, 송금액을 표시해도 되는가?
- 토스 결제·송금 내역 자동 조회 API가 Paycut use case에 제공되는가?
- 앱 내 공유 메시지에 금액과 계좌 일부 정보를 포함해도 되는가?

완료 조건:

- 정책 답변을 `tasks/` 또는 별도 의사결정 문서에 기록한다.
- 자동 입금 대조 가능 여부를 "가능", "불가", "추가 계약 필요" 중 하나로 확정한다.
- "추가 계약 필요"이면 v2 범위에서 제외하고 v3 후보로 유지한다.

### AIT-02 PRD v2 확정

완료 조건:

- [prd/00-product/prd-v2.md](../prd/00-product/prd-v2.md)가 현재 제품 기준이다.
- [prd/01-identity-access/prd-v2.md](../prd/01-identity-access/prd-v2.md)가 토스 로그인 기준이다.
- [prd/06-participant-invitation/prd-v2.md](../prd/06-participant-invitation/prd-v2.md)가 앱인토스 공유 기준이다.
- [prd/09-payment-request/prd-v2.md](../prd/09-payment-request/prd-v2.md)가 수동 입금 확인 기준이다.
- `prd/README.md`가 v2 문서를 현재 기준으로 연결한다.

## 5. Phase 2: Design

### AIT-03 핵심 화면 재설계

디자인 대상 화면:

- 미니앱 첫 진입과 로그인
- 정산 목록과 생성 시작
- 정산 주제 생성
- 참여자 명단 편집
- 영수증 OCR 업로드와 수기 입력
- 품목 검토와 총액 검증
- 품목별 분배 설정
- 참여자별 계산 결과
- 참여자별 공유 링크 생성
- 참여자 개인 계산 확인
- 이의제기
- 송금 요청
- 보냈어요
- 생성자 입금 확인
- 완료 정산 히스토리

디자인 원칙:

- 앱빌더 또는 Figma TDS UI Kit을 우선 사용한다.
- `.pen` 파일은 내부 설계 보조로만 사용하고 공식 산출물로 간주하지 않는다.
- 화면은 모바일 단일 column 흐름으로 구성한다.
- 주요 CTA는 화면 하단에 고정하거나 TDS 패턴에 맞춘다.
- "자동 송금", "자동 입금 확인"처럼 기능 범위를 오해시키는 문구를 사용하지 않는다.
- 참여자 화면에서 계좌번호 노출 전 개인 링크 또는 guest session이 유효해야 한다.

완료 조건:

- 앱빌더 또는 Figma에서 핵심 end-to-end prototype을 확인했다.
- 개발자에게 전달할 화면별 상태, API dependency, empty/loading/error 상태가 정리됐다.
- 앱인토스 UX writing과 비게임 체크리스트에 어긋나는 문구가 없다.

## 6. Phase 3: Frontend

### AIT-04 WebView SDK 2.x 적용

구현:

- 기존 프론트 프로젝트에 `@apps-in-toss/web-framework` 2.x를 적용한다.
- `@toss/tds-mobile`을 적용한다.
- `granite.config.ts`의 `appName`, `displayName`, `icon`, `brand`, `web.host`, `web.port`, build command를 콘솔과 맞춘다.
- `ait build`로 `.ait` 번들을 만든다.
- CSR 또는 SSG 구조를 유지하고 SSR 의존을 제거한다.

검증:

- 로컬 dev server를 샌드박스 앱에서 열 수 있다.
- `.ait` 번들이 생성된다.
- 번들 용량 제한을 넘지 않는다.
- `eval`, 외부 코드 실행, 외부 사이트로의 핵심 흐름 redirect가 없다.

### AIT-05 토스 로그인 UX

구현:

- 로그인 버튼 또는 초기 진입에서 `appLogin()`을 호출한다.
- `authorizationCode`, `referrer`를 `POST /api/v1/auth/toss/login`으로 보낸다.
- Paycut access token은 메모리에 보관한다.
- refresh token은 HttpOnly cookie 정책을 따른다.
- 로그인 실패, 취소, 재시도 UI를 제공한다.

검증:

- 샌드박스 앱에서 로그인 성공 후 `/api/v1/me`가 성공한다.
- 인가 코드가 localStorage, URL, 로그에 남지 않는다.
- 앱 재진입 시 필요한 session 복구 흐름이 동작한다.

### AIT-07 초대·공유 딥링크

구현:

- 백엔드가 참여자별 raw invitation token을 발급한다.
- 프론트가 `intoss://{appName}/i/{token}` 경로를 만든다.
- 프론트가 `getTossShareLink()`로 토스 공유 링크를 생성한다.
- `share()`로 공유 메시지를 전송한다.
- 출시 전에는 QR 테스트 스킴과 `_deploymentId`로 경로를 검증한다.

검증:

- 공유 링크를 받은 참여자가 자신의 화면으로 바로 진입한다.
- 재발급한 링크만 유효하고 이전 링크는 실패한다.
- 공유 메시지에 전체 계좌번호와 출시 전 테스트 스킴이 포함되지 않는다.

## 7. Phase 4: Backend

백엔드 상세 작업은 [backend-app-in-toss-tasks.md](./backend-app-in-toss-tasks.md)를 따른다.

요약:

- `member` 모듈에 Toss external identity와 login use case를 추가한다.
- `member/internal/infrastructure`에 Apps in Toss API client를 둔다.
- `support`에는 SSL bundle, Problem Details, correlation ID 등 기술 공통만 둔다.
- `settlement` 모듈은 invitation과 payment request 도메인 흐름을 유지한다.
- 자동 입금 대조는 구현하지 않는다.

## 8. Phase 5: Infrastructure

### AIT-09 Secret·인증서 관리

구현:

- Toss API client ID, client secret이 있다면 Secret Manager에 저장한다.
- mTLS client certificate과 private key를 Secret Manager에 저장한다.
- Cloud Run runtime service account에 필요한 secret 접근 권한만 부여한다.
- 환경별 sandbox/default 설정을 분리한다.

검증:

- 로컬·테스트·운영에서 secret source가 분리된다.
- 인증서 없이 Toss API token exchange가 실패한다.
- 인증서와 secret 원문이 로그에 남지 않는다.

## 9. Phase 6: QA And Release

### AIT-10 앱인토스 샌드박스 테스트

시나리오:

- 첫 진입
- 토스 로그인 성공
- 로그인 취소
- 정산 생성
- OCR 실패 후 수기 입력
- 참여자 추가
- 분배 계산
- 공유 링크 생성
- 참여자 링크 열람
- 확인
- 이의제기
- 정산 확정
- 보냈어요
- 입금 확인
- 전체 완료
- 링크 재발급 후 기존 링크 실패
- access token 만료와 refresh
- refresh 재사용 탐지

검증:

- iOS 샌드박스 앱에서 통과한다.
- Android 샌드박스 앱에서 통과한다.
- 핵심 화면 반응이 2초 이상 지연되지 않는다.
- 로그에 민감정보가 없다.
- OpenAPI contract test가 통과한다.

### AIT-11 검수 요청

산출물:

- `.ait` 번들
- 앱 아이콘과 앱 정보
- 개인정보 처리방침
- 서비스 이용약관
- 앱인토스 비게임 출시 체크리스트
- 정책 사전 문의 답변
- 테스트 결과

완료 조건:

- 콘솔에서 검수 요청을 제출할 수 있다.
- 반려 가능성이 있는 금융·송금 관련 문구가 검토됐다.

## 10. References

- [앱인토스 WebView SDK](https://developers-apps-in-toss.toss.im/tutorials/webview.html)
- [앱인토스 토스 로그인](https://developers-apps-in-toss.toss.im/login/develop.html)
- [앱인토스 비게임 출시 가이드](https://developers-apps-in-toss.toss.im/checklist/app-nongame.html)
- [앱인토스 토스앱 공유 링크](https://developers-apps-in-toss.toss.im/bedrock/reference/framework/%EA%B3%B5%EC%9C%A0/getTossShareLink.html)
- [앱인토스 디자인 도구](https://developers-apps-in-toss.toss.im/design/prepare/design.html)
- [앱인토스 SDK 2.x 마이그레이션](https://developers-apps-in-toss.toss.im/bedrock/reference/framework/%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0/SDK2.0.1.html)
