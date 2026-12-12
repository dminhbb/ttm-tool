import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateCompliantPassword, PASSWORD_MAX_LENGTH, validatePassword } from '../password-rules';
import { THEME_CHOICES, themeAttributesOf, THEME_BRAND_INIT_SCRIPT } from '../theme-brand';

describe('Quy tắc mật khẩu: tối thiểu 6 ký tự, gồm chữ hoa, chữ thường và số', () => {
  it('chấp nhận đủ ba nhóm ký tự mà không cần ký tự đặc biệt, từ 6 ký tự trở lên', () => {
    for (const value of ['Abc123', 'Abc12!', 'Abcd1234']) assert.equal(validatePassword(value).isValid, true, value);
  });

  it('từ chối mật khẩu ngắn hơn 6 ký tự hoặc thiếu chữ hoa, chữ thường hay số', () => {
    for (const value of ['', 'Aa123', 'abc123', 'ABC123', 'Abcdef']) assert.equal(validatePassword(value).isValid, false, value);
    assert.equal(validatePassword('a'.repeat(PASSWORD_MAX_LENGTH + 1)).isValid, false);
  });

  it('mật khẩu ngẫu nhiên giữ logic cũ: 10 ký tự, có chữ hoa, chữ thường, số và ký tự biểu tượng', () => {
    for (let index = 0; index < 20; index += 1) {
      const password = generateCompliantPassword();
      assert.equal(password.length, 10);
      for (const pattern of [/[A-Z]/, /[a-z]/, /\d/, /[^a-zA-Z0-9]/]) assert.match(password, pattern);
    }
  });
});

describe('Lựa chọn theme (MB Theme đã gỡ, REQ-20261130-02)', () => {
  it('mỗi theme chỉ có data-brand; không còn skin nào', () => {
    for (const choice of THEME_CHOICES) assert.deepEqual(themeAttributesOf(choice), { brand: choice });
  });

  it('script chạy trước khi vẽ trang áp đúng data-brand cho theme đã lưu; "mb" fallback về IAS mặc định (REQ-20261202-09)', () => {
    const run = (stored: string) => {
      const attributes = new Map<string, string>();
      const store = new Map<string, string>([['ttm-theme-brand', stored], ['ttm-theme-brand-timestamp', String(Date.now())]]);
      const localStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key) };
      const document = { documentElement: { setAttribute: (key: string, value: string) => attributes.set(key, value), classList: { add() {}, remove() {} } } };
      new Function('localStorage', 'document', THEME_BRAND_INIT_SCRIPT)(localStorage, document);
      return [attributes.get('data-brand'), attributes.get('data-skin') ?? null];
    };
    // 'mb' đã bị gỡ khỏi danh sách hợp lệ → quay về IAS ('ias') mặc định, không còn data-skin.
    assert.deepEqual(run('mb'), ['ias', null]);
    // 'pink' là theme hợp lệ khác mặc định → giữ nguyên.
    assert.deepEqual(run('pink'), ['pink', null]);
    // Giá trị không hợp lệ → fallback về IAS ('ias') mặc định.
    assert.deepEqual(run('khac'), ['ias', null]);
  });
});
