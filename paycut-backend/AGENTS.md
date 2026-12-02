# Paycut Project Instructions

이 문서는 페이컷 저장소의 코드, 테스트, 문서 작업에 적용한다. 상위 지침과 충돌하면 상위 지침을 따른다.

## Architecture

- Spring Modulith 기반 모듈러 모놀리스로 구성하고 최상위 업무 모듈은 독립적인 business capability를 기준으로 나눈다.
- 각 업무 모듈의 루트 패키지에는 다른 모듈이 사용할 command·query·result·event만 공개 계약으로 둔다. 나머지는 `internal/api`, `internal/application`, `internal/domain`, `internal/infrastructure`로 나눈다.
- 중앙 `api` 모듈을 두지 않고 각 업무 모듈이 자신의 HTTP API를 소유한다. API Gateway는 실제 독립 서비스가 생길 때만 도입한다.
- 모듈 간 의존성은 명시적이고 단방향이어야 한다. 순환 의존성과 다른 모듈의 `internal` 참조를 금지한다.
- 공통 모듈에는 Problem Details, correlation ID, JPA auditing같이 도메인 의미가 없는 기술 공통만 둔다. 도메인 모델, repository, business service는 두지 않는다.
- JPA entity가 도메인 객체 역할을 겸한다. 별도의 빈약한 도메인 모델을 중복 생성하지 않고, 비즈니스 행위와 불변식을 entity 안에 둔다.
- aggregate repository 계약은 `domain`에, Spring Data/JPA 구현은 `infrastructure`에 둔다. CLOVA·GCP처럼 실제 교체·fallback·test double이 필요한 외부 연동만 interface로 격리하며 전면적 port/adapter 구조는 도입하지 않는다.
- entity 사이 참조는 JPA 연관관계보다 ID 참조를 기본으로 한다. 참조 대상 존재와 접근 권한은 application service가 검증한다. DB FK 도입은 삭제·정합성 요구를 검토한 뒤 명시적으로 결정한다.
- 저장 시각은 `Instant` UTC와 MySQL `DATETIME(6)`을 사용한다. DB 비교가 필요한 값은 마이크로초 정밀도로 맞춘다.
- 마이크로서비스, Redis, 메시지 브로커는 실제 요구가 생기기 전까지 도입하지 않는다.
- 현재 모듈명·내부 영역·의존 방향은 `ARCHITECTURE.md`, 도메인 용어와 aggregate 경계는 `GLOSSARY.md`를 기준으로 한다.

### Spring Modulith Verification

- 구현 시점의 Spring Boot와 호환되는 안정 버전의 Spring Modulith BOM을 사용한다. 실제 적용 버전은 `build.gradle.kts`를 유일한 기준으로 한다.
- 각 모듈은 `@ApplicationModule(allowedDependencies = [...])`로 허용 의존성을 명시한다.
- `ApplicationModules.of(PaycutApplication::class.java).verify()`로 순환 의존, 다른 모듈 내부 접근, 허용하지 않은 의존성을 CI에서 차단한다.
- 모듈 기능 구현은 `@ApplicationModuleTest`로 해당 모듈만 격리하여 검증한다. 이벤트가 생기면 Modulith `Scenario`로 발행·소비 동작을 검증한다.
- runtime observability, actuator, event registry, broker는 실제 요구가 생기기 전까지 도입하지 않는다.

## Kotlin And Spring Conventions

