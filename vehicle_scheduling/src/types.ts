
export interface Depot {
    ID: number;
    MechanicHours: number;
}

export interface Vehicle {
    TaskID: string;
    Duration: number;
    Impact: number;
}

export interface DepotsResponse {
    depots: Depot[];
}

export interface VehiclesResponse {
    vehicles: Vehicle[];
}

export interface ScheduleResult {
    depotID: number;
    mechanicHoursBudget: number;
    hoursUsed: number;
    totalImpact: number;
    scheduledTasks: Vehicle[];
}

export interface KnapsackResult {
    totalImpact: number;
    hoursUsed: number;
    selectedTasks: Vehicle[];
}
