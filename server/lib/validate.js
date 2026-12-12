// Small, dependency-free input validation. Every route validates before touching the database.

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
    this.expose = true;
  }
}

function str(value, { name, min = 0, max = 500, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw new ValidationError(`${name} is required`);
  }
  if (typeof value !== 'string') throw new ValidationError(`${name} must be text`);
  const v = value.trim();
  if (v.length < min) throw new ValidationError(`${name} is too short`);
  if (v.length > max) throw new ValidationError(`${name} is too long`);
  return v;
}

function phone(value) {
  const v = str(value, { name: 'Phone number', min: 7, max: 20 });
  if (!/^\+?[0-9 ()-]{7,20}$/.test(v)) throw new ValidationError('Enter a valid phone number');
  return v;
}

function email(value, optional = true) {
  const v = str(value, { name: 'Email', max: 190, optional });
  if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new ValidationError('Enter a valid email address');
  return v;
}

function oneOf(value, allowed, name) {
  if (!allowed.includes(value)) throw new ValidationError(`${name} is not valid`);
  return value;
}

function int(value, { name, min = 0, max = 1e9, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw new ValidationError(`${name} is required`);
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new ValidationError(`${name} must be a whole number`);
  return n;
}

function slugify(text) {
  return String(text).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 150);
}

module.exports = { ValidationError, str, phone, email, oneOf, int, slugify };
