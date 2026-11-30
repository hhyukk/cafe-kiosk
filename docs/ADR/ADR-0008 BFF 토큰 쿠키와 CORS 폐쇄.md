# ADR-0008. 점주 토큰은 BFF 가 httpOnly 쿠키로 들고 백엔드는 CORS 를 열지 않는다

- 날짜 2026-11-30
- 상태 채택됨
- 근거 문서 `docs/REQUIREMENTS.md` C-04, FR-AUTH-08, FR-AUTH-09, NFR-SEC-03, NFR-SEC-04, `docs/API.md` 2-3, 2-4, 4-1, 5절

## 맥락

백엔드 인증은 붙었는데 화면의 점주 기능은 전부 401 이었다. 백엔드는 Authorization 헤더의 Bearer 토큰만 읽는데, BFF 가 토큰을 다루지 않아 메뉴 등록, 수정, 삭제가 헤더 없이 나갔다. 이미지 업로드 두 곳은 BFF 를 건너뛰고 브라우저에서 8080 을 직접 불렀다. 그 직접 호출 때문에 백엔드는 CORS 를 열어 두고 있었다. 허용 출처는 `http://localhost:3000`, 메서드는 GET, POST, PUT, DELETE, OPTIONS 였고 자격 증명을 허용했다.

요구사항이 이미 정한 것이 있었다. 브라우저는 백엔드를 직접 부르지 않고 모든 요청이 BFF 를 거친다. 토큰은 BFF 가 httpOnly 쿠키로 들고 localStorage 에 두지 않는다. 로그아웃은 BFF 가 쿠키를 지우는 것이다. 백엔드는 쿠키가 아니라 헤더로 자격을 받으므로 CSRF 를 껐고, 그 방어는 쿠키를 든 BFF 의 몫이라고 `SecurityConfig` 주석이 넘겨 두었다. 그 구조는 `docs/ADR/ADR-0006` 이 정했다.

정하지 않은 것이 넷이었다. 쿠키에 어떤 속성을 붙여 CSRF 를 막는가. 쿠키 수명을 어디서 가져오는가. CORS 허용 메서드에 PATCH 를 더하던 계획을 이어 갈 것인가 닫을 것인가. 닫는다면 어떻게 닫는가.

## 결정

**1. 쿠키의 이름과 속성은 BFF 의 `_lib/ownerToken.ts` 한 파일이 정한다.** 이름은 `ownerToken` 이고 httpOnly, SameSite=Lax, Path=/ 이며 Secure 는 production 에서만 켠다. 로그인 라우트가 심고, 점주 라우트가 읽어 Authorization 헤더에 Bearer 로 싣고, 로그아웃 라우트가 지운다. 셋이 같은 이름과 같은 Path 를 써야 쿠키 하나를 가리키므로 쿠키 이름은 코드에 한 번만 적힌다. 손님 라우트는 쿠키를 읽지 않는다. 쿠키가 없으면 헤더 없이 나가 백엔드가 401 을 내고 BFF 는 그대로 넘긴다. 누가 무엇을 부를 수 있는지는 여전히 `SecurityConfig` 한 곳이 판단한다.

SameSite=Lax 가 BFF 로 넘어온 CSRF 방어다. 점주 라우트는 전부 POST, PUT, DELETE, PATCH 라 다른 사이트에서 온 요청에는 이 쿠키가 실리지 않는다. Path 를 /api 로 좁히지 않은 것은 점주 화면 요청도 쿠키를 볼 수 있어야 해서다.

**2. 쿠키 수명은 백엔드가 로그인 응답의 `expiresIn` 으로 알린다.** 토큰 수명의 원천은 `cafekiosk.auth.jwt.expiry` 하나이고 `AccessTokenIssuer` 가 그 값으로 exp 를 셈한다. 같은 필드를 초로 내주는 `expiresInSeconds` 를 두고 `AuthDto.LoginResponse` 에 `expiresIn` 으로 싣는다. BFF 는 그 값을 쿠키의 Max-Age 로 쓰고 토큰 payload 를 열지 않는다. `expiresIn` 이나 토큰이 없으면 쿠키를 심지 않고 500 으로 드러낸다. 수명 없는 세션 쿠키로 조용히 떨어지면 어긋난 계약이 보이지 않는다.

Max-Age 는 받은 때부터 세는 값이라 단말의 시계가 틀려도 수명이 흔들리지 않는다. Next 는 maxAge 를 받으면 서버 시계로 Expires 도 함께 적는데, 둘이 함께 오면 브라우저는 Max-Age 를 따른다.

**3. 백엔드는 CORS 를 열지 않는다.** 업로드 두 곳을 BFF 로 옮겨 브라우저가 백엔드를 직접 부르는 자리가 없어졌다. BFF 에서 백엔드로 가는 요청은 서버 간 호출이라 CORS 가 끼지 않는다. `WebConfig.addCorsMappings` 를 지웠다.

**4. CORS 는 `SecurityConfig` 에서 끄는 줄로 끈다.** `.cors(Customizer.withDefaults())` 를 지우는 데서 끝내지 않고 `.cors(AbstractHttpConfigurer::disable)` 로 바꿨다. Spring Security 는 컨텍스트에 `UrlBasedCorsConfigurationSource` 빈이 하나라도 있으면 HttpSecurity 를 만들 때 cors 를 스스로 건다. 자리는 `HttpSecurityConfiguration.applyCorsIfAvailable` 이다. 끄는 줄은 그 자동 적용보다 늦게 돌아 CorsConfigurer 를 걷어 내므로, 꺼진 상태를 이 파일이 직접 소유한다. CSRF 와 기본 LogoutFilter 를 끈 줄과 같은 모양이다. 다시 열려면 이 줄과 C-04 를 함께 고쳐야 하므로 그 변경이 리뷰에서 드러난다.

