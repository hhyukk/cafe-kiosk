import { bffErrorMessage } from "@/app/_owner/ownerFetch";

// GET /api/menu 가 돌려주는 메뉴 하나. 백엔드 MenuDto.MenuListResponse 를 BFF 가 이름 그대로 넘긴다.
export type MenuItem = {
  menu_id: number;
  category: string;
  menu_name: string;
  price: number;
  // 이미지 없이 등록한 메뉴는 비어 있다
  img_url: string | null;
  // 재고 행이 없는 메뉴는 null 이다. 없는 것과 0 개인 것을 서버가 구분해 내려준다
  stock: number | null;
  sold_out: boolean;
};

export type MenusResult =
  | { ok: true; menus: MenuItem[] }
  | { ok: false; message: string };

// 판매 중인 메뉴 목록을 읽는다. 판매를 멈춘 메뉴는 백엔드가 빼고 준다.
//
// ownerFetch 가 아니라 fetch 로 부른다. /api/menu 는 손님도 부르는 라우트라 토큰을 싣지 않고 401 을
// 내지 않는다. 토큰이 무효하면 점주 라우트를 부르는 순간 ownerFetch 가 로그인으로 보낸다.
export async function fetchMenus(): Promise<MenusResult> {
  try {
    const response = await fetch("/api/menu", { cache: "no-store" });
    if (!response.ok) {
      return {
        ok: false,
        message: await bffErrorMessage(
          response,
          "메뉴 목록을 불러오지 못했습니다."
        ),
      };
    }
    const body = await response.json();
    return { ok: true, menus: body.data };
  } catch (err) {
    console.error(err);
    return { ok: false, message: "메뉴 목록을 불러오지 못했습니다." };
  }
}
