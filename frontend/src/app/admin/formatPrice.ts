const currency = new Intl.NumberFormat("ko-KR");

// 가격을 원 단위로 적는다. 손님 화면 page.tsx 에 같은 표기가 하나 더 있다. 그 파일의 지역 상수라
// 가져다 쓸 수 없어 여기 따로 둔다. 두 곳이 갈리지 않게 그 파일을 정리할 때 한곳으로 모은다.
export function formatPrice(value: number): string {
  return `${currency.format(value)}원`;
}
