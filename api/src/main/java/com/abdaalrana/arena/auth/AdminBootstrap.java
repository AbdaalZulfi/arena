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
import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.people.PersonRepository;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;
import com.abdaalrana.arena.users.UserRole;
import com.abdaalrana.arena.users.Usernames;

/**
 * First start only (PLAN.md 3.1): if no admin exists, create one from ADMIN_BOOTSTRAP_* and link it
 * to the named person, creating that person if needed. The admin must change the password at first
 * sign-in. Once any admin exists this does nothing.
 */
@Component
@Order(10)
public class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final ArenaProperties props;
    private final UserRepository users;
    private final PersonRepository people;
    private final PasswordEncoder encoder;

    public AdminBootstrap(ArenaProperties props, UserRepository users, PersonRepository people, PasswordEncoder encoder) {
        this.props = props;
        this.users = users;
        this.people = people;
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
        Long personId = null;
        if (config.person() != null && !config.person().isBlank()) {
            String name = config.person().trim();
            personId = people.findByName(name).orElseGet(() -> people.save(new Person(name))).getId();
        }
        UserAccount admin = new UserAccount(username, encoder.encode(config.password()), UserRole.ADMIN, personId);
        admin.setMustChangePassword(true);
        users.save(admin);
        log.info("Created bootstrap admin '{}'. Remove ADMIN_BOOTSTRAP_* from the environment.", username);
    }
}
