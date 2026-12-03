import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { ownerAuthHeader } from "@/app/api/_lib/ownerToken";

// 주방과 점주가 볼 주문 목록. 백엔드 GET /api/orders 를 중계하고 점주 쿠키의 토큰을 싣는다.
// 상태를 바꾸지 않는 GET 이어야 한다. 그 까닭은 ownerToken.ts 의 SameSite 주석에 있다.
//
// status 쿼리는 값을 검사하지 않고 첫 값만 인코딩해 넘긴다. 쿼리 값이라 백엔드 경로를 바꾸지 못하고,
// 잘못된 값은 백엔드가 400-1 로 답한다. 여기에 상태 허용 목록을 두면 백엔드 OrderStatus 의 사본이
// 하나 더 생겨, 상태가 바뀌는 날 한쪽만 고쳐진다. 값이 백엔드 경로 한 칸이 되는 history 라우트는
// 사정이 달라 숫자 검사를 둔다.
export async function GET(request: NextRequest) {
  try {
    const status = request.nextUrl.searchParams.get("status");
    const query =
      status === null ? "" : `?${new URLSearchParams({ status }).toString()}`;

    const backendResponse = await fetch(backendUrl(`/api/orders${query}`), {
      method: "GET",
      headers: ownerAuthHeader(request),
      // 주문 상태는 계속 바뀐다. 캐시된 응답이 돌아오면 주방이 지난 상태를 보게 된다
      cache: "no-store",
    });

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "주문 목록 조회에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    // 백엔드는 RsData 봉투로 준다. 재고 라우트처럼 message 와 data 만 골라 넘긴다
    const responseBody = await backendResponse.json();
    return NextResponse.json(
      { message: responseBody.message, data: responseBody.data },
      { status: 200 }
    );
  } catch (error) {
    console.error("주문 목록 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
