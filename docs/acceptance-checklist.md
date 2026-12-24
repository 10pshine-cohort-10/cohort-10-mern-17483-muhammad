# Submission verification

- Run both coverage scripts and the production build from a clean checkout.
- Connect to the development Atlas database from an authorized IP, and run the index setup.
- Register two accounts. Verify each account sees only its own notes, searches, backups, and live changes.
- Create a formatted note, refresh, edit, archive, restore, and delete it. Verify a stale save asks the user to reload.
- Export and import a backup. Verify invalid files are rejected without inserting notes.
- Verify a second tab refreshes after changes, and that signing out revokes the session.
- Check the PR’s CI and CodeRabbit results. Record an authorized SonarQube quality gate outcome when available.
