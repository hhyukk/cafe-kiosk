import { redirectToLogin } from "@/app/login/loginPath";

// 점주 화면이 점주 BFF 라우트를 부를 때 fetch 대신 쓴다. 401 을 받으면 로그인 화면으로 보내고 끝나지
// 않는 Promise 를 돌려준다.
//
// 401 은 토큰 쿠키가 만료됐거나, 서명 키가 바뀌었거나, 다른 탭에서 로그아웃한 경우다. 어느 쪽이든 점주가
// 할 일은 다시 로그인하는 것 하나다. 호출하는 자리마다 401 갈래를 두면 하나를 빠뜨리는 날 그 자리만
// 로그인 대신 오류 문장을 띄운다. 그래서 판정을 여기 하나에 모은다.
//
// 끝나지 않는 Promise 를 돌려주는 것은 문서 이동이 진행되는 동안 호출한 쪽이 이어서 돌지 않게 하려는
// 것이다. 응답을 돌려주면 호출한 쪽이 떠나는 화면에 오류 문장을 그린다. 예외를 던지면 호출하는 자리마다
// 그 예외를 다른 실패와 갈라 잡아야 한다. 화면이 곧 사라지므로 기다리던 쪽은 그대로 버려진다.
//
// 네트워크 오류는 그대로 던진다. 다른 실패처럼 호출한 쪽이 문장으로 바꾼다.
export async function ownerFetch(
  input: string,
  init?: RequestInit
): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 401) {
    redirectToLogin();
    return new Promise<never>(() => {});
  }
  return response;
}

// 점주 BFF 의 실패 응답에서 화면에 띄울 문장을 고른다. BFF 는 실패를 { message } 하나로 정규화해 주므로
// 그 message 를 그대로 쓰고, 없으면 부르는 쪽이 준 기본 문구를 쓴다.
//
// 화면이 상태 코드를 보고 문장을 지어내지 않는다. 같은 409 라도 상태 전이 충돌과 낙관적 락 재시도 소진은
// 사정이 달라, 상태 코드로 고른 문장은 한쪽에서 틀린다.
export async function bffErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string" &&
    body.message !== ""
  ) {
    return body.message;
  }
  return fallback;
}
