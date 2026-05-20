import React from 'react';
import { AlertTriangle, Edit2, Eye, EyeIcon, EyeOffIcon, Plus, Save, Trash2, X } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { PaginationBar } from '../components/ui/PaginationBar';
import { SortableTh } from '../components/ui/SortableTh';
import { Spinner } from '../components/ui/Spinner';
import { sortRows, toggleSortState, type SortState } from '../lib/tableSort';
import type { UserRecord, UserRole } from '../types';
import { displayMailRouting, firstMessageLine } from '../lib/text';
import { Link } from 'react-router-dom';
import { yesterdayYmdLocal } from '../lib/localDateYmd';
import { bdeCallActivityPath } from '../lib/routes';
import { getApiErrorInfo } from '../api/error';
import { isValidEmailAddress, validateCommaSeparatedEmails, type FieldErrors } from '../api/validation';
import { PageHeader } from '../components/layout/PageHeader';

type UsersSortKey = 'name' | 'email' | 'role' | 'email_to' | 'email_cc' | 'extension';

function getUsernameValidationError(rawName: string): string | null {
  const value = rawName.trim();
  if (!value) return 'User name is required.';
  if (value.length < 3) return 'User name must be at least 3 characters.';
  if (value.length > 30) return 'User name must be at most 30 characters.';
  if (!/^[A-Za-z]/.test(value)) return 'User name must start with a letter.';
  if (/[._-]$/.test(value)) return 'User name cannot end with dot (.), underscore (_), or hyphen (-).';
  if (/[._-]{2,}/.test(value)) return 'User name cannot contain consecutive special characters.';
  return null;
}

type BdeUserOption = { key: string; value: string; name: string; email: string };

interface UsersSectionProps {
  users: UserRecord[];
  searchQuery?: string;
  currentUserId: string;
  bdeNameOptions?: BdeUserOption[];
  userExtensionByName?: Record<string, string>;
  onCreate: (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    email_to: string;
    email_cc: string;
  }) => void | Promise<void>;
  onUpdate: (
    id: string,
    input: { name: string; email: string; password?: string; role: UserRole; email_to: string; email_cc: string },
  ) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onSetUserTargets: (input: { userId: string; userName: string; daily_calls: number; weekly_calls: number }) => void | Promise<void>;
  canManage?: boolean;
  isLoading?: boolean;
  showToast?: (msg: string, type?: 'success' | 'error') => void;
}

type Mode =
  | { type: 'create' }
  | { type: 'edit'; row: UserRecord }
  | { type: 'targets'; row: UserRecord; initialDaily: number; initialWeekly: number }
  | null;

