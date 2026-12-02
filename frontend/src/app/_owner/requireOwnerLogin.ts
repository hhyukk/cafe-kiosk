import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasOwnerToken } from "@/app/api/_lib/ownerToken";
import { loginPath } from "@/app/login/loginPath";

// 점주 화면의 페이지가 맨 먼저 부른다. 토큰 쿠키가 없으면 로그인 화면으로 보내고, 로그인이 끝나면
// path 로 돌아오게 한다. 서버 컴포넌트에서만 부른다.
//
// 레이아웃이나 proxy 가 아니라 페이지에서 부른다. 레이아웃은 화면 사이를 옮겨 다닐 때 다시 돌지 않고
// 지금 경로도 몰라 path 를 만들 수 없다. proxy 는 점주 경로를 페이지와 떨어진 matcher 에 따로 적게
// 한다. 페이지가 부르면 로그인 화면은 이 함수를 부를 일이 없어, 로그인하지 않은 점주를 로그인 화면이
// 다시 로그인 화면으로 보내는 고리도 생기지 않는다.
//
// 쿠키를 읽으므로 이 함수를 부른 페이지는 요청마다 그려진다. 정적으로 굳은 화면이 로그인 여부와
// 상관없이 나가지 않는다.
//
// redirect 는 예외를 던져 흐름을 끊는다. 부르는 쪽이 try 로 감싸면 그 예외가 잡혀 이동이 사라지므로
// 감싸지 않는다.
export async function requireOwnerLogin(path: string): Promise<void> {
  if (!hasOwnerToken(await cookies())) {
    redirect(loginPath(path));
  }
}
