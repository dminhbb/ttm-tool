import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { UserRole } from '@/lib/auth-types';

import { NAVIGATION } from '../nav-config';
import {
  arrangeMenu,
  flattenNavigation,
  isCurrentPage,
  isOnTrail,
  nodeAlerts,
  placePanel,
  visibleNavigation,
  type NavAccess,
  type NavNode,
} from '../nav-model';

const NONE: ReadonlySet<string> = new Set();
const NO_ALERTS = { pendingUserTickets: 0, cacheRebuildPending: false, newsLetterUnread: false };

function treeFor(role: UserRole | null, access: Partial<NavAccess> = {}): NavNode[] {
  return visibleNavigation(NAVIGATION, { role, hiddenFeatureKeys: NONE, ...access });
}

function find(nodes: readonly NavNode[], label: string): NavNode {
  const node = flattenNavigation(nodes).find((candidate) => candidate.label === label && !candidate.pinned);
  assert.ok(node, `không thấy mục "${label}"`);
  return node;
}

/** `[ghim], [thường]` của một menu, theo đúng thứ tự hiển thị. */
function menu(nodes: readonly NavNode[], order: 'declared' | 'alphabetical') {
  const { pinned, normal } = arrangeMenu(nodes, order);
  return [pinned.map((n) => n.label), normal.map((n) => n.label)];
}

function childMenu(role: UserRole, label: string) {
  return menu(find(treeFor(role), label).children ?? [], 'alphabetical');
}

describe('cấp 1', () => {
  it('thứ tự cố định theo khai báo, hai mục ghim ở trên', () => {
    assert.deepEqual(menu(treeFor('SUPERADMIN'), 'declared'), [
      ['TTM Dashboard 2', 'Quản trị Epic'],
      ['Bản tin', 'Time to Market tool', 'Project Management', 'Game Center', 'Quản trị hệ thống'],
    ]);
  });

  it('game tắt thì không còn nhóm Game Center (Góc Pet là con duy nhất của nó)', () => {
    const labels = treeFor('USER', { hiddenFeatureKeys: new Set(['game_pet']) }).map((n) => n.label);
    assert.ok(!labels.includes('Góc Pet'));
    assert.ok(!labels.includes('Game Center'));
  });

  it('Góc Pet nằm trong nhóm Game Center', () => {
    assert.deepEqual(childMenu('USER', 'Game Center'), [[], ['Góc Pet']]);
  });

  it('tạm dừng hệ thống chỉ còn Bản tin', () => {
    assert.deepEqual(treeFor('ADMIN', { newsLetterOnly: true }).map((n) => n.label), ['Bản tin']);
  });
});

describe('cấp 2 và 3: A-Z trong từng nhóm, đúng theo role', () => {
  const ttmPinned = ['Quản trị Epic', 'Sửa thông tin khai báo', 'TTM Calculator', 'TTM Dashboard 2'];

  it('SUPERADMIN', () => {
    assert.deepEqual(childMenu('SUPERADMIN', 'Time to Market tool'), [ttmPinned, ['Cấu hình module TTM', 'Epic Report']]);
    assert.deepEqual(childMenu('SUPERADMIN', 'Cấu hình module TTM'), [
      [],
      ['Cấu hình cảnh báo', 'Cấu hình ứng dụng', 'Epic ngoại lệ', 'Quản lý Dự án', 'Rule Management'],
    ]);
    assert.deepEqual(childMenu('SUPERADMIN', 'Quản trị hệ thống'), [
      ['Quản lý User', 'Quản trị hệ thống', 'Thống kê truy cập'],
      ['Ma trận phân quyền', 'Nguồn dữ liệu', 'Quản lý Domain', 'Sao lưu / Phục hồi dữ liệu'],
    ]);
    assert.deepEqual(childMenu('SUPERADMIN', 'Project Management'), [[], ['Cấu hình module PMS', 'Danh mục dự án']]);
  });

  it('ADMIN', () => {
    assert.deepEqual(childMenu('ADMIN', 'Cấu hình module TTM'), [[], ['Cấu hình ứng dụng', 'Epic ngoại lệ', 'Quản lý Dự án']]);
    assert.deepEqual(childMenu('ADMIN', 'Quản trị hệ thống'), [['Quản lý User', 'Thống kê truy cập'], ['Quản lý Domain']]);
  });

  it('SUPERVISOR', () => {
    assert.deepEqual(childMenu('SUPERVISOR', 'Cấu hình module TTM'), [
      [],
      ['Cấu hình cảnh báo', 'Cấu hình ứng dụng', 'Epic ngoại lệ', 'Quản lý Dự án'],
    ]);
    assert.deepEqual(childMenu('SUPERVISOR', 'Quản trị hệ thống'), [['Quản lý User', 'Thống kê truy cập'], ['Quản lý Domain']]);
  });

  it('USER: không có cấu hình, nhóm quản trị chỉ còn mục ghim (không có đường kẻ)', () => {
    assert.deepEqual(childMenu('USER', 'Time to Market tool'), [ttmPinned, ['Epic Report']]);
    assert.deepEqual(childMenu('USER', 'Quản trị hệ thống'), [['Thống kê truy cập'], []]);
  });

  it('ma trận phân quyền ẩn hết mục con thì ẩn luôn mục cha', () => {
    const tree = treeFor('USER', { hiddenFeatureKeys: new Set(['visit_counter']) });
    assert.ok(!tree.some((n) => n.label === 'Quản trị hệ thống'));
  });

  it('chưa biết role thì không hiện mục cần quyền', () => {
    const labels = flattenNavigation(treeFor(null)).map((n) => n.label);
    assert.ok(!labels.includes('Quản lý User'));
    assert.ok(labels.includes('TTM Dashboard 2'));
  });
});

