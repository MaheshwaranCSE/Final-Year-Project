package com.blockvault.security;

import com.blockvault.entity.PermissionEntity;
import com.blockvault.entity.RoleEntity;
import com.blockvault.entity.User;
import com.blockvault.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Set;

@Service
public class UserDetailsServiceImpl implements UserDetailsService {

    @Autowired
    private UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        User user = userRepository.findByEmail(email.trim().toLowerCase())
                .orElseThrow(() -> new UsernameNotFoundException("User Not Found with email: " + email));

        Set<GrantedAuthority> authorities = new HashSet<>();

        // 1. Add ROLE_<name> authorities
        if (user.getRoles() != null && !user.getRoles().isEmpty()) {
            for (RoleEntity r : user.getRoles()) {
                authorities.add(new SimpleGrantedAuthority("ROLE_" + r.getRoleName().toUpperCase()));
            }
        } else if (user.getRole() != null) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + user.getRole().toUpperCase()));
        }

        // 2. Add granular permission authorities (e.g., "evidence:read", "camera:view")
        for (PermissionEntity p : user.getEffectivePermissions()) {
            authorities.add(new SimpleGrantedAuthority(p.getPermissionKey()));
        }

        boolean enabled = user.isActive();
        boolean accountNonLocked = !user.isLocked();

        return new org.springframework.security.core.userdetails.User(
                user.getEmail(),
                user.getPassword(),
                enabled,
                true,
                true,
                accountNonLocked,
                authorities
        );
    }
}
