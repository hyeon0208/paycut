import { writeFileSync } from "node:fs";

const sections = [
  ["01 · 홈과 탐색", 0, 0, [
    ["카카오 로그인", "앱 없이 함께 확인", ["카카오로 시작|Authorization Code + OIDC", "로그인 취소|재시도 동작 제공", "카카오 장애|사용자 취소와 구분"]],
    ["홈", "안녕하세요, 현준님", ["새 정산 만들기|영수증 없이도 직접 입력", "최근 정산|아직 만든 정산이 없어요"]],
    ["정산 목록", "최근 수정 순", ["강릉 여름 여행|OPEN · 3명 확인", "성수 저녁 모임|COMPLETED · 96,300원", "제주 택시 정산|DRAFT · 검토 필요"]],
    ["전체 메뉴", "계정과 데이터 관리", ["내 정보|카카오 계정 확인", "수취 계좌|사용 중 계좌 삭제 불가", "정산 기록|완료·취소 조회", "로그아웃|refresh family 폐기"]]
  ]],
  ["02 · 정산 시작", 2380, 0, [
    ["수취 계좌", "등록 계좌 선택", ["카카오뱅크 · 1234|기본 계좌", "신한은행 · 5678|모임용", "+ 계좌 등록|국내 원화 계좌"]],
    ["계좌 등록", "원문은 암호화 저장", ["은행|카카오뱅크", "계좌번호|3333-12-3456789", "예금주|김현준", "기본 계좌|회원당 최대 하나"]],
    ["새 정산", "기본 정보 1 / 3", ["정산 이름|강릉 여름 여행", "모임 날짜|2026.07.18", "받을 계좌|카카오뱅크 · 1234"]],
    ["참여자", "참여자 2 / 3", ["김현준 · 나|생성자", "박민지|PARTICIPANT", "이준호|PARTICIPANT", "+ 참여자 추가|이름 중복 불가"]]
  ]],
  ["03 · 영수증 OCR", 0, 1132, [
    ["영수증 촬영", "전체가 테두리 안에", ["사진 촬영|JPEG·PNG", "앨범 선택|최대 10MB", "촬영 확인|재촬영 가능"]],
    ["영수증 읽는 중", "QUEUED → PROCESSING", ["CLOVA OCR|1순위", "Cloud Vision|quota·장애 fallback", "중복 작업|jobId 기준 멱등"]],
    ["인식 결과 확인", "품목 3개 · 103,000원", ["모둠회|65,000원", "소주 5병|30,000원", "매운탕|8,000원", "합계 일치|검토 완료"]],
    ["자동 입력 실패", "수기 전환 가능", ["OCR_PROVIDER_UNAVAILABLE|제공자 장애", "OCR_BUDGET_EXHAUSTED|추가 과금 중단", "직접 입력|정산 계속"]]
  ]],
  ["04 · 직접 입력과 분배", 2380, 1132, [
    ["직접 입력", "숙소 장보기 · 48,000원", ["고기·채소|30,000원 · 4명", "맥주 6캔|18,000원 · 설정 필요", "총액 일치|검토 완료"]],
    ["품목 참여자", "맥주 6캔 · 18,000원", ["김현준|선택", "박민지|선택", "이준호|선택", "최수빈|제외"]],
    ["분배 방식", "균등 · 비율 · 금액", ["김현준 1.0|8,000원", "박민지 1.0|8,000원", "최수빈 0.5|4,000원", "배분 합계|20,000원"]],
    ["정산 금액 검토", "100원 단위 한 번만 올림", ["박민지|32,100원 · 원금 32,050원", "이준호|34,200원 · 원금 34,110원", "최수빈|30,000원 · 원금 29,950원"]]
  ]],
  ["05 · 초대와 공동 확인", 0, 2264, [
    ["확인 요청 보내기", "확정 전 금액 미포함", ["박민지|개인 링크", "이준호|개인 링크", "공유하기|Web Share API", "링크 복사|fallback"]],
    ["확인 진행 중", "1 / 3명", ["박민지|CONFIRMED", "이준호|DISPUTED", "최수빈|링크 열람 전"]],
    ["민지님 정산", "예상 정산 금액 32,100원", ["모둠회|16,250원 · 균등", "소주|8,000원 · 비율 1.0", "와인 제외|0원", "revision|4"]],
    ["금액이 달라요", "품목 또는 전체 대상", ["소주 항목|8,000원", "이유|한 잔만 마셨어요", "철회|OPEN 상태만 가능"]]
  ]],
  ["06 · 확정, 송금, 알림", 2380, 2264, [
    ["정산 확정", "미확인·이의제기 사유 필수", ["미확인|최수빈", "열린 이의제기|이준호", "확정 사유|10~500자"]],
    ["송금해주세요", "FINALIZED · 32,100원", ["카카오뱅크|3333-12-3456789", "예금주|김현준", "송금했어요|보냄 보고"]],
    ["송금 확인 중", "1 / 3명", ["박민지|RECEIVED", "이준호|SENT_REPORTED", "최수빈|PENDING"]],
    ["정산 완료", "모든 요청 RECEIVED", ["총 결제금액|128,500원", "받은 금액|96,300원", "참여자|4명"]],
    ["알림 패턴", "상태 변화와 오류", ["금액 변경|재확인 요청", "OCR 실패|직접 입력", "송금 보고|생성자 확인"]]
  ]],
  ["07 · 정산 작성과 결제 내역", 0, 3396, [
    ["결제 내역 추가", "항상 같은 진입 사용", ["영수증으로 추가|촬영 또는 앨범", "직접 입력|영수증 없는 결제"]],
    ["영수증 가져오기", "JPEG·PNG · 10MB", ["사진 촬영|카메라 열기", "앨범 선택|기기 이미지", "업로드 확인|재촬영", "파일 오류|수기 전환"]],
    ["정산 작업 공간", "DRAFT · 작성 중", ["전체 결제액|151,500원", "바다횟집|검토 완료", "숙소 장보기|검토 완료", "택시|500원 불일치"]],
    ["품목 추가·수정", "PRODUCT · SURCHARGE · DISCOUNT", ["품목명|심야 할증", "최종 금액|12,500원", "총액 불일치|500원", "해결|품목·조정·총액 수정"]],
    ["OCR 실패", "정산 생성 중단 없음", ["제공자 장애|수기 전환", "예산 소진|과금 중단", "원문 유지|직접 수정"]]
  ]],
  ["08 · 참여자와 분배", 2380, 3396, [
    ["품목 참여자 선택", "현재 품목 대상", ["김현준|선택", "박민지|선택", "이준호|선택", "+ 새 참여자|인라인 추가"]],
    ["새 참여자 추가", "정산 명단에도 반영", ["정지훈|중복 이름 검증", "현재 품목|즉시 선택", "이후 새 품목|기본 포함", "기존 품목|변경 없음"]],
    ["균등과 가중치", "EQUAL · WEIGHTED", ["preset|0.5 · 1 · 1.5 · 2", "김현준 1.0|8,000원", "최수빈 0.5|4,000원"]],
    ["정확 금액", "EXACT · 원 단위", ["김현준|7,000원", "박민지|6,000원", "이준호|5,000원", "합계|18,000원"]],
    ["생성자 계산 검토", "전체 계산 근거", ["전체 결제액|128,500원", "생성자 부담|32,390원", "참여자 원금|96,110원", "총 요청액|96,300원"]]
  ]],
  ["09 · 링크와 공동 확인", 0, 4528, [
    ["개인 링크 공유", "확정 전 금액·계좌 없음", ["메시지|제목 · 이름 · 링크", "Web Share|우선", "링크 복사|fallback"]],
    ["게스트 계산", "앱 설치 없이 확인", ["예상 금액|32,100원", "원래 부담|32,050원", "올림 차액|50원", "제외 품목|와인 0원"]],
    ["링크 오류", "정보 과다 노출 금지", ["EXPIRED|90일 만료", "REVOKED|재발급·폐기", "세션 만료|링크 다시 열기"]],
    ["확인과 재확인", "영향받은 사람만 PENDING", ["CONFIRMED|revision 4", "금액 변경|revision 5", "영향 없음|상태 유지"]],
    ["이의제기", "OPEN → RESOLVED", ["대상|전체·내역·품목", "철회|참여자", "해결 답변|생성자·편집자"]]
  ]],
  ["10 · 송금과 생명주기", 2380, 4528, [
    ["송금 보고", "PENDING → SENT_REPORTED", ["보낼 금액|32,100원", "보고 취소|RECEIVED 전", "입금 확인 후|취소 불가"]],
    ["입금 확인", "생성자만 RECEIVED", ["거래내역 대조|필수 안내", "v1 취소 불가|확인 dialog", "중복 요청|멱등"]],
    ["상태 추적", "모두 RECEIVED면 완료", ["박민지|RECEIVED", "이준호|SENT_REPORTED", "최수빈|PENDING"]],
    ["재개와 차단", "송금 시작 여부", ["모두 PENDING|재개 가능", "SENT_REPORTED|재개 불가", "RECEIVED|재개 불가"]],
    ["주요 오류", "복구 동작 제공", ["VERSION_CONFLICT|최신 상태", "계좌 미선택|확정 차단", "ACCOUNT_IN_USE|삭제 불가", "OCR 처리 중|확정 차단"]]
  ]]
];