describe('đang ở đâu', () => {
  const tree = treeFor('SUPERADMIN');
  const trailLabels = (pathname: string) =>
    flattenNavigation(tree).filter((n) => isOnTrail(n, tree, pathname)).map((n) => n.label);
  const currentLabels = (pathname: string) =>
    flattenNavigation(tree).filter((n) => isCurrentPage(n, pathname)).map((n) => n.label);

  it('trang cấp 3: mục được tô, hai cấp cha có vạch', () => {
    assert.deepEqual(currentLabels('/admin/projects'), ['Quản lý Dự án']);
    assert.deepEqual(trailLabels('/admin/projects'), ['Time to Market tool', 'Cấu hình module TTM']);
  });

  it('trang của mục ghim cấp 1: không nhóm nào có vạch, bản trùng vẫn là "đang chọn"', () => {
    assert.deepEqual(trailLabels('/ttm-dashboard-2'), []);
    assert.deepEqual(currentLabels('/ttm-dashboard-2'), ['TTM Dashboard 2', 'TTM Dashboard 2']);
  });

  it('trang con của Bản tin và của Nguồn dữ liệu', () => {
    assert.deepEqual(currentLabels('/news-letter/12/edit'), ['Bản tin']);
    assert.deepEqual(currentLabels('/data-review/34'), ['Nguồn dữ liệu']);
    assert.deepEqual(trailLabels('/data-review/34'), ['Quản trị hệ thống']);
  });

  it('mục mở popup không bao giờ là "đang chọn"', () => {
    for (const node of flattenNavigation(tree).filter((n) => n.modal)) {
      assert.equal(isCurrentPage(node, '/'), false, node.label);
    }
  });

  it('id không trùng nhau (bản ghim và bản trong nhóm có id riêng)', () => {
    const ids = flattenNavigation(NAVIGATION).map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length);
  });
});

describe('chấm đỏ đi lên mọi cấp cha', () => {
  const tree = treeFor('SUPERADMIN');

  it('ticket chờ: Quản lý User và nhóm Quản trị hệ thống', () => {
    const alerts = { ...NO_ALERTS, pendingUserTickets: 2 };
    assert.deepEqual(nodeAlerts(find(tree, 'Quản trị hệ thống'), alerts), ['có ticket đang chờ xử lý']);
    assert.deepEqual(nodeAlerts(find(tree, 'Time to Market tool'), alerts), []);
  });

  it('cần tạo lại cache và bài viết mới', () => {
    assert.deepEqual(nodeAlerts(find(tree, 'Nguồn dữ liệu'), { ...NO_ALERTS, cacheRebuildPending: true }), ['cần tạo lại cache']);
    assert.deepEqual(nodeAlerts(find(tree, 'Bản tin'), { ...NO_ALERTS, newsLetterUnread: true }), ['có bài viết mới chưa đọc']);
  });
});

describe('vị trí panel', () => {
  const viewport = { width: 1366, height: 768 };

  it('đặt tại điểm yêu cầu khi còn chỗ', () => {
    assert.deepEqual(placePanel({ left: 72, top: 200 }, { width: 240, height: 300 }, viewport), { left: 72, top: 200 });
  });

  it('đẩy lên và sang trái để không ra ngoài màn hình', () => {
    assert.deepEqual(placePanel({ left: 1300, top: 700 }, { width: 240, height: 300 }, viewport), { left: 1118, top: 460 });
  });

  it('cao hơn màn hình thì bám mép trên', () => {
    assert.deepEqual(placePanel({ left: 72, top: 400 }, { width: 240, height: 900 }, viewport), { left: 72, top: 8 });
  });
});
