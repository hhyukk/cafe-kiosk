import type { NextConfig } from "next";

// 백엔드 주소는 BACKEND_URL 이 정한다. 로컬에서는 .env.example 을 .env.local 로 복사해 둔다.
// 값이 없으면 여기서 멈춰 next dev 가 아예 뜨지 않게 한다. 그냥 두면 아래 rewrite 목적지가
// undefined 로 시작하는 주소가 되고, 라우트 핸들러의 같은 검사는 첫 요청이 와야 드러난다.
// Next 는 .env 파일을 이 설정 파일보다 먼저 읽으므로 여기서 .env.local 의 값이 보인다.
const backendUrl = process.env.BACKEND_URL;
if (!backendUrl) {
  throw new Error("BACKEND_URL 이 없습니다. frontend/.env.example 을 .env.local 로 복사하세요.");
}

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/uploads/:path*",
        destination: `${backendUrl}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
