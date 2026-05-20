import React, { ReactNode } from 'react';
import { Sidebar } from '../ui/Sidebar';
import { TopNav } from '../ui/TopNav';
import type { AppNotification, TabId } from '../../types';

interface MainLayoutProps {
  children: ReactNode;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  visibleTabs: TabId[];
  currentUserName: string;
  currentUserRole: string;
  currentUserProfilePhoto?: string | null;
  notificationCount: number;
  onOpenNotifications: () => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  notifications: AppNotification[];
  isNotificationsOpen: boolean;
  onCloseNotifications: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export const MainLayout = ({
  children,
  isSidebarOpen,
  setIsSidebarOpen,
  activeTab,
  setActiveTab,
  searchQuery,
  setSearchQuery,
  visibleTabs,
  currentUserName,
  currentUserRole,
  currentUserProfilePhoto,
  notificationCount,
  onOpenNotifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  notifications,
  isNotificationsOpen,
  onCloseNotifications,
  onOpenProfile,
  onOpenSettings,
  onLogout,
}: MainLayoutProps) => {
  return (
    <div className="min-h-screen min-w-0 overflow-x-hidden bg-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:rounded-lg focus:shadow-xl"
      >
        Skip to main content
      </a>

      <Sidebar
        isOpen={isSidebarOpen}
        toggle={() => setIsSidebarOpen(!isSidebarOpen)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        visibleTabs={visibleTabs}
      />

      <TopNav
        toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        currentUserName={currentUserName}
        currentUserRole={currentUserRole}
        profilePhoto={currentUserProfilePhoto}
        notificationCount={notificationCount}
        onOpenNotifications={onOpenNotifications}
        onMarkNotificationRead={onMarkNotificationRead}
        onMarkAllNotificationsRead={onMarkAllNotificationsRead}
        notifications={notifications}
        isNotificationsOpen={isNotificationsOpen}
        onCloseNotifications={onCloseNotifications}
        onOpenProfile={onOpenProfile}
        onOpenSettings={onOpenSettings}
        onLogout={onLogout}
      />

      <main
        id="main-content"
        className="w-full min-w-0 pt-28 sm:pt-20 pb-8 sm:pb-12 outline-none lg:pl-44"
        tabIndex={-1}
      >
        <div className="w-full min-w-0 max-w-none space-y-6 px-2 md:space-y-8 sm:px-3 md:px-3 lg:px-4">
          {children}
        </div>
      </main>
    </div>
  );
};
