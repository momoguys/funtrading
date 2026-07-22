import React from 'react';

export default function NotFoundPage({ lang, tx, onHome, path, reason, onDismiss }) {
  const isZh = lang === 'zh';
  const isVi = lang === 'vi';
  const title = isZh ? '404 - 页面未找到' : isVi ? '404 - Không tìm thấy trang' : '404 - Page Not Found';
  const defaultDesc = isZh
    ? '您访问的页面不存在或已被移除。'
    : isVi
    ? 'Trang bạn tìm kiếm không tồn tại hoặc đã bị xóa.'
    : 'The page you are looking for does not exist or has been removed.';
  const desc = reason || defaultDesc;
  const pathInfo = isZh ? '路径：' : isVi ? 'Đường dẫn：' : 'Path: ';
  const btnHome = isZh ? '返回首页' : isVi ? 'Về trang chủ' : 'Go Home';
  const btnBack = isZh ? '返回上一页' : isVi ? 'Quay lại' : 'Go Back';
  const btnDismiss = isZh ? '关闭' : isVi ? 'Đóng' : 'Dismiss';

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg)', gap: 16, padding: '40px 24px', textAlign: 'center',
    }}>
      <div style={{ fontSize: 72, marginBottom: 8, opacity: 0.8 }}>🔍</div>
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0, color: 'var(--t1)' }}>{title}</h1>
      <p style={{ fontSize: 14, color: 'var(--t2)', maxWidth: 420, lineHeight: 1.6, margin: 0 }}>{desc}</p>
      {path && (
        <div style={{
          fontSize: 12, color: 'var(--t3)', background: 'var(--s2)',
          padding: '8px 14px', borderRadius: 8, fontFamily: 'monospace', wordBreak: 'break-all',
          maxWidth: '90%',
        }}>
          {pathInfo}{path}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button onClick={onHome} style={{
          padding: '12px 24px', background: 'var(--pink)', border: 'none', borderRadius: 12,
          color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
        }}>{btnHome}</button>
        <button onClick={() => window.history.back()} style={{
          padding: '12px 24px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: 12,
          color: 'var(--t2)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
        }}>{btnBack}</button>
        {onDismiss && (
          <button onClick={onDismiss} style={{
            padding: '12px 24px', background: 'transparent', border: '1px solid var(--bd)', borderRadius: 12,
            color: 'var(--t3)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
          }}>{btnDismiss}</button>
        )}
      </div>
    </div>
  );
}
