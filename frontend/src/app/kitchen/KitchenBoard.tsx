"use client";

import { useEffect, useState } from "react";
import {
  fetchOrders,
  ORDER_STATUS_LABEL,
  type OrderSummary,
} from "@/app/_owner/orders";

// NFR-UX-01 의 폴링 간격이다. 새 주문은 이 간격에 응답 시간 한 번을 더한 만큼 안에 보인다.
const POLL_INTERVAL_MS = 3000;

type KitchenStatus = "CONFIRMED" | "IN_PROGRESS" | "READY";

// 주방이 보는 세 열이다. SC-04 의 칸반 그대로다. 픽업완료와 취소됨은 주방이 더 할 일이 없어 열을 두지
// 않는다.
const COLUMNS: KitchenStatus[] = ["CONFIRMED", "IN_PROGRESS", "READY"];

type Board = Record<KitchenStatus, OrderSummary[]>;

type BoardResult = { ok: true; board: Board } | { ok: false; message: string };

// 세 열을 상태별 요청 셋으로 읽는다. status 를 빼고 한 번에 읽으면 백엔드가 지난 주문까지 전부 준다.
// 백엔드는 주문마다 아이템을 따로 읽으므로 3초마다 하루치 주문을 다시 읽게 된다. 서비스 주석이 그
// N+1 을 허용한 전제가 주방의 활성 주문은 소량이라는 것이다.
//
// 대가로 세 읽기는 한 순간의 모습이 아니다. 다른 단말이 그 사이 상태를 바꾸면 카드 하나가 한 주기 동안
// 두 열에 보이거나 빠진다. 다음 주기에 맞춰진다.
async function fetchBoard(): Promise<BoardResult> {
  const [confirmed, inProgress, ready] = await Promise.all([
    fetchOrders("CONFIRMED"),
    fetchOrders("IN_PROGRESS"),
    fetchOrders("READY"),
  ]);
  if (!confirmed.ok) return confirmed;
  if (!inProgress.ok) return inProgress;
  if (!ready.ok) return ready;
  return {
    ok: true,
    board: {
      CONFIRMED: confirmed.orders,
      IN_PROGRESS: inProgress.orders,
      READY: ready.orders,
    },
  };
}

// 주문 시각의 시와 분이다. 백엔드 LocalDateTime 의 ISO 문자열에서 바로 자른다. Date 로 풀면 시간대 없는
// 문자열을 단말 시간대로 해석하는 단계가 하나 끼는데, 서버가 적은 시각을 그대로 보이는 데는 필요 없다.
function orderClock(orderTime: string): string {
  return orderTime.slice(11, 16);
}

export default function KitchenBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    // cleanup 만 켠다. 화면을 떠난 뒤 돌아온 응답이 상태를 바꾸지 않게 한다.
    let stopped = false;
    // 앞선 조회가 안 돌아왔으면 이번 차례를 건너뛴다. 응답이 3초보다 늦어도 요청이 쌓이지 않는다.
    let inFlight = false;

    // 루프와 두 플래그를 effect 안에 둔다. 컴포넌트 수준 함수를 effect 에서 부르면 setState 가 await
    // 뒤에 있어도 lint 의 set-state-in-effect 규칙이 오류로 막고, CI 는 lint 오류에서 실패한다.
    const poll = async () => {
      if (stopped || inFlight) return;
      inFlight = true;
      const result = await fetchBoard();
      inFlight = false;
      if (stopped) return;
      if (result.ok) {
        setBoard(result.board);
        setLoadError("");
      } else {
        // 앞서 받은 목록은 지우지 않는다. 잠깐 끊겨도 주방은 마지막으로 본 주문을 계속 만든다.
        setLoadError(result.message);
      }
    };

    poll();
    const timer = window.setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  if (board === null) {
    return loadError ? (
      <p role="alert" className="text-sm text-rose-600">
        {loadError}
      </p>
    ) : (
      <p className="text-sm text-slate-500">주문을 불러오는 중...</p>
    );
  }

  return (
    <div className="space-y-4">
      {loadError && (
        <p
          role="alert"
          className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {loadError}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((status) => (
          <section
            key={status}
            className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
          >
            <h2 className="mb-3 flex items-baseline justify-between text-base font-semibold text-slate-800">
              {ORDER_STATUS_LABEL[status]}
              <span className="text-sm font-normal text-slate-500">
                {board[status].length}건
              </span>
            </h2>
            {board[status].length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                주문이 없습니다
              </p>
            ) : (
              // 백엔드가 주문 시각 오름차순으로 준 순서 그대로다. 위가 먼저 들어온 주문이다
              <ul className="space-y-3">
                {board[status].map((order) => (
                  <li key={order.orderId}>
                    <OrderCard order={order} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function OrderCard({ order }: { order: OrderSummary }) {
  return (
    <article className="rounded-md border border-slate-200 p-3">
      <div className="flex items-baseline justify-between">
        <p className="text-2xl font-bold text-slate-900">{order.orderNumber}</p>
        <p className="text-sm text-slate-500">{orderClock(order.orderTime)}</p>
      </div>
      <ul className="mt-2 space-y-1 text-sm text-slate-700">
        {order.items.map((item, index) => (
          // 같은 메뉴가 한 주문에 두 줄로 들어올 수 있어 이름만으로는 키가 겹친다. 이 목록은 순서가
          // 바뀌지 않으므로 자리 번호를 키로 쓴다
          <li key={index} className="flex justify-between">
            <span>{item.menuName}</span>
            <span>{item.count}개</span>
          </li>
        ))}
      </ul>
    </article>
  );
}
