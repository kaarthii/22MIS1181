
import 'dotenv/config';
import { Log } from '../../logging-middleware/src/index';
import { fetchDepots, fetchVehicles } from './api';
import { scheduleAll } from './scheduler';
import { ScheduleResult } from './types';

const printResults = (results: ScheduleResult[]): void => {
    console.log('\n');
    console.log('═'.repeat(80));
    console.log('  VEHICLE MAINTENANCE SCHEDULER — RESULTS');
    console.log('═'.repeat(80));

    for (const result of results) {
        console.log(`\nDepot ${result.depotID}`);
        console.log('─'.repeat(60));
        console.log(`  Budget           : ${result.mechanicHoursBudget} mechanic-hours`);
        console.log(`  Hours Used       : ${result.hoursUsed} mechanic-hours`);
        console.log(`  Utilisation      : ${((result.hoursUsed / result.mechanicHoursBudget) * 100).toFixed(1)}%`);
        console.log(`  Total Impact     : ${result.totalImpact}`);
        console.log(`  Tasks Scheduled  : ${result.scheduledTasks.length}`);
        console.log('');
        console.log('  Scheduled Tasks:');
        for (const task of result.scheduledTasks) {
            console.log(`    • TaskID: ${task.TaskID}  |  Duration: ${task.Duration}h  |  Impact: ${task.Impact}`);
        }
    }

    console.log('\n' + '═'.repeat(80));
    console.log(`  Grand Total Impact: ${results.reduce((s, r) => s + r.totalImpact, 0)}`);
    console.log('═'.repeat(80) + '\n');
};

const main = async (): Promise<void> => {
    await Log('backend', 'info', 'service', 'Vehicle Maintenance Scheduler microservice starting up');

    try {
        // ── Step 1: Fetch data ─────────────────────────────────────────────────
        const [depots, vehicles] = await Promise.all([fetchDepots(), fetchVehicles()]);

        if (depots.length === 0) {
            await Log('backend', 'warn', 'service', 'No depots returned from API — nothing to schedule');
            console.warn('No depots available. Exiting.');
            return;
        }

        if (vehicles.length === 0) {
            await Log('backend', 'warn', 'service', 'No vehicle tasks returned from API — nothing to schedule');
            console.warn('No vehicle tasks available. Exiting.');
            return;
        }

        await Log(
            'backend',
            'info',
            'service',
            `Data loaded — ${depots.length} depots, ${vehicles.length} vehicle tasks ready for scheduling`
        );

        // ── Step 2: Run scheduler ──────────────────────────────────────────────
        const results = await scheduleAll(depots, vehicles);

        // ── Step 3: Print results ──────────────────────────────────────────────
        printResults(results);

        await Log('backend', 'info', 'service', 'Vehicle Maintenance Scheduler completed successfully');
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        await Log('backend', 'fatal', 'service', `Vehicle Maintenance Scheduler encountered a fatal error: ${message}`);
        console.error('Fatal error:', message);
        process.exit(1);
    }
};

main();
