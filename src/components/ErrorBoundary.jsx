import React from 'react';

const errorLog = [];
const MAX_LOG = 50;

export function getErrorLog() {
  return [...errorLog];
}

function recordError(type, error, extra) {
  const entry = {
    type,
    message: error?.message || String(error),
    stack: error?.stack,
    time: new Date().toISOString(),
    extra,
  };
  errorLog.push(entry);
  if (errorLog.length > MAX_LOG) errorLog.shift();
  console.error(`[ErrorMonitor] ${type}:`, entry);
}

let installed = false;
export function installErrorMonitor() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => {
    recordError('window.error', e.error || e.message, { filename: e.filename, lineno: e.lineno, colno: e.colno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    recordError('unhandledrejection', e.reason);
  });
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null, showDetails: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    recordError('react.errorBoundary', error, { componentStack: info?.componentStack });
    this.setState({ info });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, info: null, showDetails: false });
    window.location.hash = '#home';
    window.location.reload();
  };

  toggleDetails = () => {
    this.setState(s => ({ showDetails: !s.showDetails }));
  };

  render() {
    if (this.state.hasError) {
      const { error, info, showDetails } = this.state;
      const isZh = navigator.language?.startsWith('zh');
      const isVi = navigator.language?.startsWith('vi');
      const title = isZh ? '出错了！' : isVi ? 'Đã xảy ra lỗi！' : 'Something went wrong';
      const desc = isZh
        ? '应用遇到了一个意外错误。您可以尝试刷新页面或返回首页。'
        : isVi
        ? 'Ứng dụng gặp lỗi không mong muốn. Vui lòng thử tải lại hoặc về trang chủ.'
        : 'The application encountered an unexpected error. You can try reloading or going home.';
      const detailsLabel = isZh ? '查看详情' : isVi ? 'Xem chi tiết' : 'Show Details';
      const hideLabel = isZh ? '隐藏详情' : isVi ? 'Ẩn chi tiết' : 'Hide Details';
      const reloadLabel = isZh ? '刷新页面' : isVi ? 'Tải lại' : 'Reload';
      const homeLabel = isZh ? '返回首页' : isVi ? 'Về trang chủ' : 'Go Home';
      const copyLabel = isZh ? '复制错误信息' : isVi ? 'Sao chép lỗi' : 'Copy Error';

      const errorText = [
        `Time: ${new Date().toISOString()}`,
        `URL: ${window.location.href}`,
        `Message: ${error?.message || String(error)}`,
        '',
        'Stack:',
        error?.stack || '(no stack)',
        '',
        info?.componentStack ? `Component Stack:\n${info.componentStack}` : '',
      ].filter(Boolean).join('\n');

      const copyError = () => {
        try {
          navigator.clipboard?.writeText(errorText);
        } catch {}
      };

      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          minHeight: '100vh', gap: 16, padding: 24, background: 'var(--bg, #0d0d10)', color: 'var(--t1, #fff)',
          fontFamily: '"Noto Sans TC", -apple-system, sans-serif', boxSizing: 'border-box',
        }}>
          <div style={{ fontSize: 56, marginBottom: 4 }}>💥</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{title}</h1>
          <p style={{ fontSize: 14, color: 'var(--t3, #888)', maxWidth: 480, textAlign: 'center', lineHeight: 1.6, margin: 0 }}>{desc}</p>
          {error && (
            <div style={{
              fontSize: 13, color: '#f87171', background: 'rgba(255,255,255,0.04)',
              padding: '10px 14px', borderRadius: 10, maxWidth: 560, width: '100%', wordBreak: 'break-word',
              border: '1px solid rgba(248,113,113,0.2)',
            }}>
              <strong>{error.message}</strong>
            </div>
          )}
          <button onClick={this.toggleDetails} style={{
            padding: '8px 16px', background: 'transparent', border: '1px solid var(--bd, rgba(255,255,255,0.1))',
            borderRadius: 8, color: 'var(--t2, #aaa)', fontSize: 12, cursor: 'pointer',
          }}>{showDetails ? hideLabel : detailsLabel}</button>
          {showDetails && (
            <pre style={{
              fontSize: 11, color: '#fca5a5', background: 'rgba(0,0,0,0.3)',
              padding: '14px 16px', borderRadius: 10, maxWidth: 560, width: '100%', overflow: 'auto',
              whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: '40vh',
              border: '1px solid rgba(255,255,255,0.06)', margin: 0,
            }}>{errorText}</pre>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button onClick={this.handleReset} style={{
              padding: '12px 24px', background: 'var(--pink, #ff0090)', border: 'none', borderRadius: 12,
              color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
            }}>{reloadLabel}</button>
            <button onClick={() => { window.location.href = '/'; }} style={{
              padding: '12px 24px', background: 'var(--s2, rgba(255,255,255,0.06))', border: '1px solid var(--bd, rgba(255,255,255,0.1))', borderRadius: 12,
              color: 'var(--t2, #aaa)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
            }}>{homeLabel}</button>
            {showDetails && (
              <button onClick={copyError} style={{
                padding: '12px 24px', background: 'transparent', border: '1px solid var(--bd, rgba(255,255,255,0.1))', borderRadius: 12,
                color: 'var(--t3, #666)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}>{copyLabel}</button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
