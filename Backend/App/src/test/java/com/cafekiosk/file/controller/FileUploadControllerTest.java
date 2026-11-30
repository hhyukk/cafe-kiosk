package com.cafekiosk.file.controller;

import com.cafekiosk.auth.jwt.AccessTokenIssuer;
import com.cafekiosk.support.AbstractIntegrationTest;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.UUID;

import static com.cafekiosk.support.OwnerToken.점주_인증_헤더;
import static com.cafekiosk.support.OwnerToken.점주_토큰;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * FR-FILE-07 회귀 방지선.
 *
 * 업로드 응답의 imageUrl 은 프론트가 그대로 메뉴 등록에 실어 보내므로
 * Menu.imgUrl 컬럼에 저장된다. 여기에 호스트가 붙으면 배포 환경 주소가 데이터에 박히고,
 * 코드의 하드코딩을 전부 걷어내도 이미 저장된 행은 남는다.
 * 그래서 "호스트를 포함하지 않는다"를 테스트로 못박는다.
 *
 * 검증 실패 둘이 400-1 봉투로 나가는지도 함께 본다.
 *
 * 크기 경계는 MockMvc 가 아니라 실제 서버로 본다. MockMvc 는 multipart 한도를 적용하지 않아 요청이
 * 컨트롤러까지 닿으므로, 거기서 본 결과는 실제 서버와 다른 사실이다. 그래서 RANDOM_PORT 로 뜬 Tomcat 에
 * JDK HttpClient 로 multipart 를 직접 보낸다. 정확히 5MB 인 이미지는 올라가고, 1바이트를 넘긴 이미지는
 * 400-1 봉투로 거부되는지 본다.
 *
 * upload-dir 을 build/ 아래로 돌린 이유:
 * 기본값이 ./uploads 라 테스트가 실제 업로드 폴더에 파일을 흘린다.
 * build/ 는 gitignore 대상이고 clean 으로 지워진다.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "file.upload-dir=build/test-uploads")
