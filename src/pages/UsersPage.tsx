import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Shield,
  ShieldCheck,
  Key,
  CheckCircle2,
  XCircle,
  Plus,
  X,
  Building2,
  Mail,
  Hash,
  AlertCircle,
  Lock,
  RefreshCw,
  Search,
  Edit,
  Trash2,
  History,
  Unlock,
  Copy,
  Check,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  apiIam,
  RoleDto,
  PermissionDto,
  IamAuditLogDto,
} from '../lib/apiIam';
import { UserSummary } from '../lib/apiAuth';
import { PageContainer } from '../components/common/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { KpiCard } from '../components/common/KpiCard';

export const UsersPage: React.FC = () => {
  const { user: currentUser, hasPermission } = useAuth();

  // Active Tab: 'users' | 'roles' | 'audit'
  const [activeTab, setActiveTab] = useState<'users' | 'roles' | 'audit'>('users');

  // Personnel state
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Roles & Permissions state
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [permissions, setPermissions] = useState<PermissionDto[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(false);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<IamAuditLogDto[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Notifications
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  // Modals state
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSummary | null>(null);

  const [showCreateRoleModal, setShowCreateRoleModal] = useState(false);
  const [showEditRoleModal, setShowEditRoleModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleDto | null>(null);

  // Temporary password popup state (after reset or creation)
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Form states - Create User
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserBadge, setNewUserBadge] = useState('');
  const [newUserDept, setNewUserDept] = useState('');
  const [newUserRoles, setNewUserRoles] = useState<string[]>(['INVESTIGATOR']);
  const [newUserPassword, setNewUserPassword] = useState('');
  const [submittingUser, setSubmittingUser] = useState(false);

  // Form states - Edit User
  const [editUserName, setEditUserName] = useState('');
  const [editUserBadge, setEditUserBadge] = useState('');
  const [editUserDept, setEditUserDept] = useState('');
  const [editUserRoles, setEditUserRoles] = useState<string[]>([]);
  const [editUserStatus, setEditUserStatus] = useState('ACTIVE');

  // Form states - Role
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [submittingRole, setSubmittingRole] = useState(false);

  const showFeedback = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // Fetch users from backend
  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const data = await apiIam.listUsers(userSearch, 0, 50);
      setUsers(data.content || []);
      setTotalUsers(data.totalElements || 0);
    } catch (err: any) {
      showFeedback(err.message || 'Error fetching users', 'error');
    } finally {
      setLoadingUsers(false);
    }
  }, [userSearch]);

  // Fetch roles and permissions
  const fetchRolesAndPermissions = useCallback(async () => {
    setLoadingRoles(true);
    try {
      const [rolesData, permsData] = await Promise.all([
        apiIam.listRoles(),
        apiIam.listPermissions(),
      ]);
      setRoles(rolesData || []);
      setPermissions(permsData || []);
    } catch (err: any) {
      showFeedback(err.message || 'Error fetching roles/permissions', 'error');
    } finally {
      setLoadingRoles(false);
    }
  }, []);

  // Fetch IAM audit logs
  const fetchAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const data = await apiIam.listAuditLogs(0, 50);
      setAuditLogs(data.content || []);
    } catch (err: any) {
      showFeedback(err.message || 'Error fetching IAM audit logs', 'error');
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
    fetchRolesAndPermissions();
  }, [fetchUsers, fetchRolesAndPermissions]);

  useEffect(() => {
    if (activeTab === 'audit') {
      fetchAuditLogs();
    }
  }, [activeTab, fetchAuditLogs]);

  // Handle Create User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim() || newUserRoles.length === 0) {
      showFeedback('Email and at least one role are required.', 'error');
      return;
    }

    setSubmittingUser(true);
    try {
      const res = await apiIam.createUser({
        email: newUserEmail.trim(),
        name: newUserName.trim() || undefined,
        badgeNumber: newUserBadge.trim() || undefined,
        department: newUserDept.trim() || undefined,
        roles: newUserRoles,
        initialPassword: newUserPassword.trim() || undefined,
      });

      showFeedback(`Successfully registered account for ${res.email}`, 'success');
      setShowCreateUserModal(false);
      if (res.temporaryPassword) {
        setTempPasswordModal({
          email: res.email,
          password: res.temporaryPassword,
        });
      }
      setNewUserEmail('');
      setNewUserName('');
      setNewUserBadge('');
      setNewUserDept('');
      setNewUserRoles(['INVESTIGATOR']);
      setNewUserPassword('');
      fetchUsers();
      fetchRolesAndPermissions();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to create user', 'error');
    } finally {
      setSubmittingUser(false);
    }
  };

  // Open Edit User Modal
  const openEditUser = (u: UserSummary) => {
    setSelectedUser(u);
    setEditUserName(u.name || '');
    setEditUserBadge(u.badgeNumber || '');
    setEditUserDept(u.department || '');
    setEditUserRoles(u.roles || []);
    setEditUserStatus(u.status || 'ACTIVE');
    setShowEditUserModal(true);
  };

  // Handle Update User
  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setSubmittingUser(true);
    try {
      await apiIam.updateUser(selectedUser.id, {
        name: editUserName.trim() || undefined,
        badgeNumber: editUserBadge.trim() || undefined,
        department: editUserDept.trim() || undefined,
        roles: editUserRoles,
        status: editUserStatus,
      });

      showFeedback(`Updated personnel account: ${selectedUser.email}`, 'success');
      setShowEditUserModal(false);
      setSelectedUser(null);
      fetchUsers();
      fetchRolesAndPermissions();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to update user', 'error');
    } finally {
      setSubmittingUser(false);
    }
  };

  // Handle Toggle Status
  const handleToggleStatus = async (u: UserSummary) => {
    const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiIam.setUserStatus(u.id, nextStatus);
      showFeedback(`Account ${u.email} set to ${nextStatus}`, 'success');
      fetchUsers();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to change status', 'error');
    }
  };

  // Handle Password Reset
  const handleResetPassword = async (u: UserSummary) => {
    if (!window.confirm(`Generate a temporary password and force password change for ${u.email}?`)) {
      return;
    }
    try {
      const res = await apiIam.resetPassword(u.id);
      setTempPasswordModal({
        email: res.email,
        password: res.temporaryPassword,
      });
      showFeedback(`Temporary password generated for ${u.email}`, 'success');
      fetchUsers();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to reset password', 'error');
    }
  };

  // Handle Create Role
  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) {
      showFeedback('Role name is required.', 'error');
      return;
    }

    setSubmittingRole(true);
    try {
      const formattedName = roleName.trim().toUpperCase().replace(/\s+/g, '_');
      await apiIam.createRole({
        roleName: formattedName,
        description: roleDescription.trim(),
        permissions: selectedPermissions,
      });

      showFeedback(`Created custom role ${formattedName}`, 'success');
      setShowCreateRoleModal(false);
      setRoleName('');
      setRoleDescription('');
      setSelectedPermissions([]);
      fetchRolesAndPermissions();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to create role', 'error');
    } finally {
      setSubmittingRole(false);
    }
  };

  // Open Edit Role
  const openEditRole = (r: RoleDto) => {
    setSelectedRole(r);
    setRoleDescription(r.description || '');
    setSelectedPermissions(r.permissions || []);
    setShowEditRoleModal(true);
  };

  // Handle Update Role
  const handleUpdateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;

    setSubmittingRole(true);
    try {
      await apiIam.updateRole(selectedRole.id, {
        description: roleDescription.trim(),
        permissions: selectedPermissions,
      });

      showFeedback(`Updated role ${selectedRole.roleName}`, 'success');
      setShowEditRoleModal(false);
      setSelectedRole(null);
      fetchRolesAndPermissions();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to update role', 'error');
    } finally {
      setSubmittingRole(false);
    }
  };

  // Handle Delete Role
  const handleDeleteRole = async (r: RoleDto) => {
    if (r.systemRole) {
      showFeedback('System roles cannot be deleted.', 'error');
      return;
    }
    if (!window.confirm(`Permanently delete custom role ${r.roleName}?`)) {
      return;
    }

    try {
      await apiIam.deleteRole(r.id);
      showFeedback(`Role ${r.roleName} deleted successfully.`, 'success');
      fetchRolesAndPermissions();
    } catch (err: any) {
      showFeedback(err.message || 'Failed to delete role', 'error');
    }
  };

  // Group permissions by module
  const groupedPermissions = permissions.reduce((acc, p) => {
    const mod = p.module || 'General';
    if (!acc[mod]) acc[mod] = [];
    acc[mod].push(p);
    return acc;
  }, {} as Record<string, PermissionDto[]>);

  const activeUsersCount = users.filter((u) => u.status === 'ACTIVE').length;

  return (
    <PageContainer>
      <PageHeader
        breadcrumbs={[
          { label: 'BlockVault', href: '/dashboard' },
          { label: 'Identity & Access Management' },
        ]}
        title="Personnel & Access Control"
        subtitle="Manage zero-trust personnel identities, custom RBAC security roles, and cryptographic permission assignments."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                fetchUsers();
                fetchRolesAndPermissions();
                if (activeTab === 'audit') fetchAuditLogs();
              }}
              className="h-9 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border border-white/[0.08] text-xs font-medium transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>

            {hasPermission('iam:users:write') && (
              <button
                onClick={() => setShowCreateUserModal(true)}
                className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium shadow-sm transition active:scale-[0.98] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Personnel</span>
              </button>
            )}

            {hasPermission('iam:roles:write') && activeTab === 'roles' && (
              <button
                onClick={() => {
                  setRoleName('');
                  setRoleDescription('');
                  setSelectedPermissions([]);
                  setShowCreateRoleModal(true);
                }}
                className="h-9 px-3.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 text-xs font-medium transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Create Custom Role</span>
              </button>
            )}
          </div>
        }
      />

      {/* Notification Toast */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs backdrop-blur-md shadow-sm transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-950/20 border-emerald-500/25 text-emerald-200'
              : notification.type === 'error'
              ? 'bg-rose-950/20 border-rose-500/25 text-rose-200'
              : 'bg-cyan-950/20 border-cyan-500/25 text-cyan-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : notification.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            ) : (
              <Shield className="w-4 h-4 text-cyan-400" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* IAM KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Personnel Accounts"
          value={totalUsers}
          helperText={`${activeUsersCount} active security operators`}
          icon={Users}
          variant="blue"
        />
        <KpiCard
          label="RBAC Security Roles"
          value={roles.length}
          helperText={`${roles.filter((r) => r.systemRole).length} system, ${roles.filter((r) => !r.systemRole).length} custom`}
          icon={Shield}
          variant="purple"
        />
        <KpiCard
          label="Granular Permissions"
          value={permissions.length}
          helperText="Enforced across REST & UI endpoints"
          icon={Key}
          variant="emerald"
        />
        <KpiCard
          label="Active Security Principal"
          value={currentUser?.name || currentUser?.email || 'Admin'}
          helperText={`${currentUser?.roles?.join(', ') || 'SUPER_ADMIN'}`}
          icon={ShieldCheck}
          variant="cyan"
        />
      </div>

      {/* Tabs navigation */}
      <div className="flex border-b border-white/[0.08] gap-6 text-xs font-medium">
        <button
          onClick={() => setActiveTab('users')}
          className={`pb-3 border-b-2 flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'users'
              ? 'border-cyan-400 text-cyan-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Personnel Accounts ({totalUsers})</span>
        </button>

        <button
          onClick={() => setActiveTab('roles')}
          className={`pb-3 border-b-2 flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'roles'
              ? 'border-cyan-400 text-cyan-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Roles & Permissions Matrix ({roles.length})</span>
        </button>

        {hasPermission('audit:read') && (
          <button
            onClick={() => setActiveTab('audit')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'audit'
                ? 'border-cyan-400 text-cyan-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Security & IAM Audit Trail</span>
          </button>
        )}
      </div>

      {/* TAB 1: Personnel Accounts */}
      {activeTab === 'users' && (
        <div className="bg-[#0C101D] border border-white/[0.08] rounded-xl overflow-hidden shadow-sm">
          {/* Search bar */}
          <div className="p-4 border-b border-white/[0.06] flex items-center justify-between gap-4 flex-wrap bg-white/[0.01]">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name, email, badge, or department..."
                className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
            <div className="text-xs text-slate-400">
              Showing {users.length} of {totalUsers} registered personnel
            </div>
          </div>

          {loadingUsers ? (
            <div className="p-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
              <span>Loading personnel accounts...</span>
            </div>
          ) : users.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center">
              <Users className="w-8 h-8 text-slate-500 mb-2" />
              <p className="text-sm font-semibold text-white">No Personnel Accounts Found</p>
              <p className="text-xs text-slate-400 mt-1">
                {userSearch ? 'No accounts match the search query.' : 'Register personnel using the button above.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[11px] font-medium text-slate-400 uppercase tracking-wider bg-white/[0.01]">
                    <th className="py-3 px-4">Operator Identity</th>
                    <th className="py-3 px-4">Badge / Department</th>
                    <th className="py-3 px-4">Assigned Roles</th>
                    <th className="py-3 px-4">Account Status</th>
                    <th className="py-3 px-4">Session Security</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-300 font-bold text-[11px]">
                            {u.name ? u.name.slice(0, 2).toUpperCase() : u.email.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-medium text-slate-100">{u.name || 'Unnamed Operator'}</div>
                            <div className="text-[11px] text-slate-400 font-mono">{u.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-mono text-cyan-400 text-[11px]">{u.badgeNumber || '—'}</div>
                        <div className="text-[11px] text-slate-400">{u.department || 'Digital Forensics'}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {u.roles?.map((r) => (
                            <span
                              key={r}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase border ${
                                r === 'SUPER_ADMIN'
                                  ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                  : r === 'ADMIN'
                                  ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                  : r === 'INVESTIGATOR'
                                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                  : r === 'AUDITOR'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              }`}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                            u.status === 'ACTIVE'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : u.status === 'LOCKED'
                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                              : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.status === 'ACTIVE'
                                ? 'bg-emerald-400'
                                : u.status === 'LOCKED'
                                ? 'bg-rose-400'
                                : 'bg-amber-400'
                            }`}
                          />
                          {u.status || 'ACTIVE'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-[11px] font-mono text-slate-300">
                          v{u.permissionVersion || 1}
                        </div>
                        {u.mustChangePassword && (
                          <div className="text-[10px] text-amber-400 flex items-center gap-1 mt-0.5">
                            <Lock className="w-3 h-3" />
                            <span>Must change pwd</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        {hasPermission('iam:users:write') && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openEditUser(u)}
                              title="Edit user details & roles"
                              className="p-1.5 rounded hover:bg-white/[0.06] text-slate-400 hover:text-cyan-400 transition cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => handleResetPassword(u)}
                              title="Reset Password & Force Change"
                              className="p-1.5 rounded hover:bg-white/[0.06] text-slate-400 hover:text-amber-400 transition cursor-pointer"
                            >
                              <Key className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => handleToggleStatus(u)}
                              title={u.status === 'ACTIVE' ? 'Suspend account' : 'Reactivate account'}
                              className={`p-1.5 rounded hover:bg-white/[0.06] transition cursor-pointer ${
                                u.status === 'ACTIVE'
                                  ? 'text-slate-400 hover:text-rose-400'
                                  : 'text-slate-400 hover:text-emerald-400'
                              }`}
                            >
                              {u.status === 'ACTIVE' ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Roles & Permissions Matrix */}
      {activeTab === 'roles' && (
        <div className="space-y-6">
          {/* Roles list */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {roles.map((r) => (
              <div
                key={r.id}
                className="bg-[#0C101D] border border-white/[0.08] hover:border-cyan-500/30 rounded-xl p-4 flex flex-col justify-between shadow-sm transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-white text-sm">{r.roleName}</span>
                        {r.systemRole && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono uppercase bg-white/[0.05] text-slate-400 border border-white/[0.08]">
                            System
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {r.description || 'No description provided.'}
                      </p>
                    </div>
                  </div>

                  <div className="my-3 py-2 border-y border-white/[0.04] flex items-center justify-between text-xs text-slate-300">
                    <span>Assigned Personnel:</span>
                    <span className="font-mono font-semibold text-cyan-400">{r.userCount}</span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold block">
                      Permissions ({r.permissions?.length || 0}):
                    </span>
                    <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-1">
                      {r.permissions?.map((p) => (
                        <span
                          key={p}
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {hasPermission('iam:roles:write') && (
                  <div className="pt-3 mt-3 border-t border-white/[0.04] flex items-center justify-end gap-2">
                    <button
                      onClick={() => openEditRole(r)}
                      className="px-2.5 py-1 rounded bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border border-white/[0.08] text-xs font-medium transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit className="w-3 h-3" />
                      <span>Edit</span>
                    </button>

                    {!r.systemRole && (
                      <button
                        onClick={() => handleDeleteRole(r)}
                        className="px-2.5 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-xs font-medium transition inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Granular Permissions Catalog Matrix */}
          <div className="bg-[#0C101D] border border-white/[0.08] rounded-xl overflow-hidden shadow-sm p-5">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                  Complete 20-Permission Enforcement Matrix
                </h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Authoritative Spring Security @PreAuthorize
              </span>
            </div>

            <div className="space-y-6">
              {Object.entries(groupedPermissions).map(([modName, perms]) => (
                <div key={modName} className="space-y-2">
                  <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                    {modName}
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.06] text-[10px] text-slate-400 uppercase bg-white/[0.01]">
                          <th className="py-2 px-3">Permission Key</th>
                          <th className="py-2 px-3">Description</th>
                          {roles.map((r) => (
                            <th key={r.id} className="py-2 px-2 text-center font-mono">
                              {r.roleName}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.04]">
                        {perms.map((p) => (
                          <tr key={p.permissionKey} className="hover:bg-white/[0.02]">
                            <td className="py-2 px-3 font-mono text-cyan-400 font-medium">
                              {p.permissionKey}
                            </td>
                            <td className="py-2 px-3 text-slate-300 text-xs">
                              {p.description}
                            </td>
                            {roles.map((r) => {
                              const granted = r.permissions?.includes(p.permissionKey);
                              return (
                                <td key={r.id} className="py-2 px-2 text-center">
                                  {granted ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto" />
                                  ) : (
                                    <span className="text-slate-600 text-xs font-mono">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Security & IAM Audit Trail */}
      {activeTab === 'audit' && (
        <div className="bg-[#0C101D] border border-white/[0.08] rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-white/[0.06] flex items-center justify-between bg-white/[0.01]">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                Immutable IAM Audit Timeline
              </h3>
            </div>
            <button
              onClick={fetchAuditLogs}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
              <span>Refresh Log</span>
            </button>
          </div>

          {loadingAudit ? (
            <div className="p-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
              <span>Loading IAM audit events...</span>
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              No IAM audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[11px] font-medium text-slate-400 uppercase tracking-wider bg-white/[0.01]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Target User</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-200 font-mono">{log.actorEmail}</td>
                      <td className="py-3 px-4 text-slate-200 font-mono">{log.targetEmail || '—'}</td>
                      <td className="py-3 px-4 text-slate-300">{log.details}</td>
                      <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">{log.ipAddress}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: Register Personnel */}
      {showCreateUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#0C101D] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">Register Personnel Account</h3>
              </div>
              <button
                onClick={() => setShowCreateUserModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="officer@blockvault.local"
                  className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Det. Jane Vance"
                    className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Badge Number</label>
                  <input
                    type="text"
                    value={newUserBadge}
                    onChange={(e) => setNewUserBadge(e.target.value)}
                    placeholder="DFU-104"
                    className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Department</label>
                <input
                  type="text"
                  value={newUserDept}
                  onChange={(e) => setNewUserDept(e.target.value)}
                  placeholder="Digital Forensics & Incident Response"
                  className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Assigned Roles *</label>
                <div className="grid grid-cols-2 gap-2 bg-[#080C16] border border-white/[0.08] p-3 rounded-lg max-h-32 overflow-y-auto">
                  {roles.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newUserRoles.includes(r.roleName)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewUserRoles([...newUserRoles, r.roleName]);
                          } else {
                            setNewUserRoles(newUserRoles.filter((name) => name !== r.roleName));
                          }
                        }}
                        className="rounded border-white/20 bg-black/40 text-cyan-500"
                      />
                      <span>{r.roleName}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Initial Password <span className="text-slate-500">(Leave blank to auto-generate temporary password)</span>
                </label>
                <input
                  type="password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="At least 12 characters..."
                  className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                />
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingUser}
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {submittingUser ? 'Registering...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Personnel */}
      {showEditUserModal && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#0C101D] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Edit className="w-5 h-5 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">Edit Personnel: {selectedUser.email}</h3>
              </div>
              <button
                onClick={() => setShowEditUserModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    value={editUserName}
                    onChange={(e) => setEditUserName(e.target.value)}
                    className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Badge Number</label>
                  <input
                    type="text"
                    value={editUserBadge}
                    onChange={(e) => setEditUserBadge(e.target.value)}
                    className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Department</label>
                <input
                  type="text"
                  value={editUserDept}
                  onChange={(e) => setEditUserDept(e.target.value)}
                  className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Account Status</label>
                <select
                  value={editUserStatus}
                  onChange={(e) => setEditUserStatus(e.target.value)}
                  className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500/50"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="LOCKED">LOCKED</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Assigned Roles</label>
                <div className="grid grid-cols-2 gap-2 bg-[#080C16] border border-white/[0.08] p-3 rounded-lg max-h-32 overflow-y-auto">
                  {roles.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editUserRoles.includes(r.roleName)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setEditUserRoles([...editUserRoles, r.roleName]);
                          } else {
                            setEditUserRoles(editUserRoles.filter((name) => name !== r.roleName));
                          }
                        }}
                        className="rounded border-white/20 bg-black/40 text-cyan-500"
                      />
                      <span>{r.roleName}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditUserModal(false)}
                  className="px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingUser}
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {submittingUser ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create / Edit Role */}
      {(showCreateRoleModal || showEditRoleModal) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#0C101D] border border-white/[0.1] rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-400" />
                <h3 className="text-sm font-semibold text-white">
                  {showCreateRoleModal ? 'Create Custom Security Role' : `Edit Role: ${selectedRole?.roleName}`}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowCreateRoleModal(false);
                  setShowEditRoleModal(false);
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={showCreateRoleModal ? handleCreateRole : handleUpdateRole}
              className="space-y-4 text-xs flex-1 overflow-y-auto pr-1"
            >
              {showCreateRoleModal && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Role Name *</label>
                  <input
                    type="text"
                    required
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g. FORENSIC_ANALYST"
                    className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 uppercase focus:outline-none focus:border-purple-500/50"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  placeholder="Operational responsibilities of this role..."
                  className="w-full bg-[#080C16] border border-white/[0.08] rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500/50"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-slate-300 font-medium">
                    Granular Permissions ({selectedPermissions.length} selected)
                  </label>
                  <div className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedPermissions(permissions.map((p) => p.permissionKey))}
                      className="text-cyan-400 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-600">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedPermissions([])}
                      className="text-slate-400 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="space-y-3 bg-[#080C16] border border-white/[0.08] p-3 rounded-lg max-h-60 overflow-y-auto">
                  {Object.entries(groupedPermissions).map(([modName, perms]) => (
                    <div key={modName} className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        {modName}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {perms.map((p) => (
                          <label
                            key={p.permissionKey}
                            className="flex items-start gap-2 p-1.5 rounded hover:bg-white/[0.02] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPermissions.includes(p.permissionKey)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedPermissions([...selectedPermissions, p.permissionKey]);
                                } else {
                                  setSelectedPermissions(
                                    selectedPermissions.filter((k) => k !== p.permissionKey)
                                  );
                                }
                              }}
                              className="mt-0.5 rounded border-white/20 bg-black/40 text-purple-500"
                            />
                            <div>
                              <div className="font-mono text-cyan-300 text-[11px]">
                                {p.permissionKey}
                              </div>
                              <div className="text-[10px] text-slate-400 leading-tight">
                                {p.description}
                              </div>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateRoleModal(false);
                    setShowEditRoleModal(false);
                  }}
                  className="px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRole}
                  className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {submittingRole ? 'Saving...' : 'Save Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP: Temporary Password Display */}
      {tempPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-[#0C101D] border border-cyan-500/30 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Temporary Credentials Issued</h3>
                <p className="text-xs text-slate-400">For security, this password is shown only once.</p>
              </div>
            </div>

            <div className="bg-[#080C16] border border-white/[0.08] rounded-xl p-4 space-y-2">
              <div className="text-xs text-slate-400">Target Account:</div>
              <div className="font-mono text-cyan-400 text-xs font-bold">{tempPasswordModal.email}</div>

              <div className="text-xs text-slate-400 pt-2">One-Time Temporary Password:</div>
              <div className="flex items-center justify-between bg-black/40 border border-white/[0.06] rounded-lg p-2.5">
                <span className="font-mono text-sm text-amber-300 font-bold select-all tracking-wider">
                  {tempPasswordModal.password}
                </span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(tempPasswordModal.password);
                    setCopiedPassword(true);
                    setTimeout(() => setCopiedPassword(false), 3000);
                  }}
                  className="p-1.5 rounded hover:bg-white/[0.08] text-slate-300 hover:text-white transition flex items-center gap-1 text-xs cursor-pointer"
                >
                  {copiedPassword ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              The operator will be required to choose a new password with at least 12 characters upon their first login.
            </p>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setTempPasswordModal(null)}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
};

export default UsersPage;
