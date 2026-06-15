import React, { useState } from 'react';
import R from '../i18n';

/* ── Privacy Policy content (VI / ZH / EN) ── */
const CONTENT = {
  vi: {
    title: 'Chính Sách Bảo Mật FunOshi',
    effective: 'Có hiệu lực từ: 13 tháng 6, 2026',
    sections: [
      {
        h: '1. Thông tin chúng tôi thu thập',
        p: 'Khi bạn sử dụng FunOshi, chúng tôi có thể thu thập các loại thông tin sau:',
        ul: [
          'Thông tin tài khoản: email, tên hiển thị, mật khẩu (được mã hóa), khu vực;',
          'Thông tin hồ sơ: ảnh đại diện, giới thiệu bản thân, kênh liên lạc (Facebook, Zalo, v.v.);',
          'Nội dung do người dùng tạo: bài đăng sản phẩm, bình luận, đánh giá, tin nhắn;',
          'Thông tin kỹ thuật: địa chỉ IP, loại trình duyệt, thiết bị, ngôn ngữ, múi giờ;',
          'Dữ liệu sử dụng: trang bạn truy cập, thời gian truy cập, tương tác với nội dung.',
        ]
      },
      {
        h: '2. Cách chúng tôi sử dụng thông tin',
        p: 'Chúng tôi sử dụng thông tin thu thập được để:',
        ul: [
          'Vận hành và duy trì nền tảng;',
          'Xác thực danh tính người dùng và bảo mật tài khoản;',
          'Hiển thị nội dung phù hợp với ngôn ngữ và khu vực của bạn;',
          'Gửi thông báo quan trọng (ví dụ: thông báo bình luận, tin nhắn);',
          'Cải thiện trải nghiệm người dùng và phát triển tính năng mới;',
          'Ngăn chặn gian lận, spam và hành vi vi phạm.',
        ]
      },
      {
        h: '3. Chia sẻ thông tin',
        p: 'FunOshi KHÔNG bán, cho thuê hoặc trao đổi thông tin cá nhân của bạn với bên thứ ba vì mục đích thương mại. Chúng tôi chỉ chia sẻ thông tin trong các trường hợp sau:',
        ul: [
          'Khi bạn chủ động hiển thị thông tin liên lạc (Zalo, Facebook, v.v.) trên hồ sơ công khai;',
          'Khi có yêu cầu bằng văn bản từ cơ quan nhà nước có thẩm quyền theo quy định pháp luật;',
          'Để bảo vệ quyền lợi hợp pháp của FunOshi hoặc người dùng khác;',
          'Trong trường hợp sáp nhập, mua bán doanh nghiệp (thông báo sẽ được gửi trước).',
        ]
      },
      {
        h: '4. Lưu trữ và bảo mật dữ liệu',
        p: 'Chúng tôi áp dụng các biện pháp bảo mật hợp lý để bảo vệ dữ liệu của bạn, bao gồm mã hóa mật khẩu, sử dụng kết nối HTTPS và kiểm soát truy cập dữ liệu. Tuy nhiên, không có phương thức truyền tải qua Internet nào là an toàn tuyệt đối. Bạn tự chịu rủi ro khi chia sẻ thông tin trực tuyến.'
      },
      {
        h: '5. Quyền của người dùng (theo pháp luật Việt Nam)',
        p: 'Theo quy định của Luật An ninh mạng và các văn bản liên quan tại Việt Nam, bạn có các quyền sau đối với dữ liệu cá nhân của mình:',
        ul: [
          'Quyền được thông báo về việc thu thập và xử lý dữ liệu;',
          'Quyền đồng ý hoặc từ chối việc thu thập dữ liệu (trừ trường hợp pháp luật có quy định khác);',
          'Quyền truy cập, xem, chỉnh sửa dữ liệu cá nhân của mình;',
          'Quyền yêu cầu xóa dữ liệu cá nhân (liên hệ: support@funoshi.com);',
          'Quyền rút lại sự đồng ý đã cho;',
          'Quyền khiếu nại về việc thu thập, xử lý dữ liệu cá nhân.',
        ]
      },
      {
        h: '6. Cookie và công nghệ theo dõi',
        p: 'FunOshi sử dụng cookie để duy trì phiên đăng nhập và ghi nhớ tùy chọn ngôn ngữ của bạn. Bạn có thể tắt cookie thông qua cài đặt trình duyệt, nhưng một số tính năng của nền tảng có thể không hoạt động bình thường.'
      },
      {
        h: '7. Liên kết đến bên thứ ba',
        p: 'Nền tảng có thể chứa liên kết đến các trang web hoặc dịch vụ bên thứ ba (ví dụ: Facebook, Zalo). FunOshi không chịu trách nhiệm về chính sách bảo mật của các bên thứ ba này. Vui lòng đọc chính sách bảo mật của họ trước khi cung cấp thông tin.'
      },
      {
        h: '8. Thay đổi chính sách bảo mật',
        p: 'Chúng tôi có thể cập nhật Chính sách Bảo mật này theo thời gian. Các thay đổi sẽ được đăng tải trên nền tảng. Việc bạn tiếp tục sử dụng FunOshi sau khi có thay đổi đồng nghĩa với việc bạn chấp nhận chính sách mới.'
      },
      {
        h: '9. Liên hệ',
        p: 'Nếu bạn có câu hỏi về Chính sách Bảo mật, vui lòng liên hệ: email: support@funoshi.com'
      },
    ],
  },
  zh: {
    title: 'FunOshi 隱私政策',
    effective: '生效日期：2026年6月13日',
    sections: [
      {
        h: '1. 我們收集的資訊',
        p: '當您使用 FunOshi 時，我們可能收集以下類型的資訊：',
        ul: [
          '帳戶資訊：電子郵箱、顯示名稱、密碼（加密）、地區；',
          '個人資料資訊：頭像、個人簡介、聯繫方式（Facebook、Zalo 等）；',
          '使用者產生內容：商品貼文、評論、評價、訊息；',
          '技術資訊：IP 位址、瀏覽器類型、裝置、語言、時區；',
          '使用數據：您存取的頁面、存取時間、與內容的互動。',
        ]
      },
      {
        h: '2. 我們如何使用資訊',
        p: '我們使用收集的資訊來：',
        ul: [
          '營運和維護平台；',
          '驗證使用者身份和帳戶安全；',
          '根據您的語言和地區顯示相關內容；',
          '發送重要通知（如評論通知、訊息通知）；',
          '改善使用者體驗和開發新功能；',
          '防止欺詐、垃圾訊息和違規行為。',
        ]
      },
      {
        h: '3. 資訊共用',
        p: 'FunOshi 不會出於商業目的出售、出租或交換您的個人資訊。我們僅在以下情況下共用資訊：',
        ul: [
          '當您主動在公開資料中顯示聯繫方式（Zalo、Facebook 等）時；',
          '當主管國家機構依法書面要求時；',
          '為保護 FunOshi 或其他使用者的合法權益；',
          '在企業合併、收購的情況下（將提前通知）。',
        ]
      },
      {
        h: '4. 資料儲存與安全',
        p: '我們採取合理的安全措施來保護您的資料，包含密碼加密、使用 HTTPS 連線和存取控制。然而，任何透過網際網路傳輸的方式都不是絕對安全的。您需自行承擔線上分享資訊的風險。'
      },
      {
        h: '5. 使用者權利（根據越南法律）',
        p: '根據越南《網路安全法》及相關規定，您對個人資料享有以下權利：',
        ul: [
          '被告知資料收集和處理情況的權利；',
          '同意或拒絕資料收集的權利（法律另有規定的除外）；',
          '存取、查看、修改個人資料的權利；',
          '要求刪除個人資料的權利（聯繫：support@funoshi.com）；',
          '撤回已同意的權利；',
          '對資料收集、處理行為提出申訴的權利。',
        ]
      },
      {
        h: '6. Cookie 和追蹤技術',
        p: 'FunOshi 使用 Cookie 來維持登入工作階段和記住您的語言偏好。您可以透過瀏覽器設定關閉 Cookie，但平台的某些功能可能無法正常運作。'
      },
      {
        h: '7. 第三方連結',
        p: '平台可能包含指向第三方網站或服務的連結（如 Facebook、Zalo）。FunOshi 不對這些第三方的隱私政策負責。請在提供資訊前閱讀他們的隱私政策。'
      },
      {
        h: '8. 隱私政策修改',
        p: '我們可能不時更新本隱私政策。修改將在平台上公佈。您在修改後繼續使用 FunOshi 即表示接受新政策。'
      },
      {
        h: '9. 聯繫方式',
        p: '如對本隱私政策有任何疑問，請聯繫：信箱：support@funoshi.com'
      },
    ],
  },
  en: {
    title: 'FunOshi Privacy Policy',
    effective: 'Effective Date: June 13, 2026',
    sections: [
      {
        h: '1. Information We Collect',
        p: 'When you use FunOshi, we may collect the following types of information:',
        ul: [
          'Account information: email, display name, password (encrypted), region;',
          'Profile information: avatar, bio, contact channels (Facebook, Zalo, etc.);',
          'User-generated content: item listings, comments, reviews, messages;',
          'Technical information: IP address, browser type, device, language, time zone;',
          'Usage data: pages you visit, access times, interactions with content.',
        ]
      },
      {
        h: '2. How We Use Information',
        p: 'We use the information collected to:',
        ul: [
          'Operate and maintain the platform;',
          'Authenticate users and secure accounts;',
          'Display content relevant to your language and region;',
          'Send important notifications (e.g., comment alerts, messages);',
          'Improve user experience and develop new features;',
          'Prevent fraud, spam, and policy violations.',
        ]
      },
      {
        h: '3. Information Sharing',
        p: 'FunOshi does NOT sell, rent, or trade your personal information to third parties for commercial purposes. We only share information in the following cases:',
        ul: [
          'When you voluntarily display contact information (Zalo, Facebook, etc.) on your public profile;',
          'When required by competent state authorities in writing under applicable law;',
          'To protect the legitimate rights of FunOshi or other users;',
          'In case of merger or business acquisition (advance notice will be provided).',
        ]
      },
      {
        h: '4. Data Storage and Security',
        p: 'We implement reasonable security measures to protect your data, including password encryption, HTTPS connections, and access controls. However, no method of transmission over the Internet is 100% secure. You acknowledge and accept the risk when sharing information online.'
      },
      {
        h: '5. User Rights (under Vietnam Law)',
        p: 'Under the Law on Cybersecurity and related regulations of Vietnam, you have the following rights regarding your personal data:',
        ul: [
          'Right to be informed about data collection and processing;',
          'Right to consent to or refuse data collection (except as provided by law);',
          'Right to access, view, and modify your personal data;',
          'Right to request deletion of personal data (contact: support@funoshi.com);',
          'Right to withdraw consent;',
          'Right to complain about data collection and processing.',
        ]
      },
      {
        h: '6. Cookies and Tracking Technologies',
        p: 'FunOshi uses cookies to maintain login sessions and remember your language preferences. You can disable cookies via browser settings, but some platform features may not function properly.'
      },
      {
        h: '7. Third-Party Links',
        p: 'The platform may contain links to third-party websites or services (e.g., Facebook, Zalo). FunOshi is not responsible for the privacy policies of these third parties. Please read their privacy policies before providing information.'
      },
      {
        h: '8. Changes to Privacy Policy',
        p: 'We may update this Privacy Policy from time to time. Changes will be posted on the platform. Your continued use of FunOshi after changes constitutes acceptance of the new policy.'
      },
      {
        h: '9. Contact',
        p: 'If you have questions about this Privacy Policy, please contact: Email: support@funoshi.com'
      },
    ],
  },
};

export default function PrivacyPage({ lang, onBack }) {
  const [tab, setTab] = useState(lang || 'vi');
  const c = CONTENT[tab] || CONTENT.vi;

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
        <span style={{ fontWeight: 700, fontSize: 15 }}>{c.title}</span>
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
        <div style={{ fontSize: 13, color: 'var(--t3)', marginBottom: 24 }}>{c.effective}</div>
        {c.sections.map((s, i) => (
          <div key={i} style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 10, color: 'var(--t1)' }}>{s.h}</h2>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--t2)', whiteSpace: 'pre-wrap' }}>{s.p}</p>
            {s.ul && (
              <ul style={{ paddingLeft: 20, marginTop: 8 }}>
                {s.ul.map((li, j) => (
                  <li key={j} style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--t2)', marginBottom: 4 }}>{li}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
        <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid var(--bd)', fontSize: 12, color: 'var(--t3)' }}>
          © 2026 FunOshi V1.0.3
        </div>
      </div>
    </div>
  );
}
