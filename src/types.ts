import { LucideIcon } from 'lucide-react';

export type TabId = 'dashboard' | 'call-targets' | 'team-calls';

export interface NavItem {
  id: string;
  icon: LucideIcon;
  label: string;
}

export interface CallCount {
  id: number;
  bde_name: string;
  daily_calls: number;
  weekly_calls: number;
  weekly_calls_done?: number;
  yesterday_calls?: number;
  want_mail?: boolean;
  want_mail_weekly?: boolean;
  want_mail_daily?: boolean;
  creator_id?: number;
  bde_user_id?: number;
  created_at: string;
  updated_at: string;
}

export interface CallCountCreate {
  bde_name: string;
  daily_calls: number;
  weekly_calls: number;
  want_mail?: boolean;
  want_mail_weekly?: boolean;
  want_mail_daily?: boolean;
}

export interface CallCountUpdate {
  bde_name?: string | null;
  daily_calls?: number | null;
  weekly_calls?: number | null;
  want_mail?: boolean | null;
  want_mail_weekly?: boolean | null;
  want_mail_daily?: boolean | null;
}

export interface CallCountEntry {
  id: number;
  bde_id: number;
  bde_name: string;
  assigned_calls: number;
  assigned_calls_weekly: number;
  total_calls_done: number;
  total_calls_done_weekly: number;
  date: string;
  week_date_range: string;
  created_at: string;
  updated_at: string;
}

export interface CallCountEntriesItem {
  date: string; // YYYY-MM-DD
  assigned_calls: number;
  total_calls_done: number;
  bde_name: string;
}

export interface CallCountEntriesWeekResponse {
  week_date_range: string;
  assigned_calls_weekly: number;
  total_calls_done_weekly: number;
  items: CallCountEntriesItem[];
}

export interface BdeCallStatsResult {
  yesterdayTotal: number;
  weekToDateTotal: number;
  yesterdayAssigned?: number;
  weekAssigned?: number;
  weekDateRange?: string;
}

export interface TotalCallDone {
  name: string;
  week_date_range: string;
  yesterday_date: string;
  total_weekly_calls_done: number;
  total_calls_done_yesterday: number;
  highest_weekly_call_done_bde_user: string;
  highest_yesterday_call_done_bde_user: string;
  highest_weekly_call_done_bde_user_call_count: number;
  highest_yesterday_call_done_bde_user_call_count: number;
  total_calls_by_all_ext_yesterday?: number;
  total_calls_by_all_ext_weekly?: number;
  difference_bet_all_ext_act_yesterday?: number;
  difference_bet_all_ext_act_weekly?: number;
  id: number;
  created_at: string;
  updated_at: string
}

export interface ValidationErrorDetail {
  loc: Array<string | number>;
  msg: string;
  type: string;
  input?: unknown;
  ctx?: Record<string, unknown>;
}

export interface HTTPValidationError {
  detail: ValidationErrorDetail[];
}

export type UserRole = 'admin' | 'user';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  createdAt: string;
  extension: string | null;
  profile_photo?: string | null;
  email_to: string;
  email_cc: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  extension?: string | null;
  // Profile image data (URL/base64/path) as provided by the backend.
  profile_photo?: string | null;
}

export type NotificationEntity = 'user' | 'callTarget';
export type NotificationAction = 'created' | 'updated' | 'deleted';

export interface AppNotification {
  id: string;
  entity: NotificationEntity;
  action: NotificationAction;
  message: string;
  createdAt: string;
  readAt: string | null;
}
