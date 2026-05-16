
import axios from 'axios';
import { Log } from '../../logging-middleware/src/index';

const BASE_URL = 'http://4.224.186.213/evaluation-service';

interface TokenCache {
    token: string;
    expiresAt: number;
}

let tokenCache: TokenCache | null = null;

const isTokenValid = (): boolean => {
    if (!tokenCache) return false;
    return Date.now() < tokenCache.expiresAt - 60_000;
};

export const getAuthToken = async (): Promise<string> => {
    if (isTokenValid()) {
        return tokenCache!.token;
    }

    const clientID     = process.env.CLIENT_ID;
    const clientSecret = process.env.CLIENT_SECRET;
    const email        = process.env.AFFORDMED_EMAIL;
    const name         = process.env.AFFORDMED_NAME;
    const rollNo       = process.env.AFFORDMED_ROLL_NO;
    const accessCode   = process.env.AFFORDMED_ACCESS_CODE;

    if (!clientID || !clientSecret) {
        await Log('backend', 'fatal', 'auth', 'Missing CLIENT_ID or CLIENT_SECRET — cannot authenticate with AffordMed service');
        throw new Error('Missing CLIENT_ID or CLIENT_SECRET in environment variables.');
    }

    try {
        await Log('backend', 'info', 'auth', 'Requesting new auth token from AffordMed evaluation service');

        const response = await axios.post(`${BASE_URL}/auth`, {
            email,
            name,
            rollNo,
            accessCode,
            clientID,
            clientSecret,
        });

        const data = response.data;
        const token: string =
            data?.access_token ??
            data?.token        ??
            data?.bearerToken  ??
            (typeof data === 'string' ? data : '');

        if (!token) {
            await Log('backend', 'error', 'auth', 'Auth response received but no token found in payload');
            throw new Error('No token found in auth response.');
        }

        const expiresIn: number =
            typeof data?.expires_in === 'number' ? data.expires_in : 3600;

        tokenCache = {
            token,
            expiresAt: Date.now() + expiresIn * 1000,
        };

        await Log('backend', 'info', 'auth', `Auth token acquired successfully — expires in ${expiresIn}s`);
        return token;
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            await Log('backend', 'fatal', 'auth', `Auth request failed: ${JSON.stringify(error.response?.data ?? error.message)}`);
            throw new Error(`Auth failed: ${error.response?.data?.message ?? error.message}`);
        }
        throw error;
    }
};
