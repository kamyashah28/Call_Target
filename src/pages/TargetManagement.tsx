import React, { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Edit2, Eye, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CallCount, CallCountCreate, CallCountUpdate } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Modal } from '../components/ui/Modal';
import { PaginationBar } from '../components/ui/PaginationBar';
import { SortableTh } from '../components/ui/SortableTh';
import { Spinner } from '../components/ui/Spinner';
import { sortRows, toggleSortState, type SortState } from '../lib/tableSort';
import { displayMailRouting, firstMessageLine } from '../lib/text';
import { yesterdayYmdLocal } from '../lib/localDateYmd';
import { bdeCallActivityPath } from '../lib/routes';
import { type ValidationErrors, validateMailRoutingList } from '../api/validation';
import { getApiErrorInfo, isAuthRedirectError } from '../api/error';

type TargetSortKey = 'bde_name' | 'email' | 'daily' | 'weekly';
type BdeUserOption = { key: string; value: string; name: string; email: string };

function BdeUserSelect(props: {
  options: BdeUserOption[];
  valueKey: string;
  onChange: (key: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}) {
  const { options, valueKey, onChange, disabled, hasError } = props;
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (btnRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('touchstart', onDoc, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('touchstart', onDoc);
    };
  }, [open]);

  const selected = options.find((o) => o.key === valueKey) ?? null;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        className={[
          'w-full min-h-11 px-4 py-2 rounded-2xl bg-white border shadow-sm',
          'flex items-center justify-between gap-3 text-left',
          'transition-all outline-none focus-visible:ring-4 focus-visible:ring-primary/10',
          hasError ? 'border-rose-300 focus-visible:ring-rose-200/40' : 'border-slate-200 hover:bg-slate-50',
          disabled ? 'opacity-60 cursor-not-allowed' : '',
        ].join(' ')}
        onClick={() => (!disabled ? setOpen((v) => !v) : undefined)}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
      >
        <div className="min-w-0">
          {selected ? (
            <>
              <div className="text-sm font-medium text-on-surface truncate">{selected.name}</div>
              <div className="text-xs font-semibold text-slate-500 truncate">{selected.email}</div>
            </>
          ) : (
            <div className="text-sm font-medium text-slate-500">Select user…</div>
          )}
        </div>
        <ChevronDown
          size={18}
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && !disabled && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label="Select BDE user"
          className="absolute mt-2 w-full rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden z-20"
        >
          <div className="max-h-72 overflow-y-auto overscroll-contain">
            {options.map((opt) => {
              const active = opt.key === valueKey;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.key);
                    setOpen(false);
                  }}
                  className={[
                    'w-full text-left px-4 py-3 transition-colors',
                    active ? 'bg-primary text-white' : 'text-slate-800 hover:bg-slate-50',
                  ].join(' ')}
                >
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${active ? 'text-white' : 'text-on-surface'} truncate`}>
                      {opt.name}
                    </div>
                    <div className={`text-xs font-semibold ${active ? 'text-white/80' : 'text-slate-500'} truncate`}>
                      {opt.email}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface TargetManagementProps {
  callCounts: CallCount[];
  allCallTargets?: CallCount[];
  searchQuery?: string;
  isLoading: boolean;
  onRefresh?: () => Promise<void>;
  onCreate: (input: CallCountCreate) => Promise<void>;
  onUpdate: (id: number, input: CallCountUpdate) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onUpdateUserMailRouting?: (userId: number, input: { email_to?: string | null; email_cc?: string | null }) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  bdeNameOptions?: BdeUserOption[];
  canManage?: boolean;
  showPagination?: boolean;
  title?: string;
  subtitle?: string;
  userEmailByName?: Record<string, string>;
  userExtensionByName?: Record<string, string>;
  userEmailToByName?: Record<string, string>;
  userEmailCcByName?: Record<string, string>;
  userIdByName?: Record<string, number>;
  userIdByEmail?: Record<string, number>;
  onGoToUsers?: () => void;
}

type Mode = { type: 'create' } | { type: 'edit'; row: CallCount };

function wantMailFromRow(row: CallCount): boolean {
  return row.want_mail !== false;
}

function wantMailWeeklyFromRow(row: CallCount): boolean {
  return row.want_mail_weekly !== false;
}

function wantMailDailyFromRow(row: CallCount): boolean {
  return row.want_mail_daily !== false;
}

type TargetFormState = Omit<CallCountCreate, 'daily_calls' | 'weekly_calls'> & {
  daily_calls: number | '';
  weekly_calls: number | '';
};

type InlineEditCell =
  | { rowId: number; field: 'daily_calls' | 'weekly_calls' | 'email_to' | 'email_cc'; value: string }

function normalizeMailRoutingInput(raw: string): string {
  return raw
    .split(/[\n\r,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
}

function WantMailSwitch(props: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  id?: string;
}) {
  const { checked, onChange, disabled, id } = props;
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={[
        'relative inline-flex items-center shrink-0 rounded-full border transition-colors duration-200',
        'h-6 w-11',
        'outline-none focus-visible:ring-4 focus-visible:ring-primary/20',
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
        checked
          ? 'bg-primary border-primary hover:bg-primary-hover'
          : 'bg-slate-300 border-slate-400 hover:bg-slate-400',
      ].join(' ')}
    >
      <span
        className={[
          'pointer-events-none absolute left-0.5 top-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-transform duration-200',
          'h-5 w-5',
          checked ? 'translate-x-5' : 'translate-x-0',
        ].join(' ')}
        aria-hidden="true"
      />
    </button>
  );
}

type EditableCellAlign = 'start' | 'center' | 'end';

function InlineEditableCell(props: {
  canEdit: boolean;
  isEditing: boolean;
  isSaving: boolean;
  display: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  onOpen: () => void;
  onSave: () => void | Promise<void>;
  onCancel: () => void;
  inputMode: 'number' | 'text';
  inputMin?: number;
  inputPlaceholder?: string;
  align: EditableCellAlign;
  ariaLabel: string;
  displayClassName?: string;
  /** Long text wraps to multiple lines instead of truncating (text mode only). */
  multiline?: boolean;
}) {
  const {
    canEdit,
    isEditing,
    isSaving,
    display,
    value,
    onChange,
    onOpen,
    onSave,
    onCancel,
    inputMode,
    inputMin,
    inputPlaceholder,
    align,
    ariaLabel,
    displayClassName,
    multiline = false,
  } = props;

  const rowAlign = align === 'center' ? 'justify-center' : align === 'end' ? 'justify-end' : 'justify-start';
  const textAlign = align === 'center' ? 'text-center' : align === 'end' ? 'text-right' : 'text-left';
  const inputAlign = align === 'center' ? 'text-center' : align === 'end' ? 'text-right' : 'text-left';
  const readOnlyAlign = align === 'center' ? 'text-center flex justify-center' : align === 'end' ? 'text-right' : 'text-left';
  const numberNoSpin = '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [numberPopoverPos, setNumberPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const [numberFloatOwner, setNumberFloatOwner] = useState(false);
  const isNumberEditing = isEditing && inputMode === 'number';

  useLayoutEffect(() => {
    if (!isNumberEditing) {
      setNumberFloatOwner(false);
      setNumberPopoverPos(null);
      return;
    }
    const place = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const visible =
        anchor.offsetParent !== null && Number.isFinite(r.width) && Number.isFinite(r.height) && r.width >= 2 && r.height >= 2;
      if (!visible) {
        setNumberFloatOwner(false);
        setNumberPopoverPos(null);
        return;
      }
      setNumberFloatOwner(true);
      setNumberPopoverPos({
        top: r.bottom + 8,
        left: r.left + r.width / 2,
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [isNumberEditing, value]);

  useEffect(() => {
    if (!isNumberEditing || !numberFloatOwner) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (popoverRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onCancel();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [isNumberEditing, numberFloatOwner, onCancel]);

  useEffect(() => {
    if (!isNumberEditing || !numberFloatOwner) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isNumberEditing, numberFloatOwner, onCancel]);

  const numberPopover =
    isNumberEditing &&
    numberFloatOwner &&
    numberPopoverPos &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        ref={popoverRef}
        role="dialog"
        aria-label={ariaLabel}
        className="fixed z-[500] flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl ring-2 ring-primary/15"
        style={{
          top: numberPopoverPos.top,
          left: numberPopoverPos.left,
          transform: 'translateX(-50%)',
        }}
      >
        <input
          type="number"
          className={[
            'h-9 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-center text-sm font-normal tabular-nums text-slate-900 outline-none',
            'focus:border-primary/40 focus:ring-2 focus:ring-primary/15',
            numberNoSpin,
          ].join(' ')}
          autoFocus
          value={value}
          min={inputMin}
          placeholder={inputPlaceholder}
          onChange={(e) => onChange(e.target.value)}
          disabled={isSaving}
          aria-label={ariaLabel}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void onSave();
            if (e.key === 'Escape') onCancel();
          }}
        />
        <button
          type="button"
          className="icon-btn shrink-0 rounded-lg p-2"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onCancel}
          disabled={isSaving}
          aria-label="Cancel edit"
        >
          <X size={16} />
        </button>
        <button
          type="button"
          className="icon-btn shrink-0 rounded-lg p-2 text-[#00355f] hover:text-[#002a4d]"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void onSave()}
          disabled={isSaving}
          aria-label="Save"
        >
          {isSaving ? <Spinner size={16} label="Saving…" /> : <Check size={16} strokeWidth={2.5} />}
        </button>
      </div>,
      document.body,
    );

  return (
    <div className={['min-w-0', align === 'center' ? 'flex justify-center' : ''].filter(Boolean).join(' ')}>
      {isEditing ? (
        inputMode === 'number' ? (
          <>
            <div
              ref={anchorRef}
              className={[
                numberFloatOwner
                  ? 'inline-flex h-9 min-w-[3.5rem] items-center justify-center rounded-lg border border-dashed border-primary/35 bg-primary/[0.06] px-2 text-xs font-normal tabular-nums text-primary/80'
                  : 'inline-flex min-h-9 min-w-[3rem] items-center justify-center text-sm font-normal tabular-nums text-slate-700',
              ].join(' ')}
              aria-hidden
            >
              {value || '—'}
            </div>
            {numberPopover}
          </>
        ) : (
          <div
            className={[
              'flex w-full min-w-0 flex-col gap-1.5 rounded-xl border border-primary/20 bg-white p-2 shadow-md ring-2 ring-primary/10',
              align === 'end' ? 'ml-auto' : '',
            ].join(' ')}
          >
            {multiline ? (
              <textarea
                className={[
                  'input min-h-[3.25rem] resize-y px-2.5 py-2 text-sm min-w-0 w-full leading-snug [overflow-wrap:anywhere]',
                  inputAlign,
                ].join(' ')}
                autoFocus
                rows={2}
                value={value}
                placeholder={inputPlaceholder}
                onChange={(e) => onChange(e.target.value)}
                disabled={isSaving}
                aria-label={ariaLabel}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onCancel();
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void onSave();
                }}
              />
            ) : (
              <input
                type="text"
                className={['input h-9 px-2.5 py-1 text-sm min-w-0 w-full', inputAlign].join(' ')}
                autoFocus
                value={value}
                placeholder={inputPlaceholder}
                onChange={(e) => onChange(e.target.value)}
                disabled={isSaving}
                aria-label={ariaLabel}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void onSave();
                  if (e.key === 'Escape') onCancel();
                }}
              />
            )}
            <div className="flex items-center justify-end gap-0.5">
              <button
                type="button"
                className="icon-btn rounded-lg p-1.5"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onCancel}
                disabled={isSaving}
                aria-label="Cancel edit"
              >
                <X size={15} />
              </button>
              <button
                type="button"
                className="icon-btn rounded-lg p-1.5 text-[#00355f] hover:text-[#002a4d]"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void onSave()}
                disabled={isSaving}
                aria-label="Save"
              >
                {isSaving ? <Spinner size={15} label="Saving…" /> : <Check size={15} strokeWidth={2.5} />}
              </button>
            </div>
          </div>
        )
      ) : !canEdit ? (
        <div
          className={[
            'w-full min-h-10 py-1.5 text-slate-800',
            readOnlyAlign,
            inputMode === 'number' ? 'tabular-nums' : 'min-w-0 break-words',
            inputMode === 'text' && multiline ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : '',
          ].join(' ')}
        >
          {displayClassName ? (
            <span
              className={[
                displayClassName,
                inputMode === 'text' ? 'min-w-0 block max-w-full' : '',
                inputMode === 'text' && multiline ? '[overflow-wrap:anywhere] break-words leading-snug whitespace-pre-wrap' : '',
              ]
                .join(' ')
                .trim()}
            >
              {display}
            </span>
          ) : (
            display
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          title="Click to edit"
          className={[
            'group w-full min-h-10 min-w-[3.25rem] rounded-xl border transition-all outline-none',
            'focus-visible:ring-2 focus-visible:ring-[#00355f]/20',
            inputMode === 'number'
              ? 'border-slate-200 bg-white shadow-sm hover:border-[#00355f]/30 hover:bg-slate-50'
              : 'border-slate-200/90 bg-white/90 shadow-sm hover:border-[#00355f]/25 hover:bg-white',
            rowAlign,
            inputMode === 'text' && multiline
              ? 'inline-flex items-start gap-2 px-2.5 py-2 cursor-pointer text-left'
              : 'inline-flex items-center gap-1.5 px-2.5 py-2 cursor-pointer',
          ].join(' ')}
        >
          <span
            className={[
              'min-w-0 flex-1 font-inherit',
              inputMode === 'number' ? 'whitespace-nowrap' : '',
              inputMode === 'text' && multiline
                ? 'whitespace-pre-wrap break-words text-left [overflow-wrap:anywhere] leading-snug'
                : inputMode === 'text'
                  ? 'truncate'
                  : '',
              inputMode === 'text' && !multiline ? textAlign : inputMode === 'number' ? textAlign : '',
              displayClassName ?? '',
            ]
              .join(' ')
              .trim()}
          >
            {display}
          </span>
          <Pencil
            className={[
              'shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80',
              inputMode === 'text' && multiline ? 'mt-0.5' : '',
            ].join(' ')}
            size={13}
            strokeWidth={2}
            aria-hidden
          />
        </button>
      )}
    </div>
  );
}

export const TargetManagement = ({
  callCounts,
  allCallTargets,
  searchQuery = '',
  isLoading,
  onCreate,
  onUpdate,
  onDelete,
  onUpdateUserMailRouting,
  showToast,
  bdeNameOptions,
  canManage = true,
  showPagination = true,
  title = 'Call Targets',
  subtitle = 'Create, edit, and delete call targets.',
  userEmailByName,
  userExtensionByName,
  userEmailToByName,
  userEmailCcByName,
  userIdByName,
  userIdByEmail,
  onGoToUsers,
}: TargetManagementProps) => {
  const [mode, setMode] = useState<Mode | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [validation, setValidation] = useState<ValidationErrors | null>(null);
  const [wantMailSaving, setWantMailSaving] = useState<Record<number, boolean>>({});
  const [wantMailWeeklySaving, setWantMailWeeklySaving] = useState<Record<number, boolean>>({});
  const [wantMailDailySaving, setWantMailDailySaving] = useState<Record<number, boolean>>({});
  const [inlineEdit, setInlineEdit] = useState<InlineEditCell | null>(null);
  const [inlineSavingKey, setInlineSavingKey] = useState<string | null>(null);
  const [modalMail, setModalMail] = useState<{ email_to: string; email_cc: string }>({ email_to: '', email_cc: '' });
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(50);
  const [sort, setSort] = useState<SortState<TargetSortKey>>(null);

  const initialForm = useMemo(() => {
    if (!mode) return null;
    if (mode.type === 'create')
      return { bde_name: '', daily_calls: '', weekly_calls: '' } satisfies TargetFormState;
    return {
      bde_name: mode.row.bde_name,
      daily_calls: mode.row.daily_calls,
      weekly_calls: mode.row.weekly_calls,
    } satisfies TargetFormState;
  }, [mode]);

  const [form, setForm] = useState<TargetFormState | null>(null);
  const [bdeSelectedKey, setBdeSelectedKey] = useState('');

  const rowsForExistingBdeNames = allCallTargets ?? callCounts;
  const normalizedExistingBdeNames = useMemo(() => {
    const set = new Set<string>();
    for (const row of rowsForExistingBdeNames) {
      const key = row.bde_name.trim().toLowerCase();
      if (key) set.add(key);
    }
    return set;
  }, [rowsForExistingBdeNames]);

  useEffect(() => {
    setForm(initialForm);
    setValidation(null);
  }, [initialForm]);

  useEffect(() => {
    if (!mode) {
      setModalMail({ email_to: '', email_cc: '' });
      return;
    }
    if (mode.type === 'edit') {
      const key = normKey(mode.row.bde_name);
      setModalMail({
        email_to: (userEmailToByName?.[key] ?? '').toString(),
        email_cc: (userEmailCcByName?.[key] ?? '').toString(),
      });
      return;
    }
    // create: pre-fill from selected user’s saved routing (same as opening edit for that user)
    const name = form?.bde_name?.trim() ?? '';
    if (!name) {
      setModalMail({ email_to: '', email_cc: '' });
      return;
    }
    const key = normKey(name);
    setModalMail({
      email_to: (userEmailToByName?.[key] ?? '').toString(),
      email_cc: (userEmailCcByName?.[key] ?? '').toString(),
    });
  }, [mode, form?.bde_name, userEmailToByName, userEmailCcByName]);

  useEffect(() => {
    setOffset(0);
  }, [callCounts.length, limit, searchQuery, sort]);

  useEffect(() => {
    if (!bdeNameOptions?.length || !form) return;
    const match = bdeNameOptions.find((o) => o.value === form.bde_name) ?? null;
    setBdeSelectedKey(match?.key ?? '');
  }, [bdeNameOptions, form?.bde_name]);

  const close = () => {
    setMode(null);
    setValidation(null);
  };

  const normKey = (v: string) => v.trim().toLowerCase();

  const toggleWantMail = async (row: CallCount) => {
    if (!canManage) return;
    const next = !wantMailFromRow(row);
    setWantMailSaving((prev) => ({ ...prev, [row.id]: true }));
    try {
      const payload: CallCountUpdate = next
        ? {
          want_mail: true,
          ...(!wantMailWeeklyFromRow(row) && !wantMailDailyFromRow(row)
            ? { want_mail_weekly: true, want_mail_daily: true }
            : {}),
        }
        : { want_mail: false, want_mail_weekly: false, want_mail_daily: false };
      await onUpdate(row.id, payload);
      showToast('Want mail updated successfully.');
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to update want mail.').message), 'error');
    } finally {
      setWantMailSaving((prev) => {
        const nextState = { ...prev };
        delete nextState[row.id];
        return nextState;
      });
    }
  };

  const toggleWantMailWeekly = async (row: CallCount) => {
    if (!canManage) return;
    const next = !wantMailWeeklyFromRow(row);
    setWantMailWeeklySaving((prev) => ({ ...prev, [row.id]: true }));
    try {
      const payload: CallCountUpdate = { want_mail_weekly: next };
      if (next) payload.want_mail = true;
      else if (!wantMailDailyFromRow(row)) payload.want_mail = false;
      await onUpdate(row.id, payload);
      showToast('Weekly mail preference updated successfully.');
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to update weekly mail preference.').message), 'error');
    } finally {
      setWantMailWeeklySaving((prev) => {
        const nextState = { ...prev };
        delete nextState[row.id];
        return nextState;
      });
    }
  };

  const toggleWantMailDaily = async (row: CallCount) => {
    if (!canManage) return;
    const next = !wantMailDailyFromRow(row);
    setWantMailDailySaving((prev) => ({ ...prev, [row.id]: true }));
    try {
      const payload: CallCountUpdate = { want_mail_daily: next };
      if (next) payload.want_mail = true;
      else if (!wantMailWeeklyFromRow(row)) payload.want_mail = false;
      await onUpdate(row.id, payload);
      showToast('Daily mail preference updated successfully.');
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to update daily mail preference.').message), 'error');
    } finally {
      setWantMailDailySaving((prev) => {
        const nextState = { ...prev };
        delete nextState[row.id];
        return nextState;
      });
    }
  };

  const getFieldError = (field: keyof ValidationErrors['fieldErrors']): string | null => {
    const messages = validation?.fieldErrors?.[field];
    if (!messages?.length) return null;
    return messages[0];
  };

  const validateForm = (nextForm: CallCountCreate): ValidationErrors | null => {
    const fieldErrors: ValidationErrors['fieldErrors'] = {};
    const formErrors: string[] = [];

    const name = nextForm.bde_name.trim();
    if (!name) fieldErrors.bde_name = ['BDE name is required.'];
    else if (name.length < 1) fieldErrors.bde_name = ['BDE name must be at least 1 character.'];

    if (!Number.isFinite(nextForm.daily_calls)) fieldErrors.daily_calls = ['Daily calls must be a valid number.'];
    else if (nextForm.daily_calls < 0) fieldErrors.daily_calls = ['Daily calls must be 0 or greater.'];

    if (!Number.isFinite(nextForm.weekly_calls)) fieldErrors.weekly_calls = ['Weekly calls must be a valid number.'];
    else if (nextForm.weekly_calls < 0) fieldErrors.weekly_calls = ['Weekly calls must be 0 or greater.'];

    if (
      Number.isFinite(nextForm.daily_calls) &&
      Number.isFinite(nextForm.weekly_calls) &&
      nextForm.weekly_calls < nextForm.daily_calls
    ) {
      formErrors.push('Weekly calls should be greater than or equal to daily calls.');
    }

    if (Object.keys(fieldErrors).length || formErrors.length) return { fieldErrors, formErrors };
    return null;
  };

  const getValidationToastMessage = (v: ValidationErrors): string => {
    for (const messages of Object.values(v.fieldErrors)) {
      if (messages?.length) return messages[0];
    }
    if (v.formErrors.length) return v.formErrors[0];
    return 'Validation failed.';
  };

  const mapServerErrorToValidation = (message: string): ValidationErrors | null => {
    const lower = message.toLowerCase();
    const fieldErrors: ValidationErrors['fieldErrors'] = {};
    if (lower.includes('bde') || lower.includes('name')) {
      fieldErrors.bde_name = [message];
    }
    if (lower.includes('daily')) {
      fieldErrors.daily_calls = [message];
    }
    if (lower.includes('weekly')) {
      fieldErrors.weekly_calls = [message];
    }
    if (!Object.keys(fieldErrors).length) return null;
    return { fieldErrors, formErrors: [message] };
  };

  const submit = async () => {
    if (!mode || !form) return;
    if (form.daily_calls === '' || form.weekly_calls === '') {
      const fieldErrors: ValidationErrors['fieldErrors'] = {};
      if (form.daily_calls === '') fieldErrors.daily_calls = ['Daily calls is required.'];
      if (form.weekly_calls === '') fieldErrors.weekly_calls = ['Weekly calls is required.'];
      setValidation({ fieldErrors, formErrors: [] });
      return;
    }
    const normalizedForm: CallCountCreate = {
      bde_name: form.bde_name.trim(),
      daily_calls: Number(form.daily_calls),
      weekly_calls: Number(form.weekly_calls),
    };
    const clientValidation = validateForm(normalizedForm);
    if (clientValidation) {
      setValidation(clientValidation);
      return;
    }
    setIsSaving(true);
    setValidation(null);
    try {
      if (mode.type === 'create') {
        await onCreate({
          ...normalizedForm,
          want_mail: true,
          want_mail_weekly: true,
          want_mail_daily: true,
        });
        const createdUserId = getUserIdForBdeName(normalizedForm.bde_name);
        if (createdUserId && onUpdateUserMailRouting) {
          const nextTo = modalMail.email_to.trim();
          const nextCc = modalMail.email_cc.trim();
          const currentKey = normKey(normalizedForm.bde_name);
          const currentTo = (userEmailToByName?.[currentKey] ?? '').toString().trim();
          const currentCc = (userEmailCcByName?.[currentKey] ?? '').toString().trim();
          const patch: { email_to?: string | null; email_cc?: string | null } = {};
          if (nextTo !== currentTo) patch.email_to = nextTo;
          if (nextCc !== currentCc) patch.email_cc = nextCc;
          if (Object.keys(patch).length) {
            await onUpdateUserMailRouting(createdUserId, patch);
          }
        }
        showToast('Call target created successfully.');
      } else {
        await onUpdate(mode.row.id, {
          bde_name: normalizedForm.bde_name,
          daily_calls: normalizedForm.daily_calls,
          weekly_calls: normalizedForm.weekly_calls,
        });

        const userId = getUserIdForRow(mode.row);
        if (userId && onUpdateUserMailRouting) {
          const nextTo = modalMail.email_to.trim();
          const nextCc = modalMail.email_cc.trim();
          const currentKey = normKey(mode.row.bde_name);
          const currentTo = (userEmailToByName?.[currentKey] ?? '').toString().trim();
          const currentCc = (userEmailCcByName?.[currentKey] ?? '').toString().trim();
          const patch: { email_to?: string | null; email_cc?: string | null } = {};
          if (nextTo !== currentTo) patch.email_to = nextTo;
          if (nextCc !== currentCc) patch.email_cc = nextCc;
          if (Object.keys(patch).length) {
            await onUpdateUserMailRouting(userId, patch);
          }
        }

        showToast('Call target updated successfully.');
      }
      close();
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      const info = getApiErrorInfo(e, 'Request failed.');
      if (info.validation) {
        setValidation(info.validation);
      }
      else {
        const message = firstMessageLine(info.message);
        const mappedValidation = mapServerErrorToValidation(message);
        if (mappedValidation) {
          setValidation(mappedValidation);
        } else {
          showToast(message, 'error');
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const sortedCallCounts = useMemo(() => {
    // Default ordering: show most recently created call targets first.
    if (!sort) {
      const msFor = (v: string) => {
        const ms = Date.parse(v || '');
        return Number.isFinite(ms) ? ms : -Infinity;
      };
      return [...callCounts].sort((a, b) => msFor(b.created_at) - msFor(a.created_at));
    }

    return sortRows(callCounts, sort, (row) => {
      switch (sort?.key) {
        case 'bde_name':
          return row.bde_name;
        case 'email':
          return userEmailByName?.[row.bde_name.trim().toLowerCase()] ?? '';
        case 'daily':
          return row.daily_calls;
        case 'weekly':
          return row.weekly_calls;
        default:
          return '';
      }
    });
  }, [callCounts, sort, userEmailByName]);

  const total = sortedCallCounts.length;
  const pagedCallCounts = useMemo(
    () => (showPagination ? sortedCallCounts.slice(offset, offset + limit) : sortedCallCounts),
    [sortedCallCounts, offset, limit, showPagination],
  );

  const emptyLabel = searchQuery.trim() ? 'No records found.' : 'No call targets found.';

  const modalBdeOptions = useMemo(() => {
    if (!bdeNameOptions?.length) return undefined;
    if (!mode) return bdeNameOptions;
    if (mode.type === 'edit') {
      const currentKey = mode.row.bde_name.trim().toLowerCase();
      return bdeNameOptions.filter((opt) => {
        const key = opt.value.trim().toLowerCase();
        if (!key) return false;
        if (key === currentKey) return true;
        return !normalizedExistingBdeNames.has(key);
      });
    }
    // Create mode: only users who do not already have a call target.
    return bdeNameOptions.filter((opt) => {
      const key = opt.value.trim().toLowerCase();
      if (!key) return false;
      return !normalizedExistingBdeNames.has(key);
    });
  }, [bdeNameOptions, mode, normalizedExistingBdeNames]);

  const isCreateMode = mode?.type === 'create';
  const noUsersLeftToAdd = isCreateMode && !!bdeNameOptions?.length && !modalBdeOptions?.length;

  const getEmailForName = (name: string) => {
    const key = name.trim().toLowerCase();
    if (!key) return '';
    return userEmailByName?.[key] ?? '';
  };

  const getExtensionForName = (name: string) => {
    const key = normKey(name);
    if (!key) return '';
    return displayMailRouting(userExtensionByName?.[key]);
  };

  const getEmailToForName = (name: string) => {
    const key = normKey(name);
    if (!key) return '';
    return displayMailRouting(userEmailToByName?.[key]);
  };

  const getEmailCcForName = (name: string) => {
    const key = normKey(name);
    if (!key) return '';
    return displayMailRouting(userEmailCcByName?.[key]);
  };

  const getUserIdForRow = (row: CallCount): number | null => {
    const byRow = Number(row.bde_user_id);
    if (Number.isFinite(byRow) && byRow > 0) return byRow;
    const key = normKey(row.bde_name);
    const byName = userIdByName?.[key];
    if (Number.isFinite(byName) && (byName ?? 0) > 0) return Number(byName);
    const email = (userEmailByName?.[key] ?? '').toString().trim().toLowerCase();
    const byEmail = email ? userIdByEmail?.[email] : undefined;
    return Number.isFinite(byEmail) && (byEmail ?? 0) > 0 ? Number(byEmail) : null;
  };

  const getUserIdForBdeName = (bdeName: string): number | null => {
    const key = normKey(bdeName);
    if (!key) return null;
    const byName = userIdByName?.[key];
    if (Number.isFinite(byName) && (byName ?? 0) > 0) return Number(byName);
    const email = (userEmailByName?.[key] ?? '').toString().trim().toLowerCase();
    const byEmail = email ? userIdByEmail?.[email] : undefined;
    return Number.isFinite(byEmail) && (byEmail ?? 0) > 0 ? Number(byEmail) : null;
  };

  const startInlineEdit = (cell: InlineEditCell) => {
    if (!canManage) return;
    if (inlineSavingKey) return;
    setInlineEdit(cell);
  };

  const cancelInlineEdit = () => {
    setInlineEdit(null);
  };

  const saveInlineEdit = async () => {
    if (!inlineEdit) return;
    const key = `${inlineEdit.rowId}:${inlineEdit.field}`;
    const row = callCounts.find((r) => r.id === inlineEdit.rowId) ?? null;
    if (!row) {
      setInlineEdit(null);
      return;
    }

    if (inlineEdit.field === 'daily_calls') {
      const n = Number(inlineEdit.value);
      if (Number.isFinite(n) && n === row.daily_calls) {
        setInlineEdit(null);
        return;
      }
    } else if (inlineEdit.field === 'weekly_calls') {
      const n = Number(inlineEdit.value);
      if (Number.isFinite(n) && n === row.weekly_calls) {
        setInlineEdit(null);
        return;
      }
    } else if (inlineEdit.field === 'email_to' || inlineEdit.field === 'email_cc') {
      const nk = normKey(row.bde_name);
      const current =
        inlineEdit.field === 'email_to'
          ? (userEmailToByName?.[nk] ?? '').toString().trim()
          : (userEmailCcByName?.[nk] ?? '').toString().trim();
      if (normalizeMailRoutingInput(inlineEdit.value) === normalizeMailRoutingInput(current)) {
        setInlineEdit(null);
        return;
      }
      const routingLabel = inlineEdit.field === 'email_to' ? 'Email to' : 'Email CC';
      const mailErr = validateMailRoutingList(routingLabel, inlineEdit.value);
      if (mailErr) {
        showToast(firstMessageLine(mailErr), 'error');
        return;
      }
    }

    setInlineSavingKey(key);
    try {
      if (inlineEdit.field === 'daily_calls' || inlineEdit.field === 'weekly_calls') {
        const n = Number(inlineEdit.value);
        if (!Number.isFinite(n) || n < 0) {
          showToast('Value must be a number (0 or greater).', 'error');
          return;
        }
        await onUpdate(inlineEdit.rowId, { [inlineEdit.field]: n } as CallCountUpdate);
        showToast('Call target updated successfully.');
        setInlineEdit(null);
        return;
      }

      if (inlineEdit.field === 'email_to' || inlineEdit.field === 'email_cc') {
        const userId = getUserIdForRow(row);
        if (!userId || !onUpdateUserMailRouting) {
          showToast('User routing update is not available for this row.', 'error');
          return;
        }
        await onUpdateUserMailRouting(userId, { [inlineEdit.field]: normalizeMailRoutingInput(inlineEdit.value) });
        showToast('Email routing updated successfully.');
        setInlineEdit(null);
        return;
      }
    } catch (e) {
      if (isAuthRedirectError(e)) return;
      showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to save changes.').message), 'error');
    } finally {
      setInlineSavingKey((prev) => (prev === key ? null : prev));
    }
  };

  return (
    <div className="page-shell min-w-0 max-w-full">
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          canManage ? (
            <button
              type="button"
              onClick={() => {
                if (!bdeNameOptions?.length || isLoading) return;
                setMode({ type: 'create' });
              }}
              className="btn btn-lg btn-primary w-full sm:w-auto"
              disabled={!bdeNameOptions?.length || isLoading}
            >
              <Plus size={18} />
              Add Call Target
            </button>
          ) : null
        }
      />

      {/* Mobile + desktop list (single card; pagination footer below) */}
      <div className="page-panel min-w-0 max-w-full overflow-hidden" aria-busy={isLoading}>
        <div className="md:hidden space-y-3 p-4 sm:p-5 border-b border-border md:border-b-0 bg-white">
          {isLoading ? (
            <div className="list-card-mobile page-lead">
              <span className="inline-flex items-center justify-center gap-3">
                <Spinner size={18} label="Loading…" />
                <span>Loading…</span>
              </span>
            </div>
          ) : pagedCallCounts.length ? (
            pagedCallCounts.map((row) => (
              <div key={row.id} className="list-card-mobile">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={(() => {
                        const userId = getUserIdForRow(row);
                        return userId ? bdeCallActivityPath(String(userId), { date: yesterdayYmdLocal() }) : '#';
                      })()}
                      className={[
                        'block font-medium break-words rounded-lg -m-1 p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25',
                        getUserIdForRow(row) ? 'text-primary hover:underline' : 'text-slate-500 pointer-events-none',
                      ].join(' ')}
                      aria-label={`Open call activity for ${row.bde_name}`}
                      title={getUserIdForRow(row) ? 'View call activity' : 'No user linked'}
                    >
                      {row.bde_name}
                    </Link>
                    <div className="text-xs font-semibold text-slate-500 max-w-full [overflow-wrap:anywhere] break-words leading-snug">
                      {getEmailForName(row.bde_name)}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 mt-1 space-y-1">
                      <div className="break-words [overflow-wrap:anywhere] leading-snug">
                        Ext: {getExtensionForName(row.bde_name)}
                      </div>
                      <div className="break-words whitespace-pre-wrap [overflow-wrap:anywhere] leading-snug">
                        Email to: {getEmailToForName(row.bde_name)}
                      </div>
                      <div className="break-words whitespace-pre-wrap [overflow-wrap:anywhere] leading-snug">
                        Email CC: {getEmailCcForName(row.bde_name)}
                      </div>
                    </div>
                  </div>
                  {canManage ? (
                    <div className="flex items-center gap-2">
                      <Link
                        to={(() => {
                          const userId = getUserIdForRow(row);
                          return userId ? bdeCallActivityPath(String(userId), { date: yesterdayYmdLocal() }) : '#';
                        })()}
                        className={[
                          'icon-btn',
                          getUserIdForRow(row) ? '' : 'opacity-50 pointer-events-none',
                        ].join(' ')}
                        aria-label={`View ${row.bde_name}`}
                        title={getUserIdForRow(row) ? 'View call activity' : 'No user linked'}
                      >
                        <Eye size={18} />
                      </Link>
                      <button
                        onClick={() => setMode({ type: 'edit', row })}
                        className="icon-btn"
                        aria-label={`Edit ${row.bde_name}`}
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={async () => {
                          if (!window.confirm(`Delete "${row.bde_name}"?`)) return;
                          try {
                            await onDelete(row.id);
                            showToast('Call target deleted successfully.');
                          } catch (e) {
                            if (isAuthRedirectError(e)) return;
                            showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to delete call target.').message), 'error');
                          }
                        }}
                        className="icon-btn icon-btn-danger"
                        aria-label={`Delete ${row.bde_name}`}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                    <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Daily</div>
                    {canManage ? (
                      <div className="mt-1.5 min-w-0">
                        <InlineEditableCell
                          canEdit={!inlineSavingKey}
                          isEditing={inlineEdit?.rowId === row.id && inlineEdit.field === 'daily_calls'}
                          isSaving={inlineSavingKey === `${row.id}:daily_calls`}
                          display={<span className="tabular-nums">{row.daily_calls}</span>}
                          displayClassName="text-2xl font-medium text-[#00355f]"
                          value={
                            inlineEdit?.rowId === row.id && inlineEdit.field === 'daily_calls'
                              ? inlineEdit.value
                              : String(row.daily_calls)
                          }
                          onChange={(v) => setInlineEdit({ rowId: row.id, field: 'daily_calls', value: v })}
                          onOpen={() => startInlineEdit({ rowId: row.id, field: 'daily_calls', value: String(row.daily_calls) })}
                          onSave={saveInlineEdit}
                          onCancel={cancelInlineEdit}
                          inputMode="number"
                          inputMin={0}
                          align="start"
                          ariaLabel={`Edit daily calls for ${row.bde_name}`}
                        />
                      </div>
                    ) : (
                      <div className="text-2xl font-medium text-primary mt-1 tabular-nums">{row.daily_calls}</div>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                    <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Weekly</div>
                    {canManage ? (
                      <div className="mt-1.5 min-w-0">
                        <InlineEditableCell
                          canEdit={!inlineSavingKey}
                          isEditing={inlineEdit?.rowId === row.id && inlineEdit.field === 'weekly_calls'}
                          isSaving={inlineSavingKey === `${row.id}:weekly_calls`}
                          display={<span className="tabular-nums">{row.weekly_calls}</span>}
                          displayClassName="text-2xl font-medium text-slate-800"
                          value={
                            inlineEdit?.rowId === row.id && inlineEdit.field === 'weekly_calls'
                              ? inlineEdit.value
                              : String(row.weekly_calls)
                          }
                          onChange={(v) => setInlineEdit({ rowId: row.id, field: 'weekly_calls', value: v })}
                          onOpen={() =>
                            startInlineEdit({ rowId: row.id, field: 'weekly_calls', value: String(row.weekly_calls) })
                          }
                          onSave={saveInlineEdit}
                          onCancel={cancelInlineEdit}
                          inputMode="number"
                          inputMin={0}
                          align="start"
                          ariaLabel={`Edit weekly calls for ${row.bde_name}`}
                        />
                      </div>
                    ) : (
                      <div className="text-2xl font-medium text-slate-800 mt-1 tabular-nums">{row.weekly_calls}</div>
                    )}
                  </div>
                  {canManage ? (
                    <div className="col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Want mail</div>
                      <WantMailSwitch
                        checked={wantMailFromRow(row)}
                        onChange={() => toggleWantMail(row)}
                        disabled={!!wantMailSaving[row.id]}
                      />
                    </div>
                  ) : null}
                  {canManage ? (
                    <div className="col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">want_mail_weekly</div>
                      <WantMailSwitch
                        checked={wantMailWeeklyFromRow(row)}
                        onChange={() => toggleWantMailWeekly(row)}
                        disabled={!!wantMailWeeklySaving[row.id]}
                      />
                    </div>
                  ) : null}
                  {canManage ? (
                    <div className="col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">want_mail_daily</div>
                      <WantMailSwitch
                        checked={wantMailDailyFromRow(row)}
                        onChange={() => toggleWantMailDaily(row)}
                        disabled={!!wantMailDailySaving[row.id]}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state">{emptyLabel}</div>
          )}
        </div>

        {/* Desktop table — fixed layout, full width, no horizontal scroll */}
        <div className="hidden min-w-0 md:block">
          <div className="data-table-container">
            <table className="data-table w-full min-w-0 table-fixed">
              <colgroup>
                {canManage ? (
                  <>
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '6%' }} />
                    <col style={{ width: '6%' }} />
                    <col style={{ width: '4%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '5%' }} />
                    <col style={{ width: '5%' }} />
                    <col style={{ width: '5%' }} />
                    <col style={{ width: '10%' }} />
                  </>
                ) : (
                  <>
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '18%' }} />
                  </>
                )}
              </colgroup>
              <thead>
                <tr className="data-thead-row">
                  <SortableTh
                    label="BDE name"
                    columnKey="bde_name"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th !px-2 !py-2 min-w-0"
                  />
                  <SortableTh
                    label="Email"
                    columnKey="email"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th !px-2 !py-2 min-w-0"
                  />
                  <SortableTh
                    label="Daily"
                    columnKey="daily"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th !px-1 !py-2 text-center min-w-0"
                    align="center"
                  />
                  <SortableTh
                    label="Weekly"
                    columnKey="weekly"
                    activeKey={sort?.key ?? null}
                    direction={sort?.dir ?? null}
                    onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                    className="data-th !px-1 !py-2 text-center min-w-0"
                    align="center"
                  />
                  <th scope="col" className="data-th !px-1 !py-2 text-center min-w-0">
                    Ext
                  </th>
                  <th scope="col" className="data-th !px-2 !py-2 min-w-0 whitespace-normal leading-tight">
                    Email to
                  </th>
                  <th scope="col" className="data-th !px-2 !py-2 min-w-0 whitespace-normal leading-tight">
                    Email CC
                  </th>
                  {canManage ? (
                    <th
                      scope="col"
                      className="data-th !px-1 !py-2 text-center min-w-0 whitespace-normal leading-tight text-[9px]"
                      title="Want mail notifications"
                    >
                      Want mail
                    </th>
                  ) : null}
                  {canManage ? (
                    <th
                      scope="col"
                      className="data-th !px-1.5 !py-2 text-center min-w-0 whitespace-normal leading-tight"
                      title="Weekly summary email"
                    >
                      Weekly mail
                    </th>
                  ) : null}
                  {canManage ? (
                    <th
                      scope="col"
                      className="data-th !px-1.5 !py-2 text-center min-w-0 whitespace-normal leading-tight !pr-0.5"
                      title="Daily summary email"
                    >
                      Daily mail
                    </th>
                  ) : null}
                  {canManage ? (
                    <th scope="col" className="data-th !py-2 text-center min-w-0 !pl-0.5 !pr-1">
                      Actions
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="data-tbody">
                {isLoading ? (
                  <tr>
                    <td colSpan={canManage ? 11 : 7} className="data-table-state-cell">
                      <span className="inline-flex items-center justify-center gap-3">
                        <Spinner size={18} label="Loading…" />
                        <span>Loading…</span>
                      </span>
                    </td>
                  </tr>
                ) : pagedCallCounts.length ? (
                  pagedCallCounts.map((row) => (
                    <tr key={row.id} className="data-tr">
                      <td className="data-td !px-2 !py-2 min-w-0">
                        <Link
                          to={(() => {
                            const userId = getUserIdForRow(row);
                            return userId ? bdeCallActivityPath(String(userId), { date: yesterdayYmdLocal() }) : '#';
                          })()}
                          className={[
                            'block break-words font-normal text-sm leading-snug hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 rounded-sm',
                            getUserIdForRow(row) ? 'text-primary' : 'text-slate-500 pointer-events-none',
                          ].join(' ')}
                          aria-label={`Open call activity for ${row.bde_name}`}
                          title={row.bde_name}
                        >
                          {row.bde_name}
                        </Link>
                      </td>
                      <td className="data-td !px-2 !py-2 min-w-0">
                        <span className="block break-words whitespace-pre-wrap text-xs font-medium text-slate-700 [overflow-wrap:anywhere] leading-snug">
                          {getEmailForName(row.bde_name)}
                        </span>
                      </td>
                      <td className="data-td !px-1 !py-2 min-w-0 text-center">
                        <InlineEditableCell
                          canEdit={canManage && !inlineSavingKey}
                          isEditing={inlineEdit?.rowId === row.id && inlineEdit.field === 'daily_calls'}
                          isSaving={inlineSavingKey === `${row.id}:daily_calls`}
                          display={
                            <span className="tabular-nums text-sm font-medium text-[#00355f]">{row.daily_calls}</span>
                          }
                          value={
                            inlineEdit?.rowId === row.id && inlineEdit.field === 'daily_calls'
                              ? inlineEdit.value
                              : String(row.daily_calls)
                          }
                          onChange={(v) => setInlineEdit({ rowId: row.id, field: 'daily_calls', value: v })}
                          onOpen={() => startInlineEdit({ rowId: row.id, field: 'daily_calls', value: String(row.daily_calls) })}
                          onSave={saveInlineEdit}
                          onCancel={cancelInlineEdit}
                          inputMode="number"
                          inputMin={0}
                          align="center"
                          ariaLabel={`Edit daily calls for ${row.bde_name}`}
                        />
                      </td>
                      <td className="data-td !px-1 !py-2 min-w-0 text-center">
                        <InlineEditableCell
                          canEdit={canManage && !inlineSavingKey}
                          isEditing={inlineEdit?.rowId === row.id && inlineEdit.field === 'weekly_calls'}
                          isSaving={inlineSavingKey === `${row.id}:weekly_calls`}
                          display={
                            <span className="tabular-nums text-sm font-normal text-slate-800">{row.weekly_calls}</span>
                          }
                          value={
                            inlineEdit?.rowId === row.id && inlineEdit.field === 'weekly_calls'
                              ? inlineEdit.value
                              : String(row.weekly_calls)
                          }
                          onChange={(v) => setInlineEdit({ rowId: row.id, field: 'weekly_calls', value: v })}
                          onOpen={() =>
                            startInlineEdit({ rowId: row.id, field: 'weekly_calls', value: String(row.weekly_calls) })
                          }
                          onSave={saveInlineEdit}
                          onCancel={cancelInlineEdit}
                          inputMode="number"
                          inputMin={0}
                          align="center"
                          ariaLabel={`Edit weekly calls for ${row.bde_name}`}
                        />
                      </td>
                      <td className="data-td !px-1 !py-2 min-w-0 text-center text-xs font-semibold tabular-nums text-slate-700 break-words">
                        {getExtensionForName(row.bde_name)}
                      </td>
                      <td className="data-td !px-2 !py-2 min-w-0 align-middle">
                        <InlineEditableCell
                          canEdit={!!(canManage && getUserIdForRow(row) && onUpdateUserMailRouting && !inlineSavingKey)}
                          isEditing={inlineEdit?.rowId === row.id && inlineEdit.field === 'email_to'}
                          isSaving={inlineSavingKey === `${row.id}:email_to`}
                          display={
                            <span className="block w-full text-left text-xs font-medium leading-snug text-slate-700 [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
                              {getEmailToForName(row.bde_name)}
                            </span>
                          }
                          value={
                            inlineEdit?.rowId === row.id && inlineEdit.field === 'email_to'
                              ? inlineEdit.value
                              : (userEmailToByName?.[normKey(row.bde_name)] ?? '').toString()
                          }
                          onChange={(v) => setInlineEdit({ rowId: row.id, field: 'email_to', value: v })}
                          onOpen={() =>
                            startInlineEdit({
                              rowId: row.id,
                              field: 'email_to',
                              value: (userEmailToByName?.[normKey(row.bde_name)] ?? '').toString(),
                            })
                          }
                          onSave={saveInlineEdit}
                          onCancel={cancelInlineEdit}
                          inputMode="text"
                          align="start"
                          ariaLabel={`Edit email To for ${row.bde_name}`}
                          multiline
                        />
                      </td>
                      <td className="data-td !px-2 !py-2 min-w-0 align-middle">
                        <InlineEditableCell
                          canEdit={!!(canManage && getUserIdForRow(row) && onUpdateUserMailRouting && !inlineSavingKey)}
                          isEditing={inlineEdit?.rowId === row.id && inlineEdit.field === 'email_cc'}
                          isSaving={inlineSavingKey === `${row.id}:email_cc`}
                          display={
                            <span className="block w-full text-left text-xs font-medium leading-snug text-slate-700 [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
                              {getEmailCcForName(row.bde_name)}
                            </span>
                          }
                          value={
                            inlineEdit?.rowId === row.id && inlineEdit.field === 'email_cc'
                              ? inlineEdit.value
                              : (userEmailCcByName?.[normKey(row.bde_name)] ?? '').toString()
                          }
                          onChange={(v) => setInlineEdit({ rowId: row.id, field: 'email_cc', value: v })}
                          onOpen={() =>
                            startInlineEdit({
                              rowId: row.id,
                              field: 'email_cc',
                              value: (userEmailCcByName?.[normKey(row.bde_name)] ?? '').toString(),
                            })
                          }
                          onSave={saveInlineEdit}
                          onCancel={cancelInlineEdit}
                          inputMode="text"
                          align="start"
                          ariaLabel={`Edit email CC for ${row.bde_name}`}
                          multiline
                        />
                      </td>
                      {canManage ? (
                        <td className="data-td !px-0.5 !py-2 min-w-0 text-center">
                          <div className="flex justify-center py-0.5 scale-90 origin-center">
                            <WantMailSwitch
                              checked={wantMailFromRow(row)}
                              onChange={() => toggleWantMail(row)}
                              disabled={!!wantMailSaving[row.id]}
                            />
                          </div>
                        </td>
                      ) : null}
                      {canManage ? (
                        <td className="data-td !px-1.5 !py-2 min-w-0 text-center">
                          <div className="flex justify-center py-0.5">
                            <WantMailSwitch
                              checked={wantMailWeeklyFromRow(row)}
                              onChange={() => toggleWantMailWeekly(row)}
                              disabled={!!wantMailWeeklySaving[row.id]}
                            />
                          </div>
                        </td>
                      ) : null}
                      {canManage ? (
                        <td className="data-td !px-1.5 !py-2 min-w-0 text-center !pr-0.5">
                          <div className="flex justify-center py-0.5">
                            <WantMailSwitch
                              checked={wantMailDailyFromRow(row)}
                              onChange={() => toggleWantMailDaily(row)}
                              disabled={!!wantMailDailySaving[row.id]}
                            />
                          </div>
                        </td>
                      ) : null}
                      {canManage ? (
                        <td className="data-td !py-2 min-w-0 text-center !pl-0.5 !pr-1">
                          <div className="flex items-center justify-center gap-px">
                            <Link
                              to={(() => {
                                const userId = getUserIdForRow(row);
                                return userId ? bdeCallActivityPath(String(userId), { date: yesterdayYmdLocal() }) : '#';
                              })()}
                              className={[
                                'icon-btn p-1',
                                getUserIdForRow(row) ? '' : 'opacity-50 pointer-events-none',
                              ].join(' ')}
                              aria-label={`View ${row.bde_name}`}
                              title={getUserIdForRow(row) ? 'View call activity' : 'No user linked'}
                            >
                              <Eye size={14} />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setMode({ type: 'edit', row })}
                              className="icon-btn p-1"
                              aria-label={`Edit ${row.bde_name}`}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Delete "${row.bde_name}"?`)) return;
                                try {
                                  await onDelete(row.id);
                                  showToast('Call target deleted successfully.');
                                } catch (e) {
                                  if (isAuthRedirectError(e)) return;
                                  showToast(firstMessageLine(getApiErrorInfo(e, 'Failed to delete call target.').message), 'error');
                                }
                              }}
                              className="icon-btn icon-btn-danger p-1"
                              aria-label={`Delete ${row.bde_name}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={canManage ? 11 : 7}
                      className="data-table-state-cell"
                      role="status"
                      aria-live="polite"
                    >
                      {emptyLabel}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showPagination && total > 0 ? (
          <PaginationBar
            offset={offset}
            limit={limit}
            onChangeOffset={setOffset}
            onChangeLimit={setLimit}
            totalCount={total}
            variant="tableFooter"
            rowsOptions={[50, 100, 150, 200]}
          />
        ) : null}
      </div>

      <Modal
        isOpen={!!mode && canManage}
        onClose={() => (!isSaving ? close() : undefined)}
        title={mode?.type === 'create' ? 'Add Call Target' : 'Edit Call Target'}
      >
        {noUsersLeftToAdd ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-slate-700">
              <div className="font-medium text-on-surface">All user targets have already been uploaded.</div>
              <div className="page-lead mt-1">
                To add a new call target, please add a new user first.
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => {
                  if (onGoToUsers) onGoToUsers();
                  close();
                }}
                className="btn btn-lg btn-primary w-full sm:w-auto flex-1"
                disabled={isSaving || !onGoToUsers}
                title={!onGoToUsers ? 'Navigation is not available here.' : undefined}
              >
                Go to Users
              </button>
              <button onClick={close} className="btn btn-lg btn-secondary w-full sm:w-auto flex-1" disabled={isSaving}>
                <span className="inline-flex items-center justify-center gap-2">
                  <X size={16} /> Close
                </span>
              </button>
            </div>
          </div>
        ) : form && (
          <div className="space-y-4">
            {validation?.formErrors?.length && validation.formErrors[0] !== getValidationToastMessage(validation) ? (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-700 text-sm font-semibold">
                {validation.formErrors[0]}
              </div>
            ) : null}
            <div className="space-y-1">
              {mode?.type === 'edit' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 uppercase tracking-wider" htmlFor="edit-call-target-bde-name">
                      BDE Name
                    </label>
                    <input
                      id="edit-call-target-bde-name"
                      type="text"
                      className="input"
                      value={form.bde_name}
                      disabled
                      readOnly
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 uppercase tracking-wider" htmlFor="edit-call-target-email">
                      Email
                    </label>
                    <input
                      id="edit-call-target-email"
                      type="text"
                      className="input"
                      value={getEmailForName(form.bde_name)}
                      disabled
                      readOnly
                    />
                  </div>
                </div>
              ) : modalBdeOptions?.length ? (
                <>
                  <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">BDE Name</label>
                  <BdeUserSelect
                    options={modalBdeOptions}
                    valueKey={bdeSelectedKey}
                    onChange={(key) => {
                      const opt = modalBdeOptions.find((o) => o.key === key) ?? null;
                      setBdeSelectedKey(key);
                      if (opt) {
                        setForm({ ...form, bde_name: opt.value });
                        setValidation((prev) => {
                          if (!prev) return prev;
                          const next = { ...prev, fieldErrors: { ...prev.fieldErrors } };
                          delete next.fieldErrors.bde_name;
                          return next;
                        });
                      }
                    }}
                    disabled={isSaving}
                    hasError={!!validation?.fieldErrors?.bde_name?.length}
                  />
                </>
              ) : (
                <>
                  <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">BDE Name</label>
                  <input
                    type="text"
                    className="input"
                    value=""
                    placeholder="Select user…"
                    disabled
                    readOnly
                  />
                </>
              )}
              {getFieldError('bde_name') ? (
                <p className="text-xs font-semibold text-rose-600">{getFieldError('bde_name')}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Daily Calls</label>
                <input
                  type="number"
                  className={`input ${validation?.fieldErrors?.daily_calls ? 'input-error' : ''}`}
                  value={form.daily_calls}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setForm({ ...form, daily_calls: raw === '' ? '' : Number(raw) });
                    setValidation((prev) => {
                      if (!prev) return prev;
                      const next = { ...prev, fieldErrors: { ...prev.fieldErrors } };
                      delete next.fieldErrors.daily_calls;
                      return next;
                    });
                  }}
                  disabled={isSaving}
                  min={0}
                />
                {getFieldError('daily_calls') ? (
                  <p className="text-xs font-semibold text-rose-600">{getFieldError('daily_calls')}</p>
                ) : null}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Weekly Calls</label>
                <input
                  type="number"
                  className={`input ${validation?.fieldErrors?.weekly_calls ? 'input-error' : ''}`}
                  value={form.weekly_calls}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setForm({ ...form, weekly_calls: raw === '' ? '' : Number(raw) });
                    setValidation((prev) => {
                      if (!prev) return prev;
                      const next = { ...prev, fieldErrors: { ...prev.fieldErrors } };
                      delete next.fieldErrors.weekly_calls;
                      return next;
                    });
                  }}
                  disabled={isSaving}
                  min={0}
                />
                {getFieldError('weekly_calls') ? (
                  <p className="text-xs font-semibold text-rose-600">{getFieldError('weekly_calls')}</p>
                ) : null}
              </div>
            </div>

            {mode?.type === 'edit' || mode?.type === 'create' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label
                    className="text-xs font-medium text-slate-500 uppercase tracking-wider"
                    htmlFor={mode.type === 'create' ? 'create-call-target-email-to' : 'edit-call-target-email-to'}
                  >
                    Email to
                  </label>
                  <input
                    id={mode.type === 'create' ? 'create-call-target-email-to' : 'edit-call-target-email-to'}
                    type="text"
                    className="input"
                    value={modalMail.email_to}
                    onChange={(e) => {
                      setModalMail((p) => ({ ...p, email_to: e.target.value }));
                    }}
                    disabled={
                      isSaving ||
                      !onUpdateUserMailRouting ||
                      (mode.type === 'edit'
                        ? !getUserIdForRow(mode.row)
                        : !getUserIdForBdeName(form.bde_name))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label
                    className="text-xs font-medium text-slate-500 uppercase tracking-wider"
                    htmlFor={mode.type === 'create' ? 'create-call-target-email-cc' : 'edit-call-target-email-cc'}
                  >
                    Email CC
                  </label>
                  <input
                    id={mode.type === 'create' ? 'create-call-target-email-cc' : 'edit-call-target-email-cc'}
                    type="text"
                    className="input"
                    value={modalMail.email_cc}
                    onChange={(e) => {
                      setModalMail((p) => ({ ...p, email_cc: e.target.value }));
                    }}
                    disabled={
                      isSaving ||
                      !onUpdateUserMailRouting ||
                      (mode.type === 'edit'
                        ? !getUserIdForRow(mode.row)
                        : !getUserIdForBdeName(form.bde_name))
                    }
                  />
                </div>
              </div>
            ) : null}

            <div className="sticky bottom-0 z-[1] -mx-4 mt-2 border-t border-slate-100 bg-white px-4 pb-0 pt-4 sm:-mx-6 sm:px-6 sm:pb-0 sm:pt-4 shadow-[0_-10px_30px_rgba(255,255,255,0.95)]">
              <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
                <button
                  onClick={close}
                  className="btn btn-lg btn-secondary w-full sm:w-auto flex-1"
                  disabled={isSaving}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <X size={16} /> Cancel
                  </span>
                </button>
                <button
                  onClick={submit}
                  className="btn btn-lg btn-primary w-full sm:w-auto flex-1"
                  disabled={isSaving}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    {isSaving ? <Spinner size={16} /> : <Save size={16} />}
                    {isSaving ? 'Saving…' : 'Save'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
