# cafe-kiosk

매장 카페 키오스크다. 한 대의 키오스크에서 낸 주문이 주방 화면으로 흐르고 재고가 실제로 줄어든다. 백엔드는 Spring Boot, 프론트엔드는 Next.js이며 한 레포에 있다.

이 레포의 진짜 주제는 재고 동시성이다. 마지막 한 잔을 두 손님이 같은 순간에 눌렀을 때 정확히 한 명만 성공하는 것을 말이 아니라 테스트로 증명하는 것이 목적지다. 학습 프로젝트라 왜 그렇게 했는지를 길게 남기는 문화를 따른다.

## 이 문서의 경계

| 문서 | 소유하는 것 |
| --- | --- |
| `docs/IDEA.md` | 왜 이걸 만드는가. 제품 방향과 안 하는 것 |
| `docs/REQUIREMENTS.md` | 무엇을 만족해야 하는가. FR과 NFR, 인수 기준, 구현 현황 |
| `docs/API.md` | 그 요구사항이 HTTP 위에서 어떤 모양인가 |
| `docs/ERD.md` | 데이터를 어떤 모양으로 앉히는가 |
| `CLAUDE.md` | 어떻게 작업하는가. 명령, 설계 규칙, 함정, 컨벤션 |

**이 파일은 작업 규칙만 소유한다.** 요구사항 내용을 여기 옮겨 적지 않는다. 진행 단계와 무엇이 있고 무엇이 없는지는 `docs/REQUIREMENTS.md` 10절이 정본이다.

한때 기획 문서가 여덟 종으로 불어나 서로를 링크로 묶는 바람에 판단 하나를 바꾸면 여러 파일을 함께 고쳐야 했다. 문서를 고치는 일이 코드를 고치는 일보다 무거워진 시점부터 코드가 멈췄고, 그래서 전부 걷어냈다. 규칙은 하나다. 문서가 코드를 앞지르면 다시 걷어낸다.

## 레포 지도

| 경로 | 내용 |
| --- | --- |
| `Backend/App/` | Spring Boot 4.0, Java 21, PostgreSQL 16, JPA, Lombok. 8080 |
| `frontend/` | Next.js 16 App Router, React 19, TypeScript 5, Tailwind 4. 3000 |
| `docs/` | 기획, 요구사항, API, ERD |
| `.github/` | CI와 PR, 이슈 템플릿 |
| `.claude/blog/` | 트러블슈팅 기록. gitignore 대상이다 |

**Gradle 루트는 레포 루트가 아니다.** `gradlew`는 `Backend/App/`에 있다. 레포 루트에서 `./gradlew`를 실행하면 실패한다. CI의 백엔드 job도 `working-directory: Backend/App`으로 고정돼 있다.

## 로컬 실행

순서를 지켜야 한다. `docker-compose.yml`이 `.env`의 `DB_USERNAME`과 `DB_PASSWORD`를 참조하므로 `.env`가 먼저 있어야 한다. 프론트는 `.env.local`의 `BACKEND_URL`이 없으면 `npm run dev`가 뜨지 않는다.

```bash
cd Backend/App && cp .env.example .env   # DB_PASSWORD, JWT_SECRET, OWNER_PASSWORD 채우기
docker compose up -d                     # PostgreSQL 16, Redis 7
./gradlew bootRun                        # 8080
cd ../../frontend && cp .env.example .env.local   # BACKEND_URL
npm run dev                              # 3000
```

API 문서는 http://localhost:8080/swagger-ui.html 이다. 점주 API는 `POST /api/auth/login`이 준 `data.accessToken`을 Swagger의 Authorize에 넣고 부른다. 계정은 dev 기동 때 `.env`의 `OWNER_EMAIL`과 `OWNER_PASSWORD`로 심긴다. Redis 컨테이너는 `--cafekiosk.stock.lock-strategy=distributed`로 띄울 때만 쓴다. 테스트는 이 컨테이너를 쓰지 않는다. `DistributedOrderStockConcurrencyTest`가 Testcontainers로 자기 Redis를 띄운다.

## 설계 규칙: 불변식은 엔티티가 소유한다

이 레포에서 가장 지켜야 할 규칙이다. 서비스는 엔티티를 조회해 메서드를 부르기만 한다.