- Java 25 가상 스레드를 blocking I/O에 사용한다. `synchronized`를 불필요하게 금지하지 않지만 임계 구역 안에서 DB, HTTP, 파일 I/O를 수행하지 않는다.
- 모든 Swagger annotation은 `*Api` interface에 둔다. controller는 `*Api`를 구현하고 HTTP mapping과 application service 위임만 담당한다.
- response DTO 변환은 companion object의 `from` factory를 사용한다. application service에서 response DTO를 직접 조립하지 않는다.
- request DTO는 nullable field와 `@field:NotNull`, `@field:NotBlank`, `@field:Positive` 등 Bean Validation을 사용한다. controller boundary에서 `requireNotNull`로 안전하게 변환하며 `!!`는 사용하지 않는다.
- 읽기와 쓰기 application service를 분리한다. transaction annotation은 service class 단위에 두고 읽기는 `readOnly = true`를 사용한다.
- `get*`은 반드시 존재하는 단건 조회, `find*`은 nullable·collection·page처럼 빈 결과가 정상인 조회에 사용한다.
- 목록이 작고 전체 건수가 필요하면 offset pagination을, 무한 스크롤과 큰 목록에는 keyset pagination을 사용한다. page size에는 명시적인 상한을 둔다.
- 여러 줄 문자열은 Kotlin text block `"""..."""`을 사용한다. 문자열 `+` 연결은 피한다.
- `BaseEntity`는 `@MappedSuperclass`와 JPA auditing을 사용한다. `createdAt`, `updatedAt`은 `Instant`와 `EPOCH` 초기값을 사용하고 외부 변경을 막는다.
- 약어보다 온전한 도메인 용어를 사용한다. 단일 사용을 위한 추상화와 미래를 가정한 확장 지점을 만들지 않는다.

## API And Swagger

- API prefix는 `/api/v1`이다.
- Swagger UI는 `/docs`에 제공한다.
- endpoint마다 성공 응답과 실제 발생 가능한 400, 401, 403, 404, 409, 410, 422, 429, 500, 503 응답을 `@ApiResponses`로 문서화한다.
- request와 response field에는 `@field:Schema`로 description과 현실적인 example을 작성한다.
- 오류는 RFC 9457 Problem Details를 사용하고 `code`, `message`, `correlationId` 확장 field를 포함한다. Swagger example도 실제 오류 형태와 같아야 한다.
- API 동작을 바꾸면 Swagger annotation과 OpenAPI contract test를 함께 수정한다.

## Domain And Data Rules

- aggregate root만 repository를 가지고 child entity는 root의 business method로만 변경한다. 같은 모듈의 여러 aggregate를 함께 변경할 때는 application service가 transaction을 조정한다.
- 도메인 불변식은 생성자와 행위 method에서 fail-fast로 검증한다.
- 외부 입력은 controller boundary의 Bean Validation과 application command 생성 시 검증한다. 내부 코드는 이미 검증된 불변식을 신뢰한다.
- application command는 use case 경계의 입력이며 domain entity가 HTTP request나 application command 타입에 의존하지 않는다.
- 도메인 ID는 TSID로 생성하고 도메인별 `Long` wrapper로 사용한다. DB는 `BIGINT`, HTTP/OpenAPI는 13자리 TSID 문자열로 표현하여 JavaScript의 정밀도 손실을 피한다.
- 금액은 부동소수점으로 저장하지 않는다. KRW는 `Long` 정수 원, 비율 계산은 `BigDecimal`을 사용한다.
- 동시 수정은 JPA optimistic locking과 명시적인 version으로 감지한다. 충돌 데이터를 자동으로 덮어쓰거나 merge하지 않는다.
- 민감정보는 필요한 최소 기간만 보관한다. 계좌번호, 토큰, 영수증 원문은 평문 로그와 분석 이벤트에 기록하지 않는다.
- 즉시 원자적이어야 하는 규칙은 같은 모듈·서비스 경계 안에 둔다. 경계를 넘는 변경은 동기 호출, reservation·멱등성·보상, event 중 일관성 요구에 맞는 방식을 명시한다.
- 실제 소비자가 있는 business fact만 event로 발행한다. 소비자가 없는 미래용 event는 만들지 않고 consumer는 idempotent하게 구현한다.

## TDD

