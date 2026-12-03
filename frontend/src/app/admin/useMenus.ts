import { useEffect, useState } from "react";
import { fetchMenus, type MenuItem } from "@/app/admin/menus";

// 관리자 탭이 메뉴 목록을 읽고 다시 읽을 때 쓴다. menus 는 처음 읽기 전까지 null 이라 빈 목록과
// 구분된다.
//
// 다시 읽기는 키를 올려 effect 를 다시 돌리는 것으로 한다. 앞선 조회가 아직 돌아오지 않았으면 그
// cleanup 이 stopped 를 켜서 낡은 응답을 버린다. 주방 화면이 키를 버리고 폴링을 멈추는 쪽을 고른 것은
// 폴링과 버튼 요청이 겹치는 틈 때문이었다. 이 화면은 폴링하지 않고 요청이 끝난 뒤에 다시 읽으므로 그
// 틈이 없다.
//
// 조회와 플래그는 effect 안에 둔다. 컴포넌트 수준 함수를 effect 에서 부르면 setState 가 await 뒤에
// 있어도 lint 의 set-state-in-effect 규칙이 오류로 막는다.
export function useMenus() {
  const [menus, setMenus] = useState<MenuItem[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stopped = false;

    const load = async () => {
      const result = await fetchMenus();
      if (stopped) return;
      if (result.ok) {
        setMenus(result.menus);
        setLoadError("");
      } else {
        // 앞서 받은 목록은 지우지 않는다. 다시 읽기가 실패해도 마지막으로 본 목록은 남는다
        setLoadError(result.message);
      }
    };

    load();
    return () => {
      stopped = true;
    };
  }, [reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  return { menus, loadError, reload };
}
