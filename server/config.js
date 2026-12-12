const isProd = process.env.NODE_ENV === 'production';

function required(name) {
  const v = process.env[name];
  if (!v && isProd) throw new Error(`Missing environment variable ${name}`);
  return v || '';
}

const jwtSecret = required('JWT_SECRET');
if (isProd && jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');

module.exports = {
  isProd,
  publicUrl: (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, ''),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    database: required('DB_NAME'),
    user: required('DB_USER'),
    password: process.env.DB_PASSWORD || ''
  },
  jwtSecret: jwtSecret || 'dev-only-secret-change-me-dev-only-secret',
  paystackSecret: process.env.PAYSTACK_SECRET_KEY || '',
  bank: {
    name: process.env.BANK_NAME || '',
    accountName: process.env.BANK_ACCOUNT_NAME || '',
    accountNumber: process.env.BANK_ACCOUNT_NUMBER || ''
  },
  whatsapp: process.env.WHATSAPP_NUMBER || '2348152342493',
  supportEmail: process.env.SUPPORT_EMAIL || 'support@drfix.ng'
};