- **상태 전이는 `Order`가 소유한다.** `startPreparing`, `markReady`, `complete`, `cancel`. 잘못된 전이면 엔티티가 `InvalidOrderStatusTransitionException`을 던진다. 서비스나 컨트롤러가 `status`를 직접 대입하지 않는다.
- **총액은 `Order.addOrderItem`으로만 늘어난다.** 서비스가 `totalPrice += price * count`를 계산하지 않는다. 총액이 아이템과 어긋날 수 있는 경로 자체를 없애는 것이 목적이다.
- **가격 스냅샷은 `OrderItem` 생성자가 메뉴에서 직접 복사한다.** 호출자가 넘겨주게 두면 언젠가 스냅샷을 빠뜨리는 경로가 생긴다.
- **대기번호는 `Order.assignOrderNumber`가 PK에서 파생한다.** INSERT 이후에 부른다. 오늘 주문 수에 1을 더하는 방식으로 바꾸지 않는다. 조회와 삽입 사이에 번호가 겹치는데, 동시성은 재고에서 의도적으로 다룰 주제이지 대기번호에서 실수로 만들 문제가 아니다.
- **재고 규칙은 `Stock`이 소유한다.** 증감은 `decrease`와 `increase`, 절대값 조정은 `adjustTo`, 품절 판정은 `isSoldOut`이다. 재고 부족은 엔티티가 스스로 판단해 `OutOfStockException`을 던지고 수량을 건드리지 않는다. 서비스가 `if (stock.getQuantity() < count)`를 검사하거나 화면이 `stock === 0`을 계산하는 형태로 짜지 않는다. 락을 세 번 갈아 끼우는 동안 `decrease`가 그대로여야 전략 사이의 차이를 락 때문이라고 말할 수 있다.
- **`adjustTo`는 `requirePositive`를 재사용하지 않는다.** 증감의 0 금지는 0개를 깎거나 채우는 호출이 무의미하다는 규칙이고, 조정의 0 허용은 재고가 0이 될 수 있다는 규칙이다. 같은 숫자를 두고 정반대를 말하므로 검증을 따로 둔다. 합치면 점주의 품절 처리가 통째로 400이 된다.
- **재고 행이 없으면 만들어 주지 않고 터뜨린다.** 판정 자리는 `StockRepository.requireByMenuId` 하나다. 주문 차감, 취소 복구, 점주 조정 셋이 같은 물음을 갖는데 각자 `orElseThrow`를 쓰면 나중에 한쪽만 다른 예외로 바뀐다. `GlobalExceptionHandler`에 `StockNotFoundException` 매핑을 넣지 않는 것도 결정이다. `docs/ADR/ADR-0003` 참고.
- **리포지토리 안에서 `IllegalStateException`이나 `IllegalArgumentException`을 던지지 않는다.** Spring Data 프록시의 예외 변환 인터셉터가 그 둘을 `InvalidDataAccessApiUsageException`으로 감싼다. JPA 명세가 프로바이더도 그 둘을 던질 수 있다고 규정했기 때문이다. 도메인 예외가 인프라 예외로 바뀌고, 감싸인 뒤에는 서로 다른 두 사건이 한 타입이 된다. `default` 메서드도 이 체인을 지난다. `StockNotFoundException` 주석에 자세히 있다.
- **재고에 닿는 순서는 `menuId` 오름차순이다.** 차감도 복구도 그렇다. 두 손님이 같은 두 메뉴를 반대 순서로 담았을 때 서로가 쥔 행을 기다리는 상황을 막는 자리다. 락이 붙은 지금은 실제로 그 일을 한다. 재고를 건드리는 경로를 새로 만들면 같은 순서를 따른다.
- **부분 차감을 보상 코드로 되돌리지 않는다.** 앞선 아이템이 깎인 뒤 부족이 드러나도 `OrderService.createOrder`의 트랜잭션이 통째로 롤백한다. 직접 되돌리는 코드를 넣으면 롤백과 이중으로 겹친다.
- **락 전략은 `StockLockStrategy` 구현이 소유하고 프로퍼티로 갈린다.** `cafekiosk.stock.lock-strategy` 값에 `@ConditionalOnProperty`가 하나씩 대응하고, 조건은 각 구현 파일이 자기 것을 들고 있다. 전략을 더할 때 고치는 파일이 없어야 하므로 한곳에 모은 팩토리를 두지 않는다. `OrderService`는 어느 전략이 주입됐는지 모른 채 `acquire`만 부른다.
- **낙관적 락 재시도는 `OrderFacade`가 소유하고, 거기에 `@Transactional`을 붙이지 않는다.** 버전 충돌은 트랜잭션이 롤백돼야 드러나므로 재시도는 죽은 트랜잭션 밖 새 트랜잭션에서 일어나야 한다. NFR-CON-05. 붙이는 순간 재시도가 무의미해지고, 그 사실이 예외가 아니라 조용한 실패로 나타난다. 컨트롤러에도 붙이지 않는 이유가 같다. 재고에 닿는 경로를 새로 만들면 서비스가 아니라 파사드를 거치게 한다.
- **손님 행은 주문 트랜잭션과 따로 커밋된다.** `OrderService.findOrCreateCustomer`가 바깥에서 먼저 찾고, 없을 때만 `CustomerService.create`를 `REQUIRES_NEW`로 부른 뒤, 성공이든 유니크 충돌이든 다시 읽는다. 주문 트랜잭션 안에서 `customerRepository.save`를 부르지 않는다. 같은 이메일 첫 주문 둘이 겹치면 PostgreSQL이 위반 난 트랜잭션을 abort 시켜 주문째 죽는다. NFR-CON-06. 대가로 주문이 거절돼도 손님 행은 남는다.
- **비밀번호 해시는 `Owner` 생성자가 만든다.** 평문과 `PasswordEncoder`를 받아 그 자리에서 해시하고, 해시를 받는 생성자는 두지 않는다. 가격 스냅샷과 같은 이유로 평문이 들어갈 경로 자체를 없앤다.
- **메뉴 가격 범위는 `Menu`가 소유한다.** 생성자와 `modify`가 대입보다 먼저 `requireValidPrice`로 판정하고 `IllegalArgumentException`을 던진다. 범위를 DTO 어노테이션으로 다시 적지 않는다. 한때 등록은 컨트롤러가, 수정은 DTO의 `@Positive`가 따로 보다가 수정만 0원을 거절하고 상한을 넘겼다. 필드에 `@Min`과 `@Max`를 달지 않는다. 그 검사는 부르는 순간이 아니라 Hibernate가 엔티티를 쓸 때 돌고, 거기서 나는 예외는 `GlobalExceptionHandler`에 매핑이 없다.
- **경로별 권한은 `global/security/SecurityConfig` 한곳이 정하고, 잠긴 것이 기본이다.** 손님에게 여는 경로만 공개 목록에 적고 나머지는 전부 ROLE_OWNER다. 손님 엔드포인트를 새로 만들면 공개 목록에 메서드까지 맞춰 더한다. 잊으면 401이 나며 곧바로 드러난다. 컨트롤러와 서비스는 호출자가 누구인지 따지지 않는다.
- **CORS는 열지 않는다.** 브라우저는 BFF만 부르고 BFF에서 백엔드로 가는 요청은 서버 간 호출이다. `SecurityConfig`의 `.cors(AbstractHttpConfigurer::disable)`는 `UrlBasedCorsConfigurationSource` 빈이 생겨도 CORS가 저절로 켜지지 않게 막는 줄이라 지우지 않는다. 다시 열려면 이 줄과 `docs/REQUIREMENTS.md` C-04를 함께 고친다. `docs/ADR/ADR-0008` 참고.
- **신원이 필요한 자리에서는 컨트롤러가 `Authentication`으로 받아 값으로 넘긴다.** 메뉴 등록자가 그렇다. 토큰의 sub가 이메일이라 `getName()`이 곧 등록자다. 기록하려고 읽는 것이지 권한을 따지는 것이 아니다. 서비스는 `SecurityContextHolder`를 읽지 않고, 요청 본문의 이메일로 등록자를 적거나 권한을 판단하지 않는다.

