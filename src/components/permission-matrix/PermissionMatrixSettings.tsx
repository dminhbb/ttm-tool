'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CaretRight, FloppyDisk } from '@phosphor-icons/react';
import { Alert } from '@/components/ui/Alert';
import { showToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/auth-types';
import { PERMISSION_MATRIX_CHANGED_EVENT } from '@/lib/permission-matrix-types';
import type { PermissionFeature, PermissionMatrix, RoleFeaturePermission } from '@/lib/permission-matrix-types';
import { partitionFeatures, PERMISSION_MATRIX_TREE } from '@/lib/permission-matrix-tree';
import type { PermissionMatrixTreeNode } from '@/lib/permission-matrix-tree';

interface Notice { text: string; type: 'error' | 'success'; }

/** SUPERADMIN's own rows are locked at full rights on ADMIN features, but its "Xem" on VIEW_ONLY
 * features ("Chức năng khác") can be unticked — mirrored by the PUT handler's validation. */
function isEditable(feature: PermissionFeature, role: UserRole): boolean {
  return role !== 'SUPERADMIN' || feature.category === 'VIEW_ONLY';
}
const ROLE_LABEL: Record<UserRole, string> = { SUPERADMIN: 'Superadmin', ADMIN: 'Admin', SUPERVISOR: 'Supervisor', USER: 'User' };
const MATRIX_ROLES: UserRole[] = ['SUPERADMIN', 'ADMIN', 'SUPERVISOR', 'USER'];
const ACTIONS: { key: keyof Pick<RoleFeaturePermission, 'canView' | 'canAdd' | 'canEdit' | 'canDelete'>; label: string }[] = [
  { key: 'canView', label: 'Xem' },
  { key: 'canAdd', label: 'Thêm' },
  { key: 'canEdit', label: 'Sửa' },
  { key: 'canDelete', label: 'Xóa' },
];

/** Key định danh một node trong cây để track trạng thái mở/đóng (theo đường dẫn nhãn). */
function treeNodeKey(nodes: PermissionMatrixTreeNode[], node: PermissionMatrixTreeNode): string {
  const index = nodes.indexOf(node);
  return `${node.label}::${index}`;
}

const readError = (value: unknown, fallback: string) =>
  typeof value === 'object' && value !== null && 'error' in value && typeof value.error === 'string' ? value.error : fallback;

function permissionKey(featureKey: string, role: UserRole): string {
  return `${featureKey}::${role}`;
}

export function PermissionMatrixSettings() {
  const [features, setFeatures] = useState<PermissionFeature[]>([]);
  const [permissions, setPermissions] = useState<Map<string, RoleFeaturePermission>>(new Map());
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Mặc định mở hết cây để hiển thị toàn bộ ma trận tương ứng từng module; admin có thể thu gọn.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/permission-matrix', { cache: 'no-store' });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(readError(payload, 'Không thể tải ma trận phân quyền.'));
      const data = payload as PermissionMatrix;
      setFeatures(data.features);
      setPermissions(new Map(data.permissions.map((permission) => [permissionKey(permission.featureKey, permission.role), permission])));
      setDirty(false);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Không thể tải ma trận phân quyền.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void Promise.resolve().then(load); }, []);

  const toggle = (feature: PermissionFeature, role: UserRole, action: (typeof ACTIONS)[number]['key']) => {
    setPermissions((current) => {
      const key = permissionKey(feature.featureKey, role);
      const existing = current.get(key) ?? { featureKey: feature.featureKey, role, canView: false, canAdd: false, canEdit: false, canDelete: false };
      const next = new Map(current);
      const updated = { ...existing, [action]: !existing[action] };
      // Non-admin features only carry a meaningful "Xem" — add/edit/delete never apply.
      if (feature.category === 'VIEW_ONLY') { updated.canAdd = false; updated.canEdit = false; updated.canDelete = false; }
      next.set(key, updated);
      return next;
    });
    setDirty(true);
    setNotice(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = {
        permissions: features.flatMap((feature) => MATRIX_ROLES.filter((role) => isEditable(feature, role)).map((role) => {
          const row = permissions.get(permissionKey(feature.featureKey, role)) ?? { featureKey: feature.featureKey, role, canView: false, canAdd: false, canEdit: false, canDelete: false };
          // SUPERADMIN rows were seeded with every action TRUE, VIEW_ONLY features included — and
          // every one of them is sent now, not just the row that was toggled. Only "Xem" applies
          // to a VIEW_ONLY feature, so clear the rest or the API rejects the whole save.
          return feature.category === 'VIEW_ONLY' ? { ...row, canAdd: false, canEdit: false, canDelete: false } : row;
        })),
      };
      const response = await fetch('/api/permission-matrix', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(readError(payload, 'Không thể lưu ma trận phân quyền.'));
      const data = payload as PermissionMatrix;
      setFeatures(data.features);
      setPermissions(new Map(data.permissions.map((permission) => [permissionKey(permission.featureKey, permission.role), permission])));
      setDirty(false);
      showToast('Đã lưu ma trận phân quyền.', 5000);
      window.dispatchEvent(new Event(PERMISSION_MATRIX_CHANGED_EVENT));
      setNotice(null);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Không thể lưu ma trận phân quyền.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // Map featureKey → feature (để lấy category và featureName khi render lá).
  const featureByKey = useMemo(() => new Map(features.map((feature) => [feature.featureKey, feature])), [features]);

  // Feature DB không nằm trong registry → gom vào nhóm "Khác" (bảo hiểm, không bao giờ mất khỏi màn hình).
  const { tree, orphans } = useMemo(
    () => partitionFeatures(features, PERMISSION_MATRIX_TREE),
    [features],
  );

  const expandAll = () => setCollapsed(new Set());
  const collapseAll = () => {
    const all: string[] = [];
    const walk = (nodes: PermissionMatrixTreeNode[]) => nodes.forEach((node) => {
      if (node.children && node.children.length > 0) {
        all.push(treeNodeKey(nodes, node));
        walk(node.children);
      }
    });
    walk(tree);
    setCollapsed(new Set(all));
  };

  const toggleGroup = (nodes: PermissionMatrixTreeNode[], node: PermissionMatrixTreeNode) => {
    const key = treeNodeKey(nodes, node);
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const isCollapsed = (nodes: PermissionMatrixTreeNode[], node: PermissionMatrixTreeNode): boolean =>
    collapsed.has(treeNodeKey(nodes, node));

  const renderCell = (feature: PermissionFeature, role: UserRole, action: (typeof ACTIONS)[number]['key']) => {
    if (feature.category === 'VIEW_ONLY' && action !== 'canView') return <span className="text-fb-text-placeholder">—</span>;
    if (!isEditable(feature, role)) return <input type="checkbox" checked disabled aria-label={`${ROLE_LABEL[role]} luôn có quyền ${action}`} />;
    const value = permissions.get(permissionKey(feature.featureKey, role))?.[action] ?? false;
    return (
      <input
        type="checkbox"
        checked={value}
        onChange={() => toggle(feature, role, action)}
        aria-label={`${feature.featureName} — ${ROLE_LABEL[role]} — ${action}`}
      />
    );
  };

  const renderMatrixCells = (feature: PermissionFeature | null) => (
    MATRIX_ROLES.map((role) => ACTIONS.map((action, index) => (
      <TD key={`${role}-${action.key}`} className={cn('text-center', index === 0 && 'border-l border-fb-border')}>
        {feature ? renderCell(feature, role, action.key) : <span className="text-fb-text-placeholder">—</span>}
      </TD>
    )))
  );

  /** Render đệ quy cây thư mục thành các hàng của bảng. `depth` dùng cho thụt lề. */
  const renderTreeRows = (nodes: PermissionMatrixTreeNode[], depth: number): ReactNode[] => nodes.flatMap((node) => {
    const key = treeNodeKey(nodes, node);
    const group = node.children && node.children.length > 0;
    const feature = node.featureKey ? featureByKey.get(node.featureKey) : undefined;
    const collapsedNode = group && isCollapsed(nodes, node);
    const indent = { paddingLeft: `${12 + depth * 22}px` };

    const row = (
      <TR key={`${key}::row`} className={group ? 'bg-fb-surface-muted' : undefined}>
        <TD className="font-semibold text-fb-text-primary">
          <div className="flex items-center gap-1.5" style={indent}>
            {group ? (
              <button
                type="button"
                onClick={() => toggleGroup(nodes, node)}
                className="flex size-5 items-center justify-center rounded text-fb-text-secondary hover:text-fb-text-primary"
                aria-label={`${collapsedNode ? 'Mở rộng' : 'Thu gọn'} ${node.label}`}
              >
                <CaretRight className={cn('size-4 transition-transform', !collapsedNode && 'rotate-90')} weight="bold" />
              </button>
            ) : <span className="inline-block size-5" />}
            <span>{node.label}</span>
            {group && collapsedNode && (
              <span className="text-xs text-fb-text-secondary">({node.children!.length})</span>
            )}
            {!group && !feature && (
              <span className="text-xs text-fb-text-secondary">(chưa có chức năng)</span>
            )}
          </div>
        </TD>
        {renderMatrixCells(feature ?? null)}
      </TR>
    );

    if (!group || collapsedNode) return [row];
    return [row, ...renderTreeRows(node.children!, depth + 1)];
  });

  const renderSection = () => {
    if (features.length === 0) return null;
    // Thêm nhóm bảo hiểm "Khác" nếu có feature orphan chưa được khai báo trong registry.
    let effectiveTree = tree;
    if (orphans.length > 0) {
      const khac = effectiveTree.find((node) => node.label === 'Khác');
      if (khac) {
        effectiveTree = effectiveTree.map((node) => node.label === 'Khác'
          ? { ...node, children: [...(node.children ?? []), ...orphans.map((orphan) => ({ featureKey: orphan.featureKey, label: orphan.featureName }))] }
          : node);
      }
    }
    return (
      <TableContainer>
        <Table className="min-w-[1280px]">
          <THead>
            <TR>
              <TH rowSpan={2} className="align-bottom">Chức năng</TH>
              {MATRIX_ROLES.map((role) => (
                <TH key={role} colSpan={4} className="text-center border-l border-fb-border">{ROLE_LABEL[role]}</TH>
              ))}
            </TR>
            <TR>
              {MATRIX_ROLES.map((role) => ACTIONS.map((action, index) => (
                <TH key={`${role}-${action.key}`} className={`text-center text-[11px] font-medium text-fb-text-secondary ${index === 0 ? 'border-l border-fb-border' : ''}`}>{action.label}</TH>
              )))}
            </TR>
          </THead>
          <TBody>
            {renderTreeRows(effectiveTree, 0)}
          </TBody>
        </Table>
      </TableContainer>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {notice && notice.type === 'error' && <Alert title="Lỗi" variant="error">{notice.text}</Alert>}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Ma trận phân quyền</CardTitle>
            <p className="mt-1 text-fb-text-secondary">Ma trận phân quyền được sắp xếp theo từng module như thanh điều hướng bên trái (tới cấp 3). Bấm vào mũi tên cạnh mỗi nhóm để mở/đóng cây con. Superadmin luôn có đầy đủ quyền Xem/Thêm/Sửa/Xóa trên các chức năng quản trị; ở các màn hình theo dõi có thể bỏ quyền Xem của chính Superadmin. Bỏ quyền Xem của một vai trò sẽ ẩn menu của chức năng đó trên thanh điều hướng với vai trò đó; tick lại thì menu hiện trở lại. Các chức năng mới bổ sung sau sẽ được cập nhật vào ma trận theo yêu cầu riêng.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={collapseAll}>Thu gọn tất cả</Button>
            <Button variant="ghost" size="sm" onClick={expandAll}>Mở rộng tất cả</Button>
            <Button icon={<FloppyDisk className="size-4" weight="bold" />} isLoading={saving} disabled={!dirty} onClick={() => void save()} size="sm">Lưu ma trận</Button>
          </div>
        </CardHeader>
        <CardBody>
          {loading ? <TableSkeleton rows={6} /> : renderSection()}
        </CardBody>
      </Card>
    </div>
  );
}
