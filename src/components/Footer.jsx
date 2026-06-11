export default function Footer({ tx }) {
  return (
    <footer className="footer-bar">
      <span className="footer-text">&copy; {new Date().getFullYear()} FunTrading</span>
      {[
        [tx.footerTerms, '#'],
        [tx.footerPrivacy, '#'],
        [tx.footerContact, '#'],
      ].map(([label, href]) => (
        <a key={label} href={href} className="footer-link">{label}</a>
      ))}
    </footer>
  );
}
