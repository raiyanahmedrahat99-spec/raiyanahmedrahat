const fs = require('fs');
const path = require('path');
const https = require('https');

// Helper to load .env variables locally if not already injected by the hosting environment
function loadEnv() {
    try {
        const envPath = path.resolve(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
            const envContent = fs.readFileSync(envPath, 'utf8');
            envContent.split(/\r?\n/).forEach((line) => {
                const trimmed = line.trim();
                if (trimmed && !trimmed.startsWith('#')) {
                    const eqIndex = trimmed.indexOf('=');
                    if (eqIndex > 0) {
                        const key = trimmed.slice(0, eqIndex).trim();
                        let value = trimmed.slice(eqIndex + 1).trim();
                        if (
                            (value.startsWith('"') && value.endsWith('"')) ||
                            (value.startsWith("'") && value.endsWith("'"))
                        ) {
                            value = value.slice(1, -1);
                        }
                        if (!process.env[key]) {
                            process.env[key] = value;
                        }
                    }
                }
            });
        }
    } catch {
        // Silently continue if .env cannot be read
    }
}

loadEnv();

// Configuration — read strictly from server-side environment variables (no hardcoded credentials)
const SMS_GATEWAY_BASE_URL = (process.env.SMS_GATEWAY_BASE_URL || 'https://api.smsgateway.com.bd/api').replace(/\/$/, '');
const MAX_BODY_BYTES = 16 * 1024; // 16 KB max request payload

// Lightweight per-instance rate limiter (5 requests per 10 minutes per IP)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const rateLimitStore = new Map();

function checkRateLimit(clientIp) {
    if (!clientIp) return true;
    const now = Date.now();
    const entry = rateLimitStore.get(clientIp);

    if (!entry || now > entry.resetAt) {
        rateLimitStore.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
        // Opportunistic cleanup to keep memory bounded
        if (rateLimitStore.size > 500) {
            for (const [ip, record] of rateLimitStore.entries()) {
                if (now > record.resetAt) rateLimitStore.delete(ip);
            }
        }
        return true;
    }

    if (entry.count >= RATE_LIMIT_MAX) {
        return false;
    }

    entry.count += 1;
    return true;
}

const ALLOWED_ORIGINS = new Set([
    'https://www.raiyanahmed.xyz',
    'https://raiyanahmed.xyz'
]);

function isAllowedOrigin(origin) {
    if (!origin) return false;
    if (ALLOWED_ORIGINS.has(origin)) return true;
    return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin);
}

function sendJson(res, statusCode, payload) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
}

function sanitizeText(value, maxLength) {
    if (typeof value !== 'string') return '';
    // Strip ASCII control characters to prevent injection/log forging
    return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function sanitizePhoneNumber(phone) {
    if (!phone) return '';
    let digits = phone.toString().replace(/[^0-9]/g, '');
    if (digits.startsWith('880')) {
        digits = digits.slice(2);
    } else if (digits.length === 10 && digits.startsWith('1')) {
        digits = '0' + digits;
    }
    return digits;
}

function isValidPhoneNumber(phone) {
    const cleaned = sanitizePhoneNumber(phone);
    return /^01[3-9][0-9]{8}$/.test(cleaned) || /^[0-9]{8,15}$/.test(cleaned);
}

function isValidEmail(email) {
    if (typeof email !== 'string' || email.length > 254) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function parseRequestBody(req) {
    if (req.body && typeof req.body === 'object') {
        const serialized = JSON.stringify(req.body);
        if (Buffer.byteLength(serialized, 'utf8') > MAX_BODY_BYTES) {
            const err = new Error('PAYLOAD_TOO_LARGE');
            err.code = 'PAYLOAD_TOO_LARGE';
            throw err;
        }
        return Promise.resolve(req.body);
    }

    if (typeof req.body === 'string') {
        if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
            const err = new Error('PAYLOAD_TOO_LARGE');
            err.code = 'PAYLOAD_TOO_LARGE';
            throw err;
        }
        try {
            return Promise.resolve(JSON.parse(req.body));
        } catch {
            return Promise.resolve(null);
        }
    }

    return new Promise((resolve, reject) => {
        let totalBytes = 0;
        let data = '';
        let aborted = false;

        req.on('data', (chunk) => {
            if (aborted) return;
            totalBytes += Buffer.byteLength(chunk);
            if (totalBytes > MAX_BODY_BYTES) {
                aborted = true;
                const err = new Error('PAYLOAD_TOO_LARGE');
                err.code = 'PAYLOAD_TOO_LARGE';
                reject(err);
                return;
            }
            data += chunk;
        });

        req.on('end', () => {
            if (aborted) return;
            if (!data) return resolve({});
            try {
                resolve(JSON.parse(data));
            } catch {
                resolve(null);
            }
        });

        req.on('error', reject);
    });
}

/**
 * Sends SMS via configured SMS Gateway API.
 * Never logs personal data, request payload, or credentials.
 */
async function sendSmsGatewayMessage(recipient, message, clientId, apiKey) {
    const url = `${SMS_GATEWAY_BASE_URL}/send-message`;
    const payload = JSON.stringify({
        client_id: clientId,
        key: apiKey,
        recipient,
        message
    });

    if (typeof fetch === 'function') {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(payload).toString()
                },
                body: payload,
                signal: controller.signal
            });

            const data = await res.json().catch(() => null);
            const code = data && data.response_code ? data.response_code : res.status;

            if (!res.ok || (data && data.response_code && data.response_code !== 200)) {
                throw new Error(`SMS gateway returned non-success status (${code})`);
            }
            return { ok: true, code };
        } finally {
            clearTimeout(timeoutId);
        }
    }

    return new Promise((resolve, reject) => {
        const parsedUrl = new URL(url);
        const options = {
            hostname: parsedUrl.hostname,
            port: parsedUrl.port || 443,
            path: parsedUrl.pathname + parsedUrl.search,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => {
                if (body.length < 8192) body += chunk;
            });
            res.on('end', () => {
                try {
                    const data = body ? JSON.parse(body) : {};
                    const code = data.response_code || res.statusCode;
                    if (res.statusCode >= 200 && res.statusCode < 300 && (!data.response_code || data.response_code === 200)) {
                        resolve({ ok: true, code });
                    } else {
                        reject(new Error(`SMS gateway returned non-success status (${code})`));
                    }
                } catch {
                    if (res.statusCode >= 200 && res.statusCode < 300) {
                        resolve({ ok: true, code: res.statusCode });
                    } else {
                        reject(new Error(`SMS gateway returned status ${res.statusCode}`));
                    }
                }
            });
        });

        req.on('error', () => reject(new Error('SMS gateway connection failed')));
        req.setTimeout(10000, () => {
            req.destroy();
            reject(new Error('SMS gateway connection timed out'));
        });

        req.write(payload);
        req.end();
    });
}

