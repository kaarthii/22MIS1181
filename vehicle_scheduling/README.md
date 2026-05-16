# Vehicle Maintenance Scheduler Microservice

## Overview

This microservice solves a **Vehicle Maintenance Scheduling** problem for a logistics company. Given multiple depots (each with a daily mechanic-hour budget) and a pool of vehicle maintenance tasks (each with a duration and an operational impact score), it determines the **optimal subset of tasks** for each depot that maximises total operational impact without exceeding the budget.

## Algorithm: 0/1 Knapsack (Dynamic Programming)

Each depot's scheduling problem is formulated as a classic **0/1 Knapsack**:

| Knapsack Term    | Scheduling Equivalent         |
|------------------|-------------------------------|
| Capacity (W)     | Depot's `MechanicHours` budget |
| Items (N)        | Vehicle maintenance tasks      |
| Weight per item  | Task `Duration` (hours)        |
| Value per item   | Task `Impact` score            |

**Time Complexity**: `O(N × W)` per depot  
**Space Complexity**: `O(N × W)`

## APIs Used

| API                                        | Method | Description                   |
|--------------------------------------------|--------|-------------------------------|
| `/evaluation-service/auth`                 | POST   | Obtain Bearer token           |
| `/evaluation-service/depots`               | GET    | Fetch depots + hour budgets   |
| `/evaluation-service/vehicles`             | GET    | Fetch all maintenance tasks   |

## Project Structure

```
vehicle_scheduling/
├── src/
│   ├── index.ts       # Entry point — orchestrates the full pipeline
│   ├── api.ts         # API client (depots + vehicles)
│   ├── auth.ts        # Auth token management with caching
│   ├── scheduler.ts   # 0/1 Knapsack DP solver
│   └── types.ts       # TypeScript interfaces
├── package.json
└── tsconfig.json
```

## Setup & Run

### 1. Install dependencies

```bash
cd vehicle_scheduling
npm install
cd ../logging-middleware
npm install
```

### 2. Create `.env` file in `vehicle_scheduling/`

```env
CLIENT_ID=<your_client_id>
CLIENT_SECRET=<your_client_secret>
AFFORDMED_EMAIL=karthi.d2022@vitstudent.ac.in
AFFORDMED_NAME=Karthi
AFFORDMED_ROLL_NO=22MIS1181
AFFORDMED_ACCESS_CODE=SfFuWg
```

### 3. Run

```bash
# Development (ts-node)
npm run dev

# Production
npm run build && npm start
```

## Sample Output

```
════════════════════════════════════════════════════════════════════════════════
  VEHICLE MAINTENANCE SCHEDULER — RESULTS
════════════════════════════════════════════════════════════════════════════════

Depot 1
────────────────────────────────────────────────────────────
  Budget           : 60 mechanic-hours
  Hours Used       : 58 mechanic-hours
  Utilisation      : 96.7%
  Total Impact     : 87
  Tasks Scheduled  : 12

  Scheduled Tasks:
    • TaskID: 264e638f-...  |  Duration: 1h  |  Impact: 5
    ...
════════════════════════════════════════════════════════════════════════════════
  Grand Total Impact: 412
════════════════════════════════════════════════════════════════════════════════
```

## Logging

Every significant operation is logged using the `logging-middleware` package:

- Auth token acquisition → `auth` package, `info`/`fatal` level
- API calls → `service` package, `info`/`error` level
- Knapsack solve steps → `domain` package, `debug`/`info` level
- Fatal errors → `service` package, `fatal` level
