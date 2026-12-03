"use client";

import { formatPrice } from "@/app/admin/formatPrice";
import { useMenus } from "@/app/admin/useMenus";

// 관리자 메뉴 탭의 내용이다. 판매 중인 메뉴를 사진, 이름, 분류, 가격 표로 보여 준다.
//
// 사진이 깨져도 숨기지 않는다. 손님 화면은 깨진 사진을 감추지만, 관리자 표에서는 고칠 대상으로 보이는
// 편이 낫다.
export default function MenuTab() {
  const { menus, loadError } = useMenus();

  if (menus === null) {
    return loadError ? (
      <p role="alert" className="text-sm text-rose-600">
        {loadError}
      </p>
    ) : (
      <p className="text-sm text-slate-500">메뉴를 불러오는 중...</p>
    );
  }

  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-800">메뉴 목록</h2>
      {loadError && (
        <p
          role="alert"
          className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {loadError}
        </p>
      )}
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="w-[120px] px-4 py-3 text-center">사진</th>
              <th className="px-4 py-3">이름</th>
              <th className="px-4 py-3">분류</th>
              <th className="w-32 px-4 py-3 text-right">가격</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {menus.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-center text-slate-500" colSpan={4}>
                  판매 중인 메뉴가 없습니다.
                </td>
              </tr>
            ) : (
              menus.map((menu) => (
                <tr key={menu.menu_id}>
                  <td className="px-4 py-3">
                    {menu.img_url ? (
                      <img
                        src={menu.img_url}
                        alt={menu.menu_name}
                        className="mx-auto h-14 w-14 rounded-md border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="mx-auto h-14 w-14 rounded-md border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200" />
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    {menu.menu_name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{menu.category}</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-800">
                    {formatPrice(menu.price)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
