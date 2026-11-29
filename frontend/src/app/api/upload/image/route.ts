import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { ownerAuthHeader } from "@/app/api/_lib/ownerToken";

// 화면이 이미지를 고를 때 보는 기준과 같다. 5MB 이하를 허용하므로 정확히 5MB 는 통과한다
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// 메뉴 이미지 업로드. 브라우저가 8080 을 직접 부르지 않게 BFF 가 중계하고, 점주 라우트라 쿠키의 토큰을 싣는다.
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");

    // get 이 돌려주는 값은 File 이나 문자열이다. 문자열을 걸러 내면 File 만 남으므로 instanceof 로
    // 런타임의 File 클래스가 같은지에 기대지 않는다. 문장은 백엔드가 빈 파일에 쓰는 것과 같다
    if (!file || typeof file === "string") {
      return NextResponse.json(
        { message: "파일이 비어있습니다" },
        { status: 400 }
      );
    }

    // 백엔드는 5MB 를 넘는 업로드를 컨트롤러 앞의 multipart 한도에서 거절하는데, 남은 본문이 길면 연결이
    // 끊겨 응답이 브라우저까지 오지 않을 수 있다. 여기서 먼저 재서 큰 본문을 백엔드로 보내지 않는다.
    // 화면은 고를 때 이미 막으므로 이 검사는 화면을 거치지 않은 요청의 몫이다
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { message: "파일 크기는 5MB를 초과할 수 없습니다" },
        { status: 400 }
      );
    }

    // 받은 본문을 그대로 흘리지 않고 file 하나만 새로 담는다. 백엔드에 닿는 필드는 BFF 가 정한다.
    // Content-Type 은 적지 않는다. fetch 가 FormData 를 보내며 boundary 를 붙인 값을 직접 단다
    const forwarded = new FormData();
    forwarded.append("file", file);

    const backendResponse = await fetch(backendUrl("/api/upload/image"), {
      method: "POST",
      headers: ownerAuthHeader(request),
      body: forwarded,
    });

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "이미지 업로드에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    // 백엔드는 RsData 봉투로 준다. 화면이 data.imageUrl 을 메뉴 등록에 실으므로 message 와 data 를 넘긴다
    const responseBody = await backendResponse.json();
    return NextResponse.json(
      { message: responseBody.message, data: responseBody.data },
      { status: 200 }
    );
  } catch (error) {
    console.error("이미지 업로드 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
