/**
 * Controlled Driver API probe (Node).
 * Usage:
 *   node scripts/driver-api-probe.mjs send-otp --mobile=98XXXXXXXX
 *   node scripts/driver-api-probe.mjs verify-otp --mobile=98XXXXXXXX --otp=123456
 *   node scripts/driver-api-probe.mjs me --access=TOKEN
 *   node scripts/driver-api-probe.mjs refresh --refresh=TOKEN
 *   node scripts/driver-api-probe.mjs logout --access=TOKEN
 *   node scripts/driver-api-probe.mjs registration --access=TOKEN [--body-file=path.json]
 *   node scripts/driver-api-probe.mjs documents --access=TOKEN --type=dl --file=path.png
 *   node scripts/driver-api-probe.mjs duty-check-in --access=TOKEN [--store=STORE_ID]
 *
 * Sanitizes tokens/OTP in console output. Writes shape inventory to docs/audit/.local/
 * (gitignored). Do not spam send-otp.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LOCAL_DIR = join(ROOT, 'docs', 'audit', '.local');

const BASE = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://api.supertrading.online').replace(
  /\/+$/,
  '',
);

function arg(name) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

function redact(value) {
  if (value == null) return value;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text
    .replace(/("?(?:accessToken|refreshToken|otp|OTP|Authorization)"?\s*[:=]\s*")([^"]+)/gi, '$1[redacted]')
    .replace(/\b\d{6,}\b/g, (d) => `${'*'.repeat(Math.max(d.length - 2, 4))}${d.slice(-2)}`);
}

const SECRET_KEY = /otp|token|password|authorization|secret|cookie|session|jwt|bearer|refresh|access|credential/i;
const PHONE_KEY = /mobile|phone|msisdn/i;

function inventoryShape(value, depth = 0) {
  if (depth > 6) return { kind: 'unknown' };
  if (value === null) return { kind: 'null' };
  if (typeof value === 'string') return { kind: 'string' };
  if (typeof value === 'number') return { kind: 'number' };
  if (typeof value === 'boolean') return { kind: 'boolean' };
  if (Array.isArray(value)) {
    return {
      kind: 'array',
      length: value.length,
      item: value.length > 0 ? inventoryShape(value[0], depth + 1) : undefined,
    };
  }
  if (typeof value === 'object') {
    const keys = {};
    for (const [key, item] of Object.entries(value)) {
      if (SECRET_KEY.test(key)) keys[key] = { kind: 'string', redacted: true };
      else if (PHONE_KEY.test(key) && typeof item === 'string') keys[key] = { kind: 'string', redacted: true };
      else keys[key] = inventoryShape(item, depth + 1);
    }
    return { kind: 'object', keys };
  }
  return { kind: 'unknown' };
}

function saveShape(endpoint, status, body) {
  try {
    mkdirSync(LOCAL_DIR, { recursive: true });
    const safeName = endpoint.replace(/[^\w.-]+/g, '_');
    const path = join(LOCAL_DIR, `${safeName}.shape.json`);
    writeFileSync(
      path,
      JSON.stringify(
        {
          capturedAt: new Date().toISOString(),
          endpoint,
          httpStatus: status,
          shape: inventoryShape(body),
        },
        null,
        2,
      ),
    );
    console.log(`shape saved: ${path}`);
  } catch (error) {
    console.error('shape save failed:', error instanceof Error ? error.message : String(error));
  }
}

async function request(method, path, { body, access, formData } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined && !formData) headers['Content-Type'] = 'application/json';
  if (access) headers.Authorization = `Bearer ${access}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: formData ? formData : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

async function main() {
  const cmd = process.argv[2];
  if (!cmd) {
    console.error(
      'Commands: send-otp | verify-otp | refresh | logout | me | registration | documents | duty-check-in | validate-send',
    );
    process.exit(1);
  }

  let result;
  let endpointLabel = cmd;
  if (cmd === 'validate-send') {
    endpointLabel = 'POST /api/driver/v1/auth/send-otp';
    result = await request('POST', '/api/driver/v1/auth/send-otp', { body: {} });
  } else if (cmd === 'send-otp') {
    const mobile = arg('mobile');
    if (!mobile) throw new Error('--mobile= required');
    endpointLabel = 'POST /api/driver/v1/auth/send-otp';
    result = await request('POST', '/api/driver/v1/auth/send-otp', { body: { mobile } });
  } else if (cmd === 'verify-otp') {
    const mobile = arg('mobile');
    const otp = arg('otp');
    if (!mobile || !otp) throw new Error('--mobile= and --otp= required');
    endpointLabel = 'POST /api/driver/v1/auth/verify-otp';
    result = await request('POST', '/api/driver/v1/auth/verify-otp', { body: { mobile, otp } });
  } else if (cmd === 'refresh') {
    const refresh = arg('refresh');
    if (!refresh) throw new Error('--refresh= required');
    endpointLabel = 'POST /api/driver/v1/auth/refresh';
    result = await request('POST', '/api/driver/v1/auth/refresh', {
      body: { refreshToken: refresh },
    });
  } else if (cmd === 'logout') {
    const access = arg('access');
    if (!access) throw new Error('--access= required');
    endpointLabel = 'POST /api/driver/v1/auth/logout';
    result = await request('POST', '/api/driver/v1/auth/logout', { body: {}, access });
  } else if (cmd === 'me') {
    const access = arg('access');
    if (!access) throw new Error('--access= required');
    endpointLabel = 'GET /api/driver/v1/me';
    result = await request('GET', '/api/driver/v1/me', { access });
  } else if (cmd === 'registration') {
    const access = arg('access');
    if (!access) throw new Error('--access= required');
    endpointLabel = 'POST /api/driver/v1/registration';
    const bodyFile = arg('body-file');
    let body = {
      fullName: 'Rahul Sen',
      dateOfBirth: '1995-04-12',
      gender: 'male',
      address: {
        line1: 'House 12, Gouranga Road',
        line2: '',
        city: 'Mayapur',
        state: 'West Bengal',
        pincode: '741313',
      },
      vehicleType: 'bike',
      vehicleRegistrationNumber: 'WB52AB1234',
    };
    if (bodyFile) {
      body = JSON.parse(readFileSync(bodyFile, 'utf8'));
    }
    result = await request('POST', '/api/driver/v1/registration', { body, access });
  } else if (cmd === 'documents') {
    const access = arg('access');
    const type = arg('type') || 'ProfilePhoto';
    const filePath = arg('file');
    const format = arg('format') || 'binary';
    if (!access) throw new Error('--access= required');
    if (!filePath) throw new Error('--file= required');
    endpointLabel = 'POST /api/driver/v1/registration/documents';
    const bytes = readFileSync(filePath);
    const base64 = Buffer.from(bytes).toString('base64');
    const fileName = filePath.split(/[/\\]/).pop() || 'upload.bin';
    const mime =
      fileName.toLowerCase().endsWith('.png')
        ? 'image/png'
        : fileName.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : 'image/jpeg';
    const form = new FormData();
    form.append('documentType', type);
    if (format === 'base64') {
      form.append('file', base64);
    } else if (format === 'datauri') {
      form.append('file', `data:${mime};base64,${base64}`);
    } else {
      form.append('file', new Blob([bytes], { type: mime }), fileName);
    }
    result = await request('POST', '/api/driver/v1/registration/documents', {
      access,
      formData: form,
    });
  } else if (cmd === 'duty-check-in') {
    const access = arg('access');
    if (!access) throw new Error('--access= required');
    endpointLabel = 'POST /api/driver/v1/duty/check-in';
    result = await request('POST', '/api/driver/v1/duty/check-in', {
      access,
      body: {
        storeId: arg('store') || 'store-1',
        lat: 23.4241,
        lng: 88.388,
        accuracyMeters: 12.5,
        clientCheckedInAt: new Date().toISOString(),
      },
    });
  } else {
    throw new Error(`Unknown command: ${cmd}`);
  }

  saveShape(endpointLabel, result.status, result.body);
  console.log(redact(JSON.stringify({ command: cmd, ...result }, null, 2)));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
