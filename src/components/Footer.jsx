const VERSION = 'V1.0.4';

export default function Footer({ tx, onNav }) {
  return (
    <footer style={{
      padding: '8px 12px',
      display: 'flex', 
      flexDirection: 'column', 
      alignItems: 'center',
      gap: '4px', 
      fontSize: '9px',
      color: '#444',
      textAlign: 'center',
    }}>
      <button onClick={() => onNav('versions')} style={{
        background: 'none', border: 'none', padding: 0,
        color: '#444', textDecoration: 'none',
        fontWeight: '400', letterSpacing: '0.02em',
        fontFamily: 'inherit', fontSize: '9px', cursor: 'pointer',
        transition: 'color 0.15s',
      }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--pink)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = '#444'; }}
      >&copy; 2026 FunOshi {VERSION}</button>
      <div style={{ display: 'flex', gap: '12px' }}>
      {[
        [tx.footerTerms, 'terms'],
        [tx.footerPrivacy, 'privacy'],
        [tx.footerContact, 'contact'],
      ].map(([label, page]) => (
        <button key={label} onClick={() => onNav(page)} style={{
          background: 'none', border: 'none', padding: 0,
          color: '#444', textDecoration: 'none',
          fontWeight: '400', transition: 'color 0.15s',
          fontFamily: 'inherit', fontSize: '9px', cursor: 'pointer',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--pink)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = '#444'; }}
        >{label}</button>
      ))}
      </div>
    </footer>
  );
}