const intersections = (rects) => {
  const overlaps = [];
  for (let left = 0; left < rects.length; left += 1) {
    for (let right = left + 1; right < rects.length; right += 1) {
      const a = rects[left];
      const b = rects[right];
      const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
      const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
      if (width > 0 && height > 0) overlaps.push(`${a.name} <> ${b.name}: ${width}x${height}`);
    }
  }
  return overlaps;
};

const sectionRects = sections.map(([name, x, y, screens]) => ({
  name,
  x,
  y,
  width: screens.length === 5 ? 2240 : 1800,
  height: 1012,
}));
const sectionOverlaps = intersections(sectionRects);
const screenOverlaps = sections.flatMap(([sectionName, , , screens]) => intersections(
  screens.map(([title], index) => ({
    name: `${sectionName}/${title}`,
    x: 48 + index * 438,
    y: 120,
    width: 390,
    height: 844,
  })),
));
if (sectionOverlaps.length || screenOverlaps.length) {
  throw new Error([...sectionOverlaps, ...screenOverlaps].join("\n"));
}

const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const colorFor = (title) => /오류|실패|불가|차단|불일치|REVOKED/.test(title) ? ["#FEF2F2", "#FECACA", "#B91C1C"] : /완료|RECEIVED|일치|CONFIRMED/.test(title) ? ["#ECFDF5", "#A7F3D0", "#047857"] : ["#FFFFFF", "#E5E7EB", "#111827"];
const lines = (text, max = 25) => {
  const out = [];
  let rest = text;
  while (rest.length > max) { let at = rest.lastIndexOf(" ", max); if (at < max / 2) at = max; out.push(rest.slice(0, at)); rest = rest.slice(at).trim(); }
  if (rest) out.push(rest);
  return out.slice(0, 2);
};
const text = (x, y, value, size = 14, weight = 400, fill = "#111827", width = 320) => {
  const rows = lines(value, Math.max(12, Math.floor(width / (size * 0.9))));
  return `<text x="${x}" y="${y}" font-family="Noto Sans KR, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${rows.map((r, i) => `<tspan x="${x}" dy="${i ? size + 4 : 0}">${esc(r)}</tspan>`).join("")}</text>`;
};
const card = (x, y, raw) => {
  const [title, body = ""] = raw.split("|");
  const [bg, stroke, fg] = colorFor(title + body);
  return `<g data-name="Card/${esc(title)}"><rect x="${x}" y="${y}" width="350" height="84" rx="16" fill="${bg}" stroke="${stroke}"/>${text(x + 16, y + 26, title, 15, 700, fg, 310)}${text(x + 16, y + 53, body, 12, 400, fg === "#111827" ? "#4B5563" : fg, 310)}</g>`;
};
const screen = (x, y, spec, index) => {
  const [title, kicker, cards] = spec;
  const visible = cards.slice(0, 5);
  return `<g id="screen-${index}" data-name="기능 · ${esc(title)}" transform="translate(${x} ${y})"><rect width="390" height="844" rx="28" fill="#FFFFFF" filter="url(#shadow)"/>${text(20, 28, "9:41", 13, 700)}<rect x="16" y="52" width="44" height="44" rx="22" fill="#F3F7FF"/>${text(31, 81, "‹", 24, 800)}${text(72, 82, title, 22, 900, "#111827", 280)}${text(20, 122, kicker, 12, 400, "#1D4ED8", 350)}${visible.map((c, i) => card(20, 144 + i * 100, c)).join("")}<rect x="20" y="752" width="350" height="56" rx="16" fill="#2563EB"/>${text(195, 786, index % 3 === 0 ? "계속" : "확인", 16, 700, "#FFFFFF", 80)}</g>`;
};

let screenIndex = 0;
const body = sections.map(([name, sx, sy, screens]) => {
  const width = screens.length === 5 ? 2240 : 1800;
  return `<g data-name="${esc(name)}" transform="translate(${sx} ${sy})"><rect width="${width}" height="1012" rx="24" fill="#F8FBFF"/>${text(48, 58, name, 28, 900)}${text(48, 88, "PayCut PRD v1 사용자 흐름", 14, 400, "#4B5563")}${screens.map((s, i) => screen(48 + i * 438, 120, s, screenIndex++)).join("")}</g>`;
}).join("");

const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="4620" height="5540" viewBox="0 0 4620 5540"><defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="15" flood-color="#111827" flood-opacity="0.14"/></filter></defs><rect width="4620" height="5540" fill="#FFFFFF"/>${body}</svg>`;
writeFileSync(new URL("../paycut-mobile-final-clean.svg", import.meta.url), svg);
console.log(`generated ${screenIndex} screens; section overlaps=0; screen overlaps=0`);