## 백엔드 규약

패키지는 레이어별이 아니라 기능별이다.

```
com.cafekiosk
├── menu/     controller, service, repository, entity, dto
├── order/    controller, facade, service, repository, entity, dto, exception
├── stock/    controller, service, repository, entity, lock, dto, exception
├── file/     controller
├── auth/     controller, service, repository, entity, dto, exception, jwt
└── global/   config, globalExceptionHandler, initData, jpa, rsData, security, springDoc
```

새 도메인은 최상위에 feature 패키지를 만들고 그 안에 레이어를 둔다. 여러 feature가 공유하는 것만 `global/`로 간다.

응답은 `global/rsData/RsData`로 감싼다. `record RsData<T>(String resultCode, String message, T data)` 형태다. 예외에서 HTTP로의 매핑은 `GlobalExceptionHandler`가 하며, 컨트롤러에서 try/catch로 상태 코드를 만들지 않는다. 보안 필터에서 터지는 401도 `RsDataAuthenticationEntryPoint`가 MVC의 예외 리졸버로 넘겨 거기서 만든다.

포매터와 린터는 없다. Checkstyle도 Spotless도 도입하지 않았으므로 주변 코드 스타일에 맞춘다.

## 테스트 규약

통합 테스트는 `support/AbstractIntegrationTest`를 상속한다. 상속만 하면 PostgreSQL Testcontainer에 연결된 Spring 컨텍스트가 준비된다.

