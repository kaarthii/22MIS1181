
import 'dotenv/config';
import axios from 'axios';
import { Log } from '../../logging-middleware/src/index';

// ── Types ─────────────────────────────────────────────────────────────────────

type NotificationType = 'Placement' | 'Result' | 'Event';

interface RawNotification {
    ID: string;
    Type: NotificationType;
    Message: string;
    Timestamp: string;  // e.g. "2026-04-22 17:51:30"
}

interface NotificationsResponse {
    notifications: RawNotification[];
}

interface ScoredNotification extends RawNotification {
    weight: number;
    timestampMs: number;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const BASE_URL = 'http://4.224.186.213/evaluation-service';
const TOP_N    = 10;

const TYPE_WEIGHT: Record<NotificationType, number> = {
    Placement : 3,
    Result    : 2,
    Event     : 1,
};

// ── Auth ──────────────────────────────────────────────────────────────────────

let cachedToken: string | null = null;

const getAuthToken = async (): Promise<string> => {
    if (cachedToken) return cachedToken;

    const clientID     = process.env.CLIENT_ID;
    const clientSecret = process.env.CLIENT_SECRET;
    const email        = process.env.AFFORDMED_EMAIL;
    const name         = process.env.AFFORDMED_NAME;
    const rollNo       = process.env.AFFORDMED_ROLL_NO;
    const accessCode   = process.env.AFFORDMED_ACCESS_CODE;

    if (!clientID || !clientSecret) {
        await Log('backend', 'fatal', 'auth', 'Missing CLIENT_ID or CLIENT_SECRET');
        throw new Error('Missing credentials.');
    }

    await Log('backend', 'info', 'service', 'Requesting auth token for notification service');

    const response = await axios.post(`${BASE_URL}/auth`, {
        email, name, rollNo, accessCode, clientID, clientSecret,
    });

    const data = response.data;
    const token: string = data?.access_token ?? data?.token ?? '';

    if (!token) {
        await Log('backend', 'error', 'service', 'No token found in auth response');
        throw new Error('No token in auth response.');
    }

    cachedToken = token;
    await Log('backend', 'info', 'service', 'Auth token acquired for notification service');
    return token;
};

// ── Min-Heap ──────────────────────────────────────────────────────────────────

const comparePriority = (a: ScoredNotification, b: ScoredNotification): number => {
    if (a.weight !== b.weight) return a.weight - b.weight;      // lower weight = lower priority
    return a.timestampMs - b.timestampMs;                        // older timestamp = lower priority
};

class MinHeap {
    private heap: ScoredNotification[] = [];
    private readonly maxSize: number;

    constructor(maxSize: number) {
        this.maxSize = maxSize;
    }

    get size(): number { return this.heap.length; }

    /** Returns the lowest-priority element (the heap minimum). */
    peek(): ScoredNotification | undefined { return this.heap[0]; }

    /**
     * Insert a notification into the heap.
     * If the heap is full and the new item beats the current minimum, swap them.
     */
    insert(item: ScoredNotification): void {
        if (this.heap.length < this.maxSize) {
            this.heap.push(item);
            this.bubbleUp(this.heap.length - 1);
        } else if (this.heap.length > 0 && comparePriority(item, this.heap[0]) > 0) {
            // New item has higher priority than the heap minimum — replace it
            this.heap[0] = item;
            this.sinkDown(0);
        }
    }

    /** Extract all items sorted by priority descending (highest first). */
    extractAll(): ScoredNotification[] {
        const result: ScoredNotification[] = [];
        const clone = [...this.heap];

        // Sort descending: highest priority first
        clone.sort((a, b) => comparePriority(b, a));
        return clone;
    }

    private bubbleUp(i: number): void {
        while (i > 0) {
            const parent = Math.floor((i - 1) / 2);
            if (comparePriority(this.heap[i], this.heap[parent]) < 0) {
                [this.heap[i], this.heap[parent]] = [this.heap[parent], this.heap[i]];
                i = parent;
            } else break;
        }
    }

