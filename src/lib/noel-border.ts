/**
 * Viền sọc đỏ trắng Noel cho toàn ứng dụng (REQ-20261210-04).
 *
 * Áp dụng viền trên cùng + dưới cùng của trang (2 thanh sọc đỏ/trắng) từ ngày `START_DATE`
 * tới hết `END_DATE`. Nguồn màu/kiểu lấy từ panel "Sở thú Giáng Sinh" (`src/components/game/game.css`:
 * `--gp-noel-red: #d6303a`, `--gp-noel-white: #fffaf0`, `repeating-linear-gradient(45deg, … 0 10px, … 10px 20px)`).
 *
 * Triển khai bằng inline script (giống `THEME_BRAND_INIT_SCRIPT` trong `theme-brand.ts`) để class
 * `noel-border` được thêm vào `<html>` TRƯỚC first paint — không gây nhấp nháy. Tự bỏ class khi quá
 * hạn, nên không cần sửa code sau 1/1/2027 (chỉ cần nâng `START_DATE`/`END_DATE` cho mùa sau).
 */

/** Ngày bắt đầu hiển thị viền Noel (đã áp dụng từ hôm nay). */
export const NOEL_START_DATE = '2026-12-10';
/** Ngày hết hạn (viền tự tắt từ 00:00 ngày này). */
export const NOEL_END_DATE = '2027-01-01';
/** Class thêm vào `<html>` để CSS bật viền. */
export const NOEL_CLASS = 'noel-border';

/**
 * Inline script chạy trước first paint: nếu ngày máy nằm trong `[START, END)` thì thêm class
 * `noel-border` vào `document.documentElement`, ngược lại gỡ class (an toàn nếu có class còn sót).
 * Khoảng thời gian so sánh theo chuỗi ISO `yyyy-mm-dd` (có thể so sánh từ điển chính xác).
 */
export const NOEL_BORDER_SCRIPT = `(function(){try{var s='${NOEL_START_DATE}';var e='${NOEL_END_DATE}';var n=new Date();var t=n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');if(t>=s&&t<e){document.documentElement.classList.add('${NOEL_CLASS}');}else{document.documentElement.classList.remove('${NOEL_CLASS}');}}catch(e){}})();`;
