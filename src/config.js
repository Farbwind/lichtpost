import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const hex = (v) => (/^#[0-9a-fA-F]{3,8}$/.test(v || '') ? v : null);

export const config = {
  port: Number(process.env.PORT) || 3000,
  adminPassword: process.env.ADMIN_PASSWORD || '',
  secret: process.env.SECRET || '',
  brandName: process.env.BRAND_NAME || 'Lichtpost',
  brandUrl: process.env.BRAND_URL || '',
  accent: hex(process.env.ACCENT_COLOR) || '#24406b',
  baseUrl: (process.env.BASE_URL || '').replace(/\/+$/, ''),
  footerText: process.env.FOOTER_TEXT || '',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 300,
  version: pkg.version,
};
