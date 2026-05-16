import { Vehicle, KnapsackResult, ScheduleResult, Depot } from './types';
import { Log } from '../../logging-middleware/src/index';

/**
 * @param tasks     - Array of vehicle maintenance tasks
 * @param capacity  - Maximum mechanic-hours available for the depot
 * @returns         - Selected tasks, total impact, and hours used
 */
export const knapsack = async (tasks: Vehicle[], capacity: number, depotID: number): Promise<KnapsackResult> => {
    const n = tasks.length;

    await Log(
        'backend',
        'debug',
        'domain',
        `Knapsack solver start — depot ${depotID}: ${n} tasks, capacity ${capacity}h`
    );

    // ── Build DP table ─────────────────────────────────────────────────────────
    // dp[i][w] = max impact using first i tasks with w hours capacity
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(capacity + 1).fill(0));

    for (let i = 1; i <= n; i++) {
        const { Duration: w, Impact: v } = tasks[i - 1];
        for (let cap = 0; cap <= capacity; cap++) {
            if (w > cap) {
                dp[i][cap] = dp[i - 1][cap];
            } else {
                dp[i][cap] = Math.max(dp[i - 1][cap], dp[i - 1][cap - w] + v);
            }
        }
    }

    // ── Traceback to find which tasks were selected ────────────────────────────
    const selectedTasks: Vehicle[] = [];
    let remainingCap = capacity;

    for (let i = n; i > 0; i--) {
        if (dp[i][remainingCap] !== dp[i - 1][remainingCap]) {
            selectedTasks.push(tasks[i - 1]);
            remainingCap -= tasks[i - 1].Duration;
        }
    }

    const totalImpact = dp[n][capacity];
    const hoursUsed   = capacity - remainingCap;

    await Log(
        'backend',
        'info',
        'domain',
        `Knapsack solved — depot ${depotID}: selected ${selectedTasks.length}/${n} tasks, impact=${totalImpact}, hours=${hoursUsed}/${capacity}`
    );

    return { totalImpact, hoursUsed, selectedTasks };
};

/**
 * Schedules maintenance tasks for all depots.
 * Solves the knapsack independently for each depot.
 *
 * @param depots   - Array of depots with their mechanic-hour budgets
 * @param vehicles - Array of all available vehicle maintenance tasks
 * @returns        - Scheduling results per depot
 */
export const scheduleAll = async (depots: Depot[], vehicles: Vehicle[]): Promise<ScheduleResult[]> => {
    await Log(
        'backend',
        'info',
        'domain',
        `Starting maintenance schedule computation for ${depots.length} depots with ${vehicles.length} available tasks`
    );

    const results: ScheduleResult[] = [];

    for (const depot of depots) {
        await Log(
            'backend',
            'debug',
            'domain',
            `Processing depot ${depot.ID} — MechanicHours budget: ${depot.MechanicHours}h`
        );

        const { totalImpact, hoursUsed, selectedTasks } = await knapsack(vehicles, depot.MechanicHours, depot.ID);

        const result: ScheduleResult = {
            depotID: depot.ID,
            mechanicHoursBudget: depot.MechanicHours,
            hoursUsed,
            totalImpact,
            scheduledTasks: selectedTasks,
        };

        results.push(result);

        await Log(
            'backend',
            'info',
            'service',
            `Depot ${depot.ID} schedule complete — impact: ${totalImpact}, utilisation: ${hoursUsed}/${depot.MechanicHours}h (${((hoursUsed / depot.MechanicHours) * 100).toFixed(1)}%), tasks: ${selectedTasks.length}`
        );
    }

    const grandTotalImpact = results.reduce((sum, r) => sum + r.totalImpact, 0);

    await Log(
        'backend',
        'info',
        'domain',
        `All depots scheduled — grand total impact across all depots: ${grandTotalImpact}`
    );

    return results;
};
