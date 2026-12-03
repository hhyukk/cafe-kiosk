import { bffErrorMessage, ownerFetch } from "@/app/_owner/ownerFetch";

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

// 메뉴 폼이 다루는 값이다. 칸에 적힌 그대로 담아 가격도 문자열이다.
export type MenuFormValues = {
  category: string;
  menu_name: string;
  price: string;
};

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

type UploadResult =
  | { ok: true; imageUrl: string }
  | { ok: false; message: string };

// 고른 이미지를 올리고 저장된 상대경로를 받는다.
async function uploadImage(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  const response = await ownerFetch("/api/upload/image", {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    return {
      ok: false,
      message: await bffErrorMessage(response, "이미지를 올리지 못했습니다."),
    };
  }
  const body = await response.json();
  return { ok: true, imageUrl: body.data.imageUrl };
}

// 메뉴 폼의 값을 BFF 로 보낸다. 등록과 수정은 경로와 메서드만 다르고 브라우저가 보내는 본문은 같다.
// 백엔드 이름으로 바꾸는 일은 BFF 가 라우트마다 한다. 이미지를 골랐으면 먼저 올리고 받은 경로를 싣고,
// 고르지 않았으면 keptImage 를 싣는다. 401 은 ownerFetch 가 로그인으로 보낸다.
//
// 저장이 실패해도 앞서 올린 파일은 지우지 않는다. 업로드한 파일을 지우지 않는다는 FR-FILE-08 그대로다.
//
// 가격 칸이 비면 parseInt 가 NaN 을 내고 JSON 에서 null 이 된다. BFF 가 그것을 필드 누락으로 거르므로
// 여기서 따로 보지 않는다.
async function sendMenu(
  url: string,
  method: "POST" | "PUT",
  values: MenuFormValues,
  file: File | null,
  keptImage: string,
  failMessage: string
): Promise<ActionResult> {
  try {
    let image = keptImage;
    if (file !== null) {
      const uploaded = await uploadImage(file);
      if (!uploaded.ok) return uploaded;
      image = uploaded.imageUrl;
    }

    const response = await ownerFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: values.category,
        menu_name: values.menu_name,
        price: parseInt(values.price, 10),
        image,
      }),
    });
    if (!response.ok) {
      return {
        ok: false,
        message: await bffErrorMessage(response, failMessage),
      };
    }
    const body = await response.json();
    return { ok: true, message: body.message };
  } catch (err) {
    console.error(err);
    return { ok: false, message: failMessage };
  }
}

// 메뉴를 등록한다. 이미지를 고르지 않으면 이미지 없이 등록된다.
export function createMenu(
  values: MenuFormValues,
  file: File | null
): Promise<ActionResult> {
  return sendMenu(
    "/api/menu",
    "POST",
    values,
    file,
    "",
    "메뉴를 등록하지 못했습니다."
  );
}

// 메뉴를 고친다. 새 이미지를 고르지 않으면 지금 이미지를 그대로 싣는다. 백엔드 Menu.modify 는 받은
// 이미지로 무조건 덮어쓰므로, 빈 값을 보내면 사진이 사라진다.
export function modifyMenu(
  menu: MenuItem,
  values: MenuFormValues,
  file: File | null
): Promise<ActionResult> {
  return sendMenu(
    `/api/menu/${menu.menu_id}`,
    "PUT",
    values,
    file,
    menu.img_url ?? "",
    "메뉴를 수정하지 못했습니다."
  );
}

// 메뉴의 판매를 멈춘다. 백엔드는 행을 지우지 않고 판매 중단 시각을 찍는다. 그 메뉴는 목록과 수정과 주문에서
// 빠지고 과거 주문은 그대로 남는다. 401 은 ownerFetch 가 로그인으로 보낸다.
export async function discontinueMenu(menu: MenuItem): Promise<ActionResult> {
  try {
    const response = await ownerFetch(`/api/menu/${menu.menu_id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      return {
        ok: false,
        message: await bffErrorMessage(
          response,
          "메뉴를 판매 중단하지 못했습니다."
        ),
      };
    }
    const body = await response.json();
    return { ok: true, message: body.message };
  } catch (err) {
    console.error(err);
    return { ok: false, message: "메뉴를 판매 중단하지 못했습니다." };
  }
}
