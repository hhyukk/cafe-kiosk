import type { Metadata } from "next";
import LoginForm from "@/app/login/LoginForm";

export const metadata: Metadata = {
  title: "점주 로그인",
};

// 점주 화면으로 들어가는 경유지다. 손님 화면에서 여기로 오는 링크는 두지 않는다. 화면을 나누는 까닭이
// 손님 화면과 점주 화면 사이의 이동 경로를 없애는 데 있어서다.
//
// next 쿼리는 여기서 판정하지 않고 값으로만 넘긴다. 판정은 실제 출처를 아는 브라우저가 이동 직전에
// 한다. 같은 이름이 여럿이면 어느 값을 믿을지 고르지 않고 없는 것으로 본다.
//
// 폼에서 useSearchParams 로 읽지 않는다. 정적 페이지에서 Suspense 경계 없이 쓰면 next build 가 멈추고,
// 경계를 두면 첫 HTML 에 폼 대신 대체 화면이 나간다.
export default async function LoginPage(props: PageProps<"/login">) {
  const { next } = await props.searchParams;
  return (
    <div className="flex min-h-screen items-start justify-center bg-slate-100 px-4 py-12">
      <main className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-4 text-xl font-semibold text-slate-800">점주 로그인</h1>
        <LoginForm next={typeof next === "string" ? next : undefined} />
      </main>
    </div>
  );
}
