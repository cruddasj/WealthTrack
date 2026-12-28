const { readFileSync, readdirSync } = require('node:fs');
const { execFileSync, spawnSync } = require('node:child_process');


function workflow(file) {
  const source = readFileSync(`.github/workflows/${file}`, 'utf8');
  // Load the project's ESM parser outside Jest's CommonJS runtime.
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { getStaticYAMLValue, parseForESLint } from 'yaml-eslint-parser';
    import { readFileSync } from 'node:fs';
    console.log(JSON.stringify(getStaticYAMLValue(parseForESLint(readFileSync(0, 'utf8')).ast)));
  `], { input: source, encoding: 'utf8' }));
}

test.each(readdirSync('.github/workflows').filter(file => /\.ya?ml$/.test(file)))(
  '%s pins external actions and reusable workflows to full SHAs', file => {
    for (const job of Object.values(workflow(file).jobs)) {
      for (const { uses } of [job, ...(job.steps || [])]) {
        if (uses && !uses.startsWith('./')) expect(uses).toMatch(/^[^@]+@[a-f0-9]{40}$/);
      }
    }
  }
);

const { build, deploy } = workflow('static.yml').jobs;
const version = build.steps.find(step => step.id === 'determine_version').run;
const current = require('../../package.json').version;

function run(script, env) {
  return spawnSync('bash', ['-e', '-c', script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env }
  });
}

function selectVersion(sha, event = 'push') {
  return run(`
    git() {
      case "$*" in
        rev-parse*) echo tip ;;
        *%P) echo merge ;;
        *%s) echo "chore: bump version to v${current}" ;;
        tag*) echo v${current} ;;
      esac
    }
    ${version.replaceAll(' >> "$GITHUB_OUTPUT"', '')}
  `, { GITHUB_SHA: sha, GITHUB_EVENT_NAME: event });
}

test('only a fresh push bumps the version', () => {
  expect(selectVersion('tip').stdout).toContain('bump=true');
  for (const result of [selectVersion('merge'), selectVersion('tip', 'workflow_dispatch')]) {
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`version=${current}\ntag=v${current}\n`);
  }
  expect(selectVersion('older').status).toBe(1);
});

test('deployment waits for the exact upload and refuses stale builds', () => {
  expect(deploy.needs).toBe('build');
  expect(deploy.steps.find(step => step.id === 'deployment').with.artifact_name)
    .toBe('${{ needs.build.outputs.artifact_name }}');
  const script = `
    sleep() { echo waiting; ready=yes; }
    gh() {
      case "$2" in
        */git/ref/heads/main) echo tip ;;
        *) if [[ "$ready" == yes ]]; then echo 42; else echo 41; fi ;;
      esac
    }
    ${deploy.steps.find(step => step.env?.ARTIFACT_ID).run}
  `;
  const result = run(script, { ARTIFACT_ID: '42', BUILD_SHA: 'tip' });
  expect(result.status).toBe(0);
  expect(result.stdout).toBe('waiting\n');
  expect(run(script, { ARTIFACT_ID: '42', BUILD_SHA: 'old' }).status).toBe(1);
  expect(run(script, { ARTIFACT_ID: '43', BUILD_SHA: 'tip' }).status).toBe(1);
});

test('Pages builds before testing and stages only the browser scripts', () => {
  const scripts = require('../../package.json').scripts;
  expect(scripts.pretest).toBe('npm run build');
  expect(scripts['pretest:e2e']).toBe('npm run build');
  const testStep = build.steps.findIndex(step => step.run?.startsWith('npm test'));
  const stage = build.steps.findIndex(step => step.id === 'stage');
  expect(testStep).toBeGreaterThan(build.steps.findIndex(step => step.run === 'npm ci'));
  expect(stage).toBeGreaterThan(testStep);
  expect(build.steps[stage].run).toContain('src/js/{utilities,forecast,app}.js');
  expect(build.steps.find(step => step.id === 'commit_version').run).not.toContain('service-worker.js');
});
