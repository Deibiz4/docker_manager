import fs from 'fs';
import path from 'path';
import { hashPassword } from './auth.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

export type UserRole = 'admin' | 'operator' | 'viewer';

export interface User {
    username: string;
    passwordHash: string;
    role: UserRole;
    createdAt: string;
}

interface UsersData {
    users: User[];
}

// Simple lock to prevent concurrent writes
let writeLock = false;

function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}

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

function writeUsers(data: UsersData) {
    ensureDataDir();
    fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
}

export function hasUser(): boolean {
    const data = readUsers();
    return data.users.length > 0;
}

/**
 * Validate username format: alphanumeric + underscore, 3-32 chars
 */
export function isValidUsername(username: string): boolean {
    return /^[a-zA-Z0-9_]{3,32}$/.test(username);
}

/**
 * Create the initial admin user (setup). Only works if no users exist.
 * Uses a lock to prevent race conditions.
 */
export async function createInitialUser(username: string, password: string): Promise<User> {
    if (writeLock) {
        throw new Error('Setup already in progress');
    }

    writeLock = true;
    try {
        if (hasUser()) {
            throw new Error('User already exists. Setup can only be run once.');
        }

        const passwordHash = await hashPassword(password);
        const user: User = {
            username,
            passwordHash,
            role: 'admin',
            createdAt: new Date().toISOString()
        };

        writeUsers({ users: [user] });
        return user;
    } finally {
        writeLock = false;
    }
}

/**
 * Create a new user (admin operation)
 */
export async function createUser(username: string, password: string, role: UserRole): Promise<User> {
    const data = readUsers();

    if (data.users.find(u => u.username === username)) {
        throw new Error(`User '${username}' already exists`);
    }

    const passwordHash = await hashPassword(password);
    const user: User = {
        username,
        passwordHash,
        role,
        createdAt: new Date().toISOString()
    };

    data.users.push(user);
    writeUsers(data);
    return user;
}

export function getUser(username: string): User | null {
    const data = readUsers();
    return data.users.find(u => u.username === username) || null;
}

export function getAllUsers(): Omit<User, 'passwordHash'>[] {
    const data = readUsers();
    return data.users.map(({ passwordHash, ...rest }) => rest);
}

export function deleteUser(username: string): boolean {
    const data = readUsers();
    const index = data.users.findIndex(u => u.username === username);
    if (index === -1) return false;

    // Prevent deleting the last admin
    const user = data.users[index];
    if (user.role === 'admin') {
        const adminCount = data.users.filter(u => u.role === 'admin').length;
        if (adminCount <= 1) {
            throw new Error('Cannot delete the last admin user');
        }
    }

    data.users.splice(index, 1);
    writeUsers(data);
    return true;
}

export function updateUserRole(username: string, role: UserRole): boolean {
    const data = readUsers();
    const user = data.users.find(u => u.username === username);
    if (!user) return false;

    // Prevent removing the last admin
    if (user.role === 'admin' && role !== 'admin') {
        const adminCount = data.users.filter(u => u.role === 'admin').length;
        if (adminCount <= 1) {
            throw new Error('Cannot remove admin role from the last admin user');
        }
    }

    user.role = role;
    writeUsers(data);
    return true;
}
