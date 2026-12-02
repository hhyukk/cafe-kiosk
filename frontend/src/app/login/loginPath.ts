// 로그인 화면으로 보내는 주소를 만든다. 로그인이 끝나면 next 로 돌아온다.
//
// next 를 encodeURIComponent 로 감싼다. 감싸지 않으면 경로에 든 ? 나 & 나 # 가 로그인 화면 주소의
// 쿼리를 깨뜨려 그 경로가 그대로 돌아오지 않는다. 받는 쪽 safeNextPath 는 쿼리에서 한 번 풀린 값을
// 판정한다. 감싸서 보내는 쪽과 풀어서 판정하는 쪽을 한 폴더에 두어 그 약속이 한눈에 보이게 한다.
export function loginPath(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

// 지금 화면을 next 로 실어 로그인 화면으로 문서 이동한다. 브라우저에서만 부른다.
//
// 클라이언트 라우터로 옮기지 않는다. 로그인 상태는 BFF 응답이 쿠키로 바꾸므로 라우터는 그 변화를 모르고,
// 바뀌기 전에 받아 둔 화면을 다시 쓸 수 있다. LoginForm 이 로그인 뒤 문서 이동을 하는 것과 같은 이유다.
// assign 이 아니라 replace 라서 뒤로 가기가 떠나온 화면으로 돌아오지 않는다.
export function redirectToLogin(): void {
  window.location.replace(
    loginPath(window.location.pathname + window.location.search)
  );
}
