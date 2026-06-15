import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Caught error:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.hash = '#home';
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100vh', gap: 16, padding: 24, background: '#0d0d10', color: '#fff',
          fontFamily: '"Noto Sans TC", -apple-system, sans-serif',
        }}>
          <div style={{ fontSize: 48, marginBottom: 8 }}>💥</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: '#888', maxWidth: 420, textAlign: 'center', lineHeight: 1.6 }}>
            An unexpected error occurred. This may be due to a network issue or a temporary glitch.
          </p>
          {this.state.error && (
            <pre style={{
              fontSize: 11, color: '#f87171', background: 'rgba(255,255,255,0.04)',
              padding: '12px 16px', borderRadius: 'var(--radius-md)', maxWidth: 480, overflow: 'auto',
              whiteSpace: 'pre-wrap', wordBreak: 'break-all',
            }}>
              {this.state.error.message}
            </pre>
          )}
          <button onClick={this.handleReset} style={{
            marginTop: 8, padding: '12px 28px', background: 'linear-gradient(135deg, #e056a0, #8b5cf6)',
            border: 'none', borderRadius: 12, color: '#fff', fontSize: 14, fontWeight: 700,
            cursor: 'pointer', transition: 'opacity 0.2s',
          }} onMouseEnter={e => e.currentTarget.style.opacity = 0.85}
             onMouseLeave={e => e.currentTarget.style.opacity = 1}>
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
