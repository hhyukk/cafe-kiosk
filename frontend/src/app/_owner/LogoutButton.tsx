"use client";

import { useState } from "react";
import { redirectToLogin } from "@/app/login/loginPath";

// 점주 화면이 함께 쓰는 로그아웃 버튼이다. BFF 가 토큰 쿠키를 지우면 로그인 화면으로 보낸다.
//
// 로그인 화면에 지금 경로를 next 로 싣는다. 공용 주방 단말에서 다음 사람이 로그인하면 이 화면으로
// 돌아온다. next 를 빼면 로그인 뒤 기본 행선지로 가서 주방 태블릿이 다른 화면에 떨어진다.
//
// BFF 가 실패를 돌려주거나 요청이 닿지 않으면 이동하지 않는다. 쿠키가 남았는데 로그아웃된 것처럼
// 보이면, 다음 사람이 앞사람의 권한으로 화면을 쓰게 된다. 로그아웃 라우트는 백엔드를 부르지 않아
// 실패를 설명하는 message 가 없으므로 문장은 여기서 정한다.
export default function LogoutButton() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleClick = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (response.ok) {
        // 이동이 끝나기 전에 다시 누르지 않게 버튼을 풀지 않는다
        redirectToLogin();
        return;
      }
    } catch (err) {
      console.error(err);
    }
    setErrorMessage("로그아웃하지 못했습니다. 다시 눌러 주세요.");
    setIsLoggingOut(false);
  };

  return (
    <div className="flex items-center gap-3">
      {errorMessage && (
        <p role="alert" className="text-sm text-rose-600">
          {errorMessage}
        </p>
      )}
      <button
        type="button"
        onClick={handleClick}
        disabled={isLoggingOut}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoggingOut ? "로그아웃 중..." : "로그아웃"}
      </button>
    </div>
  );
}
