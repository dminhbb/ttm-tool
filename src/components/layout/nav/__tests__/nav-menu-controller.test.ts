import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import {
  createNavMenuController,
  GROUP_CLOSE_DELAY,
  GROUP_OPEN_DELAY,
  SUB_CLOSE_DELAY,
  SUB_OPEN_DELAY,
  type NavMenuController,
} from '../nav-menu-controller';

let menu: NavMenuController;
const tick = (ms: number) => mock.timers.tick(ms);
const open = () => [menu.getState().groupId, menu.getState().subId];

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  menu = createNavMenuController();
});

afterEach(() => {
  menu.dispose();
  mock.timers.reset();
});

describe('panel cấp 2 (thu gọn)', () => {
  it('rê 120ms mới mở', () => {
    menu.hoverGroup('ttm');
    tick(GROUP_OPEN_DELAY - 1);
    assert.deepEqual(open(), [null, null]);
    tick(1);
    assert.deepEqual(open(), ['ttm', null]);
  });

  it('lướt qua nhanh thì không panel nào bật', () => {
    for (const id of ['ttm', 'pms', 'admin']) {
      menu.hoverGroup(id);
      tick(GROUP_OPEN_DELAY - 20);
      menu.leaveGroup();
    }
    tick(1000);
    assert.deepEqual(open(), [null, null]);
  });

  it('rời icon và panel 300ms thì đóng; vào panel kịp thì giữ', () => {
    menu.hoverGroup('ttm');
    tick(GROUP_OPEN_DELAY);
    menu.leaveGroup();
    tick(GROUP_CLOSE_DELAY - 1);
    menu.enterPanel();
    tick(1000);
    assert.deepEqual(open(), ['ttm', null]);
    menu.leaveGroup();
    tick(GROUP_CLOSE_DELAY);
    assert.deepEqual(open(), [null, null]);
  });

  it('rê rồi bấm chuột: panel vẫn mở', () => {
    menu.hoverGroup('ttm');
    tick(GROUP_OPEN_DELAY);
    menu.pressGroup('ttm', 'mouse');
    assert.deepEqual(open(), ['ttm', null]);
  });

  it('bấm chuột mở ngay, không chờ', () => {
    menu.pressGroup('admin', 'mouse');
    assert.deepEqual(open(), ['admin', null]);
  });

  it('cảm ứng: chạm mở, chạm lần nữa đóng', () => {
    menu.pressGroup('ttm', 'touch');
    assert.deepEqual(open(), ['ttm', null]);
    menu.pressGroup('ttm', 'touch');
    assert.deepEqual(open(), [null, null]);
  });

  it('rê sang mục bấm đi thẳng thì panel đóng ngay', () => {
    menu.pressGroup('ttm', 'mouse');
    menu.hoverLeaf();
    assert.deepEqual(open(), [null, null]);
  });

  it('chuyển sang nhóm khác sau 120ms, chỉ một panel', () => {
    menu.pressGroup('ttm', 'mouse');
    menu.leaveGroup();
    menu.hoverGroup('admin');
    tick(GROUP_OPEN_DELAY);
    assert.deepEqual(open(), ['admin', null]);
    tick(1000);
    assert.deepEqual(open(), ['admin', null]);
  });
});

describe('cấp 3', () => {
  beforeEach(() => menu.pressGroup('ttm', 'mouse'));

  it('mở nhóm cha không tự bung cấp 3', () => {
    tick(1000);
    assert.deepEqual(open(), ['ttm', null]);
  });

  it('rê vào mục cha 80ms mới hiện', () => {
    menu.hoverParent('config');
    tick(SUB_OPEN_DELAY - 1);
    assert.equal(menu.getState().subId, null);
    tick(1);
    assert.deepEqual(open(), ['ttm', 'config']);
  });

  it('đi chéo qua mục khác rồi vào panel cấp 3 kịp thì không mất', () => {
    menu.hoverParent('config');
    tick(SUB_OPEN_DELAY);
    menu.leaveParent();
    tick(SUB_CLOSE_DELAY - 50);
    menu.leaveGroup();
    menu.enterSubPanel();
    tick(1000);
    assert.deepEqual(open(), ['ttm', 'config']);
  });

  it('ở lại mục khác quá 280ms thì cấp 3 đóng, cấp 2 giữ', () => {
    menu.hoverParent('config');
    tick(SUB_OPEN_DELAY);
    menu.leaveParent();
    tick(SUB_CLOSE_DELAY);
    assert.deepEqual(open(), ['ttm', null]);
  });

  it('rời panel cấp 3 ra ngoài thì đóng cả hai', () => {
    menu.pressParent('config', 'mouse');
    menu.leaveSubPanel();
    tick(GROUP_CLOSE_DELAY);
    assert.deepEqual(open(), [null, null]);
  });

  it('từ panel cấp 3 quay lại panel cấp 2: cấp 2 giữ, cấp 3 đóng', () => {
    menu.pressParent('config', 'mouse');
    menu.leaveSubPanel();
    menu.enterPanel();
    tick(1000);
    assert.deepEqual(open(), ['ttm', null]);
  });

  it('chạm mở rồi chạm lại đóng; bấm chuột không đóng', () => {
    menu.pressParent('config', 'touch');
    assert.equal(menu.getState().subId, 'config');
    menu.pressParent('config', 'touch');
    assert.equal(menu.getState().subId, null);
    menu.pressParent('config', 'mouse');
    menu.pressParent('config', 'mouse');
    assert.equal(menu.getState().subId, 'config');
  });
});

describe('đóng và thông báo', () => {
  it('closeAll huỷ cả hẹn giờ đang chờ', () => {
    menu.hoverGroup('ttm');
    menu.closeAll();
    tick(1000);
    assert.deepEqual(open(), [null, null]);
  });

  it('báo cho người nghe khi trạng thái đổi, không báo khi không đổi', () => {
    let calls = 0;
    const unsubscribe = menu.subscribe(() => { calls += 1; });
    menu.closeAll();
    assert.equal(calls, 0);
    menu.pressGroup('ttm', 'mouse');
    assert.equal(calls, 1);
    unsubscribe();
    menu.closeAll();
    assert.equal(calls, 1);
  });
});
