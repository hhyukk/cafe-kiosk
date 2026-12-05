import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { ownerAuthHeader } from "@/app/api/_lib/ownerToken";

// Next.js 16부터 라우트 핸들러의 params 는 Promise 다.
//
// 이 라우트를 부르는 화면은 아직 없다. 재고 조정은 관리자 기능이고 손님 화면에
// 관리자 기능을 새로 얹지 않기로 했으므로, 실제 사용은 관리자 화면의 재고 탭이 생기는 단계에서 시작된다.
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ menuId: string }> }
) {
  try {
    const { menuId } = await context.params;

    // 숫자만 백엔드로 보낸다. 이 값은 백엔드 URL 의 경로 한 칸이 되는데, 점 두 개를 품은 값을 이어
    // 붙이면 fetch 가 경로를 정규화해 다른 백엔드 경로를 부른다. 이 라우트는 점주 토큰을 실은 채
    // 부르므로 그 경로가 401 로 막히지 않고 점주 권한으로 닿는다.
    //
    // 경로에서 온 값이라고 안전하지 않다. Next 는 params 를 디코딩해 넘기므로 ..%2F 를 품은 한 칸이
    // ../ 가 되어 온다. .. 만 있는 칸은 브라우저와 Next 가 먼저 지워 여기까지 오지 않는다.
    if (!/^\d+$/.test(menuId)) {
      return NextResponse.json(
        { message: "메뉴 ID는 숫자여야 합니다." },
        { status: 400 }
      );
    }

    // 깨진 JSON 은 빈 객체로 받고, 파싱에 성공해 null 이 되는 JSON null 은 필수 필드를 ?. 로 읽어 거른다.
    // 둘 다 500 이 아니라 필드가 빠진 요청과 같은 400 이 된다
    const body = await request.json().catch(() => ({}));

    // 0 은 유효한 수량이다. 품절 처리를 하는 방법이 이것뿐이므로 !body.quantity 같은
    // falsy 검사로 거르면 안 된다. 그렇게 하면 품절 처리가 통째로 400 이 되고,
    // 그 사실이 오류 메시지에 드러나지도 않는다.
    if (
      typeof body?.quantity !== "number" ||
      !Number.isInteger(body?.quantity) ||
      body?.quantity < 0
    ) {
      return NextResponse.json(
        { message: "재고 수량은 0 이상의 정수여야 합니다." },
        { status: 400 }
      );
    }

    const backendResponse = await fetch(
      backendUrl(`/api/stock/${menuId}`),
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...ownerAuthHeader(request),
        },
        body: JSON.stringify({ quantity: body.quantity }),
      }
    );

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "재고 조정에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    // 확정된 수량을 그대로 내보낸다. 다른 라우트가 message 하나로 줄이는 것과 다른 이유는
    // 부르는 쪽이 그 숫자를 알아야 목록을 다시 읽지 않고 화면을 갱신할 수 있어서다.
    let message = "재고를 조정하였습니다.";
    let data = null;
    try {
      const responseBody = await backendResponse.json();
      message = responseBody.message || message;
      data = responseBody.data ?? null;
    } catch {
      // ignore
    }

    return NextResponse.json({ message, data }, { status: 200 });
  } catch (error) {
    console.error("재고 조정 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