export const UsersSection = ({
  users,
  searchQuery = '',
  currentUserId,
  bdeNameOptions,
  onCreate,
  onUpdate,
  onDelete,
  onSetUserTargets,
  canManage = true,
  isLoading = false,
  showToast,
}: UsersSectionProps) => {
  const [mode, setMode] = React.useState<Mode>(null);
  const [modalError, setModalError] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [isDeletingId, setIsDeletingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    name: '',
    email: '',
    password: '',
    role: 'user' as UserRole,
    email_to: '',
    email_cc: '',
  });
  const [targetsForm, setTargetsForm] = React.useState({ daily_calls: 0, weekly_calls: 0 });
  const [userFieldErrors, setUserFieldErrors] = React.useState<FieldErrors>({});
  const [targetFieldErrors, setTargetFieldErrors] = React.useState<FieldErrors>({});
  const [showPassword, setShowPassword] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const [limit, setLimit] = React.useState(10);
  const [sort, setSort] = React.useState<SortState<UsersSortKey>>(null);

  const filteredUsers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const name = u.name?.toLowerCase() ?? '';
      const email = u.email?.toLowerCase() ?? '';
      const extension = u.extension?.toLowerCase() ?? '';
      const role = String(u.role ?? '').toLowerCase();
      const mailTo = (u.email_to ?? '').toLowerCase();
      const mailCc = (u.email_cc ?? '').toLowerCase();
      return (
        name.includes(q) ||
        email.includes(q) ||
        role.includes(q) ||
        mailTo.includes(q) ||
        mailCc.includes(q) ||
        extension.includes(q)
      );
    });
  }, [users, searchQuery]);

  React.useEffect(() => {
    setOffset(0);
  }, [filteredUsers.length, limit, searchQuery, sort]);

  React.useEffect(() => {
    if (!mode) return;
    setModalError('');
    setUserFieldErrors({});
    setTargetFieldErrors({});
    setShowPassword(false);
    if (mode.type === 'create') {
      setForm({ name: '', email: '', password: '', role: 'user', email_to: '', email_cc: '' });
    } else if (mode.type === 'edit') {
      setForm({
        name: mode.row.name,
        email: mode.row.email,
        password: '',
        role: mode.row.role,
        email_to: mode.row.email_to ?? '',
        email_cc: mode.row.email_cc ?? '',
      });
    } else if (mode.type === 'targets') {
      setTargetsForm({ daily_calls: mode.initialDaily, weekly_calls: mode.initialWeekly });
    }
  }, [mode]);

  const getFieldError = (errors: FieldErrors, field: string): string | null => {
    const messages = errors[field];
    if (!messages?.length) return null;
    return messages[0];
  };

  const clearFieldError = (setter: React.Dispatch<React.SetStateAction<FieldErrors>>, field: string) => {
    setter((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearModalError = () => {
    setModalError('');
  };

  const hasDuplicateModalError = (message: string, errors: FieldErrors): boolean => {
    if (!message.trim()) return false;
    return Object.values(errors).some((messages) => messages?.includes(message));
  };

  const mapUserServerErrorToFields = (message: string): FieldErrors => {
    const lower = message.toLowerCase();
    const fields: FieldErrors = {};
    if (lower.includes('user name') || lower.includes('username') || lower.includes('name already')) {
      fields.name = [message];
    }
    if (lower.includes('email')) {
      fields.email = [message];
    }
    if (lower.includes('password')) {
      fields.password = [message];
    }
    if (lower.includes('role')) {
      fields.role = [message];
    }
    if (lower.includes('email_to') || (lower.includes('email') && lower.includes('to'))) {
      fields.email_to = [message];
    }
    if (lower.includes('email_cc') || (lower.includes('cc') && lower.includes('email'))) {
      fields.email_cc = [message];
    }
    return fields;
  };

  const mapTargetServerErrorToFields = (message: string): FieldErrors => {
    const lower = message.toLowerCase();
    const fields: FieldErrors = {};
    if (lower.includes('daily')) {
      fields.daily_calls = [message];
    }
    if (lower.includes('weekly')) {
      fields.weekly_calls = [message];
    }
    return fields;
  };

  const validateUserForm = (): { message: string; fields: FieldErrors } | null => {
    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();
    const roleValue = form.role as string | null;
    const fields: FieldErrors = {};

    const usernameError = getUsernameValidationError(trimmedName);
    if (usernameError) {
      fields.name = [usernameError];
    } else {
      const duplicateName = users.some((u) => {
        if (mode?.type === 'edit' && u.id === mode.row.id) return false;
        return u.name.trim().toLowerCase() === trimmedName.toLowerCase();
      });
      if (duplicateName) {
        fields.name = ['User name already exists. Please use a unique user name.'];
      }
    }
    if (!trimmedEmail) fields.email = ['Email is required.'];
    else if (!isValidEmailAddress(trimmedEmail)) fields.email = ['Enter a valid email address (e.g. name@example.com).'];
    else {
      const normalizedEmail = trimmedEmail.toLowerCase();
      const duplicateEmail = users.some((u) => {
        if (mode?.type === 'edit' && u.id === mode.row.id) return false;
        return u.email.trim().toLowerCase() === normalizedEmail;
      });
      if (duplicateEmail) {
        fields.email = ['An account with this email already exists.'];
      }
    }
    if (mode?.type === 'create' && form.password.length < 6) {
      fields.password = ['Password must be at least 6 characters.'];
    }
    if (mode?.type === 'edit' && form.password.trim().length > 0 && form.password.trim().length < 6) {
      fields.password = ['Password must be at least 6 characters.'];
    }
    if (roleValue !== null && roleValue.trim().length < 1) {
      fields.role = ['Role must be at least 1 character or null.'];
    }

    const trimmedMailTo = form.email_to.trim();
    const trimmedMailCc = form.email_cc.trim();
    if (!trimmedMailTo) fields.email_to = ['Email to is required.'];
    else {
      const errTo = validateCommaSeparatedEmails('Email to', trimmedMailTo);
      if (errTo) fields.email_to = [errTo];
    }
    if (!trimmedMailCc) fields.email_cc = ['Email CC is required.'];
    else {
      const errCc = validateCommaSeparatedEmails('Email CC', trimmedMailCc);
      if (errCc) fields.email_cc = [errCc];
    }
    if (Object.keys(fields).length) {
      const firstMessage = Object.values(fields).flat()[0] ?? 'Validation failed.';
      return { message: firstMessage, fields };
    }
    return null;
  };

  const submitUser = async () => {
    try {
      setModalError('');
      setUserFieldErrors({});
      const validationMessage = validateUserForm();
      if (validationMessage) {
        setUserFieldErrors(validationMessage.fields);
        setModalError(validationMessage.message);
        return;
      }

      setIsSaving(true);
      const toastAction = mode?.type === 'create' ? 'created' : mode?.type === 'edit' ? 'updated' : null;
      const payload = {
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        email_to: form.email_to.trim(),
        email_cc: form.email_cc.trim(),
      };
      if (mode?.type === 'create') {
        await onCreate(payload);
      } else if (mode?.type === 'edit') {
        await onUpdate(mode.row.id, payload);
      }
      setMode(null);
      if (toastAction && showToast) {
        window.setTimeout(() => {
          showToast(toastAction === 'created' ? 'User created successfully.' : 'User updated successfully.', 'success');
        }, 0);
      }
    } catch (e) {
      const info = getApiErrorInfo(e);
      if (info.validation) {
        setUserFieldErrors(info.validation.fieldErrors);
        setModalError(firstMessageLine(info.validation.formErrors[0] ?? info.message));
      } else {
        const message = firstMessageLine(info.message);
        const mapped = mapUserServerErrorToFields(message);
        if (Object.keys(mapped).length) {
          setUserFieldErrors(mapped);
        }
        setModalError(message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const submitTargets = async () => {
    if (mode?.type !== 'targets') return;
    setModalError('');
    setTargetFieldErrors({});
    if (!Number.isFinite(targetsForm.daily_calls) || targetsForm.daily_calls < 0) {
      setTargetFieldErrors({ daily_calls: ['Daily calls must be 0 or greater.'] });
      setModalError('Daily calls must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(targetsForm.weekly_calls) || targetsForm.weekly_calls < 0) {
      setTargetFieldErrors({ weekly_calls: ['Weekly calls must be 0 or greater.'] });
      setModalError('Weekly calls must be 0 or greater.');
      return;
    }
    if (targetsForm.weekly_calls < targetsForm.daily_calls) {
      setModalError('Weekly calls should be greater than or equal to daily calls.');
      return;
    }

    setIsSaving(true);
    try {
      await onSetUserTargets({
        userId: mode.row.id,
        userName: mode.row.name,
        daily_calls: Number.isFinite(targetsForm.daily_calls) ? targetsForm.daily_calls : 0,
        weekly_calls: Number.isFinite(targetsForm.weekly_calls) ? targetsForm.weekly_calls : 0,
      });
      setMode(null);
    } catch (e) {
      const info = getApiErrorInfo(e);
      if (info.validation) {
        setTargetFieldErrors(info.validation.fieldErrors);
        setModalError(firstMessageLine(info.validation.formErrors[0] ?? info.message));
      } else {
        const message = firstMessageLine(info.message);
        const mapped = mapTargetServerErrorToFields(message);
        if (Object.keys(mapped).length) {
          setTargetFieldErrors(mapped);
        }
        setModalError(message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (id === currentUserId) return;
    setIsDeletingId(id);
    try {
      await onDelete(id);
    } catch {
      // Errors/toasts are handled by the parent (App) action handler.
    } finally {
      setIsDeletingId(null);
    }
  };

  const sortedUsers = React.useMemo(
    () => {
      // Default ordering: show most recently created users first.
      // (When `sort` is null we otherwise preserve API order, which often ends up oldest-first.)
      if (!sort) {
        const msFor = (v: string) => {
          const ms = Date.parse(v || '');
          return Number.isFinite(ms) ? ms : -Infinity;
        };
        return [...filteredUsers].sort((a, b) => msFor(b.createdAt) - msFor(a.createdAt));
      }

      return sortRows(filteredUsers, sort, (user) => {
        switch (sort?.key) {
          case 'name':
            return user.name;
          case 'email':
            return user.email;
          case 'role':
            return user.role;
          case 'email_to':
            return user.email_to ?? '';
          case 'email_cc':
            return user.email_cc ?? '';
          case 'extension':
            return user.extension ?? '';
          default:
            return '';
        }
      });
    },
    [filteredUsers, sort],
  );

  const total = sortedUsers.length;
  const pagedUsers = React.useMemo(
    () => sortedUsers.slice(offset, offset + limit),
    [sortedUsers, offset, limit],
  );

  const emptyLabel = searchQuery.trim() ? 'No records found.' : 'No users found.';

  return (
    <div className="page-shell min-w-0 max-w-full">
      <PageHeader
        title="Users"
        subtitle={
          canManage
            ? 'Manage accounts. Click a name or the view icon to open that BDE’s call activity page.'
            : 'View directory details for your organization.'
        }
        actions={canManage ? (
          <button
            onClick={() => {
              if (isLoading) return;
              if (bdeNameOptions !== undefined && !bdeNameOptions.length && users.some((u) => u.role === 'user')) return;
              setMode({ type: 'create' });
            }}
            className="btn btn-lg btn-primary w-full sm:w-auto"
            disabled={
              isLoading ||
              (bdeNameOptions !== undefined &&
                !bdeNameOptions.length &&
                users.some((u) => u.role === 'user'))
            }
          >
            <Plus size={18} />
            Add User
          </button>
        ) : null}
      />

      <div className="page-panel relative min-w-0 max-w-full overflow-hidden" aria-busy={isLoading}>
        <div className="md:hidden space-y-3 p-4 sm:p-5 border-b border-border md:border-b-0 bg-white">
          {isLoading ? (
            <div className="list-card-mobile page-lead">
              <span className="inline-flex items-center justify-center gap-3">
                <Spinner size={18} label="Loading…" />
                <span>Loading…</span>
              </span>
            </div>
          ) : pagedUsers.length ? (
            pagedUsers.map((user) => (
              <div
                key={`${user.id}:${user.email.trim().toLowerCase()}`}
                className="list-card-mobile"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold text-slate-500 mt-2 pl-2 space-y-0.5">
                      <div>
                        <span className="font-medium text-slate-400 uppercase tracking-wider">Email to</span>{' '}
                        <span className="text-slate-600 break-words">{displayMailRouting(user.email_to)}</span>
                      </div>
                      <div>
                        <span className="font-medium text-slate-400 uppercase tracking-wider">Email CC</span>{' '}
                        <span className="text-slate-600 break-words">{displayMailRouting(user.email_cc)}</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-500 truncate">Ext: {user.extension}</div>

                    </div>
                  </div>
                  <span className={['shrink-0 px-2 py-1 rounded-full text-[10px] font-medium uppercase tracking-wider ring-1', user.role === 'admin' ? 'bg-primary/10 text-primary ring-primary/20' : 'bg-slate-100 text-slate-600 ring-slate-200/80',].join(' ')}>
                    {user.role}
                  </span>
                </div>
                {canManage ? (
                  <div className="mt-4 flex justify-end gap-2">
                    <Link
                      to={bdeCallActivityPath(user.id, { date: yesterdayYmdLocal() })}
                      className="icon-btn"
                      aria-label={`View call activity for ${user.name}`}
                      title="View call activity"
                    >
                      <Eye size={16} />
                    </Link>
                    <button
                      onClick={() => setMode({ type: 'edit', row: user })}
                      className="icon-btn"
                      aria-label={`Edit ${user.name}`}
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(user.id)}
                      className="icon-btn icon-btn-danger"
                      disabled={user.id === currentUserId || isSaving || isDeletingId === user.id}
                      aria-label={`Delete ${user.name}`}
                    >
                      {isDeletingId === user.id ? <Spinner size={16} label="Deleting…" /> : <Trash2 size={16} />}
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="empty-state">{emptyLabel}</div>
          )}
        </div>

        <div className="hidden min-w-0 md:block">
          <div className="data-table-container">
            <table className="data-table w-full min-w-0 table-fixed">
              <colgroup>
                <col style={{ width: '16%' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '12%' }} />
              </colgroup>
              <thead>
                <tr className="data-thead-row">
                  <SortableTh
                    label="Name"
                    columnKey="name"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th"
                  />
                  <SortableTh
                    label="Email"
                    columnKey="email"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th"
                  />
                  <SortableTh
                    label="Role"
                    columnKey="role"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th"
                  />
                  <SortableTh
                    label="Email To"
                    columnKey="email_to"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th"
                  />
                  <SortableTh
                    label="Email CC"
                    columnKey="email_cc"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th"
                  />
                  <SortableTh
                    label="Extension"
                    columnKey="extension"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th"
                  />
                  <th scope="col" className="data-th text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="data-tbody">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="data-table-state-cell">
                      <span className="inline-flex items-center justify-center gap-3">
                        <Spinner size={18} label="Loading…" />
                        <span>Loading…</span>
                      </span>
                    </td>
                  </tr>
                ) : pagedUsers.length ? (
                  pagedUsers.map((user) => {
                    return (
                      <tr
                        key={`${user.id}:${user.email.trim().toLowerCase()}`}
                        className="data-tr"
                      >
                        <td className="data-td min-w-0">
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <Link
                              to={bdeCallActivityPath(user.id, { date: yesterdayYmdLocal() })}
                              className="font-bold text-primary truncate rounded-lg -m-1 p-1 min-w-0 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                              aria-label={`Open call activity for ${user.name}`}
                            >
                              {user.name}
                              {user.id === currentUserId ? ' (You)' : ''}
                            </Link>
                          </div>
                        </td>
                        <td className="data-td min-w-0 text-slate-700 font-semibold">
                          <span className="block truncate">{user.email}</span>
                        </td>
                        <td className="data-td">
                          <span className={['px-2 py-1 rounded-full text-[10px] font-medium uppercase tracking-wider ring-1', user.role === 'admin' ? 'bg-primary/10 text-primary ring-primary/20' : 'bg-slate-100 text-slate-600 ring-slate-200/80'].join(' ')}>
                            {user.role}
                          </span>
                        </td>
                        <td
                          className="data-td text-slate-700 font-semibold max-w-[200px]"
                          title={user.email_to?.trim() || undefined}
                        >
                          <span className="block truncate">{displayMailRouting(user.email_to)}</span>
                        </td>
                        <td
                          className="data-td text-slate-700 font-semibold max-w-[200px]"
                          title={user.email_cc?.trim() || undefined}
                        >
                          <span className="block truncate">{displayMailRouting(user.email_cc)}</span>
                        </td>
                        <td
                          className="data-td text-slate-700 font-semibold max-w-[200px]"
                          title={user.extension?.trim() || undefined}
                        >
                          <span className="block truncate">{displayMailRouting(user.extension)}</span>
                        </td>
                        <td className="data-td text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={bdeCallActivityPath(user.id, { date: yesterdayYmdLocal() })}
                              className="icon-btn"
                              aria-label={`View call activity for ${user.name}`}
                              title="View call activity"
                            >
                              <Eye size={16} />
                            </Link>
                            {canManage ? (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMode({ type: 'edit', row: user });
                                  }}
                                  className="icon-btn"
                                  aria-label={`Edit ${user.name}`}
                                >
                                  <Edit2 size={16} />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDelete(user.id);
                                  }}
                                  className="icon-btn icon-btn-danger"
                                  disabled={user.id === currentUserId || isSaving || isDeletingId === user.id}
                                  aria-label={`Delete ${user.name}`}
                                >
                                  {isDeletingId === user.id ? <Spinner size={16} label="Deleting…" /> : <Trash2 size={16} />}
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="data-table-state-cell">
                      {emptyLabel}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {total > 0 ? (
          <PaginationBar
            offset={offset}
            limit={limit}
            onChangeOffset={setOffset}
            onChangeLimit={setLimit}
            totalCount={total}
            isLoading={isLoading}
            variant="tableFooter"
          />
        ) : null}
      </div>

      <Modal
        isOpen={!!mode}
        onClose={() => (!isSaving ? setMode(null) : undefined)}
        title={
          mode?.type === 'create'
            ? 'Add User'
            : mode?.type === 'edit'
              ? 'Edit User'
              : mode?.type === 'targets'
                ? 'Set Call Targets'
                : 'User'
        }
        footer={
          mode ? (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
              <button
                onClick={() => setMode(null)}
                className="btn btn-lg btn-secondary w-full sm:w-auto flex-1"
                disabled={isSaving}
              >
                <span className="inline-flex items-center justify-center gap-2">
                  <X size={16} /> Cancel
                </span>
              </button>
              <button
                onClick={mode.type === 'targets' ? submitTargets : submitUser}
                className="btn btn-lg btn-primary w-full sm:w-auto flex-1"
                disabled={isSaving}
              >
                <span className="inline-flex items-center justify-center gap-2">
                  {isSaving ? <Spinner size={16} label="Saving…" /> : <Save size={16} />}
                  {isSaving ? 'Saving…' : 'Save'}
                </span>
              </button>
            </div>
          ) : null
        }
      >
        {mode?.type === 'targets' ? (
          <div className="space-y-4">
            {modalError && !hasDuplicateModalError(modalError, targetFieldErrors) ? (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-700 text-sm font-semibold flex items-start justify-between gap-3">
                <span>{modalError}</span>
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-500" aria-hidden="true" />
              </div>
            ) : null}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="text-xs font-medium text-slate-400 uppercase tracking-widest">User</div>
              <div className="text-lg font-medium text-primary mt-1">{mode.row.name}</div>
              <div className="page-lead">{mode.row.email}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Daily Calls</label>
                <input
                  type="number"
                  className={`input${getFieldError(targetFieldErrors, 'daily_calls') ? ' input-error' : ''}`}
                  value={targetsForm.daily_calls}
                  onChange={(e) => {
                    clearModalError();
                    setTargetsForm((p) => ({ ...p, daily_calls: Number(e.target.value) }));
                    clearFieldError(setTargetFieldErrors, 'daily_calls');
                  }}
                  min={0}
                />
                {getFieldError(targetFieldErrors, 'daily_calls') ? (
                  <p className="text-xs font-semibold text-rose-600">{getFieldError(targetFieldErrors, 'daily_calls')}</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Weekly Calls</label>
                <input
                  type="number"
                  className={`input${getFieldError(targetFieldErrors, 'weekly_calls') ? ' input-error' : ''}`}
                  value={targetsForm.weekly_calls}
                  onChange={(e) => {
                    clearModalError();
                    setTargetsForm((p) => ({ ...p, weekly_calls: Number(e.target.value) }));
                    clearFieldError(setTargetFieldErrors, 'weekly_calls');
                  }}
                  min={0}
                />
                {getFieldError(targetFieldErrors, 'weekly_calls') ? (
                  <p className="text-xs font-semibold text-rose-600">{getFieldError(targetFieldErrors, 'weekly_calls')}</p>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {modalError && !hasDuplicateModalError(modalError, userFieldErrors) ? (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-700 text-sm font-semibold flex items-start justify-between gap-3">
                <span>{modalError}</span>
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-500" aria-hidden="true" />
              </div>
            ) : null}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Name</label>
              <input
                className={`input${getFieldError(userFieldErrors, 'name') ? ' input-error' : ''}`}
                value={form.name}
                onChange={(e) => {
                  clearModalError();
                  setForm((p) => ({ ...p, name: e.target.value }));
                  clearFieldError(setUserFieldErrors, 'name');
                }}
              />
              {getFieldError(userFieldErrors, 'name') ? (
                <p className="text-xs font-semibold text-rose-600">{getFieldError(userFieldErrors, 'name')}</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Email</label>
              <input
                type="email"
                className={`input${getFieldError(userFieldErrors, 'email') ? ' input-error' : ''}`}
                value={form.email}
                onChange={(e) => {
                  clearModalError();
                  setForm((p) => ({ ...p, email: e.target.value }));
                  clearFieldError(setUserFieldErrors, 'email');
                }}
              />
              {getFieldError(userFieldErrors, 'email') ? (
                <p className="text-xs font-semibold text-rose-600">{getFieldError(userFieldErrors, 'email')}</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Password {mode?.type === 'edit' ? '(optional)' : ''}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className={`input pr-12${getFieldError(userFieldErrors, 'password') ? ' input-error' : ''}`}
                  value={form.password}
                  onChange={(e) => {
                    clearModalError();
                    setForm((p) => ({ ...p, password: e.target.value }));
                    clearFieldError(setUserFieldErrors, 'password');
                  }}
                  autoComplete={mode?.type === 'edit' ? 'new-password' : 'new-password'}
                  placeholder={mode?.type === 'edit' ? 'Leave blank to keep current password' : ''}
                />
                <button
                  type="button"
                  className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                </button>
              </div>
              {getFieldError(userFieldErrors, 'password') ? (
                <p className="text-xs font-semibold text-rose-600">{getFieldError(userFieldErrors, 'password')}</p>
              ) : mode?.type === 'edit' ? (
                <p className="text-xs font-semibold text-slate-500">Leave blank to keep the current password.</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Role</label>
              <select
                className={`input${getFieldError(userFieldErrors, 'role') ? ' input-error' : ''}`}
                value={form.role}
                onChange={(e) => {
                  clearModalError();
                  setForm((p) => ({ ...p, role: e.target.value as UserRole }));
                  clearFieldError(setUserFieldErrors, 'role');
                }}
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
              {getFieldError(userFieldErrors, 'role') ? (
                <p className="text-xs font-semibold text-rose-600">{getFieldError(userFieldErrors, 'role')}</p>
              ) : null}
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider" htmlFor="user-email-to">
                  Email to
                </label>
                <input
                  id="user-email-to"
                  type="text"
                  className={`input${getFieldError(userFieldErrors, 'email_to') ? ' input-error' : ''}`}
                  placeholder="e.g. manager@example.com, lead@example.com"
                  value={form.email_to}
                  onChange={(e) => {
                    clearModalError();
                    setForm((p) => ({ ...p, email_to: e.target.value }));
                    clearFieldError(setUserFieldErrors, 'email_to');
                  }}
                  autoComplete="off"
                />
                {getFieldError(userFieldErrors, 'email_to') ? (
                  <p className="text-xs font-semibold text-rose-600">{getFieldError(userFieldErrors, 'email_to')}</p>
                ) : (
                  <p className="text-[11px] font-semibold text-slate-400">Primary recipients for BDE mail. Comma-separated.</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider" htmlFor="user-email-cc">
                  Email CC
                </label>
                <input
                  id="user-email-cc"
                  type="text"
                  className={`input${getFieldError(userFieldErrors, 'email_cc') ? ' input-error' : ''}`}
                  placeholder="e.g. team@example.com"
                  value={form.email_cc}
                  onChange={(e) => {
                    clearModalError();
                    setForm((p) => ({ ...p, email_cc: e.target.value }));
                    clearFieldError(setUserFieldErrors, 'email_cc');
                  }}
                  autoComplete="off"
                />
                {getFieldError(userFieldErrors, 'email_cc') ? (
                  <p className="text-xs font-semibold text-rose-600">{getFieldError(userFieldErrors, 'email_cc')}</p>
                ) : (
                  <p className="text-[11px] font-semibold text-slate-400">CC recipients. Comma-separated.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
