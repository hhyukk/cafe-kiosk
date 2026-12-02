import { bffErrorMessage, ownerFetch } from "@/app/_owner/ownerFetch";

// 백엔드 OrderStatus 가운데 화면이 다루는 다섯이다. PENDING 은 서버 흐름에서 쓰지 않는 예약 값이라 뺐다.
export type OrderStatus =
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "READY"
  | "COMPLETED"
  | "CANCELLED";

// 점주 화면에 보이는 상태 이름. docs/REQUIREMENTS.md 6절 화면 명세의 낱말을 그대로 쓴다.
// 손님 화면 page.tsx 에 같은 표가 하나 더 있다. 두 곳이 갈리지 않게 그 파일을 고칠 때 이 표로 모은다.
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  CONFIRMED: "접수됨",
  IN_PROGRESS: "제조중",
  READY: "준비완료",
  COMPLETED: "픽업완료",
  CANCELLED: "취소됨",
};

// GET /api/orders 가 돌려주는 주문 하나. 백엔드 OrderDto.OrderSummary 를 BFF 가 이름 그대로 넘긴다.
// orderId 는 상태 전이 API 가 주문을 집는 손잡이라 점주 화면에만 온다. 손님 조회 응답에는 없다.
export type OrderSummary = {
  orderId: number;
  orderNumber: string;
  status: OrderStatus;
  // 백엔드 LocalDateTime 의 ISO 문자열이다. 시간대가 붙지 않는다.
  orderTime: string;
  totalPrice: number;
  items: Array<{
    menuName: string;
    // 주문 시점 가격 스냅샷. 현재 메뉴 가격이 아니다.
    orderPrice: number;
    count: number;
  }>;
};

export type OrdersResult =
  | { ok: true; orders: OrderSummary[] }
  | { ok: false; message: string };

// 주문 목록을 읽는다. status 를 주면 그 상태만, 빼면 전부다. 401 은 ownerFetch 가 로그인으로 보낸다.
export async function fetchOrders(status?: OrderStatus): Promise<OrdersResult> {
  const query =
    status === undefined ? "" : `?${new URLSearchParams({ status }).toString()}`;
  try {
    const response = await ownerFetch(`/api/orders${query}`, {
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        ok: false,
        message: await bffErrorMessage(
          response,
          "주문 목록을 불러오지 못했습니다."
        ),
      };
    }
    const body = await response.json();
    return { ok: true, orders: body.data };
  } catch (err) {
    console.error(err);
    return { ok: false, message: "주문 목록을 불러오지 못했습니다." };
  }
}
