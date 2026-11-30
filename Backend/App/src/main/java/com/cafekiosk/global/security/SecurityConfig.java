package com.cafekiosk.global.security;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;

/**
 * 누가 무엇을 부를 수 있는지를 정하는 자리. 경로별 권한은 여기 한곳에만 있다.
 * 컨트롤러와 서비스는 호출자가 누구인지 따지지 않는다.
 *
 * global 에 두는 이유는 이 표가 menu, order, stock, file 의 경로를 전부 다루기 때문이다.
 * 토큰의 모양은 auth/jwt 가 정하고 여기서는 그 토큰으로 무엇을 열지만 정한다.
 *
 * ── 잠긴 것이 기본이다 ──────────────────────────────────────────────────────────
 *
 * 손님에게 여는 경로만 이름을 적고 나머지는 전부 점주 전용이다. 새 엔드포인트를 만들고 여기를
 * 잊으면 401 이 나며 곧바로 드러난다. 반대로 잠글 경로를 적는 방식이면 잊었을 때 아무 일도
 * 일어나지 않고 열린 채로 배포된다. 실수가 시끄러운 쪽을 고른다.
 *
 * 공개 목록은 docs/API.md 3절 표의 인증 없음 행과 같다. 메서드까지 맞춘다. /api/menu 는 GET 만
 * 손님 것이고 POST 는 점주 것이다. 이 목록과 표가 어긋나는 순간은 SecurityConfigTest 가 잡는다.
 *
 * /api/order/{orderNumber} 도 GET 만 손님 것이다. 경로 변수는 경로 한 칸만 잡으므로 한 칸 더 깊은
 * /api/order/{orderId}/status 는 이 줄에 걸리지 않는다. 거꾸로 /api/order/ 바로 아래 한 칸짜리
 * GET 은 무엇이든 열리므로, 그 자리에 점주용 GET 을 만들면 이 줄이 그것까지 연다. 그 경계는
 * SecurityConfigTest 가 고정한다.
 *
 * ERROR 디스패치를 여는 이유. 인가 필터는 요청마다 한 번이 아니라 디스패치마다 돈다.
 * 손님 API 가 처리하지 못한 예외를 던지면 컨테이너가 /error 로 다시 디스패치하는데, 그 디스패치가
 * 막히면 500 이 아니라 401 이 나간다. 재고 행 없는 메뉴를 주문했을 때 일부러 드러내는 500 이
 * 인증 문제로 둔갑하는 셈이다. 바깥에서 /error 를 직접 부르는 요청은 디스패치가 달라 여전히 잠겨 있다.
 *
 * ── 끄는 것 넷 ────────────────────────────────────────────────────────────────
 *
 * 세션. 토큰이 신원을 들고 오므로 서버가 기억할 것이 없다.
 *
 * CSRF. CSRF 는 브라우저가 쿠키를 저절로 실어 보내는 성질을 노린다. 이 서버는 쿠키가 아니라
 * Authorization 헤더로 자격을 받고, 헤더는 브라우저가 저절로 싣지 않는다. 방어가 필요 없어진
 * 것이 아니라 자리가 옮겨 간다. 토큰을 쿠키로 들고 있는 것은 BFF 이므로 CSRF 는 거기서 막는다.
 *
 * CORS. 브라우저는 이 서버를 직접 부르지 않고 BFF 를 거친다. docs/REQUIREMENTS.md C-04 다. BFF 에서
 * 이 서버로 오는 요청은 서버 간 호출이라 CORS 가 끼지 않으므로, 어느 출처에도 교차 출처 허락 헤더를
 * 내지 않는다.
 *
 * CORS 설정을 두지 않는 것으로 끝내지 않고 끄는 줄을 적는 이유가 있다. Spring Security 는 컨텍스트에
 * UrlBasedCorsConfigurationSource 빈이 하나라도 있으면 HttpSecurity 를 만들 때 cors 를 스스로 건다.
 * 자리는 HttpSecurityConfiguration.applyCorsIfAvailable 이다. 끄는 줄이 없으면 꺼진 상태가 그 빈이
 * 없다는 조건에 기대게 되고, 누가 그 빈을 하나 더하는 순간 아무 경고 없이 CORS 가 열린다. 이 줄은 그
 * 자동 적용보다 늦게 돌아 CorsConfigurer 를 걷어 낸다.
 *
 * 다시 열어야 하면 이 줄과 C-04 를 함께 고친다. 빈만 더해서는 아무 일도 일어나지 않는다. 다시 열리는
 * 순간은 SecurityConfigTest 가 잡는다.
 *
 * 기본 LogoutFilter. 세션을 비우고 /login?logout 으로 보내는 폼 로그인용이다. 지울 세션이 없는
 * 이 서버에 남겨 두면 /logout 이 302 를 내는 엉뚱한 엔드포인트 하나만 생긴다. 로그아웃은
 * BFF 가 쿠키를 지우는 것으로 성립하고 백엔드에는 엔드포인트가 없다. 판단은 docs/ADR/ADR-0006 에 있다.
 *
 * ── 401 은 한 진입점이 만든다 ──────────────────────────────────────────────────
 *
 * 토큰이 없을 때와 토큰이 깨졌을 때는 서로 다른 필터에서 걸린다. 앞엣것은 인가 필터가 익명
 * 요청을 막고 exceptionHandling 의 진입점을 부르고, 뒤엣것은 Bearer 토큰 필터가 검증에 실패해
 * oauth2ResourceServer 의 진입점을 부른다. 두 자리에 같은 진입점을 건다. 하나만 걸면 다른 쪽은
 * 프레임워크의 기본 응답을 따르는데, 그 응답은 요청의 Accept 에 따라 본문 없는 401 이거나 403 이다.
 * 어느 쪽이든 RsData 봉투가 아니다.
 */
@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtAuthenticationConverter jwtAuthenticationConverter,
            RsDataAuthenticationEntryPoint authenticationEntryPoint) throws Exception {

        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .logout(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(authorize -> authorize
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/menu").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/order").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/order/{orderNumber}").permitAll()
                        .requestMatchers(HttpMethod.GET, "/uploads/**").permitAll()
                        .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .anyRequest().hasRole("OWNER"))
                .oauth2ResourceServer(resourceServer -> resourceServer
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter))
                        .authenticationEntryPoint(authenticationEntryPoint))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint));

        return http.build();
    }

    /**
     * 비밀번호 해시. 해시를 만드는 자리는 Owner 생성자 하나이고 이 빈은 거기 넘겨진다.
     *
     * BCrypt 를 직접 쓴다. DelegatingPasswordEncoder 는 해시 앞에 {bcrypt} 같은 알고리즘 표시를
     * 붙여 나중에 알고리즘을 갈아 끼울 길을 열어 두지만, 알고리즘이 하나뿐인 지금은 얻는 것이 없다.
     * docs/ERD.md 가 password 컬럼을 BCrypt 해시 60자 기준으로 설명한 것과도 맞춘다.
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
