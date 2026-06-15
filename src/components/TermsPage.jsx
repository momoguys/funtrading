import React, { useState } from 'react';
import R from '../i18n';

/* ── Terms of Service content (VI / ZH / EN) ── */
const CONTENT = {
  vi: {
    title: 'Điều Khoản Sử Dụng FunOshi',
    effective: 'Có hiệu lực từ: 13 tháng 6, 2026',
    sections: [
      {
        h: '1. Giới thiệu chung',
        p: 'FunOshi ("Nền tảng") là một nền tảng thông tin trực tuyến, cho phép người dùng đăng tải, tìm kiếm và trao đổi thông tin về các sản phẩm phụ kiện fandom, hàng sưu tầm và đồ dùng liên quan đến văn hóa pop, anime, game và các loại hình giải trí tương tự. FunOshi KHÔNG phải là một nền tảng thương mại điện tử, KHÔNG phải là sàn giao dịch mua bán hàng hóa, và KHÔNG tham gia vào bất kỳ giao dịch mua bán, thanh toán hoặc vận chuyển nào giữa người dùng.'
      },
      {
        h: '2. Tuyên bố miễn trừ trách nhiệm (Disclaimer)',
        p: 'FunOshi chỉ cung cấp không gian thông tin để người dùng tự đăng tải và trao đổi thông tin. Nền tảng:',
        ul: [
          'KHÔNG xác minh tính xác thực, chất lượng, tình trạng hoặc nguồn gốc của bất kỳ sản phẩm nào được đăng tải;',
          'KHÔNG chịu trách nhiệm về bất kỳ giao dịch, tranh chấp, thiệt hại hoặc mất mát nào phát sinh giữa người dùng;',
          'KHÔNG cung cấp dịch vụ thanh toán, bảo lãnh giao dịch, hoặc giữ tiền của người dùng;',
          'KHÔNG chịu trách nhiệm về hành vi gian lận, lừa đảo hoặc vi phạm pháp luật của bất kỳ người dùng nào;',
          'Có quyền xóa bỏ bất kỳ nội dung nào vi phạm quy định mà không cần báo trước.',
        ]
      },
      {
        h: '3. Rủi ro giao dịch ngoài nền tảng',
        p: 'Mọi liên lạc, thỏa thuận và giao dịch giữa người mua và người bán đều diễn ra BÊN NGOÀI nền tảng FunOshi (qua các kênh liên lạc bên thứ ba như Facebook, Zalo, Telegram, v.v.). FunOshi không kiểm soát và không chịu trách nhiệm về:',
        ul: [
          'Nội dung trao đổi giữa người dùng;',
          'Việc thanh toán hoặc chuyển tiền giữa người dùng;',
          'Chất lượng hoặc tình trạng thực tế của sản phẩm;',
          'Bất kỳ rủi ro, tổn thất hoặc thiệt hại nào phát sinh từ giao dịch ngoài nền tảng.',
        ]
      },
      {
        h: '4. Nghĩa vụ của người dùng',
        p: 'Khi sử dụng FunOshi, bạn đồng ý:',
        ul: [
          'Tự chịu trách nhiệm về tính xác thực của thông tin bạn đăng tải;',
          'Tự kiểm tra, xác minh danh tính và uy tín của đối tác giao dịch;',
          'Tự chịu mọi rủi ro và hậu quả phát sinh từ giao dịch ngoài nền tảng;',
          'Không sử dụng nền tảng cho mục đích lừa đảo, gian lận hoặc vi phạm pháp luật;',
          'Tuân thủ các quy định pháp luật hiện hành tại quốc gia bạn cư trú.',
        ]
      },
      {
        h: '5. Quy định pháp lý tại Việt Nam',
        p: 'FunOshi hoạt động dưới dạng nền tảng cung cấp thông tin, không phải là "sàn giao dịch thương mại điện tử" theo quy định tại Nghị định 52/2013/NĐ-CP và Nghị định 85/2021/NĐ-CP của Chính phủ Việt Nam. FunOshi không thu phí giao dịch, không giữ tiền của khách hàng, và không can thiệp vào quá trình giao dịch giữa người dùng. Người dùng tự chịu trách nhiệm kê khai và nộp thuế (nếu có) theo quy định pháp luật.'
      },
      {
        h: '6. Quyền sở hữu trí tuệ',
        p: 'FunOshi tôn trọng quyền sở hữu trí tuệ của bên thứ ba. Nếu bạn tin rằng nội dung nào trên nền tảng vi phạm quyền sở hữu trí tuệ của bạn, vui lòng liên hệ với chúng tôi qua email được cung cấp trong phần Liên hệ. Chúng tôi sẽ xem xét và xử lý các khiếu nại một cách hợp lý.'
      },
      {
        h: '7. Giới hạn trách nhiệm pháp lý',
        p: 'Trong mọi trường hợp, FunOshi và các bên liên quan sẽ KHÔNG chịu trách nhiệm pháp lý hoặc bồi thường cho bất kỳ thiệt hại gián tiếp, ngẫu nhiên hoặc hệ quả nào phát sinh từ hoặc liên quan đến việc sử dụng nền tảng, bao gồm nhưng không giới hạn ở: mất lợi nhuận, mất dữ liệu, hoặc các khiếu nại từ bên thứ ba.'
      },
      {
        h: '8. Thay đổi điều khoản',
        p: 'FunOshi có quyền cập nhật Điều khoản Sử dụng này bất kỳ lúc nào. Các thay đổi sẽ có hiệu lực ngay khi được đăng tải trên nền tảng. Việc bạn tiếp tục sử dụng nền tảng sau khi có thay đổi đồng nghĩa với việc bạn chấp nhận các điều khoản mới.'
      },
      {
        h: '9. Luật áp dụng và giải quyết tranh chấp',
        p: 'Điều khoản này được điều chỉnh bởi pháp luật Việt Nam. Mọi tranh chấp phát sinh sẽ được giải quyết thông qua thương lượng thiện chí. Nếu không đạt được thỏa thuận, tranh chấp sẽ được đưa ra Tòa án có thẩm quyền tại Việt Nam để giải quyết.'
      },
      {
        h: '10. Thông tin liên hệ',
        p: 'Mọi thắc mắc về Điều khoản Sử dụng, vui lòng liên hệ: email: support@funoshi.com'
      },
    ],
  },
  zh: {
    title: 'FunOshi 服務條款',
    effective: '生效日期：2026年6月13日',
    sections: [
      {
        h: '1. 概述',
        p: 'FunOshi（「本平台」）是一個線上資訊平台，允許使用者發布、搜尋和交換有關粉絲周邊、收藏品及與流行文化、動漫、遊戲及相關娛樂形式相關的物品資訊。FunOshi 並非電子商務平台，並非商品買賣交易平台，也不參與使用者之間的任何買賣、支付或物流交易。'
      },
      {
        h: '2. 免責聲明',
        p: 'FunOshi 僅提供資訊空間供使用者自行發布和交換資訊。本平台：',
        ul: [
          '不核實任何已發布商品的真實性、品質、狀況或來源；',
          '不對使用者之間產生的任何交易、爭議、損害或損失負責；',
          '不提供支付服務、交易擔保或代管使用者資金；',
          '不對任何使用者的欺詐、詐騙或違法行為負責；',
          '有權隨時刪除任何違規內容，無須事先通知。',
        ]
      },
      {
        h: '3. 站外交易風險',
        p: '買家與賣家之間的所有聯繫、協商和交易均發生在 FunOshi 平台之外（透過 Facebook、Zalo、Telegram 等第三方通訊管道）。FunOshi 不控制且不對以下事項負責：',
        ul: [
          '使用者之間的交流內容；',
          '使用者之間的付款或轉帳；',
          '商品的實際品質或狀況；',
          '站外交易產生的任何風險、損失或損害。',
        ]
      },
      {
        h: '4. 使用者義務',
        p: '使用 FunOshi 即表示您同意：',
        ul: [
          '自行承擔您所發布資訊的真實性責任；',
          '自行核查、驗證交易對手的身份和信譽；',
          '自行承擔站外交易產生的一切風險和後果；',
          '不將平台用於欺詐、詐騙或違反法律之目的；',
          '遵守您所在國家／地區的適用法律規定。',
        ]
      },
      {
        h: '5. 越南法律規定',
        p: 'FunOshi 以資訊平台形式營運，不屬於越南政府第 52/2013/NĐ-CP 號和第 85/2021/NĐ-CP 號議定書定義的「電子商務交易平台」。FunOshi 不收取交易費用、不代管客戶資金、不干預使用者之間的交易過程。使用者自行負責根據法律規定申報和繳納稅款（如有）。'
      },
      {
        h: '6. 智慧財產權',
        p: 'FunOshi 尊重第三方的智慧財產權。如果您認為平台上的任何內容侵犯了您的智慧財產權，請透過聯繫部分提供的電子郵件與我們聯繫。我們將合理審查和處理投訴。'
      },
      {
        h: '7. 法律責任限制',
        p: '在任何情況下，FunOshi 及相關方均不對因使用本平台而引起或與之相關的任何間接、偶然或後果性損害承擔法律責任或賠償責任，包括但不限於：利潤損失、資料遺失或第三方索賠。'
      },
      {
        h: '8. 條款修改',
        p: 'FunOshi 有權隨時更新本服務條款。修改將在平台上公佈後立即生效。您在修改後繼續使用平台即表示接受新條款。'
      },
      {
        h: '9. 適用法律與爭議解決',
        p: '本條款受越南法律管轄。任何產生的爭議應透過友好協商解決。如無法達成協議，爭議將提交越南有管轄權的法院解決。'
      },
      {
        h: '10. 聯繫方式',
        p: '有關服務條款的任何疑問，請聯繫：信箱：support@funoshi.com'
      },
    ],
  },
  en: {
    title: 'FunOshi Terms of Service',
    effective: 'Effective Date: June 13, 2026',
    sections: [
      {
        h: '1. General Introduction',
        p: 'FunOshi ("the Platform") is an online information platform that allows users to post, search, and exchange information about fandom merchandise, collectibles, and items related to pop culture, anime, gaming, and similar entertainment forms. FunOshi is NOT an e-commerce platform, NOT a marketplace for buying and selling goods, and does NOT participate in any buying, selling, payment, or shipping transactions between users.'
      },
      {
        h: '2. Disclaimer of Liability',
        p: 'FunOshi only provides an information space for users to post and exchange information voluntarily. The Platform:',
        ul: [
          'Does NOT verify the authenticity, quality, condition, or origin of any posted item;',
          'Is NOT responsible for any transaction, dispute, damage, or loss arising between users;',
          'Does NOT provide payment services, transaction guarantees, or hold user funds;',
          'Is NOT responsible for any fraudulent, scam, or illegal conduct by any user;',
          'Reserves the right to remove any content that violates regulations without prior notice.',
        ]
      },
      {
        h: '3. Off-Platform Transaction Risks',
        p: 'All communication, negotiation, and transactions between buyers and sellers take place OUTSIDE the FunOshi platform (via third-party communication channels such as Facebook, Zalo, Telegram, etc.). FunOshi does not control and is NOT responsible for:',
        ul: [
          'The content of communication between users;',
          'Payment or money transfers between users;',
          'The actual quality or condition of items;',
          'Any risks, losses, or damages arising from off-platform transactions.',
        ]
      },
      {
        h: '4. User Obligations',
        p: 'By using FunOshi, you agree to:',
        ul: [
          'Take sole responsibility for the accuracy of information you post;',
          'Independently verify the identity and reputation of transaction counterparties;',
          'Bear all risks and consequences arising from off-platform transactions;',
          'Not use the platform for fraud, scams, or any unlawful purpose;',
          'Comply with all applicable laws and regulations in your jurisdiction.',
        ]
      },
      {
        h: '5. Legal Compliance – Vietnam',
        p: 'FunOshi operates as an information platform and is NOT a "social e-commerce platform" as defined under Decree 52/2013/NĐ-CP and Decree 85/2021/NĐ-CP of the Vietnamese Government. FunOshi does not charge transaction fees, does not hold customer funds, and does not intervene in transactions between users. Users are solely responsible for tax declaration and payment (if applicable) under applicable laws.'
      },
      {
        h: '6. Intellectual Property',
        p: 'FunOshi respects third-party intellectual property rights. If you believe any content on the platform infringes your intellectual property rights, please contact us via the email provided in the Contact section. We will review and handle complaints in a reasonable manner.'
      },
      {
        h: '7. Limitation of Legal Liability',
        p: 'In no event shall FunOshi or its affiliates be liable for any indirect, incidental, or consequential damages arising out of or related to the use of the platform, including but not limited to loss of profits, loss of data, or third-party claims.'
      },
      {
        h: '8. Changes to Terms',
        p: 'FunOshi reserves the right to update these Terms of Service at any time. Changes will become effective immediately upon posting on the platform. Your continued use of the platform after changes constitutes acceptance of the new terms.'
      },
      {
        h: '9. Governing Law and Dispute Resolution',
        p: 'These terms are governed by the laws of Vietnam. Any dispute arising shall be resolved through good-faith negotiation. If no agreement is reached, the dispute shall be submitted to a competent court in Vietnam.'
      },
      {
        h: '10. Contact Information',
        p: 'For any questions about these Terms of Service, please contact: Email: support@funoshi.com'
      },
    ],
  },
};

export default function TermsPage({ lang, onBack }) {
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
