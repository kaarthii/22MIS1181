export enum Stack {
    Backend = "backend",
    Frontend = "frontend",
}

export enum Level {
    Debug = "debug",
    Info = "info",
    Warn = "warn",
    Error = "error",
    Fatal = "fatal",
}

export enum BackendPackage {
    Cache = "cache",
    Controller = "controller",
    CronJob = "cron_job",
    Db = "db",
    Domain = "domain",
    Handler = "handler",
    Repository = "repository",
    Route = "route",
    Service = "service",
}

export enum FrontendPackage {
    Api = "api",
    Component = "component",
    Hook = "hook",
    Page = "page",
    State = "state",
    Style = "style",
}

export enum SharedPackage {
    Auth = "auth",
    Config = "config",
    Middleware = "middleware",
    Utils = "utils",
}

export type ValidPackage = 
    | BackendPackage | `${BackendPackage}`
    | FrontendPackage | `${FrontendPackage}`
    | SharedPackage | `${SharedPackage}`;
