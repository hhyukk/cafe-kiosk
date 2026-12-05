 "use client";

 import { useEffect, useMemo, useState } from "react";

 type Product = {
   id: string;
   name: string;
   category?: string;
   price: number;
   img_url?: string;
   // 재고 행이 없는 메뉴는 수량을 모른다. null 과 0 을 구분해야 화면이 대시를 찍을 수 있다
   stock: number | null;
   soldOut: boolean;
 };

 type MenuItem = {
   menu_id: number;
   category: string;
   menu_name: string;
   price: number;
   img_url: string;
   stock: number | null;
   sold_out: boolean;
 };

type OrderStatus = "CONFIRMED" | "IN_PROGRESS" | "READY" | "COMPLETED" | "CANCELLED";

// 손님이 대기번호로 조회한 주문 하나. 손님 이메일도 내부 주문 id 도 오지 않는다
type OrderLookup = {
  orderNumber: string;
  status: OrderStatus;
  orderTime: string;
  totalPrice: number;
  items: Array<{
    menuName: string;
    // 주문 시점 가격 스냅샷. 현재 메뉴 가격이 아니다.
    orderPrice: number;
    count: number;
  }>;
};

// 손님에게 보이는 상태 이름. docs/REQUIREMENTS.md 6절 화면 명세의 낱말을 그대로 쓴다
const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  CONFIRMED: "접수됨",
  IN_PROGRESS: "제조중",
  READY: "준비완료",
  COMPLETED: "픽업완료",
  CANCELLED: "취소됨",
};

type CartMap = Record<string, number>;

