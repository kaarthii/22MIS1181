# Notification System Design

---

## Stage 1

### Overview

A RESTful API design for a **Campus Notification Platform** that delivers real-time updates to students about Placements, Events, and Results. The API is designed assuming users are **pre-authorised** — no registration or login is required.

---

### Core Actions

| Action                           | Description                                          |
|----------------------------------|------------------------------------------------------|
| List notifications (paginated)   | Fetch all notifications for the authenticated student |
| Get a single notification        | Fetch details of one notification                    |
| Mark notification as read        | Update `isRead` flag to `true`                       |
| Mark all as read                 | Bulk-update all unread notifications for a student   |
| Delete a notification            | Soft-delete a notification for a student             |
| Get unread count                 | Lightweight count for badge display                  |
| Real-time subscription endpoint  | SSE / WebSocket endpoint for live push notifications |

---

### REST API Endpoints

#### 1. Get All Notifications

```
GET /api/v1/notifications
```

**Headers:**
```
X-Student-ID: <studentID>
Accept: application/json
```

**Query Parameters:**

| Param    | Type    | Default | Description                                 |
|----------|---------|---------|---------------------------------------------|
| `page`   | integer | 1       | Page number for pagination                  |
| `limit`  | integer | 20      | Items per page (max 100)                    |
| `isRead` | boolean | —       | Filter by read status                       |
| `type`   | string  | —       | Filter by type: `Placement`, `Event`, `Result` |

**Response (200 OK):**
```json
{
  "notifications": [
    {
      "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
      "type": "Placement",
      "message": "Google hiring drive on May 20",
      "isRead": false,
      "createdAt": "2026-04-22T17:51:30Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

---

#### 2. Get Single Notification

```
GET /api/v1/notifications/:id
```

**Headers:**
```
X-Student-ID: <studentID>
```

**Response (200 OK):**
```json
{
  "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
  "type": "Placement",
  "message": "Google hiring drive on May 20",
  "isRead": true,
  "createdAt": "2026-04-22T17:51:30Z"
}
```

**Response (404 Not Found):**
```json
{ "error": "Notification not found" }
```

---

#### 3. Mark Notification as Read

```
PATCH /api/v1/notifications/:id/read
```

**Headers:**
```
X-Student-ID: <studentID>
Content-Type: application/json
```

**Response (200 OK):**
```json
{
  "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
  "isRead": true,
  "updatedAt": "2026-05-16T10:00:00Z"
}
```

---

#### 4. Mark All Notifications as Read

```
PATCH /api/v1/notifications/read-all
```

**Headers:**
```
X-Student-ID: <studentID>
```

**Response (200 OK):**
```json
{ "updatedCount": 42 }
```

---

#### 5. Delete a Notification

```
DELETE /api/v1/notifications/:id
```

**Headers:**
```
X-Student-ID: <studentID>
```

**Response (200 OK):**
```json
{ "message": "Notification deleted successfully" }
```

---

#### 6. Get Unread Count

```
GET /api/v1/notifications/unread-count
```

**Headers:**
```
X-Student-ID: <studentID>
```

**Response (200 OK):**
```json
{ "unreadCount": 7 }
```

---

### Real-Time Notification Mechanism

**Chosen approach: Server-Sent Events (SSE)**

```
GET /api/v1/notifications/stream
```

**Headers:**
```
X-Student-ID: <studentID>
Accept: text/event-stream
Cache-Control: no-cache
```

**Event stream format:**
```
event: notification
data: {"id":"abc123","type":"Placement","message":"Google hiring","createdAt":"2026-05-16T10:00:00Z"}

