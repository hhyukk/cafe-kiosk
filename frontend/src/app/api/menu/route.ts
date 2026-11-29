import { NextRequest, NextResponse } from "next/server";
import { backendUrl } from "@/app/api/_lib/backend";

export async function GET() {
  try {
    const backendResponse = await fetch(backendUrl("/api/menu"), {
      cache: "no-store",
    });

    if (!backendResponse.ok) {
      let errorMessage = "백엔드 메뉴 조회에 실패했습니다.";
      // 백엔드 실패 본문이 RsData 봉투일 때만 그 message 를 넘긴다. resultCode 와 message 가 둘 다
      // 문자열이고 message 가 비어 있지 않아야 봉투로 본다. 봉투가 아닌 본문은 /error 로 나간 Boot
      // 기본 오류 본문인데, 로컬 bootRun 은 devtools 가 켜져 그 본문의 message 에 예외 원문이 실린다.
      // GlobalExceptionHandler 가 일부러 감춘 원문을 BFF 가 화면으로 내보내지 않게 기본 문구로 둔다.
      // 본문은 한 번만 읽힌다. json 이 실패한 뒤 text 를 다시 불러도 성공하지 않는다.
      const errorBody: unknown = await backendResponse.json().catch(() => null);
      if (
        typeof errorBody === "object" &&
        errorBody !== null &&
        "resultCode" in errorBody &&
        typeof errorBody.resultCode === "string" &&
        "message" in errorBody &&
        typeof errorBody.message === "string" &&
        errorBody.message !== ""
      ) {
        errorMessage = errorBody.message;
      }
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
    const body = await request.json();

    // 요청 데이터 검증
    if (
      !body.category ||
      !body.menu_name ||
      typeof body.price !== "number"
    ) {
      return NextResponse.json(
        { message: "필수 필드가 누락되었습니다." },
        { status: 400 }
      );
    }

    // 가격 상한 검증 (품목 제안 최대 10,000,000원)
    if (body.price < 0 || body.price > 10_000_000) {
      return NextResponse.json(
        { message: "품목 제안 금액은 0원 이상 10,000,000원 이하만 가능합니다." },
        { status: 400 }
      );
    }

    // 실제 백엔드 서버로 데이터 전송
    const backendResponse = await fetch(backendUrl("/api/menu"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: body.category,
        menuName: body.menu_name,
        price: body.price,
        imageURL: body.image ?? "",
      }),
    });

    if (!backendResponse.ok) {
      let errorMessage = "백엔드 메뉴 생성에 실패했습니다.";
      // 실패 본문을 읽는 판정과 그 이유는 위 GET 의 실패 갈래 주석에 있다
      const errorBody: unknown = await backendResponse.json().catch(() => null);
      if (
        typeof errorBody === "object" &&
        errorBody !== null &&
        "resultCode" in errorBody &&
        typeof errorBody.resultCode === "string" &&
        "message" in errorBody &&
        typeof errorBody.message === "string" &&
        errorBody.message !== ""
      ) {
        errorMessage = errorBody.message;
      }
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
    console.error("상품 추가 제안 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

