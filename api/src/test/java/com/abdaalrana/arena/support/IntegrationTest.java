package com.abdaalrana.arena.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.people.PersonRepository;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;
import com.abdaalrana.arena.users.UserRole;

/** Full app on a real Postgres. Tests share one database, so each creates its own uniquely named users. */
@SpringBootTest(properties = {
        "arena.jwt.secret=" + IntegrationTest.JWT_SECRET,
        "arena.bootstrap-admin.username=" + IntegrationTest.BOOTSTRAP_ADMIN,
        "arena.bootstrap-admin.password=" + IntegrationTest.BOOTSTRAP_PASSWORD,
        "arena.bootstrap-admin.person=Abdaal",
        "arena.public-url=https://arena.test"})
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
public abstract class IntegrationTest {

    /** 32 zero-ish bytes, base64. Test only. */
    public static final String JWT_SECRET = "dGVzdC1vbmx5LWp3dC1zZWNyZXQtMzItYnl0ZXMtbG9uZyE=";
    public static final String BOOTSTRAP_ADMIN = "admin";
    public static final String BOOTSTRAP_PASSWORD = "bootstrap-pass-123";
    public static final String PASSWORD = "correct-horse-battery";

    private static int counter;

    @Autowired
    protected MockMvcTester mvc;

    @Autowired
    protected JsonMapper json;

    @Autowired
    protected UserRepository users;

    @Autowired
    protected PersonRepository people;

    @Autowired
    protected PasswordEncoder encoder;

    protected static synchronized String unique(String prefix) {
        return prefix + (++counter) + Long.toString(System.nanoTime() % 100000, 36);
    }

    /** A ready-to-use account (password already changed) with its own new person. */
    protected UserAccount createUser(UserRole role) {
        return createUser(role, false);
    }

    protected UserAccount createUser(UserRole role, boolean mustChange) {
        String username = unique(role == UserRole.ADMIN ? "adm" : "ply");
        Person person = people.save(new Person(unique("Person ")));
        UserAccount user = new UserAccount(username, encoder.encode(PASSWORD), role, person.getId());
        user.setMustChangePassword(mustChange);
        return users.save(user);
    }

    protected String body(Object value) {
        return json.writeValueAsString(value);
    }

    protected MvcTestResult postJson(String uri, Object payload, String accessToken) {
        var req = mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(body(payload));
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected MvcTestResult get(String uri, String accessToken) {
        var req = mvc.get().uri(uri);
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected JsonNode read(MvcTestResult result) {
        try {
            return json.readTree(result.getResponse().getContentAsString());
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Signs in and returns the whole token response. */
    protected JsonNode login(String username, String password) {
        MvcTestResult result = postJson("/v1/auth/login", Map.of("username", username, "password", password), null);
        assertThat(result).hasStatusOk();
        return read(result);
    }

    protected String accessToken(UserAccount user) {
        return login(user.getUsername(), PASSWORD).get("accessToken").asString();
    }

    protected static void assertError(MvcTestResult result, int status, String code) {
        assertThat(result).hasStatus(status).bodyJson().extractingPath("$.error.code").isEqualTo(code);
    }
}
