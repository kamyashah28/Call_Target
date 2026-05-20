import React, { startTransition } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LayoutDashboard, type LucideIcon, Users, X, Target } from 'lucide-react';
import type { TabId } from '../../types';

interface SidebarProps {
  isOpen: boolean;
  toggle: () => void;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  visibleTabs: TabId[];
}

export const Sidebar = ({
  isOpen,
  toggle,
  activeTab,
  setActiveTab,
  visibleTabs,
}: SidebarProps) => {
  const allNavItems: Array<{ id: TabId; icon: LucideIcon; label: string }> = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'call-targets', icon: Target, label: 'Call Targets' },
    { id: 'team-calls', icon: Users, label: 'Team calls' },
    // { id: 'users', icon: Users, label: 'Users' },
  ];
  const navItems = allNavItems.filter((item) => visibleTabs.includes(item.id));

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggle}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <aside
        id="sidebar-nav"
        className={`
          fixed left-0 top-0 h-screen w-44 bg-white/95 backdrop-blur-md border-r border-border z-50
          transition-transform duration-300 lg:translate-x-0
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          flex flex-col py-4 px-2
        `}
        aria-label="Main Navigation Sidebar"
      >
        <div className="mb-6 flex items-center justify-between gap-1">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <div className="h-8 w-8 shrink-0 rounded-lg bg-primary text-primary-foreground grid place-items-center font-medium text-[10px] shadow-sm ring-1 ring-primary/15">
              iF
            </div>
            <span className="min-w-0 text-xs font-medium text-primary leading-tight truncate">iFlair Call Target</span>
          </div>
          <button
            className="lg:hidden p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
            onClick={toggle}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1" aria-label="Primary Navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                startTransition(() => {
                  setActiveTab(item.id);
                });
                if (window.innerWidth < 1024) toggle();
              }}
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`
                w-full flex items-center gap-1.5 px-2 py-2 rounded-md transition-all duration-200
                ${activeTab === item.id
                  ? 'text-primary font-semibold border-r-[3px] border-primary bg-primary/[0.07] shadow-sm'
                  : 'text-slate-600 hover:text-primary hover:bg-primary/[0.05]'
                }
                focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none
              `}
            >
              <item.icon size={18} className="shrink-0" aria-hidden="true" />
              <span className="text-left text-xs font-medium leading-snug">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="mt-3 rounded-lg border border-border bg-surface-muted px-2 py-1.5">
          <p className="text-[10px] text-muted font-normal leading-relaxed">Track call targets and team performance in one place.</p>
        </div>
      </aside>
    </>
  );
};
