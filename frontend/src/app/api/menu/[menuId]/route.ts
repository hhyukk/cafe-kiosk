import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { ownerAuthHeader } from "@/app/api/_lib/ownerToken";

// Next.js 16부터 라우트 핸들러의 params 는 Promise 다.
export async function DELETE(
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

    const backendResponse = await fetch(
      backendUrl(`/api/menu/delete/${menuId}`),
      {
        method: "DELETE",
        headers: ownerAuthHeader(request),
      }
    );

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "백엔드 메뉴 삭제에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    // 백엔드는 RsData 봉투로 준다. 화면은 message 만 읽으므로 그것만 넘긴다
    let message = "메뉴가 삭제되었습니다.";
    try {
      const responseBody = await backendResponse.json();
      message = responseBody.message || message;
    } catch {
      // ignore
    }

    return NextResponse.json({ message }, { status: 200 });
  } catch (error) {
    console.error("메뉴 삭제 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ menuId: string }> }
) {
  try {
    const { menuId } = await context.params;

    // 숫자만 백엔드로 보낸다. 까닭은 위 DELETE 의 같은 검사에 적었다. 본문을 읽기 전에 거른다
    if (!/^\d+$/.test(menuId)) {
      return NextResponse.json(
        { message: "메뉴 ID는 숫자여야 합니다." },
        { status: 400 }
      );
    }

    // 깨진 JSON 은 빈 객체로 받고, 파싱에 성공해 null 이 되는 JSON null 은 필수 필드를 ?. 로 읽어 거른다.
    // 둘 다 500 이 아니라 필드가 빠진 요청과 같은 400 이 된다
    const body = await request.json().catch(() => ({}));

    if (!body?.category || !body?.menu_name || typeof body?.price !== "number") {
      return NextResponse.json(
        { message: "필수 필드가 누락되었습니다." },
        { status: 400 }
      );
    }

    // 최종 판정은 백엔드의 Menu 가 한다. 등록처럼 여기서도 범위를 먼저 봐서 서버까지 가지 않고 알려 준다
    if (body.price < 0 || body.price > 10_000_000) {
      return NextResponse.json(
        { message: "메뉴 가격은 0원 이상 10,000,000원 이하만 가능합니다." },
        { status: 400 }
      );
    }

    const backendResponse = await fetch(
      backendUrl(`/api/menu/modify/${menuId}`),
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...ownerAuthHeader(request),
        },
        body: JSON.stringify({
          menu_id: Number(menuId),
          menu_name: body.menu_name,
          price: body.price,
          img_url: body.image ?? "",
          category: body.category,
        }),
      }
    );

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "백엔드 메뉴 수정에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    let message = "메뉴가 수정되었습니다.";
    try {
      const data = await backendResponse.json();
      if (data && (data.message || data.msg)) {
        message = data.message || data.msg;
      }
    } catch {
      // ignore (RsData가 text로 올 수도 있음)
    }

    return NextResponse.json({ message }, { status: 200 });
  } catch (error) {
    console.error("메뉴 수정 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
