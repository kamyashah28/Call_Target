import React, { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

// --- Types ---
import type {
  CallCount,
  CallCountCreate,
  CallCountUpdate,
  UserRecord,
  UserRole,
  AppNotification,
  TotalCallDone,
  TabId,
} from './types';
import type { SessionUser } from './types';

// --- API ---
import { listCallCounts, createCallCount, updateCallCount, deleteCallCount, getTotalCallDone } from './api/callCounts';
import { getSessionUser, getToken, isTokenExpired, login, logout, resetPassword, setSessionUser } from './auth';
import { createUser, deleteUser, getMe, listUsers, updateUser } from './api/users';
import { getApiErrorInfo, isAuthRedirectError } from './api/error';
import { firstMessageLine, normalizeKey } from './lib/text';
import {
  buildNotification,
  loadNotifications,
  markAllRead,
  markNotificationRead,
  saveNotifications,
  unreadCount,
} from './notifications';

// --- Components ---
import { MainLayout } from './components/layout/MainLayout';
import { Toast } from './components/ui/Toast';
import { Spinner } from './components/ui/Spinner';

// --- Pages (eager: first paint on /login) ---
import { AuthPage } from './pages/AuthPage';

const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ForgotPasswordConfirmPage = lazy(() =>
  import('./pages/ForgotPasswordConfirmPage').then((m) => ({ default: m.ForgotPasswordConfirmPage })),
);

const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const TargetManagement = lazy(() => import('./pages/TargetManagement').then((m) => ({ default: m.TargetManagement })));
const UsersSection = lazy(() => import('./pages/UsersSection').then((m) => ({ default: m.UsersSection })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const UserCallSummaryPage = lazy(() => import('./pages/UserCallSummaryPage').then((m) => ({ default: m.UserCallSummaryPage })));
const TeamCallsSummaryPage = lazy(() => import('./pages/TeamCallsSummaryPage').then((m) => ({ default: m.TeamCallsSummaryPage })));

function ScrollToTopOnRouteChange() {
  const location = useLocation();
  useEffect(() => {
    // Ensure each navigation starts at top of page.
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);
  return null;
}

function RouteLoading() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center" role="status" aria-live="polite">
      <Spinner size={28} label="Loading page" />
    </div>
  );
}

function LegacyUserCallSummaryRedirect() {
  const { userId } = useParams();
  if (!userId) return <Navigate to="/users" replace />;
  return <Navigate to={`/users/${userId}/calls`} replace />;
}

export default function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  /** Defers heavy list filtering while typing so the search field stays responsive. */
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedDashboardUser, setSelectedDashboardUser] = useState('all');
  const [toastMessage, setToastMessage] = useState('');
  const [isToastVisible, setIsToastVisible] = useState(false);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const toastTimerRef = useRef<number | null>(null);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(getSessionUser());
  const reauthInProgressRef = useRef(false);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const LAST_MAIN_TAB_STORAGE_KEY = 'iflair:lastMainTab';

  const readLastMainTab = useCallback((): TabId => {
    try {
      const raw = window.sessionStorage.getItem(LAST_MAIN_TAB_STORAGE_KEY);
      if (raw === 'dashboard' || raw === 'call-targets' || raw === 'team-calls') return raw;
    } catch { }
    return 'dashboard';
  }, []);

  const writeLastMainTab = useCallback((tab: TabId) => {
    try {
      window.sessionStorage.setItem(LAST_MAIN_TAB_STORAGE_KEY, tab);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith('/team-calls')) return;
    setSearchQuery('');
  }, [location.pathname]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') return;
    if (location.pathname !== '/' && location.pathname !== '') return;
    if (!searchQuery.trim()) return;
    navigate('/team-calls', { replace: true });
  }, [currentUser, location.pathname, navigate, searchQuery]);

  const pageInitial = useMemo(
    () => (prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, filter: 'blur(2px)' }),
    [prefersReducedMotion],
  );
  const pageAnimate = useMemo(
    () => (prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }),
    [prefersReducedMotion],
  );
  const pageExit = useMemo(
    () => (prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, filter: 'blur(2px)' }),
    [prefersReducedMotion],
  );
  const pageTransition = useMemo(
    () => (prefersReducedMotion ? { duration: 0 } : { duration: 0.22 }),
    [prefersReducedMotion],
  );

  const [callCounts, setCallCounts] = useState<CallCount[]>([]);
  const [callCountsLoading, setCallCountsLoading] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => loadNotifications());
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const roleFilteredCallCounts = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'admin') return callCounts;
    const currentUserId = Number(currentUser.id);
    if (!Number.isFinite(currentUserId) || currentUserId <= 0) return [];
    return callCounts.filter((r) => Number(r.bde_user_id) === currentUserId);
  }, [callCounts, currentUser]);

  const reportCallCounts = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q) return roleFilteredCallCounts;
    return roleFilteredCallCounts.filter((r) => r.bde_name.toLowerCase().includes(q));
  }, [roleFilteredCallCounts, deferredSearchQuery]);

  const dashboardUserOptions = useMemo(() => {
    const uniqueByEmail = new Map<string, { name: string; email: string }>();
    for (const user of users) {
      if (user.role !== 'user') continue;
      const name = user.name.trim();
      const email = user.email.trim();
      if (!name || !email) continue;
      uniqueByEmail.set(email.toLowerCase(), { name, email });
    }
    return Array.from(uniqueByEmail.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [users]);

  /** Same shape as Call Targets “Add” dropdown — shared so Add User uses the same enable/disable rules. */
  const adminBdeNameOptions = useMemo(
    () =>
      users
        .filter((u) => u.role === 'user')
        .filter((u) => u.name?.trim() && u.email?.trim())
        .map((u) => ({
          key: u.email.trim().toLowerCase(),
          value: u.name.trim(),
          name: u.name.trim(),
          email: u.email.trim(),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users],
  );

  const dashboardUserEmailByName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const user of users) {
      const name = user.name.trim();
      const email = user.email.trim();
      if (!name || !email) continue;
      map[name.toLowerCase()] = email;
    }
    return map;
  }, [users]);

  const dashboardUserExtensionByName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const user of users) {
      const name = user.name.trim();
      const ext = (user.extension ?? '').toString().trim();
      if (!name || !ext) continue;
      map[name.toLowerCase()] = ext;
    }
    return map;
  }, [users]);

  const dashboardUserEmailToByName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const user of users) {
      const name = user.name.trim();
      const v = (user.email_to ?? '').toString().trim();
      if (!name || !v) continue;
      map[name.toLowerCase()] = v;
    }
    return map;
  }, [users]);

  const dashboardUserEmailCcByName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const user of users) {
      const name = user.name.trim();
      const v = (user.email_cc ?? '').toString().trim();
      if (!name || !v) continue;
      map[name.toLowerCase()] = v;
    }
    return map;
  }, [users]);

  const callTargetsEmailByName = useMemo(() => {
    if (!currentUser) return dashboardUserEmailByName;
    // Non-admins don't load the full users list, so ensure their own email is available.
    const key = currentUser.name.trim().toLowerCase();
    if (!key) return dashboardUserEmailByName;
    return { ...dashboardUserEmailByName, [key]: currentUser.email.trim() };
  }, [currentUser, dashboardUserEmailByName]);

  const callTargetsExtensionByName = useMemo(() => {
    if (!currentUser) return dashboardUserExtensionByName;
    // Non-admins don't load the full users list, so ensure their own extension is available.
    const key = currentUser.name.trim().toLowerCase();
    if (!key) return dashboardUserExtensionByName;
    const ext = (currentUser.extension ?? '').toString().trim();
    return ext ? { ...dashboardUserExtensionByName, [key]: ext } : dashboardUserExtensionByName;
  }, [currentUser, dashboardUserExtensionByName]);

  const callTargetsEmailToByName = useMemo(() => {
    if (!currentUser) return dashboardUserEmailToByName;
    const key = currentUser.name.trim().toLowerCase();
    if (!key) return dashboardUserEmailToByName;
    const v = (currentUser as unknown as { email_to?: string | null }).email_to;
    const trimmed = (v ?? '').toString().trim();
    return trimmed ? { ...dashboardUserEmailToByName, [key]: trimmed } : dashboardUserEmailToByName;
  }, [currentUser, dashboardUserEmailToByName]);

  const callTargetsEmailCcByName = useMemo(() => {
    if (!currentUser) return dashboardUserEmailCcByName;
    const key = currentUser.name.trim().toLowerCase();
    if (!key) return dashboardUserEmailCcByName;
    const v = (currentUser as unknown as { email_cc?: string | null }).email_cc;
    const trimmed = (v ?? '').toString().trim();
    return trimmed ? { ...dashboardUserEmailCcByName, [key]: trimmed } : dashboardUserEmailCcByName;
  }, [currentUser, dashboardUserEmailCcByName]);

  const callTargetsUserIdByName = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of users) {
      const name = u.name.trim();
      const id = Number(u.id);
      if (!name || !Number.isFinite(id) || id <= 0) continue;
      map[name.toLowerCase()] = id;
    }
    if (currentUser) {
      const id = Number(currentUser.id);
      const key = currentUser.name.trim().toLowerCase();
      if (key && Number.isFinite(id) && id > 0) map[key] = id;
    }
    return map;
  }, [users, currentUser]);

  const callTargetsUserIdByEmail = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of users) {
      const email = u.email.trim().toLowerCase();
      const id = Number(u.id);
      if (!email || !Number.isFinite(id) || id <= 0) continue;
      map[email] = id;
    }
    if (currentUser) {
      const id = Number(currentUser.id);
      const email = currentUser.email.trim().toLowerCase();
      if (email && Number.isFinite(id) && id > 0) map[email] = id;
    }
    return map;
  }, [users, currentUser]);

  const filteredCallCounts = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role !== 'admin') return reportCallCounts;
    if (selectedDashboardUser === 'all') return reportCallCounts;
    const selectedUser = dashboardUserOptions.find(
      (option) => option.email.toLowerCase() === selectedDashboardUser.toLowerCase(),
    );
    if (!selectedUser) return reportCallCounts;
    return reportCallCounts.filter((r) => normalizeKey(r.bde_name) === normalizeKey(selectedUser.name));
  }, [currentUser, dashboardUserOptions, reportCallCounts, selectedDashboardUser]);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    // Force re-open so repeated same-message toasts always render.
    setIsToastVisible(false);
    setToastMessage(msg);
    setToastType(type);
    window.setTimeout(() => {
      setIsToastVisible(true);
      toastTimerRef.current = window.setTimeout(() => {
        setIsToastVisible(false);
      }, 3000);
    }, 0);
  }, []);

  const addNotification = (n: AppNotification) => {
    setNotifications((prev) => {
      const next = [n, ...prev];
      saveNotifications(next);
      return next;
    });
  };

  const handleOpenNotifications = () => {
    if (currentUser?.role !== 'admin') return;
    setIsNotificationsOpen(true);
  };

  const handleCloseNotifications = () => {
    setIsNotificationsOpen(false);
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) => {
      const next = markNotificationRead(prev, id);
      saveNotifications(next);
      return next;
    });
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => {
      const next = markAllRead(prev);
      saveNotifications(next);
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    // Hydrate session user from API on load so profile_photo persists across refresh
    // even when we intentionally don't store large base64 payloads in localStorage.
    if (!currentUser) return;
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (cancelled) return;
        setCurrentUser((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            name: me.name ?? prev.name,
            email: me.email ?? prev.email,
            role: (me.role === 'admin' || me.role === 'user' ? me.role : prev.role) as UserRole,
            extension: typeof me.extension === 'undefined' ? prev.extension : me.extension,
            profile_photo: me.profile_photo ?? prev.profile_photo ?? null,
          };
        });
        setSessionUser({
          id: String(me.id ?? currentUser.id),
          name: me.name ?? currentUser.name,
          email: me.email ?? currentUser.email,
          role: (me.role === 'admin' || me.role === 'user' ? me.role : currentUser.role) as UserRole,
          extension: typeof me.extension === 'undefined' ? currentUser.extension : me.extension,
          profile_photo: me.profile_photo ?? currentUser.profile_photo ?? null,
        });
      } catch {
        // ignore; user might be mid-logout or token may be invalid and will redirect elsewhere
      }
    })();
    return () => {
      cancelled = true;
    };
    // only re-hydrate when the signed-in user changes
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser) return;
    if (reauthInProgressRef.current) return;
    if (!isTokenExpired(getToken())) return;
    logout();
    setCurrentUser(null);
    setSearchQuery('');
    setSelectedDashboardUser('all');
    if (location.pathname !== '/') navigate('/', { replace: true });
  }, [currentUser, location.pathname, navigate]);

  const [totalCallData, setTotalCallData] = useState<TotalCallDone | null>(null);

  const loadTotalCallData = useCallback(async () => {
    try {
      const data = await getTotalCallDone();

      // API returns array with one item - extract first item
      const totalCallDataItem = Array.isArray(data) && data.length > 0 ? data[0] : data;
      setTotalCallData(totalCallDataItem);
    } catch (err) {
      const errorInfo = getApiErrorInfo(err);

      // Silent fail for non-admins (they shouldn't call this endpoint)
      if (errorInfo.status !== 403) {
        console.error('Failed to load total call done data:', errorInfo.message);
      }

      setTotalCallData(null);
    }
  }, []);

  const refreshCallCounts = useCallback(async () => {
    setCallCountsLoading(true);
    try {
      const rows = await listCallCounts();
      setCallCounts(rows);

      // Only load total call summary for admins
      if (currentUser?.role === 'admin') {
        await loadTotalCallData();
      }
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      const message = firstMessageLine(getApiErrorInfo(e, 'Failed to load Call Targets.').message);
      showToast(message, 'error');
    } finally {
      setCallCountsLoading(false);
    }
  }, [showToast, loadTotalCallData, currentUser]);

  // Load total call summary only for admins
  useEffect(() => {
    if (currentUser?.role === 'admin') {
      loadTotalCallData();
    }
  }, [currentUser, loadTotalCallData]);

  const handleLogin = async (email: string, password: string) => {
    const user = await login(email, password);
    setCurrentUser(user);
  };

  const handleResetPassword = async (email: string, oldPassword: string, newPassword: string) => {
    reauthInProgressRef.current = true;
    try {
      const message = await resetPassword(email, oldPassword, newPassword);
      showToast(message || 'Password updated successfully.');

      // After a successful password change, force logout and send user back to login.
      logout();
      setCurrentUser(null);
      setSearchQuery('');
      setSelectedDashboardUser('all');
      setIsNotificationsOpen(false);
      navigate('/', { replace: true });
    } finally {
      reauthInProgressRef.current = false;
    }
  };

  const handleUpdateMyProfile = async (input: { name: string; email: string; profile_photo?: string | null }) => {
    if (!currentUser) return;
    const userId = Number(currentUser.id);
    if (!Number.isFinite(userId) || userId <= 0) {
      throw new Error('Invalid session user id.');
    }
    const updated = await updateUser(userId, {
      name: input.name.trim(),
      email: input.email.trim(),
      ...(typeof input.profile_photo === 'undefined' ? {} : { profile_photo: input.profile_photo }),
    });
    const next: SessionUser = {
      id: String(updated.id),
      name: updated.name,
      email: updated.email,
      role: (updated.role === 'admin' || updated.role === 'user' ? updated.role : currentUser.role) as UserRole,
      extension: typeof updated.extension === 'undefined' ? currentUser.extension : updated.extension,
      profile_photo: updated.profile_photo ?? null,
    };
    setCurrentUser(next);
    setSessionUser(next);
  };

  const handleLogout = () => {
    logout();
    setCurrentUser(null);
    setSearchQuery('');
    setSelectedDashboardUser('all');
    setIsNotificationsOpen(false);
    navigate('/');
  };

  // const refreshCallCounts = useCallback(async () => {
  //   setCallCountsLoading(true);
  //   try {
  //     const rows = await listCallCounts();
  //     setCallCounts(rows);
  //   } catch (e) {
  //     if (isAuthRedirectError(e)) return;
  //     const message = firstMessageLine(getApiErrorInfo(e, 'Failed to load Call Targets.').message);
  //     showToast(message, 'error');
  //   } finally {
  //     setCallCountsLoading(false);
  //   }
  // }, [showToast]);

  const refreshUsers = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setUsersLoading(true);
    try {
      const rows = await listUsers();
      const mapped: UserRecord[] = rows.map((u) => ({
        id: String(u.id),
        name: u.name,
        email: u.email,
        password: '',
        role: (u.role === 'admin' || u.role === 'user' ? u.role : 'user') as UserRole,
        extension: u.extension ?? null,
        profile_photo: u.profile_photo ?? null,
        createdAt: u.created_at ?? '',
        email_to: (u.email_to ?? '').trim(),
        email_cc: (u.email_cc ?? '').trim(),
      }));
      setUsers(mapped);
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to load users.').message), 'error');
    } finally {
      setUsersLoading(false);
    }
  }, [currentUser, showToast]);

  const handleExportCSV = () => {
    const headers = [
      'id',
      'bde_name',
      'email',
      'extension',
      'email_to',
      'email_cc',
      'daily_calls',
      'weekly_calls',
      'weekly_calls_done',
      'yesterday_calls',
      'want_mail_weekly',
      'want_mail_daily',
      'updated_at',
    ];
    const rows = filteredCallCounts.map((r) => [
      r.id,
      `"${r.bde_name.replaceAll('"', '""')}"`,
      `"${(dashboardUserEmailByName[normalizeKey(r.bde_name)] ?? '').replaceAll('"', '""')}"`,
      `"${(dashboardUserExtensionByName[normalizeKey(r.bde_name)] ?? '').replaceAll('"', '""')}"`,
      `"${(dashboardUserEmailToByName[normalizeKey(r.bde_name)] ?? '').replaceAll('"', '""')}"`,
      `"${(dashboardUserEmailCcByName[normalizeKey(r.bde_name)] ?? '').replaceAll('"', '""')}"`,
      r.daily_calls,
      r.weekly_calls,
      r.weekly_calls_done ?? '',
      r.yesterday_calls ?? '',
      r.want_mail_weekly !== false,
      r.want_mail_daily !== false,
      `"${r.updated_at ?? ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `call_counts_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('CSV exported successfully.');
  };

  const handleCreate = async (input: CallCountCreate) => {
    try {
      await createCallCount(input);
      addNotification(
        buildNotification({
          entity: 'callTarget',
          action: 'created',
          message: `Call target created: ${input.bde_name.trim()}`,
        }),
      );
      try {
        await refreshCallCounts();
      } catch (refreshErr) {
        if (isAuthRedirectError(refreshErr)) return;
        showToast(
          firstMessageLine(getApiErrorInfo(refreshErr, 'Call target created, but failed to refresh list.').message),
          'error',
        );
      }
    } catch (err) {
      if (isAuthRedirectError(err)) return;
      showToast(firstMessageLine(getApiErrorInfo(err, 'Failed to create call target.').message), 'error');
      throw err;
    }
  };

  const handleUpdate = async (id: number, input: CallCountUpdate) => {
    try {
      const updated = await updateCallCount(id, input);
      setCallCounts((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated } : r)));
      const nameFromState = callCounts.find((r) => r.id === id)?.bde_name?.trim();
      const name =
        (updated?.bde_name ?? '').toString().trim() ||
        (input.bde_name ?? '').toString().trim() ||
        nameFromState ||
        `#${id}`;
      addNotification(
        buildNotification({
          entity: 'callTarget',
          action: 'updated',
          message: `Call target updated: ${name}`,
        }),
      );
    } catch (err) {
      if (isAuthRedirectError(err)) return;
      showToast(firstMessageLine(getApiErrorInfo(err, 'Failed to update call target.').message), 'error');
      throw err;
    }
  };

  const handleUpdateUserMailRouting = async (
    userId: number,
    input: { email_to?: string | null; email_cc?: string | null },
  ) => {
    const updated = await updateUser(userId, input);
    setUsers((prev) =>
      prev.map((u) =>
        Number(u.id) === userId
          ? {
            ...u,
            // When the API returns null for cleared fields, ?? would fall back to stale u.*; prefer input when we sent that key.
            email_to:
              input.email_to !== undefined
                ? String(updated.email_to ?? input.email_to ?? '')
                : String(updated.email_to ?? u.email_to ?? ''),
            email_cc:
              input.email_cc !== undefined
                ? String(updated.email_cc ?? input.email_cc ?? '')
                : String(updated.email_cc ?? u.email_cc ?? ''),
          }
          : u,
      ),
    );
  };

  const handleDelete = async (id: number) => {
    const name = callCounts.find((r) => r.id === id)?.bde_name?.trim() || `#${id}`;
    try {
      await deleteCallCount(id);
      setCallCounts((prev) => prev.filter((r) => r.id !== id));
      addNotification(
        buildNotification({
          entity: 'callTarget',
          action: 'deleted',
          message: `Call target deleted: ${name}`,
        }),
      );
    } catch (err) {
      if (isAuthRedirectError(err)) return;
      showToast(firstMessageLine(getApiErrorInfo(err, 'Failed to delete call target.').message), 'error');
      throw err;
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    void refreshCallCounts();
    void refreshUsers();
  }, [currentUser, refreshCallCounts, refreshUsers]);

  useEffect(() => {
    if (selectedDashboardUser === 'all') return;
    const stillExists = dashboardUserOptions.some(
      (option) => option.email.toLowerCase() === selectedDashboardUser.toLowerCase(),
    );
    if (!stillExists) setSelectedDashboardUser('all');
  }, [dashboardUserOptions, selectedDashboardUser]);

  const visibleTabs: TabId[] =
    currentUser?.role === 'admin'
      ? ['dashboard', 'call-targets', 'team-calls']
      : ['dashboard', 'call-targets'];

  const pathname = location.pathname;

  const activeTab: TabId = useMemo(() => {
    // Main sections: highlight directly from path.
    if (pathname === '/' || pathname === '') return 'dashboard';
    if (pathname.startsWith('/call-targets')) return 'call-targets';
    if (pathname.startsWith('/team-calls')) return 'team-calls';

    // Secondary pages: keep the section through which we entered.
    if (pathname.startsWith('/settings')) return readLastMainTab();
    if (pathname.startsWith('/profile')) return readLastMainTab();
    if (pathname.startsWith('/users')) return readLastMainTab();

    return readLastMainTab();
  }, [pathname, readLastMainTab]);

  useEffect(() => {
    // Persist the last "main" tab so secondary pages keep the right sidebar selection.
    if (activeTab === 'dashboard' || activeTab === 'call-targets' || activeTab === 'team-calls') {
      if (pathname === '/' || pathname.startsWith('/call-targets') || pathname.startsWith('/team-calls')) {
        writeLastMainTab(activeTab);
      }
    }
  }, [activeTab, pathname, writeLastMainTab]);
  const setActiveTab = (tab: TabId) => {
    const tabToPath: Record<TabId, string> = {
      dashboard: '/',
      'call-targets': '/call-targets',
      'team-calls': '/team-calls',
      // users: '/users',
    };
    navigate(tabToPath[tab]);
  };

  if (!currentUser) {
    return (
      <>
        <ScrollToTopOnRouteChange />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={pageInitial}
            animate={pageAnimate}
            exit={pageExit}
            transition={pageTransition}
          >
            <Routes location={location}>
              <Route path="/" element={<AuthPage onLogin={handleLogin} showToast={showToast} />} />
              <Route path="/auth/forgot-password" element={<ForgotPasswordPage showToast={showToast} />} />
              <Route path="/reset-password" element={<ForgotPasswordConfirmPage showToast={showToast} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
        <Toast
          message={toastMessage}
          isVisible={isToastVisible}
          onClose={() => setIsToastVisible(false)}
          type={toastType}
        />
      </>
    );
  }

  return (
    <MainLayout
      isSidebarOpen={isSidebarOpen}
      setIsSidebarOpen={setIsSidebarOpen}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      visibleTabs={visibleTabs}
      currentUserName={currentUser.name}
      currentUserRole={currentUser.role}
      currentUserProfilePhoto={currentUser.profile_photo ?? null}
      notificationCount={currentUser.role === 'admin' ? unreadCount(notifications) : 0}
      onOpenNotifications={handleOpenNotifications}
      notifications={notifications}
      isNotificationsOpen={isNotificationsOpen}
      onCloseNotifications={handleCloseNotifications}
      onMarkNotificationRead={handleMarkNotificationRead}
      onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      onOpenProfile={() => navigate('/profile')}
      onOpenSettings={() => navigate('/settings')}
      onLogout={handleLogout}
    >
      <ScrollToTopOnRouteChange />
      <Suspense fallback={<RouteLoading />}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={pageInitial}
            animate={pageAnimate}
            exit={pageExit}
            transition={pageTransition}
          >
            <Routes location={location}>
              <Route
                path="/"
                element={
                  <Dashboard
                    summaryCallCounts={currentUser.role === 'admin' ? callCounts : reportCallCounts}
                    filteredCallCounts={filteredCallCounts}
                    TotalCallCount={totalCallData || undefined}
                    searchQuery={deferredSearchQuery}
                    isLoading={callCountsLoading}
                    onRefresh={refreshCallCounts}
                    onExportCSV={handleExportCSV}
                    selectedUserFilter={selectedDashboardUser}
                    onChangeUserFilter={currentUser.role === 'admin' ? setSelectedDashboardUser : undefined}
                    userFilterOptions={currentUser.role === 'admin' ? dashboardUserOptions : undefined}
                    userEmailByName={callTargetsEmailByName}
                    showPagination={currentUser.role === 'admin'}
                    isAdmin={currentUser.role === 'admin'}
                  />
                }
              />
              <Route
                path="/team-calls"
                element={
                  currentUser.role === 'admin' ? (
                    <TeamCallsSummaryPage
                      users={users}
                      callCounts={callCounts}
                      searchQuery={deferredSearchQuery}
                    />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/call-targets"
                element={
                  <TargetManagement
                    callCounts={reportCallCounts}
                    allCallTargets={currentUser.role === 'admin' ? roleFilteredCallCounts : undefined}
                    searchQuery={deferredSearchQuery}
                    isLoading={callCountsLoading}
                    onRefresh={refreshCallCounts}
                    onCreate={handleCreate}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                    showToast={showToast}
                    userEmailByName={callTargetsEmailByName}
                    userExtensionByName={callTargetsExtensionByName}
                    userEmailToByName={callTargetsEmailToByName}
                    userEmailCcByName={callTargetsEmailCcByName}
                    userIdByName={callTargetsUserIdByName}
                    userIdByEmail={callTargetsUserIdByEmail}
                    onUpdateUserMailRouting={handleUpdateUserMailRouting}
                    canManage={currentUser.role === 'admin'}
                    showPagination={currentUser.role === 'admin'}
                    // onGoToUsers={() => navigate('/users')}
                    bdeNameOptions={currentUser.role === 'admin' ? adminBdeNameOptions : undefined}
                    title={currentUser.role === 'admin' ? 'Call Targets' : 'My Call Targets'}
                    subtitle={
                      currentUser.role === 'admin'
                        ? 'Manage all call targets records.'
                        : 'View only your own call targets.'
                    }
                  />
                }
              />
              <Route
                path="/call-targets/:userId/summary"
                element={
                  currentUser.role === 'admin' ? <LegacyUserCallSummaryRedirect /> : <Navigate to="/" replace />
                }
              />
              <Route
                path="/call-targets/:userId/calls"
                element={
                  currentUser.role === 'admin' ? (
                    <UserCallSummaryPage users={users} callCounts={callCounts} />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/team-calls/:userId/calls"
                element={
                  currentUser.role === 'admin' ? (
                    <UserCallSummaryPage users={users} callCounts={callCounts} />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/users"
                element={
                  currentUser.role === 'admin' ? (
                    <UsersSection
                      users={users}
                      searchQuery={deferredSearchQuery}
                      currentUserId={currentUser.id}
                      canManage
                      isLoading={usersLoading}
                      bdeNameOptions={adminBdeNameOptions}
                      onCreate={async (input) => {
                        try {
                          const normalizedName = normalizeKey(input.name);
                          const duplicateName = users.some((u) => normalizeKey(u.name) === normalizedName);
                          if (duplicateName) {
                            throw new Error('User name already exists. Please use a unique user name.');
                          }
                          const normalizedEmail = normalizeKey(input.email);
                          const duplicateEmail = users.some((u) => normalizeKey(u.email) === normalizedEmail);
                          if (duplicateEmail) {
                            throw new Error('An account with this email already exists.');
                          }
                          const created = await createUser({
                            name: input.name,
                            email: input.email,
                            password: input.password,
                            role: input.role,
                            email_to: input.email_to,
                            email_cc: input.email_cc,
                          });
                          setUsers((prev) => {
                            const nextUser: UserRecord = {
                              id: String(created.id),
                              name: created.name,
                              email: created.email,
                              password: '',
                              role: (created.role === 'admin' || created.role === 'user' ? created.role : 'user') as UserRole,
                              createdAt: String(created.created_at ?? ''),
                              profile_photo: created.profile_photo ?? null,
                              extension: created.extension ?? null,
                              email_to: (created.email_to ?? input.email_to).trim(),
                              email_cc: (created.email_cc ?? input.email_cc).trim(),
                            };
                            return [nextUser, ...prev.filter((u) => u.id !== nextUser.id)];
                          });
                          addNotification(
                            buildNotification({
                              entity: 'user',
                              action: 'created',
                              message: `User created: ${input.name.trim()} (${input.email.trim()})`,
                            }),
                          );
                        } catch (err) {
                          if (isAuthRedirectError(err)) return;
                          throw new Error(firstMessageLine(getApiErrorInfo(err, 'Failed to create user.').message));
                        }
                      }}
                      onUpdate={async (id, input) => {
                        try {
                          const normalizedName = normalizeKey(input.name);
                          const duplicateName = users.some((u) => u.id !== id && normalizeKey(u.name) === normalizedName);
                          if (duplicateName) {
                            throw new Error('User name already exists. Please use a unique user name.');
                          }
                          const normalizedEmail = normalizeKey(input.email);
                          const duplicateEmail = users.some((u) => u.id !== id && normalizeKey(u.email) === normalizedEmail);
                          if (duplicateEmail) {
                            throw new Error('An account with this email already exists.');
                          }
                          const existing = users.find((u) => u.id === id);
                          const updated = await updateUser(Number(id), {
                            name: input.name,
                            email: input.email,
                            role: input.role,
                            email_to: input.email_to,
                            email_cc: input.email_cc,
                            ...(input.password?.trim() ? { password: input.password } : {}),
                          });
                          setUsers((prev) =>
                            prev.map((u) =>
                              u.id === id
                                ? {
                                  ...u,
                                  name: updated.name,
                                  email: updated.email,
                                  role: (updated.role === 'admin' || updated.role === 'user' ? updated.role : 'user') as UserRole,
                                  profile_photo: updated.profile_photo ?? u.profile_photo ?? null,
                                  extension: typeof updated.extension === 'undefined' ? u.extension : updated.extension,
                                  email_to: (updated.email_to ?? input.email_to).trim(),
                                  email_cc: (updated.email_cc ?? input.email_cc).trim(),
                                }
                                : u,
                            ),
                          );
                          addNotification(
                            buildNotification({
                              entity: 'user',
                              action: 'updated',
                              message: `User updated: ${input.name.trim()} (${input.email.trim()})`,
                            }),
                          );
                          if (existing && existing.name.trim() !== input.name.trim()) {
                            const renamedRow = callCounts.find((r) => normalizeKey(r.bde_name) === normalizeKey(existing.name));
                            if (renamedRow) {
                              const updatedRow = await updateCallCount(renamedRow.id, { bde_name: input.name.trim() });
                              setCallCounts((prev) => prev.map((r) => (r.id === renamedRow.id ? { ...r, ...updatedRow } : r)));
                            }
                          }
                        } catch (err) {
                          if (isAuthRedirectError(err)) return;
                          throw new Error(firstMessageLine(getApiErrorInfo(err, 'Failed to update user.').message));
                        }
                      }}
                      onDelete={async (id) => {
                        if (!window.confirm('Delete this user?')) return;
                        try {
                          const userToDelete = users.find((u) => u.id === id) ?? null;
                          await deleteUser(Number(id));
                          setUsers((prev) => prev.filter((u) => u.id !== id));
                          addNotification(
                            buildNotification({
                              entity: 'user',
                              action: 'deleted',
                              message: `User deleted: ${(userToDelete?.name ?? `#${id}`).trim()}${userToDelete?.email ? ` (${userToDelete.email.trim()})` : ''}`,
                            }),
                          );
                          showToast('User deleted successfully.');
                        } catch (err) {
                          if (isAuthRedirectError(err)) return;
                          showToast(firstMessageLine(getApiErrorInfo(err, 'Failed to delete user.').message), 'error');
                        }
                      }}
                      onSetUserTargets={async ({ userId, userName, daily_calls, weekly_calls }) => {
                        const numericUserId = Number(userId);
                        const match =
                          callCounts.find((r) => Number(r.bde_user_id) === numericUserId) ??
                          callCounts.find((r) => normalizeKey(r.bde_name) === normalizeKey(userName));
                        if (match) {
                          await updateCallCount(match.id, { daily_calls, weekly_calls });
                          await refreshCallCounts();
                          addNotification(
                            buildNotification({
                              entity: 'callTarget',
                              action: 'updated',
                              message: `Call target updated: ${userName.trim()}`,
                            }),
                          );
                          showToast('Targets updated successfully.');
                          return;
                        }
                        await createCallCount({
                          bde_name: userName.trim(),
                          daily_calls,
                          weekly_calls,
                          want_mail: true,
                          want_mail_weekly: true,
                          want_mail_daily: true,
                        });
                        await refreshCallCounts();
                        addNotification(
                          buildNotification({
                            entity: 'callTarget',
                            action: 'created',
                            message: `Call target created: ${userName.trim()}`,
                          }),
                        );
                        showToast('Targets created successfully.');
                      }}
                      showToast={showToast}
                    />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route path="/profile" element={<ProfilePage user={currentUser} />} />
              <Route
                path="/settings"
                element={
                  <SettingsPage
                    user={currentUser}
                    onUpdateProfile={handleUpdateMyProfile}
                    onResetPassword={handleResetPassword}
                    showToast={showToast}
                  />
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </Suspense>

      <Toast
        message={toastMessage}
        isVisible={isToastVisible}
        onClose={() => setIsToastVisible(false)}
        type={toastType}
      />
    </MainLayout>
  );
}
