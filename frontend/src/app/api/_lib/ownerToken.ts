import type { NextRequest, NextResponse } from "next/server";

// 점주 토큰을 담는 쿠키의 이름과 속성은 이 파일 하나가 정한다. 로그인이 심고, 점주 라우트가 읽고,
// 점주 화면이 있는지 보고, 로그아웃이 지운다. 넷이 같은 이름과 같은 Path 를 써야 쿠키 하나를 가리킨다.
const OWNER_TOKEN_COOKIE = "ownerToken";

// 로그인 응답의 토큰을 쿠키로 심는다. 토큰은 이 쿠키에만 있고 브라우저가 받는 본문에는 실리지 않는다.
//
// httpOnly 라 자바스크립트가 읽지 못한다. 토큰을 localStorage 에 두지 않는 이유가 이것이다.
//
// SameSite=Lax 가 CSRF 방어다. 백엔드는 쿠키가 아니라 Authorization 헤더로 자격을 받아 CSRF 를 껐고,
// 쿠키를 들고 있는 BFF 가 그 몫을 진다. 상태를 바꾸는 점주 라우트는 POST, PUT, DELETE, PATCH 라 다른
// 사이트에서 온 요청에는 이 쿠키가 실리지 않는다. 주문 목록처럼 GET 인 점주 라우트는 다르다. 다른
// 사이트의 링크를 눌러 들어온 최상위 이동에는 Lax 쿠키가 실린다. 그래도 그 요청은 상태를 바꾸지 않고,
// 응답은 점주 자신의 탭에 뜰 뿐 다른 사이트가 읽지 못한다. 다른 사이트가 fetch 로 부르면 쿠키가 아예
// 실리지 않는다. 그래서 GET 인 점주 라우트는 상태를 바꾸지 않아야 한다. Strict 는 외부 링크로 들어온
// 첫 화면 요청에서도 쿠키를 빼서, 점주 화면이 쿠키로 로그인 여부를 볼 때 막 들어온 점주를 로그아웃된
// 것으로 본다.
//
// Path 는 / 다. 점주 화면 요청도 쿠키를 볼 수 있어야 해서 /api 로 좁히지 않는다.
//
// Secure 는 production 에서만 켠다. 개발 서버는 http 로 뜬다.
//
// 수명은 백엔드가 알려 준 expiresIn 을 Max-Age 로 쓴다. 토큰 payload 를 열어 exp 를 읽지 않는다.
// Next 는 maxAge 를 받으면 서버 시계로 Expires 도 함께 적지만, 둘이 함께 오면 브라우저는 Max-Age 를
// 따르므로 단말 시계가 틀려도 수명이 흔들리지 않는다.
export function setOwnerToken(
  response: NextResponse,
  token: string,
  maxAgeSeconds: number
): void {
  response.cookies.set(OWNER_TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSeconds,
  });
}

// 로그아웃이 쿠키를 지운다. Next 의 cookies.delete 는 값을 비우고 Expires 를 1970 년으로 둔 Set-Cookie 를
// 내보낸다. Path 를 따로 주지 않으면 / 가 채워져 setOwnerToken 이 심은 쿠키와 같은 쿠키를 가리킨다.
// 문서의 설명만 보면 응답에 그 쿠키가 없을 때 아무 일도 하지 않는 것처럼 읽히지만, 설치된 16.0.10 의
// 구현은 언제나 위의 Set-Cookie 를 낸다.
export function clearOwnerToken(response: NextResponse): void {
  response.cookies.delete(OWNER_TOKEN_COOKIE);
}

// 점주 라우트가 백엔드에 실을 Authorization 헤더를 쿠키의 토큰으로 만든다. 쿠키가 없으면 빈 객체라
// 헤더 없이 나가고 백엔드가 401 을 낸다. 토큰이 있는지와 유효한지는 백엔드 SecurityConfig 만 판단하고,
// BFF 는 401 을 따로 만들지 않는다.
//
// 손님 라우트는 이것을 부르지 않는다. 손님 라우트가 토큰을 들고 있으면 경로가 정규화돼 다른 백엔드
// 경로로 샐 때 그 토큰으로 점주 API 에 닿는다. 대기번호 조회 라우트의 숫자 검사 주석이 걱정한 길이다.
export function ownerAuthHeader(request: NextRequest): Record<string, string> {
  const token = request.cookies.get(OWNER_TOKEN_COOKIE)?.value;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// 점주 화면이 로그인했는지 볼 때 쓴다. 쿠키가 있는지만 보고 토큰이 유효한지는 보지 않는다. 그 판단은
// 백엔드 SecurityConfig 만 하고, 무효한 토큰은 화면이 점주 라우트를 부르는 순간 401 로 드러난다. 쿠키
// 수명을 토큰 수명과 같게 심으므로 대개는 쿠키가 있으면 토큰도 살아 있다.
//
// 값이 빈 쿠키는 없는 것으로 본다. ownerAuthHeader 가 헤더를 싣지 않는 경우와 판정을 맞춘다.
//
// next/headers 의 cookies() 를 여기서 부르지 않고 쿠키 저장소를 받는다. 이 파일이 서버 컴포넌트 전용
// API 에 기대지 않게 하면서 쿠키 이름은 이 파일 안에만 둔다. cookies() 가 돌려주는 저장소도 라우트
// 핸들러의 request.cookies 도 get 을 가져 그대로 넘길 수 있다.
export function hasOwnerToken(cookies: {
  get(name: string): { value: string } | undefined;
}): boolean {
  return Boolean(cookies.get(OWNER_TOKEN_COOKIE)?.value);
}
