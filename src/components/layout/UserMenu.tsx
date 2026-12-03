'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Baby, BookOpen, FlowArrow, GearSix, Key, SignOut, UserSwitch, Warning } from '@phosphor-icons/react';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { showToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { AlertLogicModal, DataLogicModal } from '@/components/layout/HelpPanels';
import { UserInfoModal } from '@/components/layout/UserInfoModal';
import { ChangePasswordModal } from '@/components/layout/ChangePasswordModal';
import { ViewAsFlow } from '@/components/layout/ViewAsFlow';
import { AppearancePanel } from '@/components/settings/AppearancePanel';
import {
  applyBadgeDesignStyle,
  DEFAULT_BADGE_DESIGN_STYLE,
  isBadgeDesignStyle,
  readStoredBadgeDesignStyle,
  type BadgeDesignStyle,
} from '@/lib/badge-design';
import { cn } from '@/lib/utils';
import { trackFeatureUsage } from '@/lib/usage-tracking';
import type { UserRole } from '@/lib/auth-types';
import { UserAvatar } from '@/components/game/UserAvatar';

type AppearanceTheme = 'dark' | 'light';

const APPEARANCE_STORAGE_KEY = 'ttm-monitor.appearance-theme';

const ROLE_LABEL: Record<UserRole, string> = { SUPERADMIN: 'Superadmin', ADMIN: 'Admin', SUPERVISOR: 'Supervisor', USER: 'User' };

const THEME_OPTIONS = [
  { value: 'light', label: 'Light mode' },
  { value: 'dark', label: 'Dark mode' },
];

interface UserMenuProps {
  expanded: boolean;
  /** Permission-matrix features whose "Xem" is unticked for the current role — their entries
   * ('help_alert_logic', 'help_data_logic', 'product_docs') are left out of this menu. */
  hiddenFeatureKeys: ReadonlySet<string>;
}

interface CurrentUser {
  badgeDesignStyle?: BadgeDesignStyle;
  email: string;
  /** users.id, for the pet avatar. */
  id?: number;
  fullName: string;
  mustChangePassword?: boolean;
  role: UserRole;
  /** Present while a SUPERADMIN is in View as mode (the fields above are then the viewed user's). */
  isViewAs?: boolean;
}

