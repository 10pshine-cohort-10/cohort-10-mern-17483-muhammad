import { readFile, writeFile } from 'node:fs/promises';

for (const project of ['backend', 'frontend']) {
  const reportPath = new URL('../' + project + '/coverage/lcov.info', import.meta.url);
  const report = await readFile(reportPath, 'utf8');
  await writeFile(reportPath, report.replace(/^SF:src[\\/]/gm, 'SF:' + project + '/src/'));
}