- **`@Testcontainers`와 `@Container`를 개별 클래스에 붙이지 않는다.** 그 조합은 테스트 클래스가 바뀔 때마다 컨테이너를 재시작해 `@DynamicPropertySource`가 잡아둔 포트를 무효화한다. 베이스가 static 블록으로 직접 띄워 JVM당 하나를 유지한다. 자세한 이유는 그 파일 주석에 있다.
- `@AutoConfigureMockMvc`와 `@Transactional`은 베이스에 없다. 필요한 서브클래스가 각자 선언한다.
- 상태 전이 같은 순수 로직은 Spring 컨텍스트 없이 POJO 단위 테스트로 쓴다. `order/entity/OrderTest` 참고.
- JUnit 5와 AssertJ. `@DisplayName`은 한국어 문장, 메서드명은 `should_정상흐름_전이는_성공한다` 스타일.
- `./gradlew test`에는 Docker 데몬이 떠 있어야 한다.
- **`@Transactional` 테스트라도 주문을 만들면 손님 행은 롤백되지 않는다.** `CustomerService`가 따로 커밋하기 때문이다. `@AfterEach`는 테스트 트랜잭션 안에서 돌아 지운 것까지 롤백되므로 `@AfterTransaction`에서 지운다. `OrderControllerTest` 참고.
- **점주 API를 부르는 MockMvc 요청에만 `.with(점주_토큰(accessTokenIssuer))`로 실제 토큰을 싣는다.** `support/OwnerToken` 참고. 손님 API 요청에는 싣지 않아야 그 호출들이 손님 API가 열려 있다는 것을 덤으로 지킨다. `@WithMockUser`를 쓰지 않는다. 토큰 검증을 건너뛰고 메서드 전체를 인증된 상태로 만든다.
- **MockMvc를 `MockMvcBuilders`로 손으로 만들지 않는다.** 보안 필터가 빠져 점주 API가 토큰 없이 200을 낸다. `@AutoConfigureMockMvc`가 만든 것을 주입받는다.
- **MockMvc가 적용하지 않는 서버 동작은 실제 서버로 본다.** Tomcat의 multipart 한도가 그렇다. `RANDOM_PORT`로 뜬 서버에 JDK `HttpClient`로 본문을 길이와 함께 보내고, 점주 토큰은 `OwnerToken.점주_인증_헤더`로 싣는다. `FileUploadControllerTest` 참고.
- JWT 서명 키는 `AbstractIntegrationTest`가 JVM마다 난수로 넣는다. `application-test.yml`에 키를 적지 않는다. 그 파일은 `src/main/resources`에 있어 jar에 실린다.

