import { NextResponse } from "next/server";
import { clearOwnerToken } from "@/app/api/_lib/ownerToken";

// 점주 로그아웃. 백엔드에는 로그아웃 엔드포인트가 없고 BFF 가 토큰 쿠키를 지우는 것으로 성립한다.
// 토큰이 stateless 라 서버에 지울 상태가 없어서다. 그 대가로 이미 복사된 토큰은 만료까지 유효하다.
//
// 쿠키가 없어도 200 이다. 이미 로그아웃했거나 만료된 토큰을 든 채 눌러도 실패하지 않아야 한다.
// 상태를 바꾸는 요청이라 POST 로만 받는다.
export async function POST() {
  const response = NextResponse.json(
    { message: "로그아웃되었습니다." },
    { status: 200 }
  );
  clearOwnerToken(response);
  return response;
}
