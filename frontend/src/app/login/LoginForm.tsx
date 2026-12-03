"use client";

import React, { useState } from "react";
import { bffErrorMessage } from "@/app/_owner/ownerFetch";
import { safeNextPath } from "@/app/login/safeNextPath";

type LoginFormProps = {
  // 판정하지 않은 next 쿼리 원문이다. 링크의 href 처럼 렌더에 쓰는 순간 판정을 거치지 않는 이동 경로가
  // 하나 더 생기므로, 로그인이 성공한 뒤 safeNextPath 를 거쳐서만 쓴다.
  next: string | undefined;
};

export default function LoginForm({ next }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (response.ok) {
        // 클라이언트 라우터로 옮기지 않고 문서를 새로 받는다. 쿠키는 BFF 응답이 심었으므로 라우터는
        // 로그인 상태가 바뀐 것을 모르고, 정적 화면의 응답과 공유 레이아웃을 로그인 전에 받아 둔 그대로
        // 다시 쓸 수 있다. 문서 이동이면 행선지가 새 쿠키를 든 첫 방문과 똑같이 그려진다. assign 이 아니라
        // replace 라서 뒤로 가기가 이 폼으로 돌아오지 않는다.
        //
        // 행선지는 safeNextPath 가 고른다. next 가 이 앱 안의 경로가 아니면 기본 경로로 간다.
        //
        // 제출 중 상태를 풀지 않는다. 이동이 끝나기 전에 다시 눌러 로그인 요청이 한 번 더 나가지 않게 한다.
        window.location.replace(safeNextPath(next, window.location.origin));
        return;
      }

      // BFF 가 준 문장을 그대로 띄운다. 이메일과 비밀번호 중 어느 쪽이 틀렸는지 말하지 않는 것은 백엔드가
      // 지키는 규칙이라, 화면이 상태 코드를 보고 문장을 지어내면 그 규칙이 화면에서 깨질 수 있다.
      //
      // 문장 고르기는 bffErrorMessage 에 맡긴다. 이 try 안에 조건식을 두면 React Compiler 가 이 컴포넌트를
      // 통째로 건너뛰어 컴파일러 규칙이 하나도 돌지 않는다. 조건식이 모듈 함수 안에 있으면 상관없다.
      setErrorMessage(await bffErrorMessage(response, "로그인에 실패했습니다."));
    } catch (err) {
      console.error(err);
      setErrorMessage("로그인 중 오류가 발생했습니다.");
    }
    setIsSubmitting(false);
  };

  // method 를 post 로 둔다. 하이드레이션 전에 Enter 를 누르면 브라우저가 이 폼을 직접 보내는데, 기본값인
  // get 이면 비밀번호가 주소창과 방문 기록에 남는다. 설치된 Next 16.0.10 은 서버 액션이 아닌 urlencoded
  // POST 를 받으면 페이지를 그대로 그린다.
  //
  // noValidate 로 브라우저의 입력 검사를 끈다. 빈 값 판정과 그 문장은 BFF 가 백엔드와 같은 문장으로 이미
  // 갖고 있다. required 를 더하면 같은 판정이 세 곳이 되고, 문장은 브라우저 언어를 따라간다.
  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm font-medium text-slate-700">이메일</span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium text-slate-700">비밀번호</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isSubmitting}
          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
        />
      </label>
      {errorMessage && (
        <p role="alert" className="text-sm text-rose-600">
          {errorMessage}
        </p>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? "로그인 중..." : "로그인"}
      </button>
    </form>
  );
}