회귀 방지선이 여덟 있다. `OrderControllerTest`의 가격 스냅샷 테스트는 조회 경로가 `orderItem.getOrderPrice` 대신 `getMenu().getMenuPrice`를 읽는 순간 잡아내고, 대기번호 조회 테스트는 손님에게 열린 응답에 이메일이나 orderId가 실리는 순간 잡아낸다. `FileUploadControllerTest`는 업로드 응답 URL에 호스트가 붙는 순간, 그리고 실제 서버에서 정확히 5MB인 이미지가 거부되거나 5MB를 넘은 이미지가 400-1 봉투 말고 다른 응답을 받는 순간 잡아낸다. `MenuWriteTransactionTest`는 메뉴 생성과 수정과 삭제가 readOnly 트랜잭션에 갇혀 SQL이 조용히 사라지는 순간, 메뉴 등록이 재고 행을 함께 만들지 않게 되는 순간, 그리고 등록자가 토큰의 이메일로 기록되지 않거나 삭제에 등록자 비교가 되살아나는 순간 잡아낸다. `OrderStockTest`는 재고 부족 주문이 부분 차감을 남기는 순간 잡아낸다. `StockControllerTest`는 재고 조정이 준영속 엔티티 위에서 사라져 200만 나가는 순간 잡아낸다. `SecurityConfigTest`는 점주 API가 토큰 없이 열리거나 손님 경로가 잠기거나 401이 RsData 봉투를 잃는 순간, 그리고 CORS가 다시 열리는 순간 잡아낸다. 프리플라이트는 보안 필터 체인의 CorsFilter를, Origin을 실은 `GET /api/menu`는 MVC 쪽 CORS를 보고, localhost:3000이 아닌 출처만 여는 설정과 다른 핸들러 하나의 `@CrossOrigin`은 보지 못한다. `AuthControllerTest`는 로그인 응답의 `expiresIn`이 토큰의 실제 수명과 어긋나는 순간 잡아낸다. BFF가 그 값을 쿠키 수명으로 쓴다. `RsDataEnvelopeTest`는 컨트롤러 메서드나 예외 핸들러가 RsData나 `ResponseEntity<RsData>` 말고 다른 것을 돌려주는 순간 잡아낸다. 반환형을 제네릭까지 풀어 보므로 `ResponseEntity<String>`도 걸린다. 핸들러 메서드를 거치지 않고 /error로 나가는 응답은 보지 못하고, 보안 필터의 401은 `SecurityConfigTest`가 봉투까지 본다.

**검증 대상이 트랜잭션 경계이면 테스트에 `@Transactional`을 붙이지 않는다.** 붙이는 순간 테스트가 read-write 트랜잭션을 먼저 열어, 서비스의 `readOnly = true`가 거기 참여만 하고 속성이 무시된다. 잡으려던 결함이 통째로 가려진다. `MenuWriteTransactionTest`가 `@Transactional` 없이 서서 만든 행을 `@AfterEach`로 직접 지우는 이유가 이것이다.

`OrderStockTest`와 `StockControllerTest`도 같은 이유로 트랜잭션 밖에 선다. 잡는 결함은 다르다. 롤백이 재고 차감을 되돌리는지를 보는 테스트인데, 테스트가 트랜잭션을 먼저 열면 깎인 `Stock`이 같은 영속성 컨텍스트에 남아 재조회가 DB 대신 그 인스턴스를 돌려준다. 정상 롤백되는 코드인데 테스트만 빨개진다. `em.clear()`로도 안 된다. 더티 체킹이 만든 UPDATE가 같은 트랜잭션 안에서 이미 flush 됐기 때문이다. 트랜잭션 밖에 서는 테스트는 만든 행을 반드시 지운다. 남기면 `OrderControllerTest`가 전체 주문 목록 길이를 세는 자리에서 깨진다. 두 클래스가 같은 Spring 컨텍스트를 공유해 같은 DB를 본다.

동시성 테스트에도 같은 이유로 `@Transactional`을 붙이지 않는다. `ExecutorService`로 빈을 직접 부른다. 테스트가 트랜잭션 안에서 돌면 동시성이 사라진다. 베이스가 `@AutoConfigureMockMvc`를 갖지 않는 이유가 이것이다. 부르는 대상은 `OrderService`가 아니라 `OrderFacade`다. 낙관적 락은 재시도 없이 성립하지 않으므로, 서비스를 직접 부르면 그 전략만 실패한다.

**락 전략별 동시성 테스트는 시나리오를 한 벌로 두고 서브클래스가 전략만 바꾼다.** `AbstractOrderStockConcurrencyTest`가 무대와 단언을 갖고, `Pessimistic`과 `Optimistic` 서브클래스가 프로퍼티와 재시도 기대만 갖는다. 세 벌로 복사하면 어느 날 한 벌에만 손이 가고, 그 뒤로 비교표의 세 행이 서로 다른 실험을 재게 된다.