public class FileUploadControllerTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private AccessTokenIssuer accessTokenIssuer;

    @LocalServerPort
    private int port;

    @Value("${file.upload-dir}")
    private String uploadDir;

    @Test
    @DisplayName("이미지를 업로드하면 호스트가 없는 상대경로 URL 을 돌려준다")
    void should_업로드_응답_URL은_호스트를_포함하지_않는다() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "예가체프.png",
                MediaType.IMAGE_PNG_VALUE,
                "가짜 이미지 바이트".getBytes()
        );

        mvc.perform(multipart("/api/upload/image").file(file).with(점주_토큰(accessTokenIssuer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resultCode").value("200-1"))
                .andExpect(jsonPath("$.data.imageUrl").value(startsWith("/uploads/")))
                // UUID + 확장자. http:// 나 localhost 가 섞여 들어오면 여기서 걸린다.
                .andExpect(jsonPath("$.data.imageUrl").value(
                        matchesPattern("/uploads/[0-9a-f-]{36}\\.png")))
                .andExpect(jsonPath("$.data.originalFilename").value("예가체프.png"));
    }

    @Test
    @DisplayName("빈 파일을 올리면 400 이고 RsData 봉투로 나간다")
    void should_빈_파일은_400이다() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "빈파일.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[0]
        );

        mvc.perform(multipart("/api/upload/image").file(file).with(점주_토큰(accessTokenIssuer)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.resultCode").value("400-1"))
                .andExpect(jsonPath("$.message").value("파일이 비어있습니다"));
    }

    @Test
    @DisplayName("이미지가 아닌 파일을 올리면 400 이고 RsData 봉투로 나간다")
    void should_이미지가_아닌_파일은_400이다() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "메뉴판.txt",
                MediaType.TEXT_PLAIN_VALUE,
                "이미지가 아닌 바이트".getBytes()
        );

        mvc.perform(multipart("/api/upload/image").file(file).with(점주_토큰(accessTokenIssuer)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.resultCode").value("400-1"))
                .andExpect(jsonPath("$.message").value("이미지 파일만 업로드 가능합니다"));
    }

    @Test
    @DisplayName("정확히 5MB 인 이미지는 실제 서버에서 업로드된다")
    void should_정확히_5MB인_이미지는_실제_서버에서_업로드된다() throws Exception {
        HttpResponse<String> response = 실제_서버에_업로드(new byte[5 * 1024 * 1024]);

        // 상태 코드를 먼저 본다. 실패 응답은 Boot 기본 오류 본문이라 JsonPath 부터 보면 경로가 없다는
        // 예외가 먼저 나서 무엇이 틀렸는지 가린다
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(JsonPath.<String>read(response.body(), "$.resultCode")).isEqualTo("200-1");

        // 실행마다 5MB 파일이 쌓이지 않게 지운다. 저장 위치는 컨트롤러와 같은 규칙으로 푼다
        String filename = JsonPath.read(response.body(), "$.data.filename");
        Files.deleteIfExists(Paths.get(System.getProperty("user.dir"), uploadDir, filename));
    }

    @Test
    @DisplayName("5MB 를 1바이트 넘긴 이미지는 실제 서버에서 400 이고 RsData 봉투로 나간다")
    void should_5MB를_1바이트_넘긴_이미지는_실제_서버에서_400이다() throws Exception {
        HttpResponse<String> response = 실제_서버에_업로드(new byte[5 * 1024 * 1024 + 1]);

        // 정확히 5MB 테스트와 같은 이유로 상태 코드를 먼저 본다. 문장까지 고정하는 것은 multipart 예외의
        // 원문이 응답에 실리지 않고 정해 둔 문장이 나간다는 것을 함께 지키기 위해서다
        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(JsonPath.<String>read(response.body(), "$.resultCode")).isEqualTo("400-1");
        assertThat(JsonPath.<String>read(response.body(), "$.message")).isEqualTo("파일 크기가 업로드 한도를 넘었습니다.");
    }

    // 실제 서버로 multipart 를 보낸다.
    //
    // 본문을 손으로 만들어 ofByteArray 로 보내는 이유는 Content-Length 를 싣기 위해서다. 브라우저는 길이를
    // 아는 본문을 Content-Length 와 함께 보내고, Tomcat 은 그 길이로 요청 한도를 본문을 읽기 전에 잰다.
    // 본문을 chunked 로 흘려 보내는 클라이언트를 쓰면 그 검사를 건너뛰어 다른 길을 지난다. HTTP/1.1 로
    // 고정하는 것도 같은 까닭이다. 업그레이드 시도 없이 브라우저가 보내는 모양 그대로 보낸다.
    //
    // 점주 토큰은 실제로 서명한 것을 싣는다. 없으면 보안 필터가 multipart 를 읽기도 전에 401 을 낸다.
    // 파일명은 ASCII 로 둔다. 이 테스트가 보는 것은 크기이지 파일명 인코딩이 아니다.
    private HttpResponse<String> 실제_서버에_업로드(byte[] content) throws Exception {
        String boundary = "cafekiosk-" + UUID.randomUUID();
        byte[] head = ("--" + boundary + "\r\n"
                + "Content-Disposition: form-data; name=\"file\"; filename=\"boundary.png\"\r\n"
                + "Content-Type: image/png\r\n"
                + "\r\n").getBytes(StandardCharsets.US_ASCII);
        byte[] tail = ("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.US_ASCII);

        byte[] body = new byte[head.length + content.length + tail.length];
        System.arraycopy(head, 0, body, 0, head.length);
        System.arraycopy(content, 0, body, head.length, content.length);
        System.arraycopy(tail, 0, body, head.length + content.length, tail.length);

        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/upload/image"))
                .version(HttpClient.Version.HTTP_1_1)
                .timeout(Duration.ofSeconds(30))
                .header(HttpHeaders.CONTENT_TYPE, "multipart/form-data; boundary=" + boundary)
                .header(HttpHeaders.AUTHORIZATION, 점주_인증_헤더(accessTokenIssuer))
                .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                .build();

        try (HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()) {
            return client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        }
    }
}
