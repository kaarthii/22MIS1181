import axios from 'axios';
import { Stack, Level, BackendPackage, FrontendPackage, SharedPackage, ValidPackage } from './types';

export * from './types';

const BASE_URL = 'http://4.224.186.213/evaluation-service';

interface TokenCache {
    token: string;
    expiresAt: number;
}

let tokenCache: TokenCache | null = null;

// ── Credential resolution ─────────────────────────────────────────────────────

const getEnv = (...keys: string[]): string | undefined =>
    keys.reduce<string | undefined>((acc, key) => acc ?? process.env[key], undefined);

const getClientId = (): string | undefined =>
    getEnv('CLIENT_ID', 'NEXT_PUBLIC_CLIENT_ID', 'REACT_APP_CLIENT_ID');

const getClientSecret = (): string | undefined =>
    getEnv('CLIENT_SECRET', 'NEXT_PUBLIC_CLIENT_SECRET', 'REACT_APP_CLIENT_SECRET');

const getEmail = (): string | undefined =>
    getEnv('AFFORDMED_EMAIL', 'NEXT_PUBLIC_AFFORDMED_EMAIL', 'REACT_APP_AFFORDMED_EMAIL');

const getName = (): string | undefined =>
    getEnv('AFFORDMED_NAME', 'NEXT_PUBLIC_AFFORDMED_NAME', 'REACT_APP_AFFORDMED_NAME');

const getRollNo = (): string | undefined =>
    getEnv('AFFORDMED_ROLL_NO', 'NEXT_PUBLIC_AFFORDMED_ROLL_NO', 'REACT_APP_AFFORDMED_ROLL_NO');

const getAccessCode = (): string | undefined =>
    getEnv('AFFORDMED_ACCESS_CODE', 'NEXT_PUBLIC_AFFORDMED_ACCESS_CODE', 'REACT_APP_AFFORDMED_ACCESS_CODE');

// ── Token management ──────────────────────────────────────────────────────────

const isTokenValid = (): boolean => {
    if (!tokenCache) return false;
    // Refresh token if less than 60 seconds remain
    return Date.now() < tokenCache.expiresAt - 60_000;
};

const fetchToken = async (): Promise<string> => {
    if (isTokenValid()) {
        return tokenCache!.token;
    }

    const clientID     = getClientId();
    const clientSecret = getClientSecret();
    const email        = getEmail();
    const name         = getName();
    const rollNo       = getRollNo();
    const accessCode   = getAccessCode();

    if (!clientID || !clientSecret) {
        console.warn('[LoggingMiddleware] Missing CLIENT_ID or CLIENT_SECRET. Cannot fetch auth token.');
        return '';
    }

    try {
        const response = await axios.post(`${BASE_URL}/auth`, {
            email,
            name,
            rollNo,
            accessCode,
            clientID,
            clientSecret,
        });

        const data = response.data;

        // Parse token from response
        const token: string =
            data?.access_token ??
            data?.token        ??
            data?.bearerToken  ??
            (typeof data === 'string' ? data : '');

        if (!token) {
            console.warn('[LoggingMiddleware] Auth succeeded but token could not be parsed from response.');
            return '';
        }

        // Parse expiry — falls back to 1 hour if not provided
        const expiresIn: number =
            typeof data?.expires_in === 'number' ? data.expires_in : 3600;

        tokenCache = {
            token,
            expiresAt: Date.now() + expiresIn * 1000,
        };

        return token;
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error('[LoggingMiddleware] Auth request failed:', error.response?.data ?? error.message);
        } else {
            console.error('[LoggingMiddleware] Unexpected auth error:', error);
        }
        return '';
    }
};

// ── Log function overloads (strict package typing per stack) ──────────────────

export async function Log(
    stack: Stack.Backend | 'backend',
    level: Level | `${Level}`,
    pkg: BackendPackage | SharedPackage | `${BackendPackage}` | `${SharedPackage}`,
    message: string
): Promise<void>;

export async function Log(
    stack: Stack.Frontend | 'frontend',
    level: Level | `${Level}`,
    pkg: FrontendPackage | SharedPackage | `${FrontendPackage}` | `${SharedPackage}`,
    message: string
): Promise<void>;

// Implementation signature
export async function Log(
    stack: Stack | `${Stack}`,
    level: Level | `${Level}`,
    pkg: ValidPackage,
    message: string
): Promise<void> {
    try {
        const token = await fetchToken();
        if (!token) {
            console.warn('[LoggingMiddleware] Skipping log — no valid auth token.');
            return;
        }

        await axios.post(
            `${BASE_URL}/logs`,
            {
                stack,
                level,
                package: pkg,
                message,
            },
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
            }
        );
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error('[LoggingMiddleware] Failed to send log:', error.response?.data ?? error.message);
        } else {
            console.error('[LoggingMiddleware] Unexpected error while logging:', error);
        }
    }
}

// Named alias kept for backwards-compatibility
export const tsLog = Log;

export default Log;