전략을 바꾸는 서브클래스에 `@SpringBootTest`를 다시 붙이지 않는다. 붙이면 베이스의 `webEnvironment = RANDOM_PORT`를 덮어써 MOCK으로 되돌아간다. `@TestPropertySource`를 쓴다. 그리고 기본 전략인 비관적 락 쪽에는 아무 어노테이션도 붙이지 않는다. 값이 같아도 `@TestPropertySource`가 있으면 컨텍스트가 하나 더 뜬다.

같은 이메일 첫 주문 경쟁은 `OrderCustomerConcurrencyTest`가 기본 전략으로만 잰다. 손님 행 경쟁은 재고 락보다 앞에서 끝나 전략과 무관하다. 재고 동시성 테스트가 스레드마다 다른 이메일을 쓰는 것은 이 경쟁을 섞지 않기 위해서다.

## 프론트 규약

**`src/app/api/*`는 페이지용 API가 아니라 백엔드 프록시다.** 브라우저는 8080을 직접 부르지 않고 항상 이 라우트 핸들러를 거친다.

```
브라우저 -> /api/order -> ${BACKEND_URL}/api/order
```

백엔드 주소는 `src/app/api/_lib/backend.ts`의 `backendUrl`로만 만든다. 값은 서버 전용 환경 변수 `BACKEND_URL`이고 `NEXT_PUBLIC_`을 붙이지 않는다.

핸들러가 하는 일은 셋이다. 입력 검증, 필드명 변환, 오류 메시지를 `{ message }` 하나로 정규화하는 것. 실패 응답은 같은 파일의 `backendErrorMessage`로 읽는다. RsData 봉투의 message만 넘기고 봉투가 아닌 본문은 핸들러의 기본 문구로 둔다. **필드 변환은 핸들러마다 다르다.** `api/menu/route.ts`는 `menu_name`을 `menuName`으로 바꾸지만 `api/order/route.ts`는 그대로 통과시킨다. 고치기 전에 해당 파일을 읽는다.

백엔드 API를 바꾸면 여기도 같이 고친다. 백엔드만 고치고 끝내면 프론트가 조용히 깨진다.

**토큰 쿠키는 `src/app/api/_lib/ownerToken.ts`가 소유한다.** 쿠키 이름은 코드에 한 번만 적힌다. 점주 라우트만 `ownerAuthHeader(request)`로 Bearer를 싣고 손님 라우트는 쿠키를 읽지 않는다. BFF가 401을 따로 만들지 않는다. 누가 무엇을 부를 수 있는지는 백엔드 `SecurityConfig`가 정한다.

**점주 화면은 `src/app/_owner/`가 함께 쓰는 것을 그대로 쓴다.** 페이지는 서버 컴포넌트로 두고 첫 줄에서 `await requireOwnerLogin("/kitchen")`처럼 자기 경로를 넘겨 부른다. 토큰 쿠키가 없으면 `/login?next=`로 보낸다. 로그인 검사를 레이아웃이나 proxy에 두지 않는다. 레이아웃은 화면을 옮길 때 다시 돌지 않고 지금 경로를 몰라 next를 만들지 못한다. 점주 BFF는 fetch 대신 `ownerFetch`로 부르고 호출 자리에 401 갈래를 두지 않는다. 401이면 그 함수가 로그인으로 보낸다. 실패 문장은 `bffErrorMessage`로 고르고 상태 코드로 지어내지 않는다. 머리글에는 `LogoutButton`을 둔다. 로그인으로 보내는 주소는 `login/loginPath.ts`만 만든다. 한 화면 안의 탭도 쿼리가 아니라 경로로 가른다. 탭마다 페이지를 두고 각 페이지가 자기 경로로 `requireOwnerLogin`을 부르며, 탭 링크와 그 경로는 `admin/AdminHeader.tsx`의 탭 표 하나에서 꺼낸다. 쿼리로 가르면 페이지가 searchParams를 먼저 읽어 첫 줄의 로그인 검사가 밀리고, next에 실을 쿼리를 따로 지어야 한다.

