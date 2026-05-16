# Logging Middleware

A reusable TypeScript logging middleware package for the AffordMed evaluation task.

## Features

- Supports both frontend and backend environments.
- Automatically handles authentication to fetch Bearer tokens.
- Caches tokens to optimize performance on subsequent log calls.
- Fully typed with TypeScript, including restricted package names based on the stack using function overloads.

## Environment Variables Setup

Set up your credentials as environment variables depending on your environment.

### Backend (Node.js)
```env
CLIENT_ID=your_client_id
CLIENT_SECRET=your_client_secret
```

### Frontend (React)
```env
REACT_APP_CLIENT_ID=your_client_id
REACT_APP_CLIENT_SECRET=your_client_secret
```

### Frontend (Next.js)
```env
NEXT_PUBLIC_CLIENT_ID=your_client_id
NEXT_PUBLIC_CLIENT_SECRET=your_client_secret
```

## Usage Example

### TypeScript Backend
```typescript
import tsLog, { Stack, Level, BackendPackage } from 'logging-middleware';

// Will automatically fetch the token and send the log
tsLog(
    Stack.Backend, 
    Level.Info, 
    BackendPackage.Controller, 
    "This is an info log"
);
```

### TypeScript Frontend
```typescript
import tsLog, { Stack, Level, FrontendPackage } from 'logging-middleware';

tsLog(
    Stack.Frontend, 
    Level.Debug, 
    FrontendPackage.Component, 
    "Component rendered"
);
```
