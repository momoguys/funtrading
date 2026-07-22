import { useEffect } from 'react';

// Default SEO configuration
const DEFAULT_SEO = {
  title: 'FunOshi - Fandom Merch Exchange Platform',
  description: 'Buy, sell, and trade fandom merchandise. The safe marketplace for collectors and fans.',
  keywords: 'fandom, merch, trading, collectibles, figures, pins, badges',
  ogImage: '/backgroud/logo_FUN.png',
  siteUrl: 'https://funoshi.com',
};

// Update document head for SEO
export function updateSEO({
  title,
  description,
  keywords,
  ogImage,
  ogType = 'website',
  canonicalUrl,
  lang = 'en',
}) {
  const doc = document;
  const rootUrl = DEFAULT_SEO.siteUrl;
  const fullTitle = title ? `${title} | FunOshi` : DEFAULT_SEO.title;
  const fullDesc = description || DEFAULT_SEO.description;
  const fullKeywords = keywords || DEFAULT_SEO.keywords;
  const image = ogImage || DEFAULT_SEO.ogImage;
  const url = canonicalUrl ? `${rootUrl}${canonicalUrl}` : rootUrl;
  
  // Update title
  doc.title = fullTitle;
  
  // Update or create meta tags
  const updateMeta = (property, content, isProperty = false) => {
    const attr = isProperty ? 'property' : 'name';
    let meta = doc.querySelector(`meta[${attr}="${property}"]`);
    if (!meta) {
      meta = doc.createElement('meta');
      meta.setAttribute(attr, property);
      doc.head.appendChild(meta);
    }
    meta.setAttribute('content', content);
  };
  
  // Standard meta
  updateMeta('description', fullDesc, false);
  updateMeta('keywords', fullKeywords, false);
  
  // Open Graph
  updateMeta('og:title', fullTitle, true);
  updateMeta('og:description', fullDesc, true);
  updateMeta('og:image', image.startsWith('http') ? image : `${rootUrl}${image}`, true);
  updateMeta('og:type', ogType, true);
  updateMeta('og:url', url, true);
  updateMeta('og:site_name', 'FunOshi', true);
  
  // Twitter Card
  updateMeta('twitter:card', 'summary_large_image', false);
  updateMeta('twitter:title', fullTitle, false);
  updateMeta('twitter:description', fullDesc, false);
  updateMeta('twitter:image', image.startsWith('http') ? image : `${rootUrl}${image}`, false);
  
  // Language
  updateMeta('og:locale', lang === 'zh' ? 'zh_TW' : lang === 'vi' ? 'vi_VN' : lang === 'th' ? 'th_TH' : 'en_US', true);
  
  // Canonical URL
  let canonical = doc.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = doc.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    doc.head.appendChild(canonical);
  }
  canonical.setAttribute('href', url);
}

// SEO component for pages
export default function SEOMeta({ 
  title, 
  description, 
  keywords, 
  ogImage, 
  ogType,
  canonicalUrl,
  lang = 'en',
}) {
  useEffect(() => {
    updateSEO({
      title,
      description,
      keywords,
      ogImage,
      ogType,
      canonicalUrl,
      lang,
    });
    
    // Cleanup: reset to default on unmount
    return () => {
      document.title = DEFAULT_SEO.title;
    };
  }, [title, description, keywords, ogImage, ogType, canonicalUrl, lang]);
  
  return null;
}