Next 16이라 라우트 핸들러의 `params`는 `Promise`다. `context: { params: Promise<{ orderId: string }> }`로 받고 `await` 한다. `api/orders/[orderId]/status/route.ts` 참고. 백엔드 경로 한 칸이 되는 값은 params에서 왔든 본문에서 왔든 `/^\d+$/`로 숫자만 보낸다. Next가 params를 디코딩해 넘겨 `..%2F`를 품은 한 칸이 `../`가 되어 오고, 그 값을 이어 붙이면 fetch가 경로를 정규화해 다른 백엔드 경로를 부른다. 본문은 `request.json().catch(() => ({}))`로 읽고 검증하는 속성은 `?.`로 읽는다. 깨진 JSON은 파싱이 실패하고 JSON null은 파싱에 성공해 null이 되므로, 둘 다 막아야 필드가 빠진 요청과 같은 400이 된다.

**같은 자리의 동적 세그먼트는 이름이 같아야 한다.** 동적 폴더를 새로 만들 때는 같은 부모 아래 이미 있는 동적 폴더의 이름을 먼저 본다. `api/order/[orderNumber]` 옆에 `api/order/[orderId]/status`를 두면 16.0.10의 `next build`는 통과하고 라우트 표에 둘을 나란히 찍는다. 그런데 `next dev`는 뜨는 도중에 `You cannot use different slug names for the same dynamic path` 오류로 멈추고, `next start`는 Ready까지 뜬 뒤 요청을 받으면 500을 낸다. CI는 build만 돌려 이것을 잡지 못한다. 주문 상태를 바꾸는 BFF가 백엔드 경로를 따르지 않고 `api/orders/[orderId]/status`에 있는 이유가 이것이다.

페이지의 props는 `PageProps<'/order/[orderNumber]'>`처럼 Next가 만들어 주는 전역 도우미로 받는다. 지금 쓰는 16.0.10의 빌드 검사는 라우트 핸들러의 `params`가 `Promise`인지는 보지만 페이지 props는 `any`로 본다. 그래서 `params`를 손으로 동기 객체라고 적어도 `next build`가 통과하고, 실행하면 값이 `undefined`다.

**lint는 React Compiler 규칙을 error로 켠다.** eslint-config-next 16.0.10이 react-hooks 7.0.1의 `set-state-in-effect`, `refs`, `immutability`, `purity` 같은 규칙을 error로 두어 CI가 막는다. 컴포넌트 안의 함수를 effect에서 부르면 그 함수의 setState가 await 뒤에 있어도 `set-state-in-effect` 오류다. 조회 루프와 플래그는 effect 안에 둔다. `kitchen/KitchenBoard.tsx` 참고. `react-hooks/todo` 경고가 난 컴포넌트는 컴파일러가 통째로 건너뛰어 이 규칙들을 하나도 받지 않는다. 그 경고는 `eslint.config.mjs`가 켜 둔 것이고, 새 컴포넌트에는 남기지 않는다. try의 finally, try 안의 throw와 삼항, `&&`, `?.`가 흔한 원인이라, 실패할 수 있는 처리는 컴포넌트 밖 모듈 함수가 결과 객체로 돌려주게 한다. `page.tsx`는 그 경고가 남아 있어 이 검사를 받지 않는다.

## 함정

아래는 아직 남아 있는 것들이다. 지나가다 겸사겸사 고치는 것은 좋지만, **새 코드에서 이 패턴을 따라하지 않는다.**

| 함정 | 위치 |
| --- | --- |
| dev 프로필은 재기동마다 스키마를 드롭하고 시드를 다시 심는다. `ddl-auto: create` | `application.yml` |
| `page.tsx`가 575줄 단일 클라이언트 컴포넌트다. 국소 수정만 하고 전체를 다시 쓰지 않는다 | `frontend/src/app/page.tsx` |

컴포넌트 분리는 그 자체로 별도 작업이지 다른 변경에 끼워 넣을 일이 아니다.

