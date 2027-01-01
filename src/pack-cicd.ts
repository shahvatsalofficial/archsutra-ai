// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Draft } from './rules-extra.js';
import type { Confidence, Evidence, Severity } from './types.js';

export interface PackHit {
  rule: string;
  line: number;
  excerpt: string;
}

export interface CicdContext {
  /** Lines of the .dockerignore next to a Dockerfile, when there is one. */
  dockerignore?: string[];
}

interface RuleInfo {
  title: string;
  severity: Severity;
  confidence: Confidence;
  cwe: string;
  owasp: string;
  impact: string;
  fix: string;
  /** The safe form, shown as help in SARIF. */
  snippet?: string;
  caveats?: string;
  references?: string[];
}

const GH_DOC = 'https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions';

export const CICD_RULES: Record<string, RuleInfo> = {
  'AS-CI-001': {
    title: 'pull_request_target workflow checks out the pull request head', severity: 'critical', confidence: 'high', cwe: 'CWE-94', owasp: 'A08:2021',
    impact: 'Code from an untrusted fork runs with a write token and repository secrets.',
    fix: 'Use `pull_request` for builds of fork code. If `pull_request_target` is needed, never check out or run the head; label-gate it and keep it read-only.',
    snippet: 'on: pull_request   # not pull_request_target\npermissions:\n  contents: read',
    references: ['https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/'],
  },
  'AS-CI-002': {
    title: 'Untrusted GitHub event text used inside a script', severity: 'high', confidence: 'high', cwe: 'CWE-94', owasp: 'A03:2021',
    impact: 'A pull request title, branch name or comment can inject shell commands into the runner.',
    fix: 'Pass the value through an environment variable and quote it in the script.',
    snippet: 'env:\n  TITLE: ${{ github.event.pull_request.title }}\nrun: echo "$TITLE"',
    references: [GH_DOC],
  },
  'AS-CI-003': {
    title: 'Workflow grants write-all token permissions', severity: 'high', confidence: 'high', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'Any compromised step can push code, edit releases and change settings.',
    fix: 'Start from `contents: read` and add only the scopes a job needs.',
    snippet: 'permissions:\n  contents: read',
    references: [GH_DOC],
  },
  'AS-CI-004': {
    title: 'Workflow does not set token permissions', severity: 'medium', confidence: 'medium', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'The token gets the repository default, which may be read-write.',
    fix: 'Add a top-level `permissions:` block with the least access.',
    snippet: 'permissions:\n  contents: read',
    caveats: 'If the organisation default token is read-only the exposure is smaller. Setting it in the file removes the doubt.',
    references: [GH_DOC],
  },
  'AS-CI-005': {
    title: 'Action pinned to a branch', severity: 'high', confidence: 'high', cwe: 'CWE-829', owasp: 'A08:2021',
    impact: 'The action author, or whoever takes over the repository, can change what runs in your pipeline at any time.',
    fix: 'Pin to a full commit SHA and let Dependabot update it.',
    snippet: 'uses: actions/checkout@<40-character-commit-sha> # v4.2.2',
    references: [GH_DOC],
  },
  'AS-CI-006': {
    title: 'Action pinned to a tag, not a commit', severity: 'low', confidence: 'high', cwe: 'CWE-829', owasp: 'A08:2021',
    impact: 'A moved or re-pointed tag changes what runs. This happened in real supply-chain attacks.',
    fix: 'Pin to a full commit SHA and keep the tag in a comment.',
    snippet: 'uses: actions/checkout@<40-character-commit-sha> # v4.2.2',
    references: [GH_DOC],
  },
  'AS-CI-007': {
    title: 'Reusable workflow receives every secret', severity: 'medium', confidence: 'high', cwe: 'CWE-522', owasp: 'A05:2021',
    impact: 'The called workflow can read secrets it does not need.',
    fix: 'Pass only the named secrets the called workflow uses.',
    snippet: 'secrets:\n  NPM_TOKEN: ${{ secrets.NPM_TOKEN }}',
    references: [GH_DOC],
  },
  'AS-CI-008': {
    title: 'Self-hosted runner on a pull request workflow', severity: 'medium', confidence: 'low', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'On a public repository, a fork pull request can run code on your own machine and persist on it.',
    fix: 'Use GitHub-hosted runners for pull requests, or run self-hosted runners only for trusted branches and ephemeral jobs.',
    caveats: 'Repository visibility is not visible to a static scan. Private repositories with trusted contributors carry less risk.',
    references: [GH_DOC],
  },
  'AS-CI-009': {
    title: 'Remote script piped into a shell', severity: 'high', confidence: 'high', cwe: 'CWE-494', owasp: 'A08:2021',
    impact: 'Whatever the server returns at that moment runs with the build\'s privileges, with no hash check.',
    fix: 'Download to a file, verify a pinned checksum or signature, then run it. Prefer a package manager with a lockfile.',
    snippet: 'curl -fsSLO https://example.com/install.sh\necho "<sha256>  install.sh" | sha256sum -c -\nsh install.sh',
    references: ['https://cwe.mitre.org/data/definitions/494.html'],
  },
  'AS-CI-010': {
    title: 'workflow_run workflow uses artifacts or code from the triggering run', severity: 'medium', confidence: 'medium', cwe: 'CWE-829', owasp: 'A08:2021',
    impact: 'A fork can influence the artifact or ref that a privileged follow-up workflow then trusts.',
    fix: 'Treat artifacts as untrusted input: validate them, never execute them, and do not check out `workflow_run.head_*` with write access.',
    references: ['https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/'],
  },
  'AS-CI-011': {
    title: 'Dependency cache shared with an untrusted trigger', severity: 'medium', confidence: 'medium', cwe: 'CWE-349', owasp: 'A08:2021',
    impact: 'A pull request can write a poisoned cache entry that a later trusted job restores.',
    fix: 'Do not use `actions/cache` in `pull_request_target` workflows, or use a cache key scoped to the pull request.',
    references: [GH_DOC],
  },
  'AS-CI-012': {
    title: 'Package publish without provenance', severity: 'medium', confidence: 'medium', cwe: 'CWE-353', owasp: 'A08:2021',
    impact: 'Consumers cannot verify which workflow and commit produced the published package.',
    fix: 'Publish with `--provenance` from a workflow that has `id-token: write`.',
    snippet: 'permissions:\n  id-token: write\n  contents: read\nrun: npm publish --provenance --access public',
    references: ['https://docs.npmjs.com/generating-provenance-statements'],
  },
  'AS-CI-013': {
    title: 'Long-lived registry token used to publish', severity: 'low', confidence: 'medium', cwe: 'CWE-798', owasp: 'A07:2021',
    impact: 'A stolen token publishes malicious versions until someone notices and revokes it.',
    fix: 'Use OIDC trusted publishing where the registry supports it, or a token scoped to one package with a short life.',
    references: ['https://docs.pypi.org/trusted-publishers/'],
  },
  'AS-CI-020': {
    title: 'CI job image is not pinned', severity: 'medium', confidence: 'high', cwe: 'CWE-829', owasp: 'A08:2021',
    impact: 'The job image can change between runs and bring in a compromised or breaking layer.',
    fix: 'Pin the image to a version tag and, for release jobs, a digest.',
    snippet: 'image: node:22.12.0-bookworm@sha256:<digest>',
    references: [],
  },
  'AS-CI-021': {
    title: 'Secret set as a literal value in a CI file', severity: 'high', confidence: 'medium', cwe: 'CWE-798', owasp: 'A07:2021',
    impact: 'Everyone with read access to the repository can read the secret, and it stays in history.',
    fix: 'Store the value in the CI system\'s protected variables and reference it by name.',
    references: ['https://owasp.org/Top10/A07_2021-Identification_and_Authentication_Failures/'],
  },
  'AS-CI-022': {
    title: 'Docker-in-Docker with a privileged or unencrypted daemon', severity: 'high', confidence: 'high', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'A job that controls the daemon controls the runner host.',
    fix: 'Use a rootless builder (Kaniko, BuildKit) or enable TLS and avoid `privileged: true` on shared runners.',
    references: [],
  },
  'AS-DK-001': {
    title: 'Dockerfile fetches a remote URL with ADD', severity: 'medium', confidence: 'high', cwe: 'CWE-494', owasp: 'A08:2021',
    impact: 'The file is not checked against a hash and can change under you.',
    fix: 'Use `curl` or `wget` in a RUN step with a pinned checksum, or COPY a vendored file.',
    references: ['https://docs.docker.com/build/building/best-practices/#add-or-copy'],
  },
  'AS-DK-002': {
    title: 'Secret baked into the image through ENV or ARG', severity: 'high', confidence: 'medium', cwe: 'CWE-798', owasp: 'A07:2021',
    impact: 'The value is stored in the image history and in every layer that follows.',
    fix: 'Use BuildKit secret mounts for build-time secrets and runtime environment variables for run-time ones.',
    snippet: 'RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci',
    references: ['https://docs.docker.com/build/building/secrets/'],
  },
  'AS-DK-003': {
    title: 'Dockerfile copies the whole build context without an ignore file', severity: 'medium', confidence: 'low', cwe: 'CWE-538', owasp: 'A05:2021',
    impact: '`.env`, `.git` and local keys can end up inside the image.',
    fix: 'Add a `.dockerignore` that lists `.env*`, `.git` and local credentials, or copy named paths only.',
    snippet: '.git\n.env\n.env.*\nnode_modules',
    caveats: 'Only the .dockerignore next to the Dockerfile is read.',
    references: ['https://docs.docker.com/build/concepts/context/#dockerignore-files'],
  },
  'AS-DK-004': {
    title: 'Dockerfile installs packages without pinned versions', severity: 'info', confidence: 'low', cwe: 'CWE-1357', owasp: 'A06:2021',
    impact: 'Rebuilds can pull different package versions.',
    fix: 'Pin versions you care about, or build from a pinned base image and rebuild on a schedule.',
    references: [],
  },
  'AS-DK-005': {
    title: 'Dockerfile has no HEALTHCHECK', severity: 'info', confidence: 'low', cwe: 'CWE-754', owasp: 'A05:2021',
    impact: 'The orchestrator cannot tell a hung container from a healthy one.',
    fix: 'Add a HEALTHCHECK, or define a probe in the orchestrator.',
    snippet: 'HEALTHCHECK --interval=30s --timeout=5s CMD curl -fsS http://localhost:8080/health || exit 1',
    caveats: 'Kubernetes probes make the Dockerfile instruction optional.',
    references: [],
  },
  'AS-DK-006': {
    title: 'CMD or ENTRYPOINT uses shell form', severity: 'info', confidence: 'medium', cwe: 'CWE-754', owasp: 'A05:2021',
    impact: 'The process runs under `sh -c`, does not get signals, and stops slowly.',
    fix: 'Use the exec form: `CMD ["node", "server.js"]`.',
    snippet: 'CMD ["node", "server.js"]',
    references: [],
  },
  'AS-DC-001': {
    title: 'Compose service mounts the Docker socket', severity: 'high', confidence: 'high', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'The container can start any other container and take over the host.',
    fix: 'Remove the mount. If a tool needs the API, use a socket proxy with a narrow allowlist.',
    references: [],
  },
  'AS-DC-002': {
    title: 'Compose service shares the host network or process namespace', severity: 'medium', confidence: 'high', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'The container can reach host-only services and sees host processes.',
    fix: 'Use a bridge network and publish only the ports you need.',
    references: [],
  },
  'AS-DC-003': {
    title: 'Database port published on every interface', severity: 'high', confidence: 'high', cwe: 'CWE-284', owasp: 'A05:2021',
    impact: 'Anyone who can reach the host can try to connect to the database.',
    fix: 'Bind to loopback (`127.0.0.1:5432:5432`) or do not publish the port and use the compose network.',
    snippet: 'ports:\n  - "127.0.0.1:5432:5432"',
    references: [],
  },
  'AS-DC-004': {
    title: 'Compose service uses a default or empty database password', severity: 'high', confidence: 'high', cwe: 'CWE-1392', owasp: 'A07:2021',
    impact: 'Well-known credentials let anyone on the network log in.',
    fix: 'Read the password from an environment file kept out of git or from Docker secrets.',
    snippet: 'environment:\n  POSTGRES_PASSWORD_FILE: /run/secrets/db_password',
    references: [],
  },
};

