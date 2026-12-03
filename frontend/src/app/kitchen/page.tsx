import type { Metadata } from "next";
import LogoutButton from "@/app/_owner/LogoutButton";
import { requireOwnerLogin } from "@/app/_owner/requireOwnerLogin";
import KitchenBoard from "@/app/kitchen/KitchenBoard";

export const metadata: Metadata = {
  title: "주방",
};

// 바리스타가 들어온 주문을 보는 점주 화면이다. 손님 화면에서 여기로 오는 링크는 두지 않는다. 화면을
// 나누는 까닭이 손님 화면과 점주 화면 사이의 이동 경로를 없애는 데 있어서다.
export default async function KitchenPage() {
  await requireOwnerLogin("/kitchen");
  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6">
      <header className="mx-auto mb-6 flex max-w-6xl items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-800">주방</h1>
        <LogoutButton />
      </header>
      <main className="mx-auto max-w-6xl">
        <KitchenBoard />
      </main>
    </div>
  );
}
