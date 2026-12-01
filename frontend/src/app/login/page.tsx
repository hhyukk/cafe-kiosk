import type { Metadata } from "next";
import LoginForm from "@/app/login/LoginForm";

export const metadata: Metadata = {
  title: "점주 로그인",
};

// 점주 화면으로 들어가는 경유지다. 손님 화면에서 여기로 오는 링크는 두지 않는다. 화면을 나누는 까닭이
// 손님 화면과 점주 화면 사이의 이동 경로를 없애는 데 있어서다.
export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-start justify-center bg-slate-100 px-4 py-12">
      <main className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-4 text-xl font-semibold text-slate-800">점주 로그인</h1>
        <LoginForm />
      </main>
    </div>
  );
}
