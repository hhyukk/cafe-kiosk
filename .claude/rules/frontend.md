---
paths:
  - "frontend/**/*"
---

# 프론트 규약

**`src/app/api/*`는 페이지용 API가 아니라 백엔드 프록시다.** 브라우저는 8080을 직접 부르지 않고 항상 이 라우트 핸들러를 거친다.

```
브라우저 -> /api/order -> ${BACKEND_URL}/api/order
```

백엔드 주소는 `src/app/api/_lib/backend.ts`의 `backendUrl`로만 만든다. 값은 서버 전용 환경 변수 `BACKEND_URL`이고 `NEXT_PUBLIC_`을 붙이지 않는다.

핸들러가 하는 일은 셋이다. 입력 검증, 필드명 변환, 오류 메시지를 `{ message }` 하나로 정규화하는 것. 실패 응답은 같은 파일의 `backendErrorMessage`로 읽는다. RsData 봉투의 message만 넘기고 봉투가 아닌 본문은 핸들러의 기본 문구로 둔다. **필드 변환은 핸들러마다 다르다.** `api/menu/route.ts`는 `menu_name`을 `menuName`으로 바꾸지만 `api/order/route.ts`는 그대로 통과시킨다. 고치기 전에 해당 파일을 읽는다.

**토큰 쿠키는 `src/app/api/_lib/ownerToken.ts`가 소유한다.** 쿠키 이름은 코드에 한 번만 적힌다. 점주 라우트만 `ownerAuthHeader(request)`로 Bearer를 싣고 손님 라우트는 쿠키를 읽지 않는다. BFF가 401을 따로 만들지 않는다. 누가 무엇을 부를 수 있는지는 백엔드 `SecurityConfig`가 정한다.

**점주 화면은 `src/app/_owner/`가 함께 쓰는 것을 그대로 쓴다.** 페이지는 서버 컴포넌트로 두고 첫 줄에서 `await requireOwnerLogin("/kitchen")`처럼 자기 경로를 넘겨 부른다. 토큰 쿠키가 없으면 `/login?next=`로 보낸다. 로그인 검사를 레이아웃이나 proxy에 두지 않는다. 레이아웃은 화면을 옮길 때 다시 돌지 않고 지금 경로를 몰라 next를 만들지 못한다. 점주 BFF는 fetch 대신 `ownerFetch`로 부르고 호출 자리에 401 갈래를 두지 않는다. 401이면 그 함수가 로그인으로 보낸다. 실패 문장은 `bffErrorMessage`로 고르고 상태 코드로 지어내지 않는다. 머리글에는 `LogoutButton`을 둔다. 로그인으로 보내는 주소는 `login/loginPath.ts`만 만든다. 한 화면 안의 탭도 쿼리가 아니라 경로로 가른다. 탭마다 페이지를 두고 각 페이지가 자기 경로로 `requireOwnerLogin`을 부르며, 탭 링크와 그 경로는 `admin/AdminHeader.tsx`의 탭 표 하나에서 꺼낸다. 쿼리로 가르면 페이지가 searchParams를 먼저 읽어 첫 줄의 로그인 검사가 밀리고, next에 실을 쿼리를 따로 지어야 한다.

Next 16이라 라우트 핸들러의 `params`는 `Promise`다. `context: { params: Promise<{ orderId: string }> }`로 받고 `await` 한다. `api/orders/[orderId]/status/route.ts` 참고. 백엔드 경로 한 칸이 되는 값은 params에서 왔든 본문에서 왔든 `/^\d+$/`로 숫자만 보낸다. Next가 params를 디코딩해 넘겨 `..%2F`를 품은 한 칸이 `../`가 되어 오고, 그 값을 이어 붙이면 fetch가 경로를 정규화해 다른 백엔드 경로를 부른다. 본문은 `request.json().catch(() => ({}))`로 읽고 검증하는 속성은 `?.`로 읽는다. 깨진 JSON은 파싱이 실패하고 JSON null은 파싱에 성공해 null이 되므로, 둘 다 막아야 필드가 빠진 요청과 같은 400이 된다.

**같은 자리의 동적 세그먼트는 이름이 같아야 한다.** 동적 폴더를 새로 만들 때는 같은 부모 아래 이미 있는 동적 폴더의 이름을 먼저 본다. `api/order/[orderNumber]` 옆에 `api/order/[orderId]/status`를 두면 16.0.10의 `next build`는 통과하고 라우트 표에 둘을 나란히 찍는다. 그런데 `next dev`는 뜨는 도중에 `You cannot use different slug names for the same dynamic path` 오류로 멈추고, `next start`는 Ready까지 뜬 뒤 요청을 받으면 500을 낸다. CI는 build만 돌려 이것을 잡지 못한다. 주문 상태를 바꾸는 BFF가 백엔드 경로를 따르지 않고 `api/orders/[orderId]/status`에 있는 이유가 이것이다.

페이지의 props는 `PageProps<'/order/[orderNumber]'>`처럼 Next가 만들어 주는 전역 도우미로 받는다. 지금 쓰는 16.0.10의 빌드 검사는 라우트 핸들러의 `params`가 `Promise`인지는 보지만 페이지 props는 `any`로 본다. 그래서 `params`를 손으로 동기 객체라고 적어도 `next build`가 통과하고, 실행하면 값이 `undefined`다.

**lint는 React Compiler 규칙을 error로 켠다.** eslint-config-next 16.0.10이 react-hooks 7.0.1의 `set-state-in-effect`, `refs`, `immutability`, `purity` 같은 규칙을 error로 두어 CI가 막는다. 컴포넌트 안의 함수를 effect에서 부르면 그 함수의 setState가 await 뒤에 있어도 `set-state-in-effect` 오류다. 조회 루프와 플래그는 effect 안에 둔다. `kitchen/KitchenBoard.tsx` 참고. `react-hooks/todo` 경고가 난 컴포넌트는 컴파일러가 통째로 건너뛰어 이 규칙들을 하나도 받지 않는다. 그 경고는 `eslint.config.mjs`가 켜 둔 것이고, 새 컴포넌트에는 남기지 않는다. try의 finally, try 안의 throw와 삼항, `&&`, `?.`가 흔한 원인이라, 실패할 수 있는 처리는 컴포넌트 밖 모듈 함수가 결과 객체로 돌려주게 한다. `page.tsx`는 그 경고가 남아 있어 이 검사를 받지 않는다.
