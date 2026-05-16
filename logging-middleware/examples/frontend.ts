import tsLog from '../src';
import { Stack, Level, FrontendPackage, SharedPackage } from '../src/types';

async function testFrontendLogging() {
    console.log("Starting frontend log example...");

    // Using ENUMs
    await tsLog(
        Stack.Frontend,
        Level.Debug,
        FrontendPackage.Component,
        "Navigation bar mounted"
    );

    // Using String Literals
    await tsLog(
        'frontend',
        'error',
        'api',
        "Failed to fetch profile information"
    );

    // Shared Package
    await tsLog(
        Stack.Frontend,
        Level.Info,
        SharedPackage.Auth,
        "User session refreshed on client side"
    );

    console.log("Frontend log example finished.");
}

