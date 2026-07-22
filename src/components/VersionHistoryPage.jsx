import React, { useState } from 'react';
import R from '../i18n';
import SEOMeta from './SEOMeta';

/* ── Version history data ── */
const VERSIONS = [
  {
    ver: 'V1.0.4',
    date: { vi: '21 tháng 6, 2026', zh: '2026年6月21日', en: 'June 21, 2026', th: '21 มิถุนายน 2569' },
    changes: {
      vi: [
        { type: 'fix', text: 'Sửa lỗi seller info – avatar không tải được, xử lý lỗi mạng và fallback mặc định' },
        { type: 'fix', text: 'Sửa lỗi thẻ tag trùng lặp trong history – mỗi lần sửa giá chỉ tạo 1 record duy nhất' },
        { type: 'fix', text: 'Sửa lỗi cuộn trang không mượt, re-render thừa, thẻ IP biến mất' },
        { type: 'fix', text: 'Cập nhật memo comparison cho MerchCard để giảm re-render không cần thiết' },
        { type: 'fix', text: 'Sửa lỗi server SSL/HTTP gây lỗi tải tài nguyên, khởi động lại dịch vụ' },
        { type: 'feature', text: 'Thêm dialog chi tiết lịch sử (popup xem chi tiết sửa đổi mỗi record)' },
        { type: 'feature', text: 'Thẻ tag trong thẻ card: layout 1 hàng, placeholder cố định để đồng bộ chiều cao' },
        { type: 'feature', text: 'Click được city badge với hover feedback và cursor pointer' },
        { type: 'feature', text: 'Tối ưu URL – chuyển từ hash (#) sang path (/vi/item/...) thân thiện SEO' },
        { type: 'feature', text: 'Thêm ngôn ngữ Thái (ไทย) hỗ trợ đa ngôn ngữ' },
      ],
      zh: [
        { type: 'fix', text: '修復 seller info 头像加载失败，处理网络错误并自动显示默认头像' },
        { type: 'fix', text: '修復修改记录重复问题 — 每次改价仅产生 1 条历史记录' },
        { type: 'fix', text: '修復首页滚动卡顿、多余 re-render、IP 标签消失问题' },
        { type: 'fix', text: '更新 MerchCard 的 memo 比较逻辑，减少不必要的重渲染' },
        { type: 'fix', text: '修復服务器 SSL/HTTP 配置导致资源加载失败，重启服务' },
        { type: 'feature', text: '新增历史记录详情弹窗（点击任意记录查看完整修改信息）' },
        { type: 'feature', text: '卡片 tag 区：单行布局，固定高度占位，确保卡片尺寸一致' },
        { type: 'feature', text: '城市 badge 可点击，带悬停反馈和光标提示' },
        { type: 'feature', text: 'URL优化 - 从hash路由(#)迁移到SEO友好的path路由(/vi/item/...)' },
        { type: 'feature', text: '新增泰语(ไทย)支持多语言切换' },
      ],
      en: [
        { type: 'fix', text: 'Fixed seller info avatar loading — proper error handling + fallback avatar' },
        { type: 'fix', text: 'Fixed duplicate history records — one price edit = one record' },
        { type: 'fix', text: 'Fixed homepage scroll lag, redundant re-renders, missing IP tags' },
        { type: 'fix', text: 'Updated MerchCard memo comparison logic to reduce unnecessary re-renders' },
        { type: 'fix', text: 'Fixed server SSL/HTTP config causing asset load errors, restarted service' },
        { type: 'feature', text: 'Added history detail dialog (click any record to view full edit info)' },
        { type: 'feature', text: 'Card tag area: single-row layout, fixed-height placeholder for consistent sizing' },
        { type: 'feature', text: 'City badge is clickable with hover feedback and cursor hint' },
        { type: 'feature', text: 'URL optimization – migrated from hash (#) to SEO-friendly path (/vi/item/...) routing' },
        { type: 'feature', text: 'Added Thai (ไทย) language support for multilingual switching' },
      ],
      th: [
        { type: 'fix', text: 'แก้ไข seller info – อวาตาร์โหลดไม่ได้ จัดการข้อผิดพลาดเครือข่ายและแสดงอวาตาร์เริ่มต้น' },
        { type: 'fix', text: 'แก้ไขประวัติการแก้ไขซ้ำ – การแก้ไขราคาครั้งเดียวสร้างเพียง 1 รายการ' },
        { type: 'fix', text: 'แก้ไขการเลื่อนหน้ากระตุก re-render เกินไป แท็ก IP หายไป' },
        { type: 'fix', text: 'อัปเดต memo comparison ของ MerchCard เพื่อลด re-render ที่ไม่จำเป็น' },
        { type: 'fix', text: 'แก้ไข config SSL/HTTP ของ server ที่ทำให้ asset โหลดผิดพลาด' },
        { type: 'feature', text: 'เพิ่ม dialog รายละเอียดประวัติ (คลิกดูรายละเอียดการแก้ไขแต่ละรายการ)' },
        { type: 'feature', text: 'พื้นที่แท็กในการ์ด: layout แถวเดียว กำหนดความสูงคงที่เพื่อความสม่ำเสมอ' },
        { type: 'feature', text: 'city badge คลิกได้พร้อม hover feedback และ cursor hint' },
        { type: 'feature', text: 'เพิ่มประสิทธิภาพ URL - ย้ายจาก hash (#) ไปเป็น path (/vi/item/...) ที่เป็นมิตรกับ SEO' },
        { type: 'feature', text: 'เพิ่มภาษาไทย (ไทย) รองรับการสลับภาษาหลายภาษา' },
      ],
    },
  },
  {
    ver: 'V1.0.3',
    date: { vi: '13 tháng 6, 2026', zh: '2026年6月13日', en: 'June 13, 2026' },
    changes: {
      vi: [
        { type: 'feature', text: 'Thêm số phiên bản V1.0.3 vào chân trang' },
        { type: 'feature', text: 'Trang Điều khoản Sử dụng (VI/ZH/EN) – tuân thủ pháp luật Việt Nam' },
        { type: 'feature', text: 'Trang Chính sách Bảo mật (VI/ZH/EN) – tuân thủ Luật An ninh mạng VN' },
        { type: 'feature', text: 'Liên kết chân trang dẫn đến trang Điều khoản / Riêng tư / Liên hệ' },
      ],
      zh: [
        { type: 'feature', text: '頁腳新增版本號 V1.0.3' },
        { type: 'feature', text: '服務條款頁面（VI/ZH/EN）— 符合越南法律' },
        { type: 'feature', text: '隱私政策頁面（VI/ZH/EN）— 符合越南《網路安全法》' },
        { type: 'feature', text: '頁腳連結指向服務條款 / 隱私政策 / 聯絡我們頁面' },
      ],
      en: [
        { type: 'feature', text: 'Version number V1.0.3 added to footer' },
        { type: 'feature', text: 'Terms of Service page (VI/ZH/EN) – compliant with Vietnam law' },
        { type: 'feature', text: 'Privacy Policy page (VI/ZH/EN) – compliant with Vietnam Cybersecurity Law' },
        { type: 'feature', text: 'Footer links now navigate to Terms / Privacy / Contact pages' },
      ],
    },
  },
  {
    ver: 'V1.0.2',
    date: { vi: '13 tháng 6, 2026', zh: '2026年6月13日', en: 'June 13, 2026' },
    changes: {
      vi: [
        { type: 'feature', text: 'Giao diện thích ứng điện thoại (mobile responsive)' },
        { type: 'feature', text: 'Sidebar tự thu gọn trên mobile, thẻ hàng 2 cột' },
        { type: 'feature', text: 'Header: slogan "Mua/bán merch..." với nút BUY/SELL inline' },
        { type: 'feature', text: 'Hệ thống chat IM hoàn chỉnh (gửi/nhận tin nhắn thời gian thực)' },
        { type: 'feature', text: 'Icon chat hiển thị số tin nhắn chưa đọc, danh sách hội thoại có chấm đỏ' },
        { type: 'feature', text: 'Chat window: quay lại danh sách, cùng panel với animation' },
        { type: 'feature', text: 'Tin nhắn IM tự động xóa sau 30 ngày' },
        { type: 'feature', text: 'Nhớ đăng nhập (Remember me) – cookie 30 ngày' },
        { type: 'fix', text: 'Sửa lỗi IM không gửi được (ft_token là httpOnly, JS không đọc được)' },
        { type: 'fix', text: 'Sửa lỗi IM hiển thị "Connecting", tin nhắn không hiện trong dialog' },
      ],
      zh: [
        { type: 'feature', text: '手機端自適應介面（mobile responsive）' },
        { type: 'feature', text: '手機端側邊欄自動摺疊，商品卡片2列顯示' },
        { type: 'feature', text: '頁頭：標語「買/賣周邊...」內嵌 BUY/SELL 按鈕' },
        { type: 'feature', text: '完整 IM 聊天系統（即時收發訊息）' },
        { type: 'feature', text: '聊天圖示顯示未讀訊息數，對話列表有紅點提示' },
        { type: 'feature', text: '聊天視窗：返回列表，同面板動畫切換' },
        { type: 'feature', text: 'IM 訊息自動清理（30天）' },
        { type: 'feature', text: '記住登入狀態（Remember me）— 30天 cookie' },
        { type: 'fix', text: '修復 IM 無法發送問題（ft_token 為 httpOnly，JS 無法讀取）' },
        { type: 'fix', text: '修復 IM 顯示「Connecting」、訊息不在對話框中的問題' },
      ],
      en: [
        { type: 'feature', text: 'Mobile responsive interface' },
        { type: 'feature', text: 'Sidebar auto-collapses on mobile, items show in 2-column grid' },
        { type: 'feature', text: 'Header: slogan "Buy/sell merch..." with inline BUY/SELL buttons' },
        { type: 'feature', text: 'Complete IM chat system (real-time send/receive)' },
        { type: 'feature', text: 'Chat icon shows unread count, conversation list has red dots' },
        { type: 'feature', text: 'Chat window: back to list, same panel with animation' },
        { type: 'feature', text: 'IM messages auto-delete after 30 days' },
        { type: 'feature', text: 'Remember me login – 30-day cookie' },
        { type: 'fix', text: 'Fixed IM not sending (ft_token is httpOnly, JS cannot read it)' },
        { type: 'fix', text: 'Fixed IM showing "Connecting", messages not appearing in dialog' },
      ],
    },
  },
  {
    ver: 'V1.0.1',
    date: { vi: '12 tháng 6, 2026', zh: '2026年6月12日', en: 'June 12, 2026' },
    changes: {
      vi: [
        { type: 'feature', text: 'Hệ thống bình luận (Comment) cho từng sản phẩm' },
        { type: 'feature', text: 'Bình luận lồng nhau (reply) tối đa 3 cấp' },
        { type: 'feature', text: 'Mặc định thu gọn tất cả reply, có thể mở rộng/thu gọn' },
        { type: 'feature', text: 'Hiển thị 5 bình luận đầu, nhấn "Xem thêm" để mở rộng' },
        { type: 'feature', text: 'Giới hạn reply 100 ký tự, bình luận chính 500 ký tự' },
        { type: 'feature', text: 'Hệ thống thông báo (Notification bell trong Header)' },
        { type: 'feature', text: 'Thông báo đọc tự động khi mở, đánh dấu đã đọc thủ công' },
        { type: 'fix', text: 'Sửa lỗi chỉ hiện 1 thẻ hàng (seed data thiếu expires_at)' },
        { type: 'fix', text: 'Sửa lỗi trang bị crash khi quay lại từ ItemPage (JSX lỗi)' },
        { type: 'fix', text: 'Sửa lỗi nhấn thông báo vào trang loading (không scroll đến comments)' },
      ],
      zh: [
        { type: 'feature', text: '商品評論（Comment）系統' },
        { type: 'feature', text: '巢狀回覆（reply）最多3級' },
        { type: 'feature', text: '預設摺疊所有回覆，可展開／摺疊' },
        { type: 'feature', text: '預設顯示5則評論，點擊「查看更多」展開' },
        { type: 'feature', text: '回覆限制100字，主評論限制500字' },
        { type: 'feature', text: '通知系統（Header 內通知鈴鐺）' },
        { type: 'feature', text: '開啟時自動標記已讀，支援手動標記已讀' },
        { type: 'fix', text: '修復只顯示1張卡片問題（seed data 缺少 expires_at）' },
        { type: 'fix', text: '修復從 ItemPage 返回時頁面崩潰（JSX 錯誤）' },
        { type: 'fix', text: '修復點擊通知進入載入頁問題（未捲動到評論）' },
      ],
      en: [
        { type: 'feature', text: 'Comment system for each item' },
        { type: 'feature', text: 'Nested reply up to 3 levels' },
        { type: 'feature', text: 'Replies folded by default, can expand/collapse' },
        { type: 'feature', text: 'Show 5 comments by default, "Show more" to expand' },
        { type: 'feature', text: 'Reply limit 100 chars, top-level comment limit 500 chars' },
        { type: 'feature', text: 'Notification system (bell icon in Header)' },
        { type: 'feature', text: 'Auto-mark read when opening, manual mark read supported' },
        { type: 'fix', text: 'Fixed only 1 card showing (seed data missing expires_at)' },
        { type: 'fix', text: 'Fixed page crash on back from ItemPage (JSX error)' },
        { type: 'fix', text: 'Fixed clicking notification goes to loading page (not scrolling to comments)' },
      ],
    },
  },
  {
    ver: 'V1.0.0',
    date: { vi: '12 tháng 6, 2026', zh: '2026年6月12日', en: 'June 12, 2026' },
    changes: {
      vi: [
        { type: 'feature', text: 'Ra mắt FunOshi – Nền tảng thông tin trao đổi merch fandom' },
        { type: 'feature', text: 'Đăng ký / Đăng nhập với email, khu vực, kênh liên lạc' },
        { type: 'feature', text: 'Đăng bài bán hàng: chọn danh mục, tải ảnh, chi tiết, giá, xác nhận' },
        { type: 'feature', text: 'Duyệt bài: lọc theo danh mục, khu vực, giá, thời gian' },
        { type: 'feature', text: 'Trang cá nhân: chỉnh sửa hồ sơ, xem đánh giá' },
        { type: 'feature', text: 'Yêu thích (Favorites) và lưu bài' },
        { type: 'feature', text: 'Đa ngôn ngữ: Tiếng Việt / 繁體中文 / English' },
        { type: 'feature', text: 'Giao diện tối (Dark mode) mặc định' },
      ],
      zh: [
        { type: 'feature', text: 'FunOshi 正式發佈 – 粉絲周邊資訊交流平台' },
        { type: 'feature', text: '註冊／登入：信箱、地區、聯繫方式' },
        { type: 'feature', text: '刊登商品：選擇分類、上傳圖片、詳情、定價、確認' },
        { type: 'feature', text: '瀏覽商品：按分類、地區、價格、時間篩選' },
        { type: 'feature', text: '個人中心：編輯資料、查看評價' },
        { type: 'feature', text: '收藏（Favorites）和儲存貼文' },
        { type: 'feature', text: '多語言：越南語 / 繁體中文 / English' },
        { type: 'feature', text: '預設深色模式（Dark mode）' },
      ],
      en: [
        { type: 'feature', text: 'FunOshi launched – Fandom merch info exchange platform' },
        { type: 'feature', text: 'Register/Login: email, region, contact channels' },
        { type: 'feature', text: 'List item: category, upload images, details, pricing, confirm' },
        { type: 'feature', text: 'Browse: filter by category, region, price, time' },
        { type: 'feature', text: 'Profile: edit profile, view reviews' },
        { type: 'feature', text: 'Favorites and save listings' },
        { type: 'feature', text: 'Multi-language: Vietnamese / Traditional Chinese / English' },
        { type: 'feature', text: 'Dark mode by default' },
      ],
    },
  },
];