- 테스트 없이 production code를 작성하지 않는다.
- Kotest `BehaviorSpec`의 `given -> when -> then` 구조와 한국어 시나리오 이름을 사용한다. `when`은 Kotlin keyword이므로 백틱을 사용한다.
- matcher assertion인 `shouldBe`, `shouldThrow` 등을 사용하고 구현 세부가 아니라 동작을 검증한다.
- 순수 domain 분기는 MockK, Spring bean 교체는 SpringMockK를 사용한다.
- controller는 `@WebMvcTest`와 MockMvc로 검증한다. 정상 request body는 ObjectMapper로 직렬화하고, 필드 누락 같은 잘못된 JSON 사례만 raw JSON을 사용한다.
- service와 infrastructure 통합 테스트는 실제 Spring bean과 Testcontainers MySQL을 사용한다. 외부 Kakao, CLOVA, Cloud Vision, GCS API만 stub 또는 fake adapter로 대체한다.
- 각 테스트는 독립적이고 반복 가능해야 한다. integration test는 시나리오마다 DB를 초기화하고 다른 시나리오의 상태를 공유하지 않는다.
- 예외를 기대하는 행위는 `then` 안에서 `shouldThrow`로 검증한다. 무거운 행위는 한 번 실행하고 관련 결과를 함께 검증한다.
- 계산 domain은 example test와 property-based test를 함께 사용한다.

## Errors And Logging

- 비즈니스 오류와 시스템 오류를 분리한다. 비즈니스 오류는 안정적인 error code를 갖고, 외부 API timeout과 장애는 원인을 보존한 system exception으로 변환한다.
- `@RestControllerAdvice`에서 Problem Details 응답을 통일한다. stacktrace, 내부 exception message, secret은 응답에 노출하지 않는다.
- 로그 메시지는 한국어로 작성하고 구조화된 key-value field를 사용한다.
- INFO는 상태 전이와 주요 비즈니스 결정, WARN은 복구 가능한 외부 오류와 보안 거부, ERROR는 운영자 확인이 필요한 실패에 사용한다.
- 모든 request와 비동기 OCR 작업에 correlation ID를 전달한다.
- 계좌번호, 이름, 토큰, 영수증 OCR 원문, OAuth code, API secret은 로그에 남기지 않는다.

## External APIs And Infrastructure

- 교체·fallback·test double이 필요한 외부 API는 domain이 정의한 interface 뒤에 두고 provider별 response를 domain model로 정규화한다.
- CLOVA OCR이 1순위, Google Cloud Vision OCR이 2순위이며 두 provider를 application code에 직접 분기하지 않고 router policy로 선택한다.
- timeout, 재시도 대상, quota, 월간 비용 상한을 provider별로 명시한다. 잘못된 입력에 대한 4xx는 다른 provider로 자동 재시도하지 않는다.
- Cloud Run 요청 종료 뒤 background thread 실행에 의존하지 않는다. 비동기 OCR은 Cloud Tasks가 인증된 내부 endpoint를 호출한다.
- GCP 인프라는 Terraform으로 관리한다. console 수동 변경은 긴급 대응 후 코드로 반영한다.
- secret은 Secret Manager에 보관하고 저장소, Terraform variable default, 로그에 넣지 않는다.

## Work Method

- 구현 전에 관련 코드, PRD, 최근 변경을 읽고 가정을 명시한다.
- 라이브러리와 프레임워크 버전·사용법은 Context7와 공식 문서로 확인한다.
- 변경은 요청과 직접 관련된 파일로 제한한다. 인접 코드의 불필요한 정리나 포맷 변경을 하지 않는다.
- 먼저 실패하는 테스트를 작성하고 최소 구현으로 통과시킨 뒤 전체 테스트를 실행한다.
- 완료 전 변경 파일, 테스트 결과, OpenAPI 문서, 민감정보 로그 여부를 검증한다.
- 응답 말미에 사용한 에이전트, 플러그인, 스킬과 주요 참고 자료를 요약한다.
