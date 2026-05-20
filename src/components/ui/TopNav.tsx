import React, { useEffect, useState } from 'react';
import { Search, Bell, Settings, Menu, X, Target, Users, Pencil, Trash2, Plus } from 'lucide-react';
import { Modal } from './Modal';
import type { AppNotification } from '../../types';

interface TopNavProps {
  toggleSidebar: () => void;
  isSidebarOpen: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  currentUserName: string;
  currentUserRole: string;
  profilePhoto?: string | null;
  notificationCount: number;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  notifications?: AppNotification[];
  isNotificationsOpen?: boolean;
  onCloseNotifications?: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
}

export const TopNav = ({
  toggleSidebar,
  isSidebarOpen,
  searchQuery,
  setSearchQuery,
  currentUserName,
  currentUserRole,
  profilePhoto,
  notificationCount,
  onOpenNotifications,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  notifications = [],
  isNotificationsOpen = false,
  onCloseNotifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}: TopNavProps) => {
  // Show unread notifications by default, without a tab UI.
  const [showUnreadOnly, setShowUnreadOnly] = useState(true);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (isNotificationsOpen) setShowUnreadOnly(true);
  }, [isNotificationsOpen]);

  useEffect(() => {
    // Reset fallback if user picks a different photo.
    setAvatarFailed(false);
  }, [profilePhoto]);

  const initials = currentUserName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');

  const totalCount = notifications.length;
  const unread = notificationCount;

  const displayedNotifications = showUnreadOnly ? notifications.filter((n) => !n.readAt) : notifications;

  const metaFor = (n: AppNotification) => {
    const entityLabel = n.entity === 'user' ? 'User' : 'Call Target';
    const EntityIcon = n.entity === 'user' ? Users : Target;
    const actionLabel =
      n.action === 'created' ? 'Created' : n.action === 'updated' ? 'Updated' : 'Deleted';
    const ActionIcon = n.action === 'created' ? Plus : n.action === 'updated' ? Pencil : Trash2;
    const actionTone =
      n.action === 'created'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
        : n.action === 'updated'
          ? 'bg-amber-50 text-amber-700 border-amber-100'
          : 'bg-rose-50 text-rose-700 border-rose-100';
    return { entityLabel, EntityIcon, actionLabel, ActionIcon, actionTone };
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
  };

  const searchField = (
    <div className="relative min-w-0 w-full">
      <label htmlFor="search-metrics" className="sr-only">Search team metrics</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        id="search-metrics"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="search-input-custom-clear w-full min-w-0 rounded-full border border-transparent bg-surface-muted py-2 pl-10 pr-10 text-sm outline-none focus:border-primary/15 focus:ring-4 focus:ring-primary/12"
        placeholder="Search…"
        type="search"
        autoComplete="off"
      />
      {searchQuery.trim() ? (
        <button
          type="button"
          className="icon-btn absolute right-2 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full"
          aria-label="Clear search"
          onClick={() => setSearchQuery('')}
        >
          <X size={16} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );

  return (
    <header className="fixed top-0 right-0 left-0 z-40 border-b border-border bg-white/92 shadow-sm backdrop-blur-md lg:left-40">
      <div className="grid min-h-14 min-w-0 w-full max-w-full grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_auto] gap-x-2 gap-y-2 px-3 py-2 sm:min-h-16 sm:grid-rows-1 sm:items-center sm:gap-x-3 sm:px-4 sm:py-0 md:gap-x-4 md:px-6 lg:px-8">
        <div className="col-span-2 flex min-w-0 items-center gap-2 sm:col-span-1 sm:max-w-[min(20rem,40vw)]">
          <button
            className="icon-btn -ml-1 shrink-0 lg:hidden sm:-ml-2"
            onClick={toggleSidebar}
            aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isSidebarOpen}
            aria-controls="sidebar-nav"
          >
            <Menu size={20} />
          </button>
          <h1 className="min-w-0 truncate text-[10px] font-bold uppercase leading-tight tracking-tight text-primary sm:text-xs md:text-sm lg:text-base">
            <span className="sm:hidden">Performance</span>
            <span className="hidden sm:inline">Daily Performance Tracker</span>
          </h1>
        </div>

        <div className="col-span-3 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:px-1">
          {searchField}
        </div>

        <div className="col-start-3 row-start-1 flex min-w-0 shrink-0 items-center justify-end gap-1.5 sm:gap-2 md:gap-3">
          <button
            className="icon-btn shrink-0 rounded-full"
            aria-label="Open profile"
            onClick={onOpenProfile}
            title="Profile"
          >
            {profilePhoto && !avatarFailed ? (
              <img
                src={profilePhoto}
                alt={`${currentUserName} profile`}
                className="size-8 rounded-full bg-primary object-cover"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <div className="grid size-8 place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
                {initials || 'U'}
              </div>
            )}
          </button>
          <div className="hidden min-w-0 max-w-[5.5rem] text-right md:block lg:max-w-[9rem] xl:max-w-[12rem]">
            <div className="truncate text-xs font-medium text-slate-700" title={currentUserName}>
              {currentUserName}
            </div>
            <div className="truncate text-[10px] font-normal uppercase text-slate-400">{currentUserRole}</div>
          </div>
          {currentUserRole === 'admin' ? (
            <button
              className="icon-btn relative shrink-0 rounded-full"
              aria-label="View notifications"
              onClick={onOpenNotifications}
            >
              <Bell size={20} />
              {notificationCount > 0 ? (
                <span
                  className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-medium leading-none text-white tabular-nums"
                  aria-label={`${notificationCount} unread notifications`}
                >
                  {notificationCount > 999 ? '999+' : notificationCount}
                </span>
              ) : null}
            </button>
          ) : null}
          <button
            className="icon-btn shrink-0 rounded-full"
            aria-label="Open settings"
            onClick={onOpenSettings}
            title="Settings"
          >
            <Settings size={20} />
          </button>
          <button className="btn btn-sm btn-secondary max-sm:px-2.5 max-sm:text-[11px] shrink-0 whitespace-nowrap" onClick={onLogout}>
            Logout
          </button>
        </div>
      </div>

      <Modal
        isOpen={currentUserRole === 'admin' && isNotificationsOpen}
        onClose={() => onCloseNotifications?.()}
        title="Notifications"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-400 uppercase tracking-widest">Admin inbox</div>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium text-slate-900">
                  {totalCount ? `${totalCount} notification${totalCount === 1 ? '' : 's'}` : 'No notifications'}
                </span>
                {unread > 0 ? (
                  <span className="px-2 py-1 rounded-lg border border-blue-100 bg-blue-50/60 text-blue-700 text-[10px] font-medium uppercase tracking-wider">
                    {unread} unread
                  </span>
                ) : (
                  <span className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 text-[10px] font-medium uppercase tracking-wider">
                    All caught up
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-500">
                Activity from Users and Call Targets.
              </p>
            </div>
          </div>

          {totalCount ? (
            <div className="rounded-2xl border border-slate-100 overflow-hidden bg-white">
              <div className="px-4 py-3 flex items-start sm:items-center justify-between gap-3 border-b border-slate-50">
                {showUnreadOnly && unread < totalCount ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline underline-offset-2"
                    onClick={() => setShowUnreadOnly(false)}
                  >
                    View all notifications
                  </button>
                ) : null}

                {unread > 0 ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline underline-offset-2"
                    onClick={() => onMarkAllNotificationsRead?.()}
                  >
                    Read all
                  </button>
                ) : null}
              </div>

              <div className="divide-y divide-slate-50">
                {displayedNotifications.length ? (
                  displayedNotifications.map((n) => {
                    const meta = metaFor(n);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        className={[
                          'w-full text-left p-4 flex items-start gap-3 transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:ring-inset',
                          n.readAt ? 'bg-white' : 'bg-blue-50/30',
                        ].join(' ')}
                        onClick={() => {
                          if (!n.readAt) onMarkNotificationRead?.(n.id);
                        }}
                      >
                        <div
                          className={[
                            'h-10 w-10 rounded-2xl border grid place-items-center shrink-0',
                            n.readAt ? 'bg-white border-slate-200 text-slate-500' : 'bg-white border-primary/20 text-primary',
                          ].join(' ')}
                          aria-hidden="true"
                        >
                          <meta.EntityIcon size={18} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-medium uppercase tracking-widest text-slate-500">
                              {meta.entityLabel}
                            </span>
                            <span
                              className={[
                                'inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium uppercase tracking-wider',
                                meta.actionTone,
                              ].join(' ')}
                            >
                              <meta.ActionIcon size={12} aria-hidden="true" />
                              {meta.actionLabel}
                            </span>
                            {!n.readAt ? (
                              <span className="px-2 py-1 rounded-lg bg-primary text-primary-foreground text-[10px] font-medium uppercase tracking-wider">
                                New
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-1 text-sm font-normal text-slate-900 break-words">
                            {n.message}
                          </div>
                          <div className="mt-1 text-[11px] font-normal text-slate-500">
                            {formatTime(n.createdAt)}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Status</div>
                          <div className="mt-1 text-xs font-normal text-slate-600">
                            {n.readAt ? 'Read' : 'Unread'}
                          </div>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-8 text-center">
                    <p className="text-sm font-normal text-slate-700">
                      {showUnreadOnly ? 'No unread notifications.' : 'No notifications to show.'}
                    </p>
                    {showUnreadOnly && totalCount > 0 ? (
                      <button
                        type="button"
                        className="mt-2 text-xs font-medium text-primary hover:underline underline-offset-2"
                        onClick={() => setShowUnreadOnly(false)}
                      >
                        View all notifications
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-slate-50 border border-slate-100 text-center">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-white border border-slate-200 grid place-items-center text-slate-500">
                <Bell size={20} aria-hidden="true" />
              </div>
              <div className="mt-3 text-sm font-medium text-slate-800">No notifications yet</div>
              <p className="mt-1 text-xs font-normal text-slate-500">
                When you add/edit/delete Users or Call Targets, they’ll appear here.
              </p>
            </div>
          )}
        </div>
      </Modal>
    </header>
  );
};
