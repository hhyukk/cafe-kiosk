import Link from "next/link";
import LogoutButton from "@/app/_owner/LogoutButton";

// 관리자 화면의 탭이다. 탭마다 경로가 하나씩 있다. 링크의 href 와 각 탭 페이지가 requireOwnerLogin 에
// 넘기는 경로를 이 표 하나에서 꺼내야 둘이 갈리지 않는다.
//
// 탭을 쿼리가 아니라 경로로 가른다. 경로가 곧 탭이라, 쿠키 없이 연 페이지는 requireOwnerLogin 이 그
// 경로를 next 에 싣고 401 과 로그아웃은 redirectToLogin 이 지금 경로를 싣는다. 새로고침도 로그인 왕복도
// 같은 탭으로 돌아온다. 쿼리로 가르면 페이지가 searchParams 를 먼저 읽어 로그인 검사가 첫 줄에서 밀리고,
// next 에 실을 쿼리를 따로 지어야 한다. 없는 탭은 없는 경로라 Next 가 404 로 답한다.
//
// 페이지가 실제로 있는 탭만 넣는다. 표에 넣는 순간 모든 탭의 머리글에 그 링크가 걸린다.
export const ADMIN_TABS = {
  menu: { path: "/admin", label: "메뉴" },
} as const;

export type AdminTab = keyof typeof ADMIN_TABS;

// 관리자 화면의 머리글이다. 제목, 탭, 로그아웃 버튼을 그린다.
//
// 지금 탭은 각 페이지가 current 로 넘긴다. pathname 으로 고르지 않는 것은 /admin 이 다른 탭 경로의
// 앞부분이라 startsWith 로 보면 메뉴 탭이 늘 켜지기 때문이다.
//
// 레이아웃에 두지 않고 페이지가 그린다. 레이아웃은 탭을 옮길 때 다시 돌지 않아 지금 탭을 모른다. 페이지가
// 그리면 주방 화면과 모양이 같고, 로그인 검사도 지금처럼 페이지에만 남는다.
export default function AdminHeader({ current }: { current: AdminTab }) {
  return (
    <header className="mx-auto mb-6 max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-800">관리자</h1>
        <LogoutButton />
      </div>
      <nav
        aria-label="관리자 탭"
        className="mt-4 flex gap-1 border-b border-slate-200"
      >
        {Object.entries(ADMIN_TABS).map(([tab, { path, label }]) => (
          <Link
            key={tab}
            href={path}
            aria-current={tab === current ? "page" : undefined}
            className={
              tab === current
                ? "-mb-px border-b-2 border-emerald-600 px-4 py-2 text-sm font-semibold text-slate-900"
                : "-mb-px border-b-2 border-transparent px-4 py-2 text-sm font-medium text-slate-500 transition hover:text-slate-800"
            }
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
