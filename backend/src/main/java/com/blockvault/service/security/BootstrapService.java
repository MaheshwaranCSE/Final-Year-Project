package com.blockvault.service.security;

import com.blockvault.entity.IamAuditLogEntity;
import com.blockvault.entity.PermissionEntity;
import com.blockvault.entity.RoleEntity;
import com.blockvault.entity.User;
import com.blockvault.repository.IamAuditLogRepository;
import com.blockvault.repository.PermissionRepository;
import com.blockvault.repository.RoleRepository;
import com.blockvault.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@Service
public class BootstrapService implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(BootstrapService.class);

    @Autowired
    private PermissionRepository permissionRepo;

    @Autowired
    private RoleRepository roleRepo;

    @Autowired
    private UserRepository userRepo;

    @Autowired
    private IamAuditLogRepository auditRepo;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Value("${BLOCKVAULT_BOOTSTRAP_ADMIN_EMAIL:admin@blockvault.local}")
    private String bootstrapAdminEmail;

    @Value("${BLOCKVAULT_BOOTSTRAP_ADMIN_PASSWORD:}")
    private String bootstrapAdminPassword;

    @Override
    @Transactional
    public void run(String... args) {
        log.info("Running BlockVault IAM Bootstrap Initialization...");

        // 1. Initialize Granular Permissions Catalog
        Map<String, PermissionEntity> perms = initializePermissions();

        // 2. Initialize System Roles
        Map<String, RoleEntity> roles = initializeRoles(perms);

        // 3. First-Run Bootstrap for Super Admin
        bootstrapSuperAdminIfMissing(roles.get("SUPER_ADMIN"));
    }

    private Map<String, PermissionEntity> initializePermissions() {
        List<PermissionEntity> catalog = List.of(
                new PermissionEntity("evidence:read", "View Evidence", "View vaulted forensic exhibits and metadata", "Evidence Vault"),
                new PermissionEntity("evidence:upload", "Upload & Seal Evidence", "Upload, SHA-256 seal, and encrypt evidence exhibits", "Evidence Vault"),
                new PermissionEntity("evidence:verify", "Verify Integrity", "Verify cryptographic hash against ledger anchor", "Integrity & Ledger"),
                new PermissionEntity("custody:view", "View Chain of Custody", "View chronological custody transfer timeline", "Custody Ledger"),
                new PermissionEntity("custody:transfer", "Transfer Custody", "Record custody transfer events with reason and location", "Custody Ledger"),
                new PermissionEntity("ledger:view", "Inspect Consortium Ledger", "View PoA blocks, transactions, and Merkle tree roots", "Integrity & Ledger"),
                new PermissionEntity("integrity:run", "Run Integrity Workbench", "Execute external disk audits and tamper simulations", "Integrity & Ledger"),
                new PermissionEntity("ai:analyze", "Run AI Diagnostics", "Execute pixel, noise, and synthetic artifact forensics", "Forensic AI Lab"),
                new PermissionEntity("dossier:export", "Export Legal Dossiers", "Generate, sign, and print court-admissible dossiers", "Legal & Compliance"),
                new PermissionEntity("camera:view", "View Camera Feeds", "View live camera monitor streams and segments", "Camera Surveillance"),
                new PermissionEntity("camera:configure", "Configure Cameras", "Register, update, probe, or revoke camera sources", "Camera Surveillance"),
                new PermissionEntity("camera:record", "Record Camera Segments", "Start and stop evidence segment recording", "Camera Surveillance"),
                new PermissionEntity("incident:acknowledge", "Manage Incidents", "View and resolve camera disruption alerts", "Camera Surveillance"),
                new PermissionEntity("alerts:configure", "Configure Cloud Alerts", "Configure AWS SQS queues and SNS notification topics", "Cloud Alerts"),
                new PermissionEntity("iam:users:read", "View Personnel & Users", "View user accounts, clearance levels, and status", "Identity & Access"),
                new PermissionEntity("iam:users:write", "Manage Personnel Accounts", "Create, edit, lock, or disable personnel accounts", "Identity & Access"),
                new PermissionEntity("iam:roles:read", "View Roles & Permissions", "View role catalog and permission matrices", "Identity & Access"),
                new PermissionEntity("iam:roles:write", "Manage Roles & Policies", "Create or edit custom roles and permission mappings", "Identity & Access"),
                new PermissionEntity("audit:read", "Read Security Audit Logs", "Inspect immutable system and IAM audit logs", "Security & Governance"),
                new PermissionEntity("system:settings", "Manage System Settings", "View and configure platform settings and storage", "Security & Governance")
        );

        Map<String, PermissionEntity> map = new HashMap<>();
        for (PermissionEntity p : catalog) {
            Optional<PermissionEntity> existing = permissionRepo.findByPermissionKey(p.getPermissionKey());
            if (existing.isEmpty()) {
                PermissionEntity saved = permissionRepo.save(p);
                map.put(p.getPermissionKey(), saved);
            } else {
                map.put(p.getPermissionKey(), existing.get());
            }
        }
        return map;
    }

    private Map<String, RoleEntity> initializeRoles(Map<String, PermissionEntity> perms) {
        Map<String, RoleEntity> roles = new HashMap<>();

        // 1. SUPER_ADMIN: all permissions
        RoleEntity superAdmin = roleRepo.findByRoleName("SUPER_ADMIN")
                .orElseGet(() -> new RoleEntity("SUPER_ADMIN", "Supreme system and forensic governance authority with full permissions", true));
        superAdmin.setPermissions(new HashSet<>(perms.values()));
        roles.put("SUPER_ADMIN", roleRepo.save(superAdmin));

        // 2. ADMIN: everything except iam:roles:write
        RoleEntity admin = roleRepo.findByRoleName("ADMIN")
                .orElseGet(() -> new RoleEntity("ADMIN", "Operational administrator for users, cameras, alerts, and forensics", true));
        Set<PermissionEntity> adminPerms = new HashSet<>(perms.values());
        adminPerms.remove(perms.get("iam:roles:write"));
        admin.setPermissions(adminPerms);
        roles.put("ADMIN", roleRepo.save(admin));

        // 3. INVESTIGATOR: evidence, custody, ai, camera record/view, reports
        RoleEntity investigator = roleRepo.findByRoleName("INVESTIGATOR")
                .orElseGet(() -> new RoleEntity("INVESTIGATOR", "Sworn forensic examiner with case, evidence, and custody authority", true));
        Set<PermissionEntity> invPerms = filterPermissions(perms,
                "evidence:read", "evidence:upload", "evidence:verify",
                "custody:view", "custody:transfer",
                "ledger:view", "integrity:run", "ai:analyze",
                "camera:view", "camera:record", "incident:acknowledge",
                "dossier:export"
        );
        investigator.setPermissions(invPerms);
        roles.put("INVESTIGATOR", roleRepo.save(investigator));

        // 4. AUDITOR: read-only oversight
        RoleEntity auditor = roleRepo.findByRoleName("AUDITOR")
                .orElseGet(() -> new RoleEntity("AUDITOR", "Independent compliance auditor with read-only inspection clearance", true));
        Set<PermissionEntity> audPerms = filterPermissions(perms,
                "evidence:read", "custody:view", "ledger:view", "integrity:run", "camera:view", "audit:read"
        );
        auditor.setPermissions(audPerms);
        roles.put("AUDITOR", roleRepo.save(auditor));

        // 5. COURT_OFFICER: judicial dossier review
        RoleEntity courtOfficer = roleRepo.findByRoleName("COURT_OFFICER")
                .orElseGet(() -> new RoleEntity("COURT_OFFICER", "Judicial and legal counsel officer for dossier review and export", true));
        Set<PermissionEntity> courtPerms = filterPermissions(perms,
                "evidence:read", "custody:view", "ledger:view", "dossier:export"
        );
        courtOfficer.setPermissions(courtPerms);
        roles.put("COURT_OFFICER", roleRepo.save(courtOfficer));

        return roles;
    }

    private Set<PermissionEntity> filterPermissions(Map<String, PermissionEntity> perms, String... keys) {
        Set<PermissionEntity> set = new HashSet<>();
        for (String k : keys) {
            PermissionEntity p = perms.get(k);
            if (p != null) set.add(p);
        }
        return set;
    }

    private void bootstrapSuperAdminIfMissing(RoleEntity superAdminRole) {
        long superAdminCount = userRepo.countActiveByRoleName("SUPER_ADMIN");
        if (superAdminCount > 0) {
            log.info("Super Admin account exists. Bootstrap creation skipped.");
            return;
        }

        String email = bootstrapAdminEmail.trim();
        String password = bootstrapAdminPassword != null && !bootstrapAdminPassword.trim().isEmpty()
                ? bootstrapAdminPassword.trim()
                : generateSecurePassword(24);

        boolean autoGenerated = bootstrapAdminPassword == null || bootstrapAdminPassword.trim().isEmpty();

        User adminUser = userRepo.findByEmail(email).orElseGet(User::new);
        adminUser.setEmail(email);
        adminUser.setName("System Super Admin");
        adminUser.setPassword(passwordEncoder.encode(password));
        adminUser.setRole("SUPER_ADMIN");
        adminUser.setBadgeNumber("BV-SA-01");
        adminUser.setDepartment("Information Security & Governance");
        adminUser.setStatus("ACTIVE");
        adminUser.setMustChangePassword(true);
        adminUser.setFailedAttempts(0);
        adminUser.setPermissionVersion(1L);

        Set<RoleEntity> userRoles = new HashSet<>();
        userRoles.add(superAdminRole);
        adminUser.setRoles(userRoles);

        userRepo.save(adminUser);

        auditRepo.save(new IamAuditLogEntity(
                "SYSTEM_BOOTSTRAP",
                email,
                "SUPER_ADMIN_BOOTSTRAP",
                "Created initial Super Admin account with mustChangePassword=true",
                "127.0.0.1",
                Instant.now()
        ));

        System.out.println("================================================================================");
        System.out.println(" [BLOCKVAULT SECURITY] FIRST-RUN SUPER ADMIN BOOTSTRAP COMPLETE                ");
        System.out.println(" Email:    " + email);
        if (autoGenerated) {
            System.out.println(" Generated Temporary Password: " + password);
            System.out.println(" NOTICE: Store this password securely now. You will be prompted to change it ");
            System.out.println("         immediately upon your first login.                                     ");
        } else {
            System.out.println(" Password set from BLOCKVAULT_BOOTSTRAP_ADMIN_PASSWORD environment variable.     ");
            System.out.println(" NOTICE: mustChangePassword flag is set. Change password upon first login.      ");
        }
        System.out.println("================================================================================");
    }

    private String generateSecurePassword(int length) {
        String chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+";
        SecureRandom random = new SecureRandom();
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(chars.charAt(random.nextInt(chars.length())));
        }
        return sb.toString();
    }
}
