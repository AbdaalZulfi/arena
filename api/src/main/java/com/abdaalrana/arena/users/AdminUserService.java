package com.abdaalrana.arena.users;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthDtos.PersonRef;
import com.abdaalrana.arena.auth.Secrets;
import com.abdaalrana.arena.auth.TokenService;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.people.PersonRepository;
import com.abdaalrana.arena.users.AdminUserDtos.AdminUser;
import com.abdaalrana.arena.users.AdminUserDtos.CreateUserRequest;
import com.abdaalrana.arena.users.AdminUserDtos.CreatedUser;
import com.abdaalrana.arena.users.AdminUserDtos.UpdateUserRequest;

/** Account management for the admin (PLAN.md 3.1). There is always at least one enabled admin. */
@Service
public class AdminUserService {

    private final UserRepository users;
    private final PersonRepository people;
    private final PasswordEncoder encoder;
    private final TokenService tokens;
    private final Clock clock;

    public AdminUserService(UserRepository users, PersonRepository people, PasswordEncoder encoder, TokenService tokens,
            Clock clock) {
        this.users = users;
        this.people = people;
        this.encoder = encoder;
        this.tokens = tokens;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AdminUser> list() {
        Map<Long, Person> byId = people.findAll().stream().collect(Collectors.toMap(Person::getId, Function.identity()));
        return users.findAllByOrderByUsernameAsc().stream().map(u -> toDto(u, byId.get(u.getPersonId()))).toList();
    }

    @Transactional
    public CreatedUser create(CreateUserRequest req) {
        String username = Usernames.normalize(req.username());
        if (!Usernames.isValid(username)) {
            throw ApiException.badRequest("BAD_USERNAME", "Usernames are 3-24 characters: a-z, 0-9, _ and .");
        }
        if (users.findByUsername(username).isPresent()) {
            throw ApiException.conflict("USERNAME_TAKEN", "That username is taken.");
        }
        if (req.personId() != null && req.newPersonName() != null && !req.newPersonName().isBlank()) {
            throw ApiException.badRequest("PERSON_AMBIGUOUS", "Give either an existing player or a new name, not both.");
        }
        Person person = resolvePerson(req.personId(), req.newPersonName());
        if (person == null && req.role() == UserRole.PLAYER) {
            throw ApiException.badRequest("PERSON_REQUIRED", "A player account needs a player.");
        }
        String temporary = Secrets.newTemporaryPassword();
        UserAccount user = new UserAccount(username, encoder.encode(temporary), req.role(),
                person == null ? null : person.getId());
        user.setMustChangePassword(true);
        users.save(user);
        return new CreatedUser(toDto(user, person), temporary);
    }

    @Transactional
    public AdminUser update(Long id, UpdateUserRequest req) {
        UserAccount user = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        boolean losesAdmin = user.getRole() == UserRole.ADMIN && !user.isDisabled()
                && ((req.role() != null && req.role() != UserRole.ADMIN) || Boolean.TRUE.equals(req.disabled()));
        if (losesAdmin && users.countByRoleAndDisabledAtIsNull(UserRole.ADMIN) <= 1) {
            throw ApiException.conflict("LAST_ADMIN", "There must always be at least one enabled admin.");
        }
        if (req.personId() != null && !req.personId().equals(user.getPersonId())) {
            Person person = resolvePerson(req.personId(), null);
            user.setPersonId(person.getId());
        }
        if (req.role() != null) user.setRole(req.role());
        if (req.disabled() != null) {
            if (req.disabled() && !user.isDisabled()) {
                user.setDisabledAt(clock.instant());
                tokens.revokeAll(user.getId());
            } else if (!req.disabled()) {
                user.setDisabledAt(null);
            }
        }
        if (user.getRole() == UserRole.PLAYER && user.getPersonId() == null) {
            throw ApiException.badRequest("PERSON_REQUIRED", "A player account needs a player.");
        }
        return toDto(user, user.getPersonId() == null ? null : people.findById(user.getPersonId()).orElse(null));
    }

    /** New temporary password, must change at next sign-in, every session ended. */
    @Transactional
    public String resetPassword(Long id) {
        UserAccount user = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        String temporary = Secrets.newTemporaryPassword();
        user.setPasswordHash(encoder.encode(temporary));
        user.setMustChangePassword(true);
        tokens.revokeAll(id);
        return temporary;
    }

    @Transactional
    public void revokeSessions(Long id) {
        users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        tokens.revokeAll(id);
    }

    /** An existing person without an account, or a newly created one. Null when neither is given. */
    private Person resolvePerson(Long personId, String newPersonName) {
        if (personId != null) {
            Person person = people.findById(personId).orElseThrow(() -> ApiException.notFound("Player"));
            if (users.findByPersonId(personId).isPresent()) {
                throw ApiException.conflict("PERSON_HAS_ACCOUNT", person.getName() + " already has an account.");
            }
            return person;
        }
        if (newPersonName != null && !newPersonName.isBlank()) {
            String name = newPersonName.trim();
            if (people.findByName(name).isPresent()) {
                throw new ApiException(HttpStatus.CONFLICT, "PERSON_EXISTS",
                        "A player called " + name + " already exists. Pick them instead.");
            }
            return people.save(new Person(name));
        }
        return null;
    }

    private AdminUser toDto(UserAccount u, Person person) {
        PersonRef ref = person == null ? null : new PersonRef(person.getId(), person.getName());
        return new AdminUser(u.getId(), u.getUsername(), u.getRole(), ref, u.isMustChangePassword(), u.isDisabled(),
                u.getLastLoginAt(), tokens.activeSessions(u.getId()));
    }
}
