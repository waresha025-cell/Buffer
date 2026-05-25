import crypto from 'node:crypto';
import { env } from '../config/env.js';

// AES-256-GCM. Output format: <iv>:<authTag>:<ciphertext>  (all hex)
const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const KEY = Buffer.from(env.TOKEN_ENCRYPTION_KEY, 'hex');

export function encrypt(plaintext) {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, KEY, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${ct.toString('hex')}`;
}

export function decrypt(payload) {
  const [ivHex, tagHex, ctHex] = payload.split(':');
  const decipher = crypto.createDecipheriv(ALGO, KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const pt = Buffer.concat([decipher.update(Buffer.from(ctHex, 'hex')), decipher.final()]);
  return pt.toString('utf8');
}
