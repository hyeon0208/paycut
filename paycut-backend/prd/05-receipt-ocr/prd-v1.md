# 영수증 OCR PRD v1

- 문서 버전: v1
- 상위 문서: [결제 내역 PRD](../04-expense/prd-v1.md)

## 1. Summary

영수증 OCR은 업로드된 이미지를 CLOVA General OCR V2로 먼저 읽고, 무료 한도나 가용성 문제에는 Google Cloud Vision Document Text Detection으로 전환해 수정 가능한 결제 내역 초안을 만든다. OCR은 자동 확정 기능이 아니며, 생성자가 원본과 인식 결과를 반드시 검토해야 한다.

## 2. Contacts

| 역할 | 담당 | 책임 |
|---|---|---|
| 백엔드·인프라 책임자 | 1인 개발자 | 업로드 보안, OCR 호출, 파싱, 비용, 장애 대응 |
| 외부 제공자 | NAVER Cloud | CLOVA OCR API와 API Gateway |
| 대체 제공자 | Google Cloud | Cloud Vision OCR API |

## 3. Background

한국어 영수증 인식 품질을 우선해 CLOVA OCR을 사용한다. 음식점마다 영수증 레이아웃이 달라 Template OCR보다 General OCR이 적합하다. 공식 요금 기준 General OCR 글자 추출은 월 100회 무료 제공 후 건당 과금되며 API Gateway 비용이 별도 발생할 수 있다. 요금은 운영 전 콘솔에서 다시 확인한다.

CLOVA는 전송 이미지와 인식 결과를 저장하거나 활용하지 않는다고 안내한다. 페이컷은 이와 별개로 사용자가 원본을 검토할 수 있도록 정산 삭제 전까지 GCS에 보관한다.

Cloud Vision Text Detection과 Document Text Detection은 월 첫 1,000 units가 무료이고 이후 공식 단가는 1,000 units당 USD 1.50이다. 페이컷은 CLOVA 무료 기준량을 먼저 사용하고, 소진 또는 provider 장애 시 같은 GCP 프로젝트의 Cloud Vision으로 전환한다. 두 provider의 무료량과 승인된 월간 OCR 예산이 모두 소진되면 자동 과금을 계속하지 않고 수기 입력으로 전환한다.

참고 자료:

- [CLOVA OCR 개요](https://api.ncloud-docs.com/docs/en/ai-application-service-ocr)
- [General OCR API](https://api.ncloud-docs.com/docs/en/ai-application-service-ocr-ocr)
- [CLOVA OCR 제약과 보안](https://guide.ncloud-docs.com/docs/en/clovaocr-spec)
- [Cloud Vision OCR](https://docs.cloud.google.com/vision/docs/ocr)
- [Cloud Vision 요금](https://cloud.google.com/vision/pricing)
- [Cloud Vision quota](https://docs.cloud.google.com/vision/quotas)

## 4. Objective

### 목표

- 이미지 업로드가 API 서버 메모리와 비용을 과도하게 사용하지 않는다.
- OCR 장애가 수기 정산을 막지 않는다.
- 호출량과 예상 비용을 측정한다.
- provider별 무료량과 월간 비용 상한을 넘지 않는다.
- 인식 결과의 잘못된 금액을 사용자가 확정 전에 고친다.

### Key Results

- 업로드 성공 후 OCR 작업 유실 0건
- 지원 이미지의 OCR 작업 완료율 95% 이상
- OCR 실패 후 수기 전환 가능률 100%
- 월간 OCR 호출량과 성공·실패 건수 집계율 100%
- 무료량·예산 초과 후 유료 OCR 무단 호출 0건
- 원본 이미지 공개 URL 생성 0건

## 5. Market Segments

- 한글 음식점·카페 영수증을 촬영하는 생성자
- 여행 후 여러 영수증을 한꺼번에 정리하는 생성자
- OCR 품질이 낮아도 일부 자동 입력으로 시간을 줄이려는 사용자

## 6. Value Propositions

- 가맹점, 총액, 품목을 처음부터 모두 입력하지 않는다.
- 원본과 추출 결과를 나란히 보며 틀린 부분만 수정한다.
- 실패하면 같은 화면에서 수기 입력으로 계속 진행한다.

## 7. Solution

### 7.1 Upload Flow

1. 인증된 생성자 또는 편집자가 업로드 세션을 요청한다.
2. 서버가 파일 형식, 최대 크기, 정산 상태를 검증한다.
3. 브라우저가 짧은 만료의 signed upload URL로 GCS private bucket에 직접 업로드한다.
4. 브라우저가 업로드 완료를 서버에 알린다.
5. 서버가 object metadata를 검증하고 OCR job을 `QUEUED`로 저장한다.
6. 서버가 Cloud Tasks에 내부 OCR 요청을 등록한다.
7. 작업 완료 전까지 클라이언트는 job 상태를 조회한다.

허용 형식과 크기는 CLOVA 공식 제한 이하로 고정하며, 초기 제품은 JPEG와 PNG만 허용한다. 한 파일의 페이컷 제한은 10MB다.

### 7.2 Job State

```text
QUEUED -> PROCESSING -> SUCCEEDED
                    -> FAILED
```

| 상태 | 의미 |
|---|---|
| QUEUED | DB 저장과 Cloud Tasks 등록 완료 |
| PROCESSING | CLOVA 호출 또는 결과 파싱 중 |
| SUCCEEDED | 선택된 provider로 수정 가능한 결제 내역 초안 생성 |
| FAILED | 재시도 한도 초과, 수기 전환 가능 |

### 7.3 Cloud Tasks Contract

- 내부 endpoint: `POST /internal/v1/ocr-jobs/{jobId}/process`
- 인증: Cloud Tasks service account의 OIDC token
- queue dispatch: 초당 최대 1건, 동시 실행 1건
- retry: 429, timeout, 5xx에 최대 2회 추가 시도
- 재시도 간격: 지수 backoff, 최초 5초
- 4xx 입력 오류는 재시도하지 않음
- job 상태 전이는 동일 jobId에 대해 idempotent해야 함

Cloud Run의 요청 종료 후 `@Async`나 scheduler로 OCR을 계속 처리하지 않는다.

### 7.4 Provider Routing and Fallback

provider 선택은 월간 usage counter와 비용 정책을 사용하는 `OcrProviderRouter`가 결정한다.

1. CLOVA 무료 기준량이 남아 있으면 CLOVA General OCR V2를 사용한다.
2. CLOVA 무료 기준량이 소진됐거나 quota 오류가 발생하면 Cloud Vision `DOCUMENT_TEXT_DETECTION`을 사용한다.
3. CLOVA timeout·429·5xx는 같은 provider에서 최대 2회 재시도한 뒤 Cloud Vision으로 한 번 전환한다.
4. 잘못된 파일, 지원하지 않는 형식 같은 4xx는 provider를 바꾸지 않고 즉시 수기 입력을 안내한다.
5. Cloud Vision도 quota·장애로 실패하면 수기 입력으로 전환한다.
6. 두 provider의 무료량을 소진한 뒤에는 설정된 월간 OCR 예산 안에서만 유료 호출한다. 초기 월간 유료 예산 기본값은 0원이다.
7. confidence가 낮다는 이유만으로 두 provider를 자동 중복 호출하지 않는다. 사용자가 명시적으로 `다른 엔진으로 다시 시도`를 선택한 경우에만 추가 호출한다.

초기 무료 기준량은 CLOVA 100건/월, Cloud Vision 1,000 units/월로 설정하되 코드 상수가 아니라 운영 설정으로 관리한다. 실제 청구 기준이 바뀌면 배포 없이 설정을 변경할 수 있어야 한다.

### 7.5 Provider Requests

#### CLOVA

- API: General OCR V2
- 언어: 한국어 우선
- `requestId`: CLOVA provider 호출 UUID. Paycut 내부 OCR job ID는 TSID로 별도 관리
- secret: GCP Secret Manager에서 주입
- HTTP client: Spring RestClient, connection·read timeout 명시
- 로그: provider status, latency, requestId, 실패 분류만 기록
- 금지: 이미지 bytes, OCR 원문, API secret, 카드번호 로그

#### Google Cloud Vision

- feature: `DOCUMENT_TEXT_DETECTION`
- 입력: 같은 GCS object를 service account 권한으로 읽음
- 인증: Cloud Run service account의 Application Default Credentials
- quota: provider usage counter와 GCP quota를 함께 감시
- Terraform: Vision API 활성화와 최소 IAM 권한 포함
- 금지: OCR 응답 원문과 영수증 개인정보 로그

두 provider adapter는 공통 `OcrDocument` 형식으로 정규화한 뒤 동일 파서를 사용한다. job에는 실제 provider, provider request ID, billable unit, fallback reason을 저장한다.

### 7.6 Parsing and Review

파서는 다음 후보를 만든다.

- 가맹점명
- 결제 일시
- 품목명, 수량, 단가, 금액
- 공급가·세금·서비스비·할인 후보
- 최종 결제 금액
- 각 필드 confidence와 원본 bounding box

확신이 낮은 필드는 강조하지만 자동 삭제하지 않는다. 생성자는 모든 필드를 수정할 수 있다. 결제 금액과 품목 합계가 다르면 `NEEDS_REVIEW`로 저장한다.

### 7.7 Storage and Retention

- bucket: GCS 서울 리전, public access prevention 활성화
- 암호화: Google-managed encryption 기본, 추후 CMEK 검토
- object key: 회원 정보가 없는 무작위 경로
- 조회: 짧은 만료의 signed URL
- 보관: 정산 삭제 시까지
- 삭제: 정산 삭제 작업이 GCS object 삭제 성공을 확인
- 미완료 업로드: 24시간 후 lifecycle cleanup

### 7.8 Public Interfaces

| Method | Path | 설명 |
|---|---|---|
| POST | `/api/v1/settlements/{settlementId}/receipts/uploads` | 업로드 URL 발급 |
| POST | `/api/v1/settlements/{settlementId}/receipts/uploads/{uploadId}/complete` | 업로드 완료와 OCR 작업 생성 |
| GET | `/api/v1/ocr-jobs/{jobId}` | 작업 상태와 실패 사유 조회 |
| POST | `/api/v1/ocr-jobs/{jobId}/retry` | 사용자 재시도 |
| POST | `/api/v1/ocr-jobs/{jobId}/retry-with-fallback` | 다른 provider 재시도와 예상 과금 동의 |
| GET | `/api/v1/receipts/{receiptId}/view-url` | 원본 확인 URL 발급 |
| DELETE | `/api/v1/receipts/{receiptId}` | 원본과 연결 삭제 |

### 7.9 Error Handling

- 지원하지 않는 형식: 업로드 URL을 발급하지 않음
- 파일 크기 초과: `RECEIPT_FILE_TOO_LARGE`
- 업로드 metadata 불일치: object 삭제 후 `RECEIPT_UPLOAD_INVALID`
- CLOVA 429·5xx: 같은 provider 재시도 후 Cloud Vision fallback
- CLOVA 무료량 소진: Cloud Vision으로 직접 routing
- Cloud Vision 무료량·월 예산 소진: `OCR_BUDGET_EXHAUSTED`와 수기 입력 안내
- 모든 provider 장애: `OCR_PROVIDER_UNAVAILABLE`과 수기 입력 안내
- 파싱 실패: OCR 원문을 검토 가능한 텍스트로 제공하고 수기 전환
- 월간 호출 예산 도달: 신규 OCR을 중단하고 수기 입력 안내

### 7.10 Assumptions

- OCR 결과는 초안이며 정확성을 보증하지 않는다.
- General OCR 응답을 영수증 구조로 바꾸는 파서는 페이컷의 책임이다.
- 무료 제공량과 단가는 변경될 수 있어 설정값과 모니터링으로 관리한다.
- Cloud Vision의 한국어 영수증 정확도는 출시 전 동일한 표본으로 CLOVA와 비교한다.
- 생성형 AI API는 숫자 환각과 비결정성 때문에 v1 자동 fallback으로 사용하지 않는다.

## 8. Release

### v1

JPEG·PNG 한 장 업로드, CLOVA 우선·Cloud Vision 대체 routing, 비동기 job, 사용자 교정, 수기 fallback, provider별 비용 지표를 제공한다.

### v2

- 여러 이미지 일괄 업로드
- HEIC·PDF 변환
- 교정 이력을 활용한 파서 개선
- 영수증 중복 감지
- 실제 영수증 benchmark를 통과한 제3 OCR provider 추가

### Acceptance Criteria

- public GCS URL 없이 업로드와 조회가 가능하다.
- 동일 Cloud Task가 중복 호출돼도 결제 내역이 중복 생성되지 않는다.
- 429와 5xx는 최대 2회 재시도하고 4xx는 즉시 실패한다.
- 실패한 OCR은 수기 내역으로 전환할 수 있다.
- CLOVA 무료량 소진 후 Cloud Vision으로 전환된다.
- 두 provider 한도와 유료 예산 소진 후 추가 과금 없이 수기로 전환된다.
- 처리 중 OCR이 있으면 정산을 확정할 수 없다.