    private sinkDown(i: number): void {
        const n = this.heap.length;
        while (true) {
            let smallest = i;
            const left   = 2 * i + 1;
            const right  = 2 * i + 2;

            if (left  < n && comparePriority(this.heap[left],  this.heap[smallest]) < 0) smallest = left;
            if (right < n && comparePriority(this.heap[right], this.heap[smallest]) < 0) smallest = right;

            if (smallest === i) break;
            [this.heap[i], this.heap[smallest]] = [this.heap[smallest], this.heap[i]];
            i = smallest;
        }
    }
}

// ── Core logic ────────────────────────────────────────────────────────────────

/**
 * Parses the AffordMed timestamp format "YYYY-MM-DD HH:MM:SS" into milliseconds.
 */
const parseTimestamp = (ts: string): number => {
    // Convert "2026-04-22 17:51:30" → "2026-04-22T17:51:30Z"
    return new Date(ts.replace(' ', 'T') + 'Z').getTime();
};

/**
 * Scores a raw notification with its type weight and parsed timestamp.
 */
const scoreNotification = (n: RawNotification): ScoredNotification => ({
    ...n,
    weight      : TYPE_WEIGHT[n.Type] ?? 0,
    timestampMs : parseTimestamp(n.Timestamp),
});

/**
 * Fetches all notifications and returns the top N by priority using a min-heap.
 *
 * @param topN - Number of top notifications to return (default: 10)
 */
export const getTopNotifications = async (topN: number = TOP_N): Promise<ScoredNotification[]> => {
    await Log('backend', 'info', 'service', `Fetching notifications to compute top ${topN} priority inbox`);

    const token = await getAuthToken();

    const response = await axios.get<NotificationsResponse>(`${BASE_URL}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    const rawNotifications = response.data.notifications;

    await Log(
        'backend',
        'info',
        'service',
        `Fetched ${rawNotifications.length} notifications — computing top ${topN} using min-heap`
    );

    const heap = new MinHeap(topN);

    for (const raw of rawNotifications) {
        const scored = scoreNotification(raw);
        heap.insert(scored);
    }

    await Log(
        'backend',
        'info',
        'domain',
        `Min-heap computation complete — top ${heap.size} notifications identified`
    );

    return heap.extractAll();
};

// ── Output formatting ─────────────────────────────────────────────────────────

const printPriorityInbox = (notifications: ScoredNotification[], topN: number): void => {
    const typeLabel: Record<NotificationType, string> = {
        Placement : '🏢 Placement',
        Result    : '📊 Result',
        Event     : '🎉 Event',
    };

    console.log('\n');
    console.log('═'.repeat(80));
    console.log(`  CAMPUS NOTIFICATION PRIORITY INBOX — TOP ${topN}`);
    console.log('═'.repeat(80));
    console.log(`  Priority Rule: Placement (3) > Result (2) > Event (1) → then by recency`);
    console.log('─'.repeat(80));

    notifications.forEach((n, index) => {
        const label = typeLabel[n.Type] ?? n.Type;
        const stars = '★'.repeat(n.weight) + '☆'.repeat(3 - n.weight);
        console.log(`  #${String(index + 1).padStart(2, '0')}  ${stars}  [${label}]`);
        console.log(`       Message   : ${n.Message}`);
        console.log(`       Timestamp : ${n.Timestamp}`);
        console.log(`       ID        : ${n.ID}`);
        if (index < notifications.length - 1) console.log('─'.repeat(80));
    });

    console.log('═'.repeat(80) + '\n');
};

// ── Entry point ───────────────────────────────────────────────────────────────

const main = async (): Promise<void> => {
    await Log('backend', 'info', 'service', 'Campus Notification Priority Inbox service starting');

    try {
        const topNotifications = await getTopNotifications(TOP_N);
        printPriorityInbox(topNotifications, TOP_N);

        await Log(
            'backend',
            'info',
            'service',
            `Priority inbox computed — top ${topNotifications.length} notifications displayed`
        );
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        await Log('backend', 'fatal', 'service', `Priority inbox service failed: ${message}`);
        console.error('Fatal error:', message);
        process.exit(1);
    }
};

main();
