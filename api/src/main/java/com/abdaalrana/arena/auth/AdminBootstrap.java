package com.abdaalrana.arena.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;
import com.abdaalrana.arena.users.UserRole;
import com.abdaalrana.arena.users.Usernames;

/**
 * First start only (PLAN.md 3.1): if no admin exists, give the player named in
 * ADMIN_BOOTSTRAP_PERSON an admin login from ADMIN_BOOTSTRAP_USERNAME / _PASSWORD, creating that
 * player if needed. The admin must change the password at first sign-in. Once any admin exists this
 * does nothing.
 */
@Component
@Order(10)
public class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final ArenaProperties props;
    private final UserRepository users;
    private final PasswordEncoder encoder;

    public AdminBootstrap(ArenaProperties props, UserRepository users, PasswordEncoder encoder) {
        this.props = props;
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.existsByRole(UserRole.ADMIN)) return;
        ArenaProperties.BootstrapAdmin config = props.bootstrapAdmin();
        if (config == null || !config.isConfigured()) {
            log.warn("No admin account exists and ADMIN_BOOTSTRAP_USERNAME/PASSWORD are not set.");
            return;
        }
        String username = Usernames.normalize(config.username());
        if (!Usernames.isValid(username)) {
            throw new IllegalStateException("ADMIN_BOOTSTRAP_USERNAME must be 3-24 chars of a-z 0-9 _ .");
        }
        PasswordPolicy.check(config.password(), username);
        if (users.findByUsername(username).isPresent()) {
            throw new IllegalStateException("ADMIN_BOOTSTRAP_USERNAME '" + username + "' is already taken by a non-admin.");
        }
        String name = config.person() == null || config.person().isBlank() ? username : config.person().trim();
        UserAccount admin = users.findByName(name).orElseGet(() -> new UserAccount(name));
        if (admin.hasLogin()) {
            throw new IllegalStateException("The player " + name + " already has a login; pick another ADMIN_BOOTSTRAP_PERSON.");
        }
        admin.giveLogin(username, encoder.encode(config.password()), UserRole.ADMIN);
        users.save(admin);
        log.info("Created bootstrap admin '{}' for player {}. Remove ADMIN_BOOTSTRAP_* from the environment.",
                username, name);
    }
}
