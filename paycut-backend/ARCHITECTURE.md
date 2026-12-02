# Paycut Architecture

이 문서는 Paycut의 **현재 모듈 토폴로지**를 기록한다. 구조가 바뀌면 이 문서를 갱신하되, 아키텍처 원칙 자체가 바뀌지 않았다면 `AGENTS.md`는 수정하지 않는다.

## Documentation Responsibilities

| 문서 | 책임 |
|---|---|
| `AGENTS.md` | 장기적으로 유지할 아키텍처·구현·테스트 원칙 |
| `ARCHITECTURE.md` | 현재 모듈명, 내부 영역, 의존 방향, 구조적 결정 |
| `GLOSSARY.md` | 코드에서 사용할 도메인 용어와 aggregate 경계 |
| `prd/` | 제품·도메인 요구사항 |
| `build.gradle.kts` | 실제 적용된 framework·library 버전 |

## Current Module Topology

| Modulith module | 책임 | 내부 domain area | 관련 PRD |
|---|---|---|---|
| `member` | 회원, 인증, 수취 계좌 | `member`, `authentication`, `receivingaccount` | Identity & Access, Account |
| `settlement` | 정산 생명주기, 계산, 확인, 송금 요청 | `topic`, `participant`, `expense`, `confirmation`, `paymentrequest`, `receiptocr` | Settlement Topic, Participant & Invitation, Expense, Allocation, Confirmation & Collaboration, Payment Request, Receipt OCR |
| `support` | 도메인 의미가 없는 기술 공통 | Problem Details, correlation ID, JPA auditing | 전역 기술 공통 |

PRD 문서 단위, Modulith module, module 내부 domain area, aggregate는 서로 다른 경계다. aggregate의 현재 명칭과 소유 관계는 `GLOSSARY.md`를 따른다.

## Dependency Direction

```text
member     -> support
settlement -> member
settlement -> support
```

- `member`는 `settlement`를 알지 못한다.
- 업무 모듈은 다른 모듈의 루트 공개 계약만 참조한다.
- entity, repository, application 구현은 모듈 경계 밖으로 노출하지 않는다.
- `support`는 업무 모듈에 의존하지 않는다.

## Package Shape

```text
com.example.paycut
├── <business-module>
│   ├── <public command, query, result, event>
│   └── internal
│       ├── api
│       ├── application
│       ├── domain
│       └── infrastructure
└── support
    └── internal
```

각 업무 모듈이 자신의 HTTP API를 소유한다. 별도의 중앙 API 모듈과 API Gateway는 두지 않는다.

## Current Boundary Decisions

- OCR은 `settlement` 내부의 `receiptocr` 영역으로 시작한다. 독립 확장·배포·운영 요구가 입증될 때만 모듈로 승격한다.
- v1의 송금 요청은 실제 금융 결제가 아니므로 `settlement` 내부에 둔다.
- 모듈 간 JPA 연관관계와 SQL join은 사용하지 않고 ID와 필요한 snapshot만 저장한다.
- 활성 정산이 사용하는 수취 계좌는 `ReceivingAccountUsage` 예약 모델로 삭제를 막는다.

## Change Policy

- 모듈 추가·이름 변경·분리·통합: `ARCHITECTURE.md`를 수정한다.
- 도메인 용어·aggregate 경계 변경: `GLOSSARY.md`와 관련 PRD를 함께 수정한다.
- 아키텍처 원칙 변경: `AGENTS.md`와 이 문서를 함께 수정한다.
- framework·library 버전 변경: `build.gradle.kts`를 수정하고 요구사항의 기준도 바뀌면 PRD를 갱신한다.
