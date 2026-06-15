const VERSION = 'V1.0.3';

export default function Footer({ tx, onNav }) {
  return (
    <footer style={{
      borderTop: '1px solid rgba(255,255,255,0.06)',
      padding: '16px 24px',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      gap: '20px', flexWrap: 'wrap', fontSize: '12px',
      color: 'var(--t3)', background: 'var(--bg)',
    }}>
      <button onClick={() => onNav('versions')} style={{
        background: 'none', border: 'none', padding: 0,
        color: 'var(--t3)', textDecoration: 'none',
        fontWeight: '600', letterSpacing: '0.02em',
        fontFamily: 'inherit', fontSize: '12px', cursor: 'pointer',
        transition: 'color 0.15s',
      }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--pink)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t3)'; }}
      >&copy; 2026 FunOshi {VERSION}</button>
      {[
        [tx.footerTerms, 'terms'],
        [tx.footerPrivacy, 'privacy'],
        [tx.footerContact, 'contact'],
      ].map(([label, page]) => (
        <button key={label} onClick={() => onNav(page)} style={{
          background: 'none', border: 'none', padding: 0,
          color: 'var(--t3)', textDecoration: 'none',
          fontWeight: '500', transition: 'color 0.15s',
          fontFamily: 'inherit', fontSize: '12px', cursor: 'pointer',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--pink)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t3)'; }}
        >{label}</button>
      ))}
    </footer>
  );
}
