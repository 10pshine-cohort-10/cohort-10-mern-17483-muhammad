# Quality checks

The CI workflow installs both lockfiles, runs Mocha/Chai and Jest, generates LCOV, and builds Vite. The backend tests provision MongoDB 8.0.17 in a disposable replica set. The workflow runs on fork PRs without Atlas credentials.

To generate reports locally from the repo root, run the commands below.

```powershell
npm.cmd --prefix backend run coverage
npm.cmd --prefix frontend run coverage
node scripts/prepare-coverage.mjs
```

SonarQube is configured to read the two LCOV reports and classify source and test files separately. The scanner runs on a push to the upstream `main` branch when `SONAR_HOST_URL` and `SONAR_TOKEN` are configured as repository secrets. The token should be scoped to analysis of this project. A maintainer can also run SonarScanner locally from the repo root with authorized credentials.

The configured quality gate remains pending until an authorized scan produces a result. See the [SonarQube GitHub Actions guide](https://docs.sonarsource.com/sonarqube-server/2025.6/devops-platform-integration/github-integration/adding-analysis-to-github-actions-workflow).