const TYPE_COLOR = { feature: '#34d399', fix: '#f59e0b', breaking: '#f87171' };
const TYPE_LABEL = {
  vi: { feature: 'Tính năng', fix: 'Sửa lỗi', breaking: 'Thay đổi lớn' },
  zh: { feature: '新功能', fix: '修復', breaking: '重大變更' },
  en: { feature: 'Feature', fix: 'Fix', breaking: 'Breaking' },
};

export default function VersionHistoryPage({ lang, onBack }) {
  const [tab, setTab] = useState(lang || 'vi');

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--t1)' }}>
      {/* Header */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: 'rgba(18,18,20,0.92)', backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--bd)', padding: '12px 16px',
        display: 'flex', alignItems: 'center', gap: 12,
      }}>
        <button onClick={onBack} style={{
          background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)',
          borderRadius: 8, padding: '6px 12px', color: 'var(--t2)',
          fontSize: 13, cursor: 'pointer', fontWeight: 600,
        }}>← {tab === 'vi' ? 'Quay lại' : tab === 'zh' ? '返回' : 'Back'}</button>
        <span style={{ fontWeight: 700, fontSize: 15 }}>
          {tab === 'vi' ? 'Lịch sử phiên bản' : tab === 'zh' ? '版本歷史' : 'Version History'}
        </span>
        {/* Lang tabs */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
          {['vi','zh','en'].map(l => (
            <button key={l} onClick={() => setTab(l)} style={{
              padding: '4px 10px', borderRadius: 6, border: 'none',
              background: tab === l ? 'var(--pink)' : 'rgba(255,255,255,0.06)',
              color: tab === l ? '#fff' : 'var(--t3)', fontSize: 12, cursor: 'pointer', fontWeight: 600,
            }}>{l === 'vi' ? 'VI' : l === 'zh' ? '中文' : 'EN'}</button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '32px 20px 60px' }}>
        {VERSIONS.map((v, vi) => (
          <div key={v.ver} style={{
            marginBottom: vi < VERSIONS.length - 1 ? 40 : 0,
            paddingBottom: vi < VERSIONS.length - 1 ? 32 : 0,
            borderBottom: vi < VERSIONS.length - 1 ? '1px solid var(--bd)' : 'none',
          }}>
            {/* Version header */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 16 }}>
              <span style={{
                fontSize: 22, fontWeight: 800, color: 'var(--pink)',
                letterSpacing: '-0.02em',
              }}>{v.ver}</span>
              <span style={{ fontSize: 13, color: 'var(--t3)' }}>{v.date[tab] || v.date.vi}</span>
            </div>

            {/* Changes list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {v.changes[tab || 'vi'].map((c, ci) => (
                <div key={ci} style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                    background: TYPE_COLOR[c.type] || '#666',
                    color: '#000', flexShrink: 0, marginTop: 2,
                    lineHeight: '18px',
                  }}>{TYPE_LABEL[tab]?.[c.type] || c.type}</span>
                  <span style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--t2)' }}>{c.text}</span>
                </div>
              ))}
            </div>
          </div>
        ))}

        <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid var(--bd)', fontSize: 12, color: 'var(--t3)' }}>
          © 2026 FunOshi V1.0.4
        </div>
      </div>
    </div>
  );
}