export const CICD_RULE_IDS = Object.keys(CICD_RULES);

/** CWE and OWASP class per rule, merged into the audit classification. */
export const CICD_CLASSIFICATION: Record<string, [string, string]> = Object.fromEntries(Object.entries(CICD_RULES).map(([id, r]) => [id, [r.cwe, r.owasp]]));

/** Contexts that GitHub documents as attacker-controlled. */
const UNTRUSTED = /\$\{\{\s*(?:github\.event\.(?:issue\.(?:title|body)|pull_request\.(?:title|body|head\.(?:ref|label|repo\.default_branch))|comment\.body|review\.body|review_comment\.body|discussion\.(?:title|body)|pages\.[^}]*page_name|commits[^}]*\.(?:message|author\.(?:email|name))|head_commit\.(?:message|author\.(?:email|name))|workflow_run\.(?:head_branch|head_commit\.(?:message|author\.(?:email|name))|pull_requests[^}]*\.head\.ref)|release\.(?:name|body))|github\.head_ref)[^}]*\}\}/;

const PIPE_SHELL = /\b(?:curl|wget)\b[^\n|;&]*\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b|\b(?:bash|sh)\s+<\(\s*(?:curl|wget)\b|\|\s*(?:sudo\s+)?(?:python[23]?|node|perl|ruby)\s*(?:-\s*)?$/;

const DB_PORTS = new Set([5432, 3306, 6379, 27017, 9200, 9300, 11211, 5984, 2379, 9042, 1433, 1521, 7687, 8086, 26257, 5672, 9092]);
const DEFAULT_PASS = /^(?:|postgres|password|passw0rd|admin|root|changeme|change-me|secret|123456|12345678|guest|test|example|mysql|mongo|redis|letmein)$/i;

const isWorkflow = (rel: string): boolean => /(^|\/)\.github\/(?:workflows|actions\/[^/]+)\/[^/]+\.ya?ml$/.test(rel) || /(^|\/)\.github\/actions\/[^/]+\/action\.ya?ml$/.test(rel);
const isOtherCi = (rel: string): boolean => /(^|\/)(?:\.gitlab-ci\.ya?ml|azure-pipelines[\w.-]*\.ya?ml|Jenkinsfile[\w.-]*|\.circleci\/config\.ya?ml|bitbucket-pipelines\.ya?ml|\.travis\.ya?ml)$/.test(rel);
const isDockerfile = (rel: string): boolean => /(^|\/)Dockerfile(\.[\w.-]+)?$|\.dockerfile$/i.test(rel);
const isCompose = (rel: string): boolean => /(^|\/)(?:docker-)?compose[\w.-]*\.ya?ml$/.test(rel);

export function isCicdFile(rel: string): boolean {
  return isWorkflow(rel) || isOtherCi(rel) || isDockerfile(rel) || isCompose(rel);
}

const stripComment = (l: string): string => l.replace(/\s+#.*$/, '');

/** Lines inside run:/script: blocks of a workflow, with their numbers. */
function scriptLines(lines: string[]): { n: number; text: string }[] {
  const out: { n: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:-\s+)?(?:run|script):\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const rest = stripComment(m[2]).trim();
    if (/^[|>][+-]?\d*$/.test(rest)) {
      const base = m[1].length;
      for (let j = i + 1; j < lines.length; j++) {
        const indent = /^(\s*)\S/.exec(lines[j])?.[1].length;
        if (indent === undefined) continue;
        if (indent <= base) break;
        out.push({ n: j + 1, text: lines[j] });
        i = j;
      }
    } else if (rest) out.push({ n: i + 1, text: rest });
  }
  return out;
}

function scanWorkflow(rel: string, lines: string[]): PackHit[] {
  const hits: PackHit[] = [];
  const add = (rule: string, line: number, excerpt: string): void => void hits.push({ rule, line, excerpt: excerpt.trim().slice(0, 160) });
  const text = lines.join('\n');
  const triggers = new Set<string>();
  const onBlock = /^['"]?on['"]?:\s*(.*)$/m.exec(text);
  if (onBlock) {
    const inline = onBlock[1].replace(/[[\]{}',]/g, ' ').split(/\s+/).filter(Boolean);
    inline.forEach((t) => triggers.add(t));
    const start = text.slice(0, onBlock.index).split('\n').length;
    for (let i = start; i < lines.length && (!lines[i] || /^\s/.test(lines[i]) || lines[i].startsWith('#')); i++) {
      const k = /^\s{1,8}([\w-]+):?/.exec(lines[i]);
      if (k) triggers.add(k[1]);
    }
  }
  const pullTarget = triggers.has('pull_request_target');
  const untrusted = pullTarget || triggers.has('pull_request') || triggers.has('issue_comment') || triggers.has('issues');

  lines.forEach((raw, i) => {
    const n = i + 1;
    const l = stripComment(raw);
    if (pullTarget && /^\s*ref:\s*.*(?:github\.event\.pull_request\.head\.(?:sha|ref)|github\.head_ref|refs\/pull\/[^\n]*?\/(?:head|merge))/.test(l)) add('AS-CI-001', n, raw);
    if (/^\s*permissions:\s*write-all\s*$/.test(l)) add('AS-CI-003', n, raw);
    const uses = /^\s*-?\s*uses:\s*['"]?([^'"\s]+)['"]?/.exec(l);
    if (uses && !uses[1].startsWith('./') && !uses[1].startsWith('docker://')) {
      const at = uses[1].lastIndexOf('@');
      const ref = at > 0 ? uses[1].slice(at + 1) : '';
      // A remote action always has an @ref. A value without one is a local path or a template, not an unpinned action.
      if (at > 0 && !/^[0-9a-fA-F]{40}$/.test(ref)) {
        if (/^(?:main|master|head|dev|develop|trunk|latest)$/i.test(ref)) add('AS-CI-005', n, raw);
        else add('AS-CI-006', n, raw);
      }
    }
    if (/^\s*secrets:\s*inherit\s*$/.test(l)) add('AS-CI-007', n, raw);
    if (untrusted && /^\s*runs-on:\s*(?:.*\bself-hosted\b)/.test(l)) add('AS-CI-008', n, raw);
    if (pullTarget && /uses:\s*actions\/cache(?:\/(?:restore|save))?@/.test(l)) add('AS-CI-011', n, raw);
    if (triggers.has('workflow_run') && (/uses:\s*(?:actions\/download-artifact|dawidd6\/action-download-artifact)@/.test(l) || /^\s*ref:\s*.*workflow_run\.head_(?:sha|branch)/.test(l))) add('AS-CI-010', n, raw);
    if (/^\s*(?:-\s+)?(?:run:\s*)?(?:npm|pnpm)\s+publish\b/.test(l) && !/--provenance/.test(l) && !/provenance:\s*true/.test(text) && !/NPM_CONFIG_PROVENANCE:\s*['"]?true/.test(text)) add('AS-CI-012', n, raw);
    if (/\b(?:NODE_AUTH_TOKEN|NPM_TOKEN|TWINE_PASSWORD|PYPI_API_TOKEN|CARGO_REGISTRY_TOKEN|RUBYGEMS_API_KEY)\b.*secrets\./.test(l) && !/id-token:\s*write/.test(text)) add('AS-CI-013', n, raw);
  });

  for (const s of scriptLines(lines)) {
    if (UNTRUSTED.test(s.text)) add('AS-CI-002', s.n, s.text);
    if (PIPE_SHELL.test(s.text)) add('AS-CI-009', s.n, s.text);
  }
  // Token permissions: absent at the top level and in a job.
  if (!/^permissions:/m.test(text) && /^jobs:/m.test(text)) {
    const jobsAt = lines.findIndex((l) => /^jobs:/.test(l));
    const jobBlock = lines.slice(jobsAt).join('\n');
    const jobCount = (jobBlock.match(/^ {2}[\w-]+:\s*$/gm) ?? []).length;
    const jobPerms = (jobBlock.match(/^ {4}permissions:/gm) ?? []).length;
    if (jobCount > jobPerms) add('AS-CI-004', 1, 'no permissions: block at the top of the file');
  }
  return hits;
}

function scanOtherCi(rel: string, lines: string[]): PackHit[] {
  const hits: PackHit[] = [];
  const add = (rule: string, line: number, excerpt: string): void => void hits.push({ rule, line, excerpt: excerpt.trim().slice(0, 160) });
  const gitlab = /\.gitlab-ci\.ya?ml$/.test(rel);
  lines.forEach((raw, i) => {
    const n = i + 1;
    const l = stripComment(raw);
    if (PIPE_SHELL.test(l)) add('AS-CI-009', n, raw);
    const img = /^\s*(?:-\s*)?(?:image|docker_image)\s*:\s*['"]?([^'"\s]+)['"]?\s*$|^\s*-\s*docker:\s*\n/.exec(l);
    if (img?.[1] && !img[1].startsWith('$') && !/@sha256:/.test(img[1]) && (!/:/.test(img[1].replace(/^[^/]+:\d+\//, '')) || /:latest$/.test(img[1]))) add('AS-CI-020', n, raw);
    if (gitlab) {
      const v = /^\s+([A-Z][A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_?KEY|PRIVATE_KEY)[A-Z0-9_]*):\s*['"]?([^\s'"$#][^'"#]*?)['"]?\s*$/.exec(l);
      if (v && v[2].length >= 6 && !/^(?:true|false|null)$/i.test(v[2])) add('AS-CI-021', n, `${v[1]}: [REDACTED]`);
      if (/DOCKER_TLS_CERTDIR:\s*['"]{2}/.test(l) || /^\s*privileged\s*[:=]\s*true/.test(l)) add('AS-CI-022', n, raw);
    }
  });
  return hits;
}

function scanDockerfile(rel: string, lines: string[], ctx: CicdContext): PackHit[] {
  const hits: PackHit[] = [];
  const add = (rule: string, line: number, excerpt: string): void => void hits.push({ rule, line, excerpt: excerpt.trim().slice(0, 160) });
  let health = false;
  let copyAll: number | undefined;
  let aptInstall: number | undefined;
  let fromLine: number | undefined;
  // Join continuation lines so a RUN spread over several lines is one instruction.
  const instr: { n: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    let text = stripComment(lines[i]);
    const n = i + 1;
    while (/\\\s*$/.test(text) && i + 1 < lines.length) text = `${text.replace(/\\\s*$/, ' ')}${stripComment(lines[++i])}`;
    if (text.trim()) instr.push({ n, text });
  }
  for (const { n, text } of instr) {
    const t = text.trim();
    // Only a HEALTHCHECK in the final build stage applies to the output image.
    if (/^FROM\s/i.test(t)) {
      fromLine = n;
      health = false;
    }
    if (/^ADD\s+(?:--\S+\s+)*https?:\/\//i.test(t)) add('AS-DK-001', n, t);
    if (/^RUN\s/i.test(t) && PIPE_SHELL.test(t)) add('AS-CI-009', n, t);
    const e = /^(?:ENV|ARG)\s+(\w*(?:PASSWORD|SECRET|TOKEN|API_?KEY|PRIVATE_KEY)\w*)(?:\s*=\s*|\s+)(\S+)/i.exec(t);
    if (e && !/^\$/.test(e[2]) && !/^["']?\$/.test(e[2]) && e[2].replace(/["']/g, '').length >= 4) add('AS-DK-002', n, `${t.split(/[=\s]/)[0]} ${e[1]}=[REDACTED]`);
    if (/^(?:COPY|ADD)\s+(?:--\S+\s+)*\.\s+\S+/i.test(t)) copyAll ??= n;
    if (/^HEALTHCHECK\s+(?:--\S+\s+)*NONE(?:\s|$)/i.test(t)) health = false;
    else if (/^HEALTHCHECK\s/i.test(t)) health = true;
    if (/^RUN\b.*\bapt(?:-get)?\s+install\b/i.test(t) && !/\bapt(?:-get)?\s+install\b[^|;&]*=\S/i.test(t)) aptInstall ??= n;
    if (/^(?:CMD|ENTRYPOINT)\s+(?!\[)\S/i.test(t) && !/^(?:CMD|ENTRYPOINT)\s+\[/.test(t)) add('AS-DK-006', n, t);
  }
  if (copyAll !== undefined && !(ctx.dockerignore ?? []).some((l) => /^\/?\.env(?:\*|\.\*)?$|^\/?\.git\/?$|^\*\*\/\.env/.test(l.trim()))) add('AS-DK-003', copyAll, instr.find((x) => x.n === copyAll)?.text ?? 'COPY . .');
  if (aptInstall !== undefined) add('AS-DK-004', aptInstall, instr.find((x) => x.n === aptInstall)?.text ?? 'apt-get install');
  if (fromLine !== undefined && !health) add('AS-DK-005', fromLine, 'no HEALTHCHECK instruction');
  return hits;
}

function scanCompose(lines: string[]): PackHit[] {
  const hits: PackHit[] = [];
  const add = (rule: string, line: number, excerpt: string): void => void hits.push({ rule, line, excerpt: excerpt.trim().slice(0, 160) });
  lines.forEach((raw, i) => {
    const n = i + 1;
    const l = stripComment(raw);
    if (/\/var\/run\/docker\.sock|\/run\/docker\.sock/.test(l)) add('AS-DC-001', n, raw);
    if (/^\s*(?:network_mode|pid|ipc|userns_mode):\s*['"]?host['"]?\s*$/.test(l)) add('AS-DC-002', n, raw);
    const port = /^\s*-\s*['"]?(?:(\d{1,3}(?:\.\d{1,3}){3}|\[[^\]]+\]):)?(\d+)(?:-\d+)?:(\d+)(?:\/\w+)?['"]?\s*$/.exec(l);
    if (port && (!port[1] || port[1] === '0.0.0.0') && DB_PORTS.has(Number(port[3]))) add('AS-DC-003', n, raw);
    const cred = /^\s*-?\s*((?:MYSQL_ROOT_PASSWORD|MYSQL_PASSWORD|POSTGRES_PASSWORD|MONGO_INITDB_ROOT_PASSWORD|RABBITMQ_DEFAULT_PASS|REDIS_PASSWORD|MARIADB_ROOT_PASSWORD|MARIADB_PASSWORD|ELASTIC_PASSWORD|NEO4J_AUTH))\s*[:=]\s*['"]?([^'"\s#]*)['"]?/.exec(l);
    if (cred && !cred[2].startsWith('$') && (DEFAULT_PASS.test(cred[2].replace(/^neo4j\//, '')) || (cred[1] === 'NEO4J_AUTH' && /^neo4j\/neo4j$/.test(cred[2])))) add('AS-DC-004', n, `${cred[1]}: [default or empty value]`);
    if (/^\s*-?\s*(?:MYSQL_ALLOW_EMPTY_PASSWORD|ALLOW_EMPTY_PASSWORD)\s*[:=]\s*['"]?(?:yes|true|1)/i.test(l) || /^\s*-?\s*POSTGRES_HOST_AUTH_METHOD\s*[:=]\s*['"]?trust/i.test(l)) add('AS-DC-004', n, raw);
  });
  return hits;
}

/** Scan one CI, container or compose file. Returns nothing for any other path. */
export function scanCicd(rel: string, lines: string[], ctx: CicdContext = {}): PackHit[] {
  if (isWorkflow(rel)) return scanWorkflow(rel, lines);
  if (isOtherCi(rel)) return scanOtherCi(rel, lines);
  if (isDockerfile(rel)) return scanDockerfile(rel, lines, ctx);
  if (isCompose(rel)) return scanCompose(lines);
  return [];
}

/** One Draft per rule that fired. The safe snippet goes into the fix text so SARIF help can show it. */
export function cicdDrafts(byRule: Map<string, Evidence[]>): Draft[] {
  const out: Draft[] = [];
  for (const [id, info] of Object.entries(CICD_RULES)) {
    const evidence = byRule.get(id);
    if (!evidence?.length) continue;
    out.push({
      rule: id, title: info.title, category: 'security',
      severity: info.severity, confidence: info.confidence, evidence,
      impact: info.impact,
      whyItMatters: `${info.cwe}, OWASP ${info.owasp}.`,
      fix: info.snippet ? `${info.fix}\n\nSafe form:\n\n\`\`\`\n${info.snippet}\n\`\`\`` : info.fix,
      verification: 'Re-run `archsutra audit`; the rule no longer fires for the file, or the exception is recorded in `.archsutra/suppressions`.',
      acceptanceCriteria: 'No remaining match without a documented reason.',
      effort: 'S', ownerType: 'DevOps',
      caveats: info.caveats ?? 'Pattern match on the file text. Confirm against how the pipeline is actually triggered.',
      references: info.references ?? [],
    });
  }
  return out;
}
