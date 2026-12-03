import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  collectTreeFeatureKeys,
  partitionFeatures,
  PERMISSION_MATRIX_TREE,
} from '../permission-matrix-tree';
import type { PermissionFeature } from '../permission-matrix-types';

describe('permission-matrix-tree — Ma trận phân quyền theo cây module (REQ-20261202-03)', () => {
  it('có đúng 6 nhánh cấp 1 giống left menu (+ nhóm "Khác")', () => {
    assert.deepEqual(
      PERMISSION_MATRIX_TREE.map((node) => node.label),
      ['Bản tin', 'module TTM', 'module PMS', 'Game Center', 'Quản trị hệ thống', 'Khác'],
    );
  });

  it('Game Center là nhóm level 1 chứa "Góc Pet" (game_pet) là item level 2', () => {
    const gameCenter = PERMISSION_MATRIX_TREE[3];
    assert.equal(gameCenter.label, 'Game Center');
    assert.deepEqual(
      gameCenter.children?.map((node) => ({ featureKey: node.featureKey, label: node.label })),
      [{ featureKey: 'game_pet', label: 'Góc Pet' }],
    );
  });

  it('module TTM có nhóm level 3 "Cấu hình module TTM" và module PMS trống (không children)', () => {
    const ttm = PERMISSION_MATRIX_TREE[1];
    const configGroup = ttm.children?.find((node) => node.label === 'Cấu hình module TTM');
    assert.ok(configGroup, 'module TTM phải có nhóm "Cấu hình module TTM"');
    assert.deepEqual(
      configGroup.children?.map((node) => node.featureKey),
      ['users', 'projects', 'domains', 'status_alert_rules', 'general_settings', 'rule_management'],
    );
    // module PMS là node lá không có children (khung, chưa có feature).
    assert.equal(PERMISSION_MATRIX_TREE[2].children, undefined);
    assert.equal(PERMISSION_MATRIX_TREE[2].featureKey, undefined);
  });

  it('phủ đủ 20 feature đang có trong permission_features', () => {
    const keys = collectTreeFeatureKeys(PERMISSION_MATRIX_TREE);
    const expected = [
      'news_letter',
      'epic_reports', 'ttm_dashboard_2', 'epic_alerts_15', 'data_normalization', 'ttm_calculator',
      'users', 'projects', 'domains', 'status_alert_rules', 'general_settings', 'rule_management',
      'game_pet',
      'data_source', 'database_backup', 'permission_matrix', 'visit_counter',
      'help_alert_logic', 'help_data_logic', 'product_docs',
    ];
    assert.deepEqual(new Set(keys), new Set(expected));
    assert.equal(keys.length, expected.length);
  });

  it('partitionFeatures tách feature DB không có trong cây thành orphan', () => {
    const features: PermissionFeature[] = [
      { category: 'VIEW_ONLY', displayOrder: 100, featureKey: 'news_letter', featureName: 'Bản tin' },
      { category: 'ADMIN', displayOrder: 30, featureKey: 'users', featureName: 'Quản lý User' },
      { category: 'VIEW_ONLY', displayOrder: 999, featureKey: 'some_future_screen', featureName: 'Màn hình mới' },
    ];
    const { orphans } = partitionFeatures(features, PERMISSION_MATRIX_TREE);
    assert.deepEqual(
      orphans.map((feature) => feature.featureKey),
      ['some_future_screen'],
    );
  });

  it('partitionFeatures không đẩy feature đã có trong cây sang orphan', () => {
    const features: PermissionFeature[] = [
      { category: 'VIEW_ONLY', displayOrder: 100, featureKey: 'news_letter', featureName: 'Bản tin' },
      { category: 'ADMIN', displayOrder: 30, featureKey: 'permission_matrix', featureName: 'Ma trận phân quyền' },
      { category: 'VIEW_ONLY', displayOrder: 130, featureKey: 'product_docs', featureName: 'Tài liệu sản phẩm' },
    ];
    const { tree, orphans } = partitionFeatures(features, PERMISSION_MATRIX_TREE);
    assert.equal(orphans.length, 0);
    // Cây giữ nguyên cấu trúc đã khai báo (không biến đổi nội dung).
    assert.deepEqual(tree, PERMISSION_MATRIX_TREE);
  });
});
