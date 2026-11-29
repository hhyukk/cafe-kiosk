// BFF 라우트 핸들러가 백엔드를 부를 주소를 만든다. 백엔드 주소를 읽는 자리는 여기와 next.config.ts 둘뿐이다.
//
// NEXT_PUBLIC_ 을 붙이지 않는다. 붙이면 next build 때 브라우저 번들에 주소가 박힌다. 이 값을 쓰는 것은
// 서버에서 도는 라우트 핸들러뿐이고 브라우저는 백엔드 주소를 알 까닭이 없다.
//
// 값이 없을 때 기본 주소로 넘어가지 않고 터뜨린다. 기본값을 두면 배포 환경에서 설정을 잊었을 때
// localhost 를 부르며 조용히 실패한다. next.config.ts 가 같은 검사를 먼저 해 next dev 가 아예 뜨지 않는다.
//
// app 아래 밑줄 폴더에 둔다. BFF 전용 서버 코드를 BFF 라우트 옆에 두면서, 밑줄로 시작하는 폴더는
// 라우팅에서 빠진다는 Next 규약으로 이 파일이 라우트가 아님을 드러낸다.
export function backendUrl(path: string): string {
  const base = process.env.BACKEND_URL;
  if (!base) {
    throw new Error("BACKEND_URL 이 없습니다. frontend/.env.example 을 .env.local 로 복사하세요.");
  }
  return `${base}${path}`;
}

// 백엔드 실패 응답에서 브라우저에 넘길 message 를 고른다. BFF 라우트의 실패 갈래는 이것을 불러
// 고른 문장 하나를 { message } 로 넘긴다.
//
// 본문이 RsData 봉투일 때만 그 message 를 쓴다. resultCode 와 message 가 둘 다 문자열이고 message 가
// 비어 있지 않아야 봉투로 본다. 봉투가 아닌 본문은 /error 로 나간 Boot 기본 오류 본문인데, 로컬
// bootRun 은 devtools 가 켜져 그 본문의 message 에 예외 원문이 실린다. GlobalExceptionHandler 가
// 일부러 감춘 원문을 BFF 가 화면으로 내보내지 않게, 그때는 부르는 쪽이 준 기본 문구를 돌려준다.
//
// 본문은 한 번만 읽힌다. 이 함수를 부른 뒤 같은 응답을 다시 읽지 않는다.
//
// 판정을 핸들러마다 두지 않고 여기 하나에 모은다. 핸들러마다 두면 한쪽만 고쳐지는 날이 오고,
// 그때부터 같은 백엔드 응답이 라우트에 따라 다른 문장이 된다.
export async function backendErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "resultCode" in body &&
    typeof body.resultCode === "string" &&
    "message" in body &&
    typeof body.message === "string" &&
    body.message !== ""
  ) {
    return body.message;
  }
  return fallback;
}
