import { NextRequest, NextResponse } from "next/server";
import { backendErrorMessage, backendUrl } from "@/app/api/_lib/backend";
import { setOwnerToken } from "@/app/api/_lib/ownerToken";

// 점주 로그인. 백엔드가 준 토큰을 httpOnly 쿠키로 심고 브라우저에는 토큰을 뺀 나머지만 넘긴다.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = body?.email;
    const password = body?.password;

    // 백엔드의 @NotBlank 와 같은 판정이다. 비었으면 백엔드까지 가지 않고 백엔드와 같은 문장으로 알려 준다
    if (typeof email !== "string" || email.trim() === "") {
      return NextResponse.json(
        { message: "이메일을 입력하세요." },
        { status: 400 }
      );
    }
    if (typeof password !== "string" || password.trim() === "") {
      return NextResponse.json(
        { message: "비밀번호를 입력하세요." },
        { status: 400 }
      );
    }

    const backendResponse = await fetch(backendUrl("/api/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!backendResponse.ok) {
      const message = await backendErrorMessage(
        backendResponse,
        "로그인에 실패했습니다."
      );
      return NextResponse.json(
        { message },
        { status: backendResponse.status }
      );
    }

    const responseBody = await backendResponse.json();
    const data = responseBody?.data;

    // 쿠키 수명은 백엔드가 준 expiresIn 이 정한다. 그 값이나 토큰이 없으면 백엔드 로그인 응답과 맞춘
    // 계약이 어긋난 것이다. 수명 없는 세션 쿠키로 조용히 떨어뜨리면 그 사실이 보이지 않으므로, 쿠키를
    // 심지 않고 500 으로 드러낸다. 오류 메시지에는 토큰을 싣지 않는다.
    if (
      typeof data?.accessToken !== "string" ||
      data.accessToken === "" ||
      !Number.isInteger(data?.expiresIn) ||
      data.expiresIn <= 0
    ) {
      throw new Error("로그인 응답에 accessToken 이나 양의 정수 expiresIn 이 없습니다.");
    }

    const response = NextResponse.json(
      {
        message: responseBody.message,
        data: { email: data.email, role: data.role },
      },
      { status: 200 }
    );
    setOwnerToken(response, data.accessToken, data.expiresIn);
    return response;
  } catch (error) {
    console.error("로그인 프록시 오류:", error);
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
