import fs from 'fs';
import path from 'path';
import { hashPassword } from './auth.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

export interface User {
    username: string;
    passwordHash: string;
    createdAt: string;
}

interface UsersData {
    users: User[];
}

/**
 * Ensure data directory exists
 */
function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}

/**
 * Read users from file
 */
function readUsers(): UsersData {
    ensureDataDir();

    if (!fs.existsSync(USERS_FILE)) {
        return { users: [] };
    }

    try {
        const data = fs.readFileSync(USERS_FILE, 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        console.error('Error reading users file:', error);
        return { users: [] };
    }
}

/**
 * Write users to file
 */
function writeUsers(data: UsersData) {
    ensureDataDir();
    fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
}

/**
 * Check if any user exists
 */
export function hasUser(): boolean {
    const data = readUsers();
    return data.users.length > 0;
}

/**
 * Create a new user (only if no users exist)
 */
export async function createUser(username: string, password: string): Promise<boolean> {
    if (hasUser()) {
        throw new Error('User already exists. Setup can only be run once.');
    }

    const passwordHash = await hashPassword(password);
    const user: User = {
        username,
        passwordHash,
        createdAt: new Date().toISOString()
    };

    writeUsers({ users: [user] });
    return true;
}

/**
 * Get user by username
 */
export function getUser(username: string): User | null {
    const data = readUsers();
    return data.users.find(u => u.username === username) || null;
}