## 버린 대안

**SameSite=Strict.** 가장 엄격하다. 버린 이유는 외부 링크로 들어온 첫 화면 요청에서도 쿠키를 빼기 때문이다. 점주 화면이 쿠키로 로그인 여부를 보면 막 들어온 점주를 로그아웃된 것으로 본다. 다른 사이트에서 오는 상태 변경 요청은 Lax 로도 막힌다.

**CSRF 토큰이나 Origin 검사를 BFF 에 더한다.** 방어가 한 겹 더 생긴다. 버린 이유는 Lax 가 다른 사이트를 이미 막고, 남는 틈이 같은 사이트의 다른 포트와 하위 도메인뿐이라서다. 이 레포의 배포에는 그런 이웃이 없고, 로컬 개발에서 같은 localhost 의 다른 앱이 같은 사이트로 취급되는 것은 받아들인다.

**수명을 두지 않는 세션 쿠키.** 코드가 가장 단순하다. 버린 이유는 브라우저의 세션 복원 동작에 따라 닫아도 남기도 하고 사라지기도 한다는 것이다. 영업 하루를 로그인 한 번으로 버티게 잡은 `docs/ADR/ADR-0006` 의 수명을 보장하지 못한다.

**BFF 가 토큰 payload 의 exp 를 읽는다.** 백엔드를 고치지 않아도 된다. 버린 이유는 수명 계약이 HTTP 계약 밖으로 나간다는 것이다. 프론트는 CI 에서 검증되지 않아 그 의존을 지키는 테스트가 없다. `expiresIn` 은 `AuthControllerTest` 가 지킨다.

**BFF 에 12시간을 다시 적는다.** 한 줄이면 된다. 버린 이유는 같은 값이 두 곳에 생긴다는 것이다. 한쪽만 바뀌는 날 쿠키와 토큰의 수명이 갈린다.

**CORS 허용 메서드에 PATCH 를 더한다.** `docs/API.md` 2-4 가 목표로 적어 두었던 길이다. 버린 이유는 브라우저가 백엔드를 직접 부를 일이 없어졌다는 것이다. 같은 목록의 PUT 과 DELETE 도 브라우저가 직접 부르는 곳이 없었다. 쿠키는 포트를 가리지 않고 매핑은 자격 증명을 허용했으므로, CORS 가 열려 있는 한 BFF 를 건너뛰는 길이 남는다.

**cors 줄만 지운다.** 지금 컨텍스트에서는 그것으로도 꺼진다. 버린 이유는 꺼진 상태가 `UrlBasedCorsConfigurationSource` 빈이 없다는 조건에 기대게 되고, 그 조건은 `SecurityConfig` 가 정하지 않는다는 것이다. Spring Security 문서는 CORS 를 켜는 방법으로 바로 그 빈을 안내하므로, 누가 문서대로 빈을 하나 더하는 순간 아무 경고 없이 CORS 가 열린다. 주석은 그 조건을 지켜 주지 못한다.

**백엔드가 쿠키를 읽게 해 직접 호출의 401 을 없앤다.** 업로드 직접 호출을 고치지 않아도 화면이 풀린다. 버린 이유는 백엔드가 쿠키로 자격을 받는 순간 CSRF 방어가 백엔드로 돌아와야 한다는 것이다. 헤더로만 자격을 받는다는 `docs/ADR/ADR-0006` 의 전제가 무너진다.

## 결과

**얻은 것.** 토큰은 브라우저의 자바스크립트가 끝내 보지 못한다. BFF 로 가는 요청에만 쿠키로 실리고 BFF 가 헤더로 바꿔 백엔드에 싣는다. 브라우저에서 백엔드로 가는 길은 BFF 하나가 되었고, 그 사실을 `SecurityConfig` 의 끄는 줄이 코드로 들고 있다. 쿠키 수명과 토큰 수명이 설정 하나에서 나온다.

**감수하는 것.** 로그아웃해도 이미 복사된 토큰은 만료까지 유효하다. `docs/ADR/ADR-0006` 이 받아들인 것과 같은 대가다. SameSite 는 포트를 가리지 않으므로 로컬 개발에서는 같은 localhost 의 다른 앱이 같은 사이트로 취급된다. 로그인 화면은 아직 없어 화면을 나누기 전까지는 개발자 도구 콘솔에서 BFF 로그인 라우트를 불러 쿠키를 받는다.

`docs/REQUIREMENTS.md` 의 NFR-SEC-03 은 CORS 허용 출처와 메서드를 명시하라고 적고 있었다. 이 결정에 맞춰 그 문장을 CORS 를 열지 않는 상태로 고쳤다.

**방지선.** `SecurityConfigTest` 가 다른 출처의 요청에 교차 출처 허락 헤더가 나가지 않는다는 것을 고정한다. 점주 API 일곱과 `OPTIONS /api/order` 의 프리플라이트는 보안 필터 체인에 CorsFilter 가 다시 들어오는 경우를, Origin 을 실은 `GET /api/menu` 는 MVC 쪽 CORS 가 되살아나는 경우를 잡는다. localhost:3000 이 아닌 출처만 여는 설정과 다른 핸들러 하나에 붙은 `@CrossOrigin` 은 보지 못한다. `AuthControllerTest` 가 로그인 응답의 `expiresIn` 이 토큰의 exp 에서 iat 를 뺀 값과 같다는 것을 고정한다. 쿠키의 속성과 BFF 라우트의 동작은 프론트 테스트가 없어 개발자 도구의 Network 탭과 Application 탭으로 직접 확인했다.
