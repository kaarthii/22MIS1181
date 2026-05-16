import { tsLog, Stack, Level, BackendPackage, SharedPackage } from '../src';

async function testBackendLogging() {
    console.log("Starting backend log example...");

    // Using ENUMs
    await tsLog(
        Stack.Backend, 
        Level.Info, 
        BackendPackage.Controller, 
        "User controller initialized successfully"
    );

    // Using String Literals
    await tsLog(
        'backend',
        'error',
        'db',
        "Database connection timeout after 30 seconds"
    );
    
    // Shared Package
    await tsLog(
        Stack.Backend,
        Level.Warn,
        SharedPackage.Middleware,
        "Rate limit approached for IP address"
    );

    console.log("Backend log example finished.");
}


