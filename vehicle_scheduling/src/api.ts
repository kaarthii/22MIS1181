
import axios from 'axios';
import { Depot, Vehicle, DepotsResponse, VehiclesResponse } from './types';
import { getAuthToken } from './auth';
import { Log } from '../../logging-middleware/src/index';

const BASE_URL = 'http://4.224.186.213/evaluation-service';

const getHeaders = async (): Promise<Record<string, string>> => {
    const token = await getAuthToken();
    return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
    };
};

/**
 * Each depot has an ID and MechanicHours budget.
 */
export const fetchDepots = async (): Promise<Depot[]> => {
    await Log('backend', 'info', 'service', 'Fetching depots from AffordMed evaluation service');

    try {
        const headers = await getHeaders();
        const response = await axios.get<DepotsResponse>(`${BASE_URL}/depots`, { headers });
        const depots = response.data.depots;

        await Log(
            'backend',
            'info',
            'service',
            `Successfully fetched ${depots.length} depots — IDs: [${depots.map((d) => d.ID).join(', ')}]`
        );

        return depots;
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            await Log(
                'backend',
                'error',
                'service',
                `Failed to fetch depots: ${JSON.stringify(error.response?.data ?? error.message)}`
            );
            throw new Error(`Failed to fetch depots: ${error.response?.data?.message ?? error.message}`);
        }
        throw error;
    }
};

/**
 * Each vehicle/task has a TaskID, Duration (hours), and Impact (score).
 */
export const fetchVehicles = async (): Promise<Vehicle[]> => {
    await Log('backend', 'info', 'service', 'Fetching vehicles/tasks from AffordMed evaluation service');

    try {
        const headers = await getHeaders();
        const response = await axios.get<VehiclesResponse>(`${BASE_URL}/vehicles`, { headers });
        const vehicles = response.data.vehicles;

        await Log(
            'backend',
            'info',
            'service',
            `Successfully fetched ${vehicles.length} vehicle tasks — total impact pool: ${vehicles.reduce((s, v) => s + v.Impact, 0)}, total hours pool: ${vehicles.reduce((s, v) => s + v.Duration, 0)}`
        );

        return vehicles;
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            await Log(
                'backend',
                'error',
                'service',
                `Failed to fetch vehicles: ${JSON.stringify(error.response?.data ?? error.message)}`
            );
            throw new Error(`Failed to fetch vehicles: ${error.response?.data?.message ?? error.message}`);
        }
        throw error;
    }
};
