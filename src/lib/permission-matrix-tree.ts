import type { PermissionFeature } from '@/lib/permission-matrix-types';

/**
 * Cây thư mục của Ma trận phân quyền (2026-12-02). Bảng ma trận hiển thị các feature theo phân cấp
 * module giống left menu (AppShell navigation), mỗi nhánh lá mang một `featureKey` của
 * `permission_features`. Node không có `featureKey` là node group/thư mục (chỉ làm tiêu đề, không
 * có quyền để quản lý — không hiển thị checkbox).
 *
 * Registry này là nguồn chân lý cho *cấu trúc cây*; category (ADMIN/VIEW_ONLY) và các quyền thực tế
 * vẫn đọc từ DB (permission_features / role_feature_permissions). Giữ node group có ≥1 con mang
 * `featureKey`; bỏ node chỉ là modal ("Epic ngoại lệ", "Quản trị hệ thống" modal) vì không có quyền.
 */
export interface PermissionMatrixTreeNode {
  /** `permission_features.feature_key` — có mặt ở node lá (mang quyền). Vắng mặt = node group. */
  featureKey?: string;
  label: string;
  children?: PermissionMatrixTreeNode[];
}

export const PERMISSION_MATRIX_TREE: PermissionMatrixTreeNode[] = [
  { featureKey: 'news_letter', label: 'Bản tin' },
  {
    label: 'module TTM',
    children: [
      { featureKey: 'epic_reports', label: 'Epic Report' },
      { featureKey: 'ttm_dashboard_2', label: 'TTM Dashboard 2' },
      { featureKey: 'epic_alerts_15', label: 'Quản trị Epic' },
      { featureKey: 'data_normalization', label: 'Chuẩn hoá dữ liệu' },
      { featureKey: 'ttm_calculator', label: 'TTM Calculator' },
      {
        label: 'Cấu hình module TTM',
        children: [
          { featureKey: 'users', label: 'Quản lý User' },
          { featureKey: 'projects', label: 'Quản lý Dự án' },
          { featureKey: 'domains', label: 'Quản lý Domain' },
          { featureKey: 'status_alert_rules', label: 'Cấu hình cảnh báo' },
          { featureKey: 'general_settings', label: 'Cấu hình ứng dụng' },
          { featureKey: 'rule_management', label: 'Rule Management' },
        ],
      },
    ],
  },
  { label: 'module PMS' },
  {
    // Module Game Center (REQ-20261203-07): "Góc Pet" is a level-2 feature under the "Game Center"
    // group, mirroring the left menu (AppShell Game Center → Góc Pet).
    label: 'Game Center',
    children: [
      { featureKey: 'game_pet', label: 'Góc Pet' },
    ],
  },
  {
    label: 'Quản trị hệ thống',
    children: [
      { featureKey: 'data_source', label: 'Nguồn dữ liệu' },
      { featureKey: 'database_backup', label: 'Sao lưu / Phục hồi dữ liệu' },
      { featureKey: 'permission_matrix', label: 'Ma trận phân quyền' },
      { featureKey: 'visit_counter', label: 'Thống kê truy cập' },
    ],
  },
  {
    // 3 feature truy cập từ menu người dùng (UserMenu) — nằm ngoài left navigation nhưng có trong
    // ma trận DB, gom vào nhóm "Khác" để mọi feature đều được hiển thị trên màn hình.
    label: 'Khác',
    children: [
      { featureKey: 'help_alert_logic', label: 'Logic cảnh báo' },
      { featureKey: 'help_data_logic', label: 'Logic dữ liệu' },
      { featureKey: 'product_docs', label: 'Tài liệu sản phẩm' },
    ],
  },
];

/** Mọi `featureKey` xuất hiện trong cây (duyệt đệ quy). Dùng để rà soát feature DB còn sót. */
export function collectTreeFeatureKeys(nodes: readonly PermissionMatrixTreeNode[] = PERMISSION_MATRIX_TREE): string[] {
  return nodes.flatMap((node) => [
    ...(node.featureKey ? [node.featureKey] : []),
    ...(node.children ? collectTreeFeatureKeys(node.children) : []),
  ]);
}

/** Feature trong DB nhưng không nằm trong registry → nhóm bảo hiểm cho nhánh "Khác" của cây. */
export interface PartitionedMatrixFeatures {
  tree: PermissionMatrixTreeNode[];
  /** Feature DB không có trong `tree` — gom vào đây để không bao giờ bị mất khỏi màn hình. */
  orphans: PermissionFeature[];
}

/**
 * Tách danh sách feature (đọc từ DB) theo cây registry: nhánh cây giữ nguyên; feature DB không nằm
 * trong cây được trả về ở `orphans` để gắn vào nhóm "Khác" (bảo hiểm cho feature tương lai mà chưa
 * kịp thêm vào registry). Không đổi cấu trúc node đã có.
 */
export function partitionFeatures(
  features: readonly PermissionFeature[],
  tree: readonly PermissionMatrixTreeNode[] = PERMISSION_MATRIX_TREE,
): PartitionedMatrixFeatures {
  const treeKeys = new Set(collectTreeFeatureKeys(tree));
  const orphans = features.filter((feature) => !treeKeys.has(feature.featureKey));
  return { tree: [...tree], orphans };
}
