import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { ownerAuthHeader } from "@/app/api/_lib/ownerToken";

// 점주가 주문을 다음 단계로 넘기거나 취소한다. 백엔드 PATCH /api/order/{orderId}/status 로 중계하고
// 점주 쿠키의 토큰을 싣는다. 어떤 전이가 되는지는 백엔드의 Order 가 판단하고, 안 되면 409 다.
//
// BFF 경로는 백엔드를 따르지 않고 orders 아래에 둔다. 백엔드처럼 app/api/order/[orderId] 에 두면,
// 손님이 대기번호로 주문을 조회하는 라우트가 app/api/order/[orderNumber] 로 오는 날 같은 자리의 동적
// 세그먼트 이름이 갈린다. Next 는 이름이 다른 두 동적 세그먼트를 한 자리에 두지 못한다.
//
// Next.js 16부터 라우트 핸들러의 params 는 Promise 다.
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;

    // 숫자만 백엔드로 보낸다. 이 값은 백엔드 URL 의 경로 한 칸이 되는데, 점 두 개를 품은 값을 이어
    // 붙이면 fetch 가 경로를 정규화해 다른 백엔드 경로를 부른다. history 라우트는 토큰을 싣지 않아 그
    // 경로가 401 로 막히지만, 이 라우트는 점주 토큰을 실은 채 부른다.
    if (!/^\d+$/.test(orderId)) {
      return NextResponse.json(
        { message: "주문 ID는 숫자여야 합니다." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));

    // 본문이 JSON null 이면 파싱이 성공해 body 가 null 이 된다. 그래서 속성은 ?. 로 읽는다. 그냥 읽으면
    // TypeError 가 되어 400 이어야 할 요청이 500 으로 나간다.
    const status = body?.status;

    // 백엔드의 @NotNull 과 같은 판정이다. 어느 상태로 갈 수 있는지는 여기서 보지 않는다. 그 규칙은
    // Order 가 소유하고, 여기에 다시 적으면 상태 전이 규칙이 두 곳이 된다.
    if (typeof status !== "string" || status === "") {
      return NextResponse.json(
        { message: "바꿀 상태를 보내야 합니다." },
        { status: 400 }
      );
    }

    const backendResponse = await fetch(
      backendUrl(`/api/order/${orderId}/status`),
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...ownerAuthHeader(request),
        },
        // 받은 본문을 통째로 넘기지 않고 status 하나만 다시 담는다
        body: JSON.stringify({ status }),
      }
    );

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "주문 상태 변경에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    // 성공 봉투의 data 는 비어 있다. 부르는 쪽은 목록을 다시 읽어 바뀐 상태를 본다
    const responseBody = await backendResponse.json();
    return NextResponse.json(
      { message: responseBody.message },
      { status: 200 }
    );
  } catch (error) {
    console.error("주문 상태 변경 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
