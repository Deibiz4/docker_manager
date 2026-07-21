import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const SALT_ROUNDS = 10;
const JWT_EXPIRES_IN = '24h';
const DATA_DIR = path.join(process.cwd(), 'data');
const SECRET_FILE = path.join(DATA_DIR, 'jwt-secret.key');

/**
 * Resolve the JWT secret: env var > persisted file > auto-generate and persist
 */
function resolveJwtSecret(): string {
    if (process.env.JWT_SECRET) {
        return process.env.JWT_SECRET;
    }

    // Try to read from persisted file
    if (fs.existsSync(SECRET_FILE)) {
        return fs.readFileSync(SECRET_FILE, 'utf-8').trim();
    }

    // Auto-generate and persist
    console.warn('[SECURITY] No JWT_SECRET env var set. Auto-generating and persisting to data/jwt-secret.key');
    console.warn('[SECURITY] For production, set JWT_SECRET in your environment or docker-compose.yml');

    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    const secret = crypto.randomBytes(64).toString('hex');
    fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
    return secret;
}

const JWT_SECRET = resolveJwtSecret();

export interface JWTPayload {
    username: string;
    role: string;
    iat?: number;
    exp?: number;
}

export async function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
}

export function generateToken(username: string, role: string): string {
    const payload: JWTPayload = { username, role };
    return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): JWTPayload | null {
    try {
        return jwt.verify(token, JWT_SECRET) as JWTPayload;
    } catch (error) {
        return null;
    }
}
