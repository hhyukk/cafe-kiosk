import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // React Compiler 가 처리하지 못하는 모양을 만나면 그 컴포넌트를 통째로 건너뛴다. 그러면 set-state-in-effect
  // 같은 컴파일러 규칙이 그 컴포넌트에서 하나도 돌지 않는데, 건너뛰었다는 사실은 기본으로 꺼진 todo 규칙으로만
  // 나가 lint 가 아무 말도 하지 않는다. 경고로 켜서 건너뛴 컴포넌트가 보이게 한다. 경고라 CI 는 실패하지 않는다.
  //
  // files 는 eslint-config-next 가 react-hooks 플러그인을 등록한 범위와 같게 둔다. 플러그인이 등록되지 않은
  // 파일에 그 플러그인의 규칙을 걸지 않으려는 것이다.
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "react-hooks/todo": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