event: ping
data: {"ts":1747390800000}
```

**Why SSE over WebSockets?**

| Criterion            | SSE                         | WebSocket                  |
|----------------------|-----------------------------|----------------------------|
| Direction            | Server → Client (one-way)   | Bi-directional             |
| Protocol             | HTTP/1.1 (standard)         | Upgrade handshake required |
| Auto-reconnect       | Built-in                    | Must implement manually    |
| Proxy / firewall     | Friendly                    | Often blocked              |
| Use case fit         | Push-only notifications   | Overkill for this use case |

SSE is ideal because notifications are **push-only** (server → client). It works over plain HTTP, re-connects automatically, and has native browser support via `EventSource`.

**Backend implementation (Node.js / Express pseudo-code):**
```typescript
app.get('/api/v1/notifications/stream', (req, res) => {
  const studentID = req.headers['x-student-id'];
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();

  const send = (notification: Notification) => {
    res.write(`event: notification\ndata: ${JSON.stringify(notification)}\n\n`);
  };

  notificationEmitter.on(`student:${studentID}`, send);
  req.on('close', () => notificationEmitter.off(`student:${studentID}`, send));
});
```

---

## Stage 2

### Database Choice: PostgreSQL

**Rationale:**

| Factor              | Reasoning                                                                 |
|---------------------|---------------------------------------------------------------------------|
| Structured schema   | Notifications have a fixed, predictable structure → relational fits well  |
| ACID compliance     | Ensures read/unread status is never corrupted                             |
| Indexing support    | Efficient B-tree and partial indexes for the most common queries          |
| Scalability options | Partitioning, read replicas, connection pooling (PgBouncer) available     |
| JSON support        | `JSONB` column for flexible `metadata` without sacrificing query power    |

A NoSQL database (e.g. MongoDB) would work but offers no meaningful advantage here given the structured, relational nature of the data (students ↔ notifications).

---

### DB Schema

```sql
-- Students (simplified — assume pre-existing)
CREATE TABLE students (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    email       VARCHAR(255) UNIQUE NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Notification types as an enum
CREATE TYPE notification_type AS ENUM ('Placement', 'Event', 'Result');

-- Core notifications table
CREATE TABLE notifications (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type         notification_type NOT NULL,
    message      TEXT NOT NULL,
    created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Per-student notification state (read/unread, soft-delete)
CREATE TABLE student_notifications (
    id              SERIAL PRIMARY KEY,
    student_id      INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    is_read         BOOLEAN NOT NULL DEFAULT false,
    deleted_at      TIMESTAMPTZ,       -- NULL = not deleted (soft delete)
    delivered_at    TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (student_id, notification_id)
);
```

**Index Strategy (initial):**

```sql
-- Most common access pattern: unread notifications for a student, newest first
CREATE INDEX idx_sn_student_unread
    ON student_notifications (student_id, is_read, delivered_at DESC)
    WHERE deleted_at IS NULL;

-- For type-filtered queries
CREATE INDEX idx_notifications_type ON notifications (type);

-- For single-notification lookups
CREATE INDEX idx_sn_notification ON student_notifications (notification_id);
```

---

### Problems at Scale (50,000 students × 5,000,000 notifications)

| Problem                            | Cause                                         | Impact                              |
|------------------------------------|-----------------------------------------------|-------------------------------------|
| `student_notifications` row count  | 50k × 5M = 250B rows in the worst case       | Table scans become catastrophically slow |
| Index bloat                        | High-write workload degrades index efficiency | INSERT/UPDATE latency increases     |
| Hot partition on `student_id`      | Popular students hit the same index leaf      | Lock contention                     |
| Connection saturation              | 50k concurrent SSE streams                    | DB connection pool exhaustion       |
| `SELECT *` anti-pattern            | Fetching all columns including large `message`| Higher I/O and memory usage         |

---

### Queries Based on the Schema

**1. Get paginated unread notifications for a student:**
```sql
SELECT n.id, n.type, n.message, n.created_at, sn.is_read
FROM student_notifications sn
JOIN notifications n ON n.id = sn.notification_id
WHERE sn.student_id   = $1
  AND sn.is_read      = false
  AND sn.deleted_at   IS NULL
ORDER BY n.created_at DESC
LIMIT $2 OFFSET $3;
```

**2. Mark all unread as read for a student:**
```sql
UPDATE student_notifications
SET is_read = true
WHERE student_id = $1
  AND is_read    = false
  AND deleted_at IS NULL;
```

**3. Get unread count:**
```sql
SELECT COUNT(*) AS unread_count
FROM student_notifications
WHERE student_id = $1
  AND is_read    = false
  AND deleted_at IS NULL;
```

---

### Solving the Scale Problems

1. **Table Partitioning** — Partition `student_notifications` by `student_id` range or hash to keep individual partition sizes manageable.
2. **Read Replicas** — Route all `SELECT` queries to read replicas; write only `UPDATE`/`INSERT` to primary.
3. **Connection Pooling** — Use PgBouncer in transaction mode to multiplex thousands of app connections over a small DB pool.
4. **Archiving** — Move `is_read = true AND delivered_at < NOW() - INTERVAL '90 days'` rows to a cold archive table.
5. **Caching** — Cache unread counts in Redis with a TTL; invalidate on mark-read events (see Stage 4).

---

## Stage 3

### Is the original query accurate?

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

**Issues:**
1. **`SELECT *`** — Fetches all columns (including `message` TEXT) even when only count or type is needed. Higher I/O.
2. **No `LIMIT`** — Returns potentially thousands of rows to the application. Memory-intensive and slow.
3. **Missing index** — Without an index on `(studentID, isRead, createdAt)`, this is a full table scan — `O(N)` where N = 5,000,000 rows.
4. **Schema mismatch** — Based on our schema, `studentID` and `isRead` live in `student_notifications`, not `notifications`.

### Why is it slow?

At 5,000,000 rows with no index on the filter columns, PostgreSQL performs a **sequential scan** — reading every row to evaluate `studentID = 1042 AND isRead = false`. This is `O(N)` I/O.

### Is "add indexes on every column" effective?

**No.** Indexes are not free:

| Cost                        | Explanation                                                         |
|-----------------------------|---------------------------------------------------------------------|
| Write overhead              | Every `INSERT`, `UPDATE`, `DELETE` must update all indexes          |
| Storage                     | Each index can be as large as the original table                    |
| Planner confusion           | Too many indexes can cause the query planner to make suboptimal choices |
| Rarely used indexes         | Indexes on rarely-queried columns waste resources                   |

**Better approach:** Create **targeted composite indexes** on the columns that appear in `WHERE`, `ORDER BY`, and `JOIN` clauses of your most frequent queries.

### Corrected query (based on Stage 2 schema)

```sql
SELECT n.id, n.type, n.message, n.created_at
FROM student_notifications sn
JOIN notifications n ON n.id = sn.notification_id
WHERE sn.student_id = 1042
  AND sn.is_read    = false
  AND sn.deleted_at IS NULL
ORDER BY n.created_at DESC
LIMIT 50;
```

**Index supporting this query (partial index — only unread, non-deleted rows):**
```sql
CREATE INDEX idx_sn_student_unread
    ON student_notifications (student_id, is_read, delivered_at DESC)
    WHERE deleted_at IS NULL;
```

This **partial index** is significantly smaller than a full index because it only covers unread, non-deleted rows.

**Estimated cost change:**
- Before (full scan): `O(N)` = ~5M row reads
- After (index + LIMIT 50): `O(log N + 50)` ≈ ~50 row reads

---

### Query: Placement notifications in the last 7 days

```sql
SELECT sn.student_id, n.id, n.message, n.created_at
FROM student_notifications sn
JOIN notifications n ON n.id = sn.notification_id
WHERE n.type       = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days'
  AND sn.deleted_at IS NULL
ORDER BY n.created_at DESC;
```

**Supporting index:**
```sql
CREATE INDEX idx_notifications_type_date
    ON notifications (type, created_at DESC)
    WHERE type = 'Placement';
```

---

## Stage 4

### Problem

On every page load, each student's browser fires a request to the notification API. With 50,000 students, this creates a massive read load on the database — especially for the unread count badge and notification list.

### Proposed Solutions

---

#### Solution 1: Redis Cache for Unread Count

**Strategy:** Cache each student's unread notification count in Redis with a short TTL. Invalidate on mark-read events.

```
GET /api/v1/notifications/unread-count
  → check Redis key: unread_count:{studentID}
  → HIT: return cached count (sub-millisecond)
  → MISS: query DB, store in Redis with TTL=60s, return result
```

**Tradeoffs:**

| Benefit                     | Tradeoff                                         |
|-----------------------------|--------------------------------------------------|
| Sub-ms badge load           | Stale count for up to TTL seconds                |
| Massively reduced DB load   | Cache invalidation complexity                    |
| Scales horizontally         | Redis is an additional infrastructure component  |

---

#### Solution 2: Paginated Notification List with Short Cache

Cache the first page of notifications per student (the most commonly accessed) with TTL=30s.

```
Redis key: notif_list:{studentID}:page:1
```

Invalidate the cache key when a new notification is pushed to that student.

**Tradeoff:** Students may see notifications up to 30 seconds late — acceptable for non-critical updates.

---

#### Solution 3: Client-Side Caching with HTTP Cache Headers

Add `Cache-Control` and `ETag` headers to list responses:

```
Cache-Control: private, max-age=30
ETag: "abc123xyz"
```

The browser re-uses the cached response on repeat loads. On `If-None-Match` hit, server returns `304 Not Modified` (zero body transfer).

**Tradeoff:** No server-side benefit — only reduces network transfer. Doesn't help the DB.

---

#### Solution 4: Database Read Replicas

Route all `SELECT` queries for notification lists to a **read replica**. Only writes (`mark as read`) go to the primary.

**Tradeoff:** Replica lag (typically <1s) means a student might mark a notification as read and immediately see it as unread again if the replica hasn't caught up.

---

#### Recommended Strategy (Combined)

1. **Redis** for unread counts (TTL=60s, invalidate on mark-read)
2. **Read Replica** for notification list queries
3. **SSE** for real-time push (avoids polling entirely)
4. **HTTP ETag** for list responses

---

## Stage 5

### Original Implementation

```python
function notify_all(student_ids: array, message: string):
    for student_id in student_ids:
        send_email(student_id, message)   # calls Email API
        save_to_db(student_id, message)   # DB insert
        push_to_app(student_id, message)  # real-time push
```

### Shortcomings

1. **Sequential processing** — 50,000 students processed one-by-one. If each student takes 100ms, total time = 5,000 seconds (~83 minutes). Unacceptable.
2. **No error isolation** — If `send_email` fails for student 200, the loop stops. Students 201-50,000 receive nothing.
3. **Tight coupling** — Email, DB, and push are called synchronously in the same loop. A slow email provider blocks DB inserts.
4. **No retry logic** — A transient email failure is not retried.
5. **No atomicity** — If `save_to_db` succeeds but `send_email` fails, the notification is in the DB but the student was never emailed. Inconsistency.

**The log confirms this:** 200 students didn't receive the email — the loop likely crashed or the email API timed out mid-way.

---

### Should DB save and email happen together (atomically)?

**No — they should not be tightly coupled.** The DB is the source of truth. The email is a delivery mechanism. If they are coupled:
- A failed email would prevent the notification from being saved (data loss)
- A slow email API blocks DB writes for all subsequent students

**Better design:** Save to DB first (guaranteed), then deliver asynchronously.

---

### Redesigned Implementation

**Architecture: Fan-out via a Message Queue (e.g., Redis Streams / RabbitMQ / SQS)**

```
notify_all(student_ids, message)
    │
    ▼
1. Bulk INSERT all notifications into DB (single transaction — O(1) round-trip)
    │
    ▼
2. Publish ONE event to the message queue:
   { type: "NOTIFY_ALL", message: message, student_ids: [...] }
    │
    ▼
3. Queue fans out to:
   ├── Email Worker Pool (N workers, each processing a batch)
   └── Push Worker Pool (N workers, each processing a batch)
```

**Revised Pseudocode:**

```typescript
async function notify_all(student_ids: string[], message: string): Promise<void> {
  // Step 1: Bulk insert — single DB round-trip for all 50k students
  await db.bulkInsert('notifications', student_ids.map(id => ({
    student_id: id,
    message,
    type: 'Placement',
    is_read: false,
    created_at: new Date()
  })));

  // Step 2: Publish to queue — workers handle delivery asynchronously
  await messageQueue.publish('notification.broadcast', {
    student_ids,
    message,
    created_at: new Date().toISOString()
  });
}

// Email Worker (runs independently, retries on failure)
messageQueue.subscribe('notification.broadcast', async (event) => {
  const batches = chunk(event.student_ids, 500); // process 500 at a time
  for (const batch of batches) {
    await Promise.allSettled(
      batch.map(id => emailService.send(id, event.message).catch(err => {
        logger.error(`Email failed for student ${id}: ${err.message}`);
        retryQueue.enqueue({ student_id: id, message: event.message, attempt: 1 });
      }))
    );
  }
});
```

**Why `Promise.allSettled` over `Promise.all`?**
- `Promise.all` fails fast — one failure aborts the entire batch
- `Promise.allSettled` runs all to completion, collecting failures for retry

**Tradeoffs of this design:**

| Benefit                          | Tradeoff                                    |
|----------------------------------|---------------------------------------------|
| DB write is instant (one INSERT) | Email delivery is slightly delayed          |
| Email failures don't affect DB   | Requires a message queue infrastructure     |
| Automatic retry on failure       | Workers need to be idempotent               |
| Scales horizontally              | Slightly more complex to monitor            |

---

## Stage 6

### Priority Inbox — Design

The Priority Inbox always shows the **top 10 unread notifications** ranked by:
1. **Type weight**: `Placement = 3`, `Result = 2`, `Event = 1`
2. **Recency**: More recent notifications rank higher when weight is equal

### Algorithm: Min-Heap (Priority Queue)

To maintain the top 10 notifications efficiently as new notifications arrive:

1. Maintain a **min-heap of size 10** keyed by `(weight, timestamp)`.
2. For each incoming notification:
   - If heap size < 10: push directly.
   - Else if the new notification's priority > heap's minimum: pop minimum, push new.
3. Result: heap always contains the top 10 highest-priority notifications in `O(log 10)` = `O(1)` per insertion.

**For new notifications arriving in real-time** (via SSE/WebSocket):
- Re-run the heap check on each new notification.
- This is O(1) amortised — no need to re-sort the entire list.

**See `notification_priority/src/index.ts` for the complete implementation.**

---

### API Used

```
GET http://4.224.186.213/evaluation-service/notifications
Authorization: Bearer <token>
```

**Response structure:**
```json
{
  "notifications": [
    {
      "ID": "d146095a-...",
      "Type": "Result",
      "Message": "mid-sem",
      "Timestamp": "2026-04-22 17:51:30"
    }
  ]
}
```

### Priority Weight Table

| Type        | Weight |
|-------------|--------|
| Placement   | 3      |
| Result      | 2      |
| Event       | 1      |

Ties are broken by recency (newer = higher priority).
