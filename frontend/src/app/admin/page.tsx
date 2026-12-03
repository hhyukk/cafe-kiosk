import type { Metadata } from "next";
import { requireOwnerLogin } from "@/app/_owner/requireOwnerLogin";
import AdminHeader, { ADMIN_TABS } from "@/app/admin/AdminHeader";
import MenuTab from "@/app/admin/MenuTab";

export const metadata: Metadata = {
  title: "관리자",
};

// 관리자 화면의 메뉴 탭이다. /admin 자체를 첫 탭으로 둔다. 메뉴 탭에 경로를 따로 주면 /admin 을 그
// 경로로 넘기는 페이지가 하나 더 생긴다.
//
// 손님 화면에서 여기로 오는 링크는 두지 않는다. 화면을 나누는 까닭이 손님 화면과 점주 화면 사이의 이동
// 경로를 없애는 데 있어서다.
export default async function AdminMenuPage() {
  await requireOwnerLogin(ADMIN_TABS.menu.path);
  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6">
      <AdminHeader current="menu" />
      <main className="mx-auto max-w-6xl">
        <MenuTab />
      </main>
    </div>
  );
}