function loadStoredTheme(): AppearanceTheme {
  try {
    return window.localStorage.getItem(APPEARANCE_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch (error) {
    console.warn('Unable to load the saved appearance preference.', error);
    return 'light';
  }
}

export function UserMenu({ expanded, hiddenFeatureKeys }: UserMenuProps) {
  const router = useRouter();
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [isUserInfoOpen, setIsUserInfoOpen] = React.useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = React.useState(false);
  const [isViewAsOpen, setIsViewAsOpen] = React.useState(false);
  const [isAlertLogicOpen, setIsAlertLogicOpen] = React.useState(false);
  const [isDataLogicOpen, setIsDataLogicOpen] = React.useState(false);
  const [hasLoadedPreference, setHasLoadedPreference] = React.useState(false);
  const [theme, setTheme] = React.useState<AppearanceTheme>('light');
  const [badgeDesign, setBadgeDesign] = React.useState<BadgeDesignStyle>(DEFAULT_BADGE_DESIGN_STYLE);
  const [user, setUser] = React.useState<CurrentUser | null>(null);
  // "Xem với User khác..": SUPERADMIN only — also while already in View as (then the real account is a SUPERADMIN), to switch user.
  const canViewAs = Boolean(user && (user.isViewAs || user.role === 'SUPERADMIN'));
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN' || user?.role === 'SUPERVISOR';
  const showAlertLogic = !hiddenFeatureKeys.has('help_alert_logic');
  const showDataLogic = isAdmin && !hiddenFeatureKeys.has('help_data_logic');
  const showProductDocs = !hiddenFeatureKeys.has('product_docs');

  React.useEffect(() => {
    void Promise.resolve().then(() => {
      setTheme(loadStoredTheme());
      const storedBadgeDesign = readStoredBadgeDesignStyle();
      setBadgeDesign(storedBadgeDesign);
      applyBadgeDesignStyle(storedBadgeDesign);
      setHasLoadedPreference(true);
    });
  }, []);

  React.useEffect(() => {
    const loadUser = async (): Promise<void> => {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        const payload: unknown = await response.json();
        if (response.ok && typeof payload === 'object' && payload !== null && 'user' in payload && typeof payload.user === 'object' && payload.user !== null && 'email' in payload.user && 'fullName' in payload.user && 'role' in payload.user && typeof payload.user.email === 'string' && typeof payload.user.fullName === 'string' && typeof payload.user.role === 'string') {
          const mustChangePassword = 'mustChangePassword' in payload.user && typeof payload.user.mustChangePassword === 'boolean' ? payload.user.mustChangePassword : false;
          const serverBadgeDesign = 'badgeDesignStyle' in payload.user && isBadgeDesignStyle(payload.user.badgeDesignStyle)
            ? payload.user.badgeDesignStyle
            : readStoredBadgeDesignStyle(payload.user.email);
          setUser({
            badgeDesignStyle: serverBadgeDesign,
            email: payload.user.email,
            id: 'id' in payload.user && typeof payload.user.id === 'number' ? payload.user.id : undefined,
            fullName: payload.user.fullName,
            role: payload.user.role as UserRole,
            mustChangePassword,
            isViewAs: 'viewAs' in payload.user && Boolean(payload.user.viewAs),
          });
          setBadgeDesign(serverBadgeDesign);
          applyBadgeDesignStyle(serverBadgeDesign, payload.user.email);
          if (mustChangePassword) {
            setIsChangePasswordOpen(true);
          }
        }
      } catch (error) {
        console.warn('Unable to load the signed-in user profile.', error);
      }
    };
    void loadUser();
  }, []);

  const handleThemeChange = (nextTheme: AppearanceTheme) => {
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    try {
      window.localStorage.setItem(APPEARANCE_STORAGE_KEY, nextTheme);
    } catch (error) {
      console.warn('Unable to save the appearance preference.', error);
    }
  };

  const handleBadgeDesignChange = (nextStyle: BadgeDesignStyle) => {
    setBadgeDesign(nextStyle);
    applyBadgeDesignStyle(nextStyle, user?.email);
    setUser((current) => (current ? { ...current, badgeDesignStyle: nextStyle } : current));
    const notSaved = () => showToast('Chưa lưu được Thiết kế Badge lên máy chủ — lựa chọn chỉ áp dụng trên trình duyệt này.', 6000);
    void fetch('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ badgeDesignStyle: nextStyle }),
    }).then((response) => { if (!response.ok) notSaved(); }).catch((error: unknown) => {
      console.warn('Unable to persist badge design preference to server.', error);
      notSaved();
    });
  };

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    if (!hasLoadedPreference) return;
    try {
      window.localStorage.setItem(APPEARANCE_STORAGE_KEY, theme);
    } catch (error) {
      console.warn('Unable to save the appearance preference.', error);
    }
  }, [hasLoadedPreference, theme]);

  React.useEffect(() => {
    if (!isMenuOpen) return undefined;
    const closeMenu = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('mousedown', closeMenu);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeMenu);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const logout = async (): Promise<void> => {
    try { await fetch('/api/auth/logout', { method: 'POST' }); }
    finally { router.replace('/login'); router.refresh(); }
  };

  return (
    <div ref={menuRef} className="relative">
      {isMenuOpen && (
        <div
          className={cn(
            'absolute bottom-full z-50 mb-2 min-w-56 rounded-lg border border-fb-border bg-fb-surface p-1 shadow-dialog',
            expanded ? 'left-0' : 'left-0',
          )}
          role="menu"
          aria-label="Menu người dùng"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-bold text-fb-text-primary">{user?.fullName || 'Đang tải...'}</p>
            <p className="mt-0.5 truncate text-xs text-fb-text-secondary">{user?.email ? user.email.split('@')[0] : ''}</p>
            <p className="mt-0.5 truncate text-xs text-fb-text-secondary">{user ? ROLE_LABEL[user.role] : ''}</p>
          </div>
          <div className="my-1 border-t border-fb-border" role="separator" />
          <button
            type="button"
            onClick={() => { trackFeatureUsage(); setIsMenuOpen(false); setIsUserInfoOpen(true); }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
            role="menuitem"
          >
            <Baby className="size-4 shrink-0" weight="bold" aria-hidden="true" />
            <span>Thông tin cá nhân</span>
          </button>
          {!user?.isViewAs && (
            <button
              type="button"
              onClick={() => { trackFeatureUsage(); setIsMenuOpen(false); setIsChangePasswordOpen(true); }}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
              role="menuitem"
            >
              <Key className="size-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>Đổi mật khẩu</span>
            </button>
          )}
          {canViewAs && (
            <button
              type="button"
              onClick={() => { setIsMenuOpen(false); setIsViewAsOpen(true); }}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
              role="menuitem"
            >
              <UserSwitch className="size-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>Xem với User khác..</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => { trackFeatureUsage(); setIsMenuOpen(false); setIsSettingsOpen(true); }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
            role="menuitem"
          >
            <GearSix className="size-4 shrink-0" weight="bold" aria-hidden="true" />
            <span>Cài đặt</span>
          </button>
          {showAlertLogic && (
            <button
              type="button"
              onClick={() => { trackFeatureUsage(); setIsMenuOpen(false); setIsAlertLogicOpen(true); }}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
              role="menuitem"
            >
              <Warning className="size-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>Logic cảnh báo</span>
            </button>
          )}
          {showDataLogic && (
            <button
              type="button"
              onClick={() => { trackFeatureUsage(); setIsMenuOpen(false); setIsDataLogicOpen(true); }}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
              role="menuitem"
            >
              <FlowArrow className="size-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>Logic xử lý dữ liệu</span>
            </button>
          )}
          {showProductDocs && (
            <button
              type="button"
              onClick={() => { trackFeatureUsage(); setIsMenuOpen(false); router.push('/docs/product'); }}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-fb-text-primary transition-colors hover:bg-fb-control"
              role="menuitem"
            >
              <BookOpen className="size-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>Tài liệu sản phẩm</span>
            </button>
          )}
          <button type="button" onClick={() => { trackFeatureUsage(); void logout(); }} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-status-danger transition-colors hover:bg-fb-control" role="menuitem">
            <SignOut className="size-4 shrink-0" weight="bold" aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsMenuOpen((current) => !current)}
        className={cn('flex w-full items-center rounded-md py-2 text-left outline-none hover:bg-fb-control', expanded ? 'gap-3 px-2' : 'justify-center px-1')}
        aria-label="Mở menu người dùng"
        aria-expanded={isMenuOpen}
        aria-haspopup="menu"
      >
        {/* Góc Pet (REQ-20261201-01): the user's pet replaces the Baby icon when they have one. */}
        <UserAvatar
          userId={user?.id}
          size={28}
          fallback={<Baby className="size-6 shrink-0 text-fb-text-primary" weight="bold" aria-hidden="true" />}
        />
        {expanded && (
          <span className="min-w-0">
            <span className="block truncate text-xs font-bold text-fb-text-primary">{user?.fullName || 'Đang tải...'}</span>
            <span className="mt-0.5 block truncate text-[11px] font-medium text-sidebar-muted">{user?.email || ''}</span>
          </span>
        )}
      </button>

      <Modal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Cài đặt"
        maxWidth="xl"
        footer={<Button variant="outline" onClick={() => setIsSettingsOpen(false)}>Đóng</Button>}
      >
        <div className="ui-form flex flex-col gap-6">
          <section className="ui-form-section flex flex-col gap-3" aria-label="Chế độ hiển thị">
            <Select
              label="Sáng / Tối"
              value={theme}
              onChange={(event) => handleThemeChange(event.target.value as AppearanceTheme)}
              options={THEME_OPTIONS}
            />
          </section>

          <section className="ui-form-section flex flex-col gap-3" aria-labelledby="badge-design-settings-title">
            <div>
              <h3 id="badge-design-settings-title" className="ui-card-title">Thiết kế Badge</h3>
              <p className="mt-1 text-xs text-fb-text-secondary">
                Chuyển đổi phong cách hiển thị tại cột Nhận xét trên màn hình Quản trị Epic.
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-fb-border bg-fb-surface-muted px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-fb-text-primary">
                  {badgeDesign === 'list' ? 'Phong cách: Liệt kê' : 'Phong cách: Tối giản'}
                </p>
                <p className="text-xs text-fb-text-secondary">
                  {badgeDesign === 'list'
                    ? 'Đang dùng thiết kế Liệt kê — hiển thị trực tiếp các badge nhận xét của Epic.'
                    : 'Đang dùng thiết kế Tối giản — gom nhận xét theo 4 ô nhóm (Kết quả, Xử lý, Cảnh báo, Sai lệch).'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={badgeDesign === 'minimal'}
                aria-label="Thiết kế Badge"
                onClick={() => handleBadgeDesignChange(badgeDesign === 'list' ? 'minimal' : 'list')}
                className={cn(
                  'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors outline-none',
                  badgeDesign === 'minimal' ? 'bg-fb-blue' : 'bg-fb-border',
                )}
              >
                <span
                  className={cn(
                    'inline-block size-5 transform rounded-full bg-white shadow transition-transform',
                    badgeDesign === 'minimal' ? 'translate-x-6' : 'translate-x-1',
                  )}
                />
              </button>
            </div>
          </section>

          <section className="ui-form-section flex flex-col gap-3" aria-labelledby="brand-settings-title">
            <div>
              <h3 id="brand-settings-title" className="ui-card-title">Giao diện</h3>
              <p className="mt-1 text-xs text-fb-text-secondary">Chọn phong cách hiển thị tổng thể của ứng dụng.</p>
            </div>
            <AppearancePanel />
          </section>
        </div>
      </Modal>

      {canViewAs && <ViewAsFlow isOpen={isViewAsOpen} onClose={() => setIsViewAsOpen(false)} />}
      <UserInfoModal isOpen={isUserInfoOpen} onClose={() => setIsUserInfoOpen(false)} />
      <ChangePasswordModal isForceChangePassword={user?.mustChangePassword} isOpen={isChangePasswordOpen} onClose={() => setIsChangePasswordOpen(false)} />
      <AlertLogicModal isOpen={isAlertLogicOpen} onClose={() => setIsAlertLogicOpen(false)} />
      {showDataLogic && <DataLogicModal isOpen={isDataLogicOpen} onClose={() => setIsDataLogicOpen(false)} />}
    </div>
  );
}
