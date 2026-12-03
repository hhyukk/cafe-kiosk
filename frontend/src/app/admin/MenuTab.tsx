"use client";

import { useState } from "react";
import { formatPrice } from "@/app/admin/formatPrice";
import MenuFormModal from "@/app/admin/MenuFormModal";
import {
  createMenu,
  discontinueMenu,
  modifyMenu,
  type MenuFormValues,
  type MenuItem,
} from "@/app/admin/menus";
import { useMenus } from "@/app/admin/useMenus";

const EMPTY_FORM: MenuFormValues = { category: "", menu_name: "", price: "" };

// 수정 창의 칸을 지금 메뉴의 값으로 채운다. 폼은 칸의 값을 문자열로 다루므로 가격도 문자열로 바꾼다
function toFormValues(menu: MenuItem): MenuFormValues {
  return {
    category: menu.category,
    menu_name: menu.menu_name,
    price: String(menu.price),
  };
}

// 관리자 메뉴 탭의 내용이다. 판매 중인 메뉴를 사진, 이름, 분류, 가격 표로 보여 주고 메뉴를 등록하고 고치고
// 판매를 멈춘다.
//
// 사진이 깨져도 숨기지 않는다. 손님 화면은 깨진 사진을 감추지만, 관리자 표에서는 고칠 대상으로 보이는
// 편이 낫다.
export default function MenuTab() {
  const { menus, loadError, reload } = useMenus();
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  // 동작이 성공했을 때 띄우는 문장이다. 조회 오류와 따로 둔다. 한 상태에 두면 성공 뒤 다시 읽은 조회가
  // 이 문장을 곧바로 지운다.
  const [notice, setNotice] = useState("");
  // 표에서 바로 하는 동작인 판매 중단이 실패했을 때의 문장이다. 등록과 수정의 실패는 창 안에 뜬다
  const [actionError, setActionError] = useState("");
  // 판매 중단 요청이 나가 있는 메뉴다. 있는 동안 모든 행의 버튼을 막는다. 멈추는 중인 메뉴를 고치거나
  // 두 번 누르지 않게 한다. 주방 화면이 상태를 바꾸는 동안 모든 카드의 버튼을 막는 것과 같다
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const busy = deletingId !== null;

  const openCreate = () => {
    setNotice("");
    setActionError("");
    setIsCreating(true);
  };

  // 등록이 끝나면 목록을 다시 읽는다. 새 메뉴의 id 와 재고 행은 서버가 만들므로, 화면이 목록에 직접
  // 끼워 넣으려면 서버가 정한 값을 흉내 내야 한다.
  const handleCreated = (message: string) => {
    setIsCreating(false);
    setNotice(message);
    reload();
  };

  const openEdit = (menu: MenuItem) => {
    setNotice("");
    setActionError("");
    setEditing(menu);
  };

  // 고친 뒤에도 다시 읽는다. 화면이 보낸 값이 아니라 서버가 저장한 값을 보여야 한다
  const handleEdited = (message: string) => {
    setEditing(null);
    setNotice(message);
    reload();
  };

  // 판매 중단은 이 화면에서 되돌릴 방법이 없어 한 번 더 묻는다. 권한을 묻는 자리가 아니다. 누가 멈출 수
  // 있는지는 백엔드가 점주 토큰으로 판단한다.
  const handleDiscontinue = async (menu: MenuItem) => {
    if (busy) return;
    if (
      !window.confirm(
        `'${menu.menu_name}' 메뉴를 판매 중단할까요? 손님 목록과 주문에서 빠지고, 이 화면에서는 되돌릴 수 없습니다.`
      )
    ) {
      return;
    }

    setDeletingId(menu.menu_id);
    setNotice("");
    setActionError("");
    const result = await discontinueMenu(menu);
    if (result.ok) {
      setNotice(result.message);
      reload();
    } else {
      setActionError(result.message);
    }
    setDeletingId(null);
  };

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
    <>
      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-800">메뉴 목록</h2>
          <button
            type="button"
            onClick={openCreate}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            메뉴 등록
          </button>
        </div>
        {notice !== "" && (
          <p
            role="status"
            className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          >
            {notice}
          </p>
        )}
        {actionError !== "" && (
          <p
            role="alert"
            className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800"
          >
            {actionError}
          </p>
        )}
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
                <th className="w-40 px-4 py-3 text-center">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {menus.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-slate-500" colSpan={5}>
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
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(menu)}
                          disabled={busy}
                          className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDiscontinue(menu)}
                          disabled={busy}
                          className="rounded-md border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingId === menu.menu_id ? "중단 중..." : "삭제"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {isCreating && (
        <MenuFormModal
          title="메뉴 등록"
          submitLabel="등록하기"
          initial={EMPTY_FORM}
          save={createMenu}
          onSaved={handleCreated}
          onClose={() => setIsCreating(false)}
        />
      )}

      {editing !== null && (
        <MenuFormModal
          title="메뉴 수정"
          submitLabel="수정하기"
          initial={toFormValues(editing)}
          save={(values, file) => modifyMenu(editing, values, file)}
          onSaved={handleEdited}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
