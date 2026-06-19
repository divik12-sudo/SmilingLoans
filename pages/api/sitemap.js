export default function handler(req, res) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://smilingloans.in';

  const pages = [
    { url: '/',                changefreq: 'weekly',  priority: '1.0' },
    { url: '/?page=home-loan',         changefreq: 'monthly', priority: '0.9' },
    { url: '/?page=lap',               changefreq: 'monthly', priority: '0.8' },
    { url: '/?page=balance-transfer',  changefreq: 'monthly', priority: '0.8' },
    { url: '/?page=construction',      changefreq: 'monthly', priority: '0.7' },
    { url: '/?page=plot-loan',         changefreq: 'monthly', priority: '0.7' },
    { url: '/?page=nri-loan',          changefreq: 'monthly', priority: '0.7' },
    { url: '/?page=topup-loan',        changefreq: 'monthly', priority: '0.6' },
    { url: '/?page=repair-loan',       changefreq: 'monthly', priority: '0.6' },
    { url: '/?page=tools',             changefreq: 'monthly', priority: '0.8' },
    { url: '/?page=about',             changefreq: 'yearly',  priority: '0.5' },
    { url: '/login',                   changefreq: 'yearly',  priority: '0.3' },
  ];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p => `  <url>
    <loc>${baseUrl}${p.url}</loc>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
  res.status(200).send(sitemap);
}
