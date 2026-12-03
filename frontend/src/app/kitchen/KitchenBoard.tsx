"use client";

import { useEffect, useState } from "react";
import {
  fetchOrders,
  ORDER_STATUS_LABEL,
  type OrderStatus,
  type OrderSummary,
} from "@/app/_owner/orders";
import { bffErrorMessage, ownerFetch } from "@/app/_owner/ownerFetch";

// NFR-UX-01 의 폴링 간격이다. 새 주문은 이 간격에 응답 시간 한 번을 더한 만큼 안에 보인다.
const POLL_INTERVAL_MS = 3000;

type KitchenStatus = "CONFIRMED" | "IN_PROGRESS" | "READY";

type Column = {
  status: KitchenStatus;
  // 카드마다 하나 두는 다음 단계 버튼이다.
  next: { status: OrderStatus; label: string };
  // 준비완료 카드에는 취소 버튼이 없다. 다 만든 음료의 재고를 되돌리면 팔 수 없는 재고가 장부에 생긴다.
  cancellable: boolean;
};

// 주방이 보는 세 열과 카드의 버튼이다. SC-04 의 칸반 그대로다. 픽업완료와 취소됨은 주방이 더 할 일이
// 없어 열을 두지 않는다.
//
// 화면은 이 표대로 버튼을 그릴 뿐이다. 어느 전이가 되는지는 백엔드의 Order 가 판단하고, 안 되는 전이는
// 409 로 막는다. 다른 단말이 먼저 옮긴 카드를 누르는 경우가 그렇다.
const COLUMNS: Column[] = [
  {
    status: "CONFIRMED",
    next: { status: "IN_PROGRESS", label: "제조 시작" },
    cancellable: true,
  },
  {
    status: "IN_PROGRESS",
    next: { status: "READY", label: "준비 완료" },
    cancellable: true,
  },
  {
    status: "READY",
    next: { status: "COMPLETED", label: "픽업 완료" },
    cancellable: false,
  },
];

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

type ActionResult = { ok: true } | { ok: false; message: string };

// 주문 하나의 상태를 바꾼다. 401 은 ownerFetch 가 로그인으로 보낸다.
async function patchOrderStatus(
  orderId: number,
  status: OrderStatus
): Promise<ActionResult> {
  try {
    const response = await ownerFetch(`/api/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      return {
        ok: false,
        message: await bffErrorMessage(
          response,
          "주문 상태를 바꾸지 못했습니다."
        ),
      };
    }
    return { ok: true };
  } catch (err) {
    console.error(err);
    return { ok: false, message: "주문 상태를 바꾸지 못했습니다." };
  }
}

// 상태를 바꾼 카드를 지금 보드에서 뺀다. 새 열에서의 자리는 다음 조회가 서버 순서대로 정한다.
function withoutOrder(board: Board, orderId: number): Board {
  const keep = (order: OrderSummary) => order.orderId !== orderId;
  return {
    CONFIRMED: board.CONFIRMED.filter(keep),
    IN_PROGRESS: board.IN_PROGRESS.filter(keep),
    READY: board.READY.filter(keep),
  };
}

export default function KitchenBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState("");
  // 상태를 바꾸는 요청이 나가 있는 주문이다. 있는 동안 폴링을 멈추고 모든 카드의 버튼을 막는다. 다른
  // 카드를 눌러 이 값을 덮어쓰면, 먼저 끝난 요청이 폴링을 너무 일찍 풀어 버린다.
  const [pendingOrderId, setPendingOrderId] = useState<number | null>(null);
  // 버튼 요청의 실패 문장이다. 폴링 오류와 따로 둔다. 한 상태에 두면 실패 뒤 다시 읽은 조회가 성공하며
  // 이 문장을 곧바로 지운다.
  const [actionError, setActionError] = useState("");

  const paused = pendingOrderId !== null;

  useEffect(() => {
    // 상태를 바꾸는 요청이 나가 있으면 읽지 않는다. 요청이 끝나 paused 가 풀리면 이 effect 가 다시 돌며
    // 곧바로 읽고, 그 조회는 바뀐 상태가 커밋된 뒤에 출발한다.
    if (paused) return;
    // cleanup 만 켠다. 화면을 떠났거나 버튼이 눌린 뒤 돌아온 응답이 상태를 바꾸지 않게 한다.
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
  }, [paused]);

  const changeStatus = async (order: OrderSummary, next: OrderStatus) => {
    if (paused) return;
    if (
      next === "CANCELLED" &&
      !window.confirm(
        `대기번호 ${order.orderNumber} 주문을 취소할까요? 깎았던 재고가 돌아갑니다.`
      )
    ) {
      return;
    }

    // 첫 await 앞에서 대기 상태로 만든다. 클릭은 discrete 이벤트라 React 가 이 렌더의 effect 를 동기로
    // 비운다. 그래서 폴링 effect 의 cleanup 이 PATCH 응답보다 반드시 먼저 돌고, 클릭 전에 출발한 조회는
    // 언제 돌아와도 버려진다. 이 두 줄을 await 뒤로 옮기면 그 보장이 사라진다.
    setPendingOrderId(order.orderId);
    setActionError("");
    const result = await patchOrderStatus(order.orderId, next);
    if (result.ok) {
      // 옮긴 카드를 바로 뺀다. 새 목록이 올 때까지 낡은 버튼을 누를 틈을 없앤다.
      setBoard((prev) =>
        prev === null ? prev : withoutOrder(prev, order.orderId)
      );
    } else {
      setActionError(result.message);
    }
    setPendingOrderId(null);
  };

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
      {actionError && (
        <p
          role="alert"
          className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800"
        >
          {actionError}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((column) => (
          <section
            key={column.status}
            className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
          >
            <h2 className="mb-3 flex items-baseline justify-between text-base font-semibold text-slate-800">
              {ORDER_STATUS_LABEL[column.status]}
              <span className="text-sm font-normal text-slate-500">
                {board[column.status].length}건
              </span>
            </h2>
            {board[column.status].length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                주문이 없습니다
              </p>
            ) : (
              // 백엔드가 주문 시각 오름차순으로 준 순서 그대로다. 위가 먼저 들어온 주문이다
              <ul className="space-y-3">
                {board[column.status].map((order) => (
                  <li key={order.orderId}>
                    <OrderCard
                      order={order}
                      column={column}
                      disabled={paused}
                      onChangeStatus={changeStatus}
                    />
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

function OrderCard({
  order,
  column,
  disabled,
  onChangeStatus,
}: {
  order: OrderSummary;
  column: Column;
  disabled: boolean;
  onChangeStatus: (order: OrderSummary, next: OrderStatus) => void;
}) {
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
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onChangeStatus(order, column.next.status)}
          disabled={disabled}
          className="flex-1 rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {column.next.label}
        </button>
        {column.cancellable && (
          <button
            type="button"
            onClick={() => onChangeStatus(order, "CANCELLED")}
            disabled={disabled}
            className="rounded-md border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            취소
          </button>
        )}
      </div>
    </article>
  );
}