/**
 * Main API Handler (Vercel Serverless / Node HTTP)
 */
module.exports = async function handler(req, res) {
    const origin = req.headers && req.headers.origin;
    if (isAllowedOrigin(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
    }

    if (req.method !== 'POST') {
        return sendJson(res, 405, { success: false, error: 'Method Not Allowed. Use POST.' });
    }

    // Per-IP rate limiting
    const forwardedFor = req.headers && req.headers['x-forwarded-for'];
    const clientIp =
        (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
        (req.socket && req.socket.remoteAddress) ||
        '';
    if (!checkRateLimit(clientIp)) {
        res.setHeader('Retry-After', String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
        return sendJson(res, 429, {
            success: false,
            error: 'Too many submissions. Please wait a few minutes before trying again.'
        });
    }

    let body;
    try {
        body = await parseRequestBody(req);
    } catch (err) {
        if (err && err.code === 'PAYLOAD_TOO_LARGE') {
            return sendJson(res, 413, { success: false, error: 'Request payload is too large.' });
        }
        return sendJson(res, 400, { success: false, error: 'Invalid request body.' });
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendJson(res, 400, { success: false, error: 'Invalid JSON payload.' });
    }

    // Honeypot spam protection — silently succeed without sending SMS
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
        return sendJson(res, 200, {
            success: true,
            message: 'Thank you for your inquiry.'
        });
    }

    // Read SMS credentials strictly from environment variables
    const clientId = process.env.SMS_GATEWAY_CLIENT_ID || '';
    const apiKey = process.env.SMS_GATEWAY_KEY || process.env.SMS_GATEWAY_API_KEY || '';

    const rawName = typeof body.name === 'string' ? body.name.trim() : '';
    const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const rawSubject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

    // Strict server-side validation & length limits
    if (!rawName || rawName.length < 2 || rawName.length > 100) {
        return sendJson(res, 400, {
            success: false,
            error: 'Please provide a valid full name (2–100 characters).'
        });
    }

    if (!rawPhone || !isValidPhoneNumber(rawPhone)) {
        return sendJson(res, 400, {
            success: false,
            error: 'Please provide a valid phone number (e.g. +8801XXXXXXXXX or 01XXXXXXXXX).'
        });
    }

    if (!isValidEmail(rawEmail)) {
        return sendJson(res, 400, {
            success: false,
            error: 'Please provide a valid email address.'
        });
    }

    if (!rawSubject || rawSubject.length < 2 || rawSubject.length > 150) {
        return sendJson(res, 400, {
            success: false,
            error: 'Please provide a valid subject (2–150 characters).'
        });
    }

    if (!rawMessage || rawMessage.length < 5 || rawMessage.length > 3000) {
        return sendJson(res, 400, {
            success: false,
            error: 'Please provide a message between 5 and 3,000 characters.'
        });
    }

    if (!clientId || !apiKey) {
        console.error('Contact API configuration error: SMS gateway environment variables are missing.');
        return sendJson(res, 503, {
            success: false,
            error: 'The messaging gateway is not configured right now. Please email email@raiyan.com directly.'
        });
    }

    const contactName = sanitizeText(rawName, 80);
    const sanitizedRecipient = sanitizePhoneNumber(rawPhone);

    const smsMessage = `Dear ${contactName}, thank you for your inquiry. I appreciate you taking the time to connect. My office is reviewing your note. Feel free to join a quick sync: https://meet.google.com/cdc-kqjv-zur or reach out at +88016223697899 (Direct) / +8809697732099 (Office: 10 AM-6 PM). Visit: https://www.raiyanahmed.xyz`;

    try {
        await sendSmsGatewayMessage(sanitizedRecipient, smsMessage, clientId, apiKey);
        return sendJson(res, 200, {
            success: true,
            message: 'Your message has been received successfully. A confirmation SMS has been dispatched to your phone number.',
            smsStatus: 'dispatched'
        });
    } catch (err) {
        // Safe log without PII or secrets
        console.error('Contact API SMS gateway warning:', err && err.message ? err.message : 'Unknown error');
        return sendJson(res, 200, {
            success: true,
            message: 'Your inquiry was received, but the confirmation SMS could not be delivered.',
            smsStatus: 'gateway_warning',
            warning: 'Your inquiry was received, but the confirmation SMS could not be delivered right now. You may also reach out directly at email@raiyan.com.'
        });
    }
};
