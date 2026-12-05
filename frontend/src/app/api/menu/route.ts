import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { ownerAuthHeader } from "@/app/api/_lib/ownerToken";

export async function GET() {
  try {
    const backendResponse = await fetch(backendUrl("/api/menu"), {
      cache: "no-store",
    });

    if (!backendResponse.ok) {
      const errorMessage = await backendErrorMessage(
        backendResponse,
        "백엔드 메뉴 조회에 실패했습니다."
      );
      return NextResponse.json(
        { message: errorMessage },
        { status: backendResponse.status }
      );
    }

    // 백엔드는 RsData 봉투로 준다. 주문 조회 라우트처럼 message 와 data 만 골라 넘긴다
    const responseBody = await backendResponse.json();
    return NextResponse.json(
      { message: responseBody.message, data: responseBody.data },
      { status: 200 }
    );
  } catch (error) {
    console.error("메뉴 조회 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    // 깨진 JSON 은 빈 객체로 받고, 파싱에 성공해 null 이 되는 JSON null 은 필수 필드를 ?. 로 읽어 거른다.
    // 둘 다 500 이 아니라 필드가 빠진 요청과 같은 400 이 된다
    const body = await request.json().catch(() => ({}));

    // 요청 데이터 검증
    if (
      !body?.category ||
      !body?.menu_name ||
      typeof body?.price !== "number"
    ) {
      return NextResponse.json(
        { message: "필수 필드가 누락되었습니다." },
        { status: 400 }
      );
    }

    // 최종 판정은 백엔드의 Menu 가 한다. 여기서 범위를 먼저 봐서 서버까지 가지 않고 알려 준다.
    // 범위와 문장은 수정 라우트와 같아야 한다
    if (body.price < 0 || body.price > 10_000_000) {
      return NextResponse.json(
        { message: "메뉴 가격은 0원 이상 10,000,000원 이하만 가능합니다." },
        { status: 400 }
      );
    }

    // 실제 백엔드 서버로 데이터 전송
    const backendResponse = await fetch(backendUrl("/api/menu"), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...ownerAuthHeader(request) },
      body: JSON.stringify({
        category: body.category,
        menuName: body.menu_name,
        price: body.price,
        imageURL: body.image ?? "",
      }),
    });

    if (!backendResponse.ok) {
      const errorMessage = await backendErrorMessage(
        backendResponse,
        "백엔드 메뉴 생성에 실패했습니다."
      );
      return NextResponse.json(
        { message: errorMessage },
        { status: backendResponse.status }
      );
    }

    // 백엔드는 RsData 봉투로 준다. 화면은 message 만 읽으므로 그것만 넘긴다
    let message = "생성되었습니다.";
    try {
      const responseBody = await backendResponse.json();
      message = responseBody.message || message;
    } catch {
      // ignore
    }

    // 성공 응답
    return NextResponse.json({ message }, { status: 200 });
  } catch (error) {
    console.error("메뉴 등록 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