const currency = new Intl.NumberFormat("ko-KR");
const formatPrice = (value: number) => `${currency.format(value)}원`;

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartMap>({});
  const [loading, setLoading] = useState(true);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);

  const [orderForm, setOrderForm] = useState({
    email: "",
  });
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [lookupOrderNumber, setLookupOrderNumber] = useState("");
  const [lookedUpOrder, setLookedUpOrder] = useState<OrderLookup | null>(null);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  const loadProducts = async () => {
    try {
      const res = await fetch("/api/menu", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`서버 응답 오류: ${res.status}`);
      }

      const { data: apiData }: { data: MenuItem[] } = await res.json();
      console.log("백엔드에서 받은 데이터:", apiData);

      const convertedProducts: Product[] = apiData.map((item) => ({
        id: item.menu_id.toString(),
        name: item.menu_name,
        category: item.category,
        price: item.price,
        img_url: item.img_url,
        // 명시적 화이트리스트다. 백엔드가 필드를 늘려도 여기 적지 않으면 화면까지 오지 않는다
        stock: item.stock ?? null,
        soldOut: item.sold_out,
      }));

      setProducts(convertedProducts);
    } catch (err) {
      console.error("메뉴 데이터 로드 실패:", err);
      alert("메뉴 데이터를 불러오는데 실패했습니다. 백엔드 서버가 실행 중인지 확인해주세요.");
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const addToCart = (product: Product) => {
    // 두 검사를 setCart 업데이터 밖에 두는 이유는 StrictMode 가 개발 모드에서 업데이터를
    // 두 번 실행하기 때문이다. 안에서 alert 을 부르면 경고가 두 번 뜬다.
    // 아래 100 개 상한 검사가 이미 그러고 있는데 그 문제를 새 검사로 늘리지 않는다.

    // 품절 메뉴는 담기지 않는다. FR-KSK-08.
    // 버튼도 비활성이지만 목록을 받아 온 뒤 다른 손님이 마지막 잔을 가져가면 화면이 낡은
    // 상태로 남는다. 그때는 백엔드가 409 로 최종 판단한다
    if (product.soldOut) {
      alert("품절된 상품입니다.");
      return;
    }

    // 남은 재고보다 많이 담는 것을 담는 자리에서 막는다. 결제를 누른 뒤에야 409 를 보는
    // 흐름을 없애기 위한 것이다. stock 이 null 인 것은 재고 행이 없다는 뜻인데
    // 그건 이미 품절이라 여기까지 닿지 않는다
    const nextCount = (cart[product.id] ?? 0) + 1;
    if (product.stock !== null && nextCount > product.stock) {
      alert(`남은 재고는 ${product.stock}개입니다.`);
      return;
    }

    setCart((prev) => {
      const currentTotal = Object.values(prev).reduce(
          (acc, curr) => acc + curr,
          0,
      );

      if (currentTotal >= 100) {
        alert("주문 수량은 최대 100개까지 가능합니다.");
        return prev;
      }

      return { ...prev, [product.id]: (prev[product.id] ?? 0) + 1 };
    });
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => {
      const current = prev[id] ?? 0;
      if (current <= 1) {
        // 1개 이하일 때는 장바구니에서 제거
        const next = { ...prev };
        delete next[id];
        return next;
      }
      // 그 외에는 수량만 1 감소
      return { ...prev, [id]: current - 1 };
    });
  };

  const totalCount = useMemo(
      () => Object.values(cart).reduce((acc, curr) => acc + curr, 0),
      [cart],
  );

  const totalPrice = useMemo(() => {
    return products.reduce((acc, product) => {
      const qty = cart[product.id] ?? 0;
      return acc + product.price * qty;
    }, 0);
  }, [products, cart]);

  const selectedItems = products.filter((product) => cart[product.id]);

  const isValidEmail = (email: string) => {
    // 매우 단순한 이메일 형식 검사
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const handleCheckout = async () => {
    if (selectedItems.length === 0) return;

    if (!orderForm.email || !isValidEmail(orderForm.email)) {
      alert("유효한 이메일 주소를 입력해주세요.");
      return;
    }

    setIsCheckoutLoading(true);
    try {
      const response = await fetch("/api/order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: orderForm.email,
          items: selectedItems.map((item) => ({
            menuId: Number(item.id),
            count: cart[item.id],
          })),
        }),
      });

      if (response.ok) {
        // 손님은 대기번호를 받아간다. 전용 주문 완료 화면은 Phase 3 의 화면 3분할에서 만든다.
        const { data }: { data: { orderNumber: string } } = await response.json();
        alert(`주문이 완료되었습니다.\n대기번호 ${data.orderNumber}번`);
        setCart({});
        setOrderForm({ email: "" });

        // 방금 주문이 재고를 깎았다. 목록의 수량과 품절 표시가 낡았으므로 다시 읽는다
        setLoading(true);
        await loadProducts();
      } else {
        const error = await response.json();
        alert(error.message || "주문 처리 중 오류가 발생했습니다.");

        // 409 는 재고 부족이다. 담을 때는 있었는데 결제 순간 없어졌다는 뜻이므로
        // 화면이 들고 있던 목록이 실제와 다르다. 알림만 띄우고 두면 재고가 남아 있다고 말하는
        // 화면이 그대로 남는다
        if (response.status === 409) {
          setLoading(true);
          await loadProducts();
        }
      }
    } catch (err) {
      console.error(err);
      alert("주문 처리 중 오류가 발생했습니다.");
    } finally {
      setIsCheckoutLoading(false);
    }
  };

  const handleOpenHistoryModal = () => {
    setIsHistoryModalOpen(true);
    setLookedUpOrder(null);
  };

  const handleCloseHistoryModal = () => {
    setIsHistoryModalOpen(false);
    setLookupOrderNumber("");
    setLookedUpOrder(null);
    setIsHistoryLoading(false);
  };

  const handleLookupOrder = async () => {
    const orderNumber = lookupOrderNumber.trim();
    // 0 을 채워 맞춰 주지 않는다. 번호 형식은 백엔드의 Order 가 정하고, 여기서 흉내 내면 규칙이 두 곳이 된다
    if (!/^\d+$/.test(orderNumber)) {
      alert("대기번호는 숫자로 입력해주세요.");
      return;
    }

    setIsHistoryLoading(true);
    setLookedUpOrder(null);
    try {
      const response = await fetch("/api/order/history", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderNumber }),
      });

      if (response.ok) {
        const body: { data: OrderLookup } = await response.json();
        setLookedUpOrder(body.data);
      } else if (response.status === 404) {
        const error = await response.json().catch(() => ({}));
        alert(error.message || "해당 대기번호의 주문이 없습니다.");
      } else {
        const error = await response.json().catch(() => ({}));
        alert(error.message || "주문 조회에 실패했습니다.");
      }
    } catch (err) {
      console.error(err);
      alert("주문 조회 중 오류가 발생했습니다.");
    } finally {
      setIsHistoryLoading(false);
    }
  };

  return (
      <div className="flex min-h-screen items-start justify-center bg-slate-100 py-12">
        <main className="flex w-[1200px] max-w-[95vw] gap-6">
          <section className="flex-1 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-800">상품 목록</h2>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-[120px] px-4 py-3 text-center">사진</th>
                  <th className="px-4 py-3">상품명</th>
                  <th className="w-28 px-4 py-3 text-right">가격</th>
                  <th className="w-24 px-4 py-3 text-right">재고</th>
                  <th className="w-40 px-4 py-3 text-center">Action</th>
                </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                {loading ? (
                    <tr>
                      <td className="px-4 py-6 text-center" colSpan={5}>
                        상품을 불러오는 중입니다...
                      </td>
                    </tr>
                ) : (
                    products.map((product) => (
                        <tr
                            key={product.id}
                            className={
                              product.soldOut
                                  ? "bg-slate-50 text-slate-400"
                                  : "hover:bg-slate-50/80"
                            }
                        >
                          <td className="px-4 py-3">
                            <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
                              {product.img_url ? (
                                  <div className="h-14 w-14 overflow-hidden rounded-md border border-slate-200 bg-slate-100 shadow-inner">
                                    <img
                                        src={product.img_url}
                                        alt={product.name}
                                        className="h-full w-full object-cover"
                                        onError={(e) => {
                                          const target = e.target as HTMLImageElement;
                                          target.style.display = "none";
                                        }}
                                    />
                                  </div>
                              ) : (
                                  <div className="h-14 w-14 rounded-md border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 shadow-inner" />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="text-sm font-semibold text-slate-800">
                              {product.name}
                              {product.soldOut && (
                                  <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                    품절
                                  </span>
                              )}
                            </div>
                            {product.category && (
                                <div className="text-xs text-slate-500">
                                  {product.category}
                                </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-800">
                            {formatPrice(product.price)}
                          </td>
                          {/* 재고 행이 없으면 0 이 아니라 대시다. 서버가 없는 것과 0 개인 것을
                              구분해 내려주는데 화면이 0 으로 뭉개면 그렇게 내려준 이유가 없어진다 */}
                          <td
                              className={`px-4 py-3 text-right font-semibold ${
                                  product.soldOut ? "text-rose-600" : "text-slate-800"
                              }`}
                          >
                            {product.stock === null ? "-" : `${product.stock}개`}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                              <button
                                  className="rounded-md border border-emerald-600 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-600 hover:text-white whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                                  onClick={() => addToCart(product)}
                                  disabled={product.soldOut}
                              >
                                추가
                              </button>
                              <button
                                  className="rounded-md border border-rose-500 px-3 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-500 hover:text-white whitespace-nowrap"
                                  onClick={() => removeFromCart(product.id)}
                              >
                                삭제
                              </button>
                            </div>
                          </td>
                        </tr>
                    ))
                )}
                {!loading && products.length === 0 && (
                    <tr>
                      <td className="px-4 py-6 text-center text-slate-500" colSpan={5}>
                        표시할 상품이 없습니다.
                      </td>
                    </tr>
                )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="w-[360px] rounded-lg border border-slate-200 bg-slate-100/70 p-4 shadow-sm">
            <h2 className="mb-3 text-base font-semibold text-slate-800">Summary</h2>
            <div className="mb-3 space-y-2 rounded-md bg-white p-3 text-sm shadow-inner">
              {selectedItems.length === 0 ? (
                  <p className="text-xs text-slate-500">선택된 상품이 없습니다.</p>
              ) : (
                  selectedItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-slate-700">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-slate-400" />
                          <span>{item.name}</span>
                        </div>
                        <span className="text-xs text-slate-500">x{cart[item.id]}</span>
                      </div>
                  ))
              )}
            </div>

            <div className="space-y-2 text-sm">
              <label className="block space-y-1">
                <span className="text-slate-600">이메일</span>
                <input
                    type="email"
                    value={orderForm.email}
                    onChange={(e) =>
                        setOrderForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
                    placeholder="your@email.com"
                />
              </label>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              결제 후 대기번호를 받아 카운터에서 음료를 받아가세요.
            </p>

            <div className="mt-4 flex items-center justify-between rounded-md bg-white px-3 py-2 text-sm shadow-inner">
              <span className="text-slate-600">총 금액</span>
              <div className="text-right">
                <div className="text-lg font-bold text-slate-900">
                  {formatPrice(totalPrice)}
                </div>
                <div className="text-xs text-slate-500">
                  {totalCount}개 선택됨
                </div>
              </div>
            </div>

            <button
                onClick={handleCheckout}
                className="mt-4 w-full rounded-md bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                disabled={selectedItems.length === 0 || isCheckoutLoading}
            >
              {isCheckoutLoading ? "처리 중..." : "결제하기"}
            </button>

            <button
                onClick={handleOpenHistoryModal}
                className="mt-2 w-full rounded-md border border-slate-300 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              주문 조회
            </button>

          </section>
        </main>

        {/* 주문 조회 모달 */}
        {isHistoryModalOpen && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
                onClick={handleCloseHistoryModal}
            >
              <div
                  className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
                  onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-xl font-semibold text-slate-800">
                    주문 조회
                  </h3>
                  <button
                      onClick={handleCloseHistoryModal}
                      className="text-slate-400 transition hover:text-slate-600"
                      disabled={isHistoryLoading}
                  >
                    <svg
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                      <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block space-y-1">
                  <span className="text-sm font-medium text-slate-700">
                    대기번호
                  </span>
                      <input
                          type="text"
                          inputMode="numeric"
                          value={lookupOrderNumber}
                          onChange={(e) => setLookupOrderNumber(e.target.value)}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
                          placeholder="주문 후 받은 대기번호를 입력하세요. 예: 0007"
                          disabled={isHistoryLoading}
                      />
                    </label>
                    <button
                        type="button"
                        onClick={handleLookupOrder}
                        disabled={isHistoryLoading}
                        className="mt-3 w-full rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isHistoryLoading ? "조회 중..." : "주문 조회"}
                    </button>
                  </div>

                  {lookedUpOrder && (
                      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
                        <div className="rounded-md border border-slate-200 bg-white">
                          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-xs text-slate-600">
                            <span className="font-semibold text-slate-800">
                              대기번호 {lookedUpOrder.orderNumber}
                            </span>
                            <span className="font-semibold text-emerald-700">
                              {ORDER_STATUS_LABEL[lookedUpOrder.status]}
                            </span>
                            <span>{formatPrice(lookedUpOrder.totalPrice)}</span>
                          </div>
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-3 py-2">메뉴명</th>
                              <th className="w-20 px-3 py-2 text-right">
                                가격
                              </th>
                              <th className="w-16 px-3 py-2 text-center">
                                수량
                              </th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                            {lookedUpOrder.items.map((item, idx) => (
                                <tr key={idx}>
                                  <td className="px-3 py-2">{item.menuName}</td>
                                  <td className="px-3 py-2 text-right">
                                    {formatPrice(item.orderPrice)}
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    x{item.count}
                                  </td>
                                </tr>
                            ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                  )}
                </div>
              </div>
            </div>
        )}
      </div>
  );
}