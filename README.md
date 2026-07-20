
```powershell
npm ci
npm run dev
```

Useful frontend commands:

```powershell
npm run build
npm run lint
npm run test:run
```

The production build is written to `zingbite-react/dist/`.

## Backend

Run Maven commands from `zingbite-microservices/`.

```powershell
mvn clean install
```

Start a single Spring Boot service by selecting the module:

```powershell
mvn -pl gateway-service spring-boot:run
```

Change `gateway-service` to another module name when running a different service.

## Local Stack

The root launcher starts the local ZingBite stack with readiness checks.

```powershell
.\start_all.ps1
```

Available launcher modes:

- `1`: Start through Maven for development
- `2`: Build all projects and start from JARs
- `3`: Start from existing JARs

Example:

```powershell
.\start_all.ps1 -Mode 2
```

When the gateway is ready, the application is served at:

```text
http://localhost:8090/zingbite
```

The actual port can be changed through environment configuration.

## End-to-End Tests

The end-to-end tests expect a running application at `http://localhost:8080/zingbite`.

```powershell
cd zingbite-e2e
python -m pip install -r requirements.txt
.\run_tests.ps1
```

Update the application URL or test configuration as needed when running against a different local port.

## Deployment

The gateway serves the React application and proxies backend traffic under the `/zingbite` path. See `DEPLOYMENT.md` for container image details, runtime routes, and required service environment variables.

## Development Guidelines

- Keep changes scoped to the affected module.
- Reuse existing helpers, services, and project patterns before adding new code.
- Add focused regression coverage for changed behavior.
- Use Conventional Commit subjects such as `feat:`, `fix:`, and `chore:`.
- Document new required environment variables in the pull request.
