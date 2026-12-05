// next 가 없거나 받을 수 없는 값일 때 로그인 뒤 보낼 곳이다. 점주의 일은 관리자 화면에 있고 손님 화면에는
// 더 이상 점주 기능이 없다. 주방 단말은 /kitchen 에서 로그인으로 오며 next 를 싣고 오므로 이 값을 쓰지 않는다.
export const DEFAULT_NEXT_PATH = "/admin";

// 로그인 뒤 보낼 곳을 next 쿼리에서 고른다. next 가 이 앱 안의 경로일 때만 그 값을 돌려주고, 아니면
// 기본 경로를 돌려준다. 로그인 화면이 남의 사이트로 보내 주는 통로가 되지 않게 하는 자리다.
//
// 판정은 문자열 규칙과 URL 파서 두 겹이다. 문자열 규칙은 next 가 / 하나로 시작하는 경로라는 뜻을
// 드러낸다. 그것만으로는 모자란다. 브라우저의 URL 파서는 주소 안의 탭과 줄바꿈을 지우고 백슬래시를
// 슬래시로 읽는다. 그래서 두 번째 글자가 탭인 "/\t/evil.com" 은 문자열 규칙을 지나고도 //evil.com 이
// 되어 남의 사이트를 가리킨다. 이동에 쓰일 파서로 직접 풀어 출처가 같은지 보는 것이 둘째 겹이다.
//
// origin 에는 브라우저의 window.location.origin 을 넘긴다. 서버는 브라우저가 떠나는 실제 출처를
// 확실히 알지 못하고, 자리표시 출처로 판정하면 판정한 출처와 이동하는 출처가 갈린다. 판정하는
// 파서와 이동하는 파서가 같아야 여기서 내린 결론이 이동에서도 맞는다.
//
// 푼 주소의 pathname 이 아니라 받은 원문을 돌려준다. "/.//evil.com" 은 출처가 같지만 pathname 이
// //evil.com 이라, 그것을 돌려주면 프로토콜 상대 주소가 되어 남의 사이트로 간다. 원문은 브라우저가
// 같은 파서로 다시 풀므로 위의 판정이 그대로 맞는다.
//
// next 는 쿼리에서 한 번 풀린 값이다. 로그인으로 보내는 주소는 같은 폴더의 loginPath 가 만든다. 거기서
// encodeURIComponent 로 감싸야 ? 나 & 나 # 가 든 경로가 그대로 돌아온다.
export function safeNextPath(next: string | undefined, origin: string): string {
  if (next === undefined) {
    return DEFAULT_NEXT_PATH;
  }
  if (!next.startsWith("/") || next[1] === "/" || next[1] === "\\") {
    return DEFAULT_NEXT_PATH;
  }

  let resolved: URL;
  try {
    resolved = new URL(next, origin);
  } catch {
    // "/\t/[" 처럼 탭이 지워진 뒤 // 다음에 깨진 호스트가 오면 파서가 던진다. 로그인은 이미 성공했으므로
    // 이동이 예외로 멈추지 않게 기본 경로로 보낸다.
    return DEFAULT_NEXT_PATH;
  }
  if (resolved.origin !== origin) {
    return DEFAULT_NEXT_PATH;
  }
  return next;
}