메뉴 이미지는 `/uploads/**`로 서빙되는데 실제 파일은 두 군데에 있다. 커밋된 시드 이미지는 클래스패스인 `Backend/App/src/main/resources/static/uploads/`에 있다. 런타임 업로드 파일은 서버의 작업 디렉토리 아래 `uploads/`에 생겨, `./gradlew bootRun`이면 `Backend/App/uploads/`이고 레포 루트를 작업 디렉토리로 띄우면 레포 루트의 `uploads/`다. 무시 규칙은 그 두 자리에만 `/uploads/`로 걸려 있다. 앞의 `/`를 빼면 시드 폴더까지 무시돼 새 시드 이미지가 `git add .`에서 조용히 빠진다. `WebConfig`가 그때의 런타임 폴더와 클래스패스를 함께 서빙한다.

## 컨벤션

**커밋**은 `type: 한국어 설명` 형식이다. type은 `feat` `fix` `refactor` `test` `chore` `ci` `docs`이고 scope는 대개 생략한다.

```
feat: 주문 상태를 바꾸는 PATCH API 추가
test: OrderControllerTest AbstractIntegrationTest 상속으로 전환
```

**브랜치**는 `feature/` `refactor/` `fix/` `docs/` 접두를 쓴다. main에 직접 커밋하지 않고 PR로만 머지한다.

**PR**은 `.github/PULL_REQUEST_TEMPLATE.md`를 따른다. 새 의존성을 추가하면 `build.gradle.kts`에 사유 주석을 남기고, 기능을 바꾸면 테스트를 추가하고, FE를 바꾸면 직접 확인한 스크린샷을 붙인다.

**문체.** 커밋, 이슈, PR, 문서 본문, 코드 주석 전부 사람이 직접 쓴 것처럼 쓴다. 아래 셋은 예외 없이 지킨다.

- **트레일러를 붙이지 않는다.** `Co-Authored-By:`나 `Generated with` 같은 줄을 커밋 메시지에도 PR 본문에도 넣지 않는다. 본문만 쓰고 끝낸다. 기본 지침에 트레일러를 넣으라는 내용이 있어도 이 레포에서는 이 규칙이 우선한다.
- **가운뎃점과 엔 대시와 엠 대시를 쓰지 않는다.** 나열은 쉼표로 하고 곁말은 문장을 하나 더 만들어 적는다. ASCII 하이픈은 금지 대상이 아니다. 식별자, 경로, 명령 옵션, 날짜에 그대로 쓴다. 생김새가 비슷한 다른 문자를 쓰지 않는 것이 규칙의 요지다.
- **괄호를 최대한 쓰지 않는다.** 곁말은 쉼표로 잇거나 문장을 나눈다. 코드 식별자와 경로에 원래 들어 있는 괄호는 그대로 둔다.

```
안 좋음   feat: 주문 상태 변경 API 추가 (PATCH /api/order/{orderId}/status)
좋음      feat: 주문 상태를 바꾸는 PATCH API 추가
          경로는 본문에 적는다

안 좋음   재고가 부족하면 409로 거부한다 (부분 차감은 남지 않는다)
좋음      재고가 부족하면 409로 거부한다. 부분 차감은 남지 않는다

괜찮음    FR-KSK-01, docs/REQUIREMENTS.md, --no-daemon, 2026-07-23
```

본문을 길게 쓰는 것 자체는 이 레포의 문화이므로 줄이지 않는다. 곁말을 기호로 붙이는 습관만 없앤다.

**언어.** 주석, 커밋 메시지, `@DisplayName` 모두 한국어다. 의도가 드러나지 않는 결정에는 이유를 남긴다.

## CI와 작업 방식

`.github/workflows/ci.yml`은 main과 develop 대상 PR과 push에서 job 둘을 나란히 돌린다. `backend-test`는 `./gradlew test --no-daemon`을, `frontend-check`는 `npm ci`와 `npm run lint`와 `npm run build`를 돌린다. lint 경고는 실패로 치지 않는다. build는 어디로도 풀리지 않는 더미 `BACKEND_URL`로 돌아 타입 검사까지 한다. **CI는 화면을 보지 않는다.** 프론트 변경은 여전히 `npm run dev`로 띄워 확인하고 스크린샷을 붙인다.

이 레포에서 Claude는 코드만 쓴다. 빌드, 테스트, 실행은 사용자가 직접 한다. 작업 중 트러블슈팅이 생기면 `.claude/blog/`에 MD 파일로 남긴다.
