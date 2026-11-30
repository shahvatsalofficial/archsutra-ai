import type { Confidence, Evidence, Finding, Severity } from './types.js';

export type Draft = Omit<Finding, 'id' | 'status'>;

export interface LineRule {
  rule: string;
  re: RegExp;
  codeOnly?: boolean;
  exts?: Set<string>;
  skipTests?: boolean;
  also?: (text: string) => boolean;
  /** A second pattern that must appear within five lines of the match. */
  near?: RegExp;
  make: (hits: Evidence[]) => Draft;
}

/** CWE and OWASP Top 10 (2021) class per rule. */
export const CLASSIFICATION: Record<string, [string, string]> = {
  'AS-SEC-001': ['CWE-798', 'A07:2021'], 'AS-SEC-002': ['CWE-321', 'A02:2021'], 'AS-SEC-003': ['CWE-538', 'A05:2021'],
  'AS-SEC-004': ['CWE-95', 'A03:2021'], 'AS-SEC-005': ['CWE-89', 'A03:2021'], 'AS-SEC-006': ['CWE-295', 'A02:2021'],
  'AS-SEC-007': ['CWE-502', 'A08:2021'], 'AS-SEC-008': ['CWE-327', 'A02:2021'], 'AS-SEC-009': ['CWE-338', 'A02:2021'],
  'AS-SEC-010': ['CWE-79', 'A03:2021'], 'AS-SEC-011': ['CWE-942', 'A05:2021'], 'AS-SEC-012': ['CWE-347', 'A02:2021'],
  'AS-SEC-013': ['CWE-22', 'A01:2021'], 'AS-SEC-014': ['CWE-918', 'A10:2021'], 'AS-SEC-015': ['CWE-611', 'A05:2021'],
  'AS-SEC-016': ['CWE-78', 'A03:2021'], 'AS-SEC-017': ['CWE-327', 'A02:2021'], 'AS-IAC-001': ['CWE-284', 'A05:2021'],
  'AS-OPS-003': ['CWE-250', 'A05:2021'], 'AS-SUP-001': ['CWE-1357', 'A06:2021'], 'AS-SUP-002': ['CWE-1357', 'A06:2021'],
  'AS-SUP-003': ['CWE-1357', 'A06:2021'], 'AS-AI-001': ['CWE-94', 'A03:2021'],
};

const JS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'];

interface Spec {
  id: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  re: RegExp;
  exts: string[];
  also?: (text: string) => boolean;
  near?: RegExp;
  impact: string;
  fix: string;
}

function build(s: Spec): LineRule {
  return {
    rule: s.id, re: s.re, exts: new Set(s.exts), codeOnly: true, skipTests: true, also: s.also, near: s.near,
    make: (hits) => ({
      rule: s.id, title: s.title, category: 'security', severity: s.severity, confidence: s.confidence, evidence: hits,
      impact: s.impact, whyItMatters: `${CLASSIFICATION[s.id][0]}, OWASP ${CLASSIFICATION[s.id][1]}.`, fix: s.fix,
      verification: 'Trace where the value comes from; add a test with hostile input.',
      acceptanceCriteria: 'No remaining match without a documented reason.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'Pattern match only. Confirm by data-flow review.',
      references: [`https://cwe.mitre.org/data/definitions/${CLASSIFICATION[s.id][0].slice(4)}.html`],
    }),
  };
}

export const EXTRA_RULES: LineRule[] = [
  build({ id: 'AS-SEC-009', title: 'Non-cryptographic randomness for a secret value', severity: 'medium', confidence: 'medium', exts: [...JS, '.py'],
    re: /(?:token|secret|passw|otp|nonce|session|api_?key|salt)\w*[^\n]*?(?:Math\.random\s*\(|\brandom\.(?:random|randint|choice|choices|randrange)\s*\()/i,
    impact: 'Tokens or codes can be predicted.', fix: 'Use crypto.randomBytes / crypto.randomUUID, or the Python secrets module.' }),
  build({ id: 'AS-SEC-010', title: 'HTML built from a variable (cross-site scripting sink)', severity: 'medium', confidence: 'low', exts: [...JS, '.vue', '.svelte'],
    re: /\.(?:inner|outer)HTML\s*\+?=\s*(?!\s*(["'`])(?:(?!\1)[^$])*\1\s*(?:;|$))\S|dangerouslySetInnerHTML\s*=|\bdocument\.write(?:ln)?\s*\(\s*(?!["'][^"']*["']\s*\))[^)]/,
    also: (t) => !/sanitiz|DOMPurify|escape/i.test(t),
    impact: 'Attacker-controlled text can run script in a visitor browser.', fix: 'Use textContent or framework escaping; sanitise HTML that must be rendered.' }),
  build({ id: 'AS-SEC-011', title: 'Cross-origin requests allowed from any origin with credentials', severity: 'high', confidence: 'medium', exts: [...JS, '.py'],
    re: /\borigin\s*:\s*(?:true\b|["']\*["'])|allow_origins\s*=\s*\[\s*["']\*["']/, near: /\bcredentials\s*:\s*true|allow_credentials\s*=\s*True/,
    impact: 'Any website can make authenticated requests on behalf of a signed-in user.', fix: 'List the allowed origins explicitly.' }),
  build({ id: 'AS-SEC-012', title: 'Token signature check disabled', severity: 'high', confidence: 'high', exts: [...JS, '.py'],
    re: /\balgorithms?\s*[:=]\s*\[?\s*["']none["']|jwt\.decode\s*\([^\n]*(?:verify\s*=\s*False|["']verify_signature["']\s*:\s*False)/i,
    impact: 'Anyone can forge a token.', fix: 'Verify signatures with an explicit algorithm allowlist.' }),
  build({ id: 'AS-SEC-013', title: 'File path taken from the request', severity: 'high', confidence: 'medium', exts: [...JS, '.py'],
    re: /\b(?:open|readFile(?:Sync)?|createReadStream|sendFile|send_file)\s*\([^\n]*\b(?:req|request)\.(?:params|query|body|args|form|GET|POST)\b/,
    impact: 'Files outside the intended folder can be read.', fix: 'Resolve the path and require it to stay inside an allowed folder.' }),
  build({ id: 'AS-SEC-014', title: 'Outbound request URL taken from the request', severity: 'high', confidence: 'medium', exts: [...JS, '.py'],
    re: /\b(?:fetch|axios(?:\.\w+)?|requests\.(?:get|post|put|delete|head)|urlopen|https?\.get)\s*\(\s*(?:req|request)\.(?:params|query|body|args|form|GET|POST)\b/,
    impact: 'The server can be made to call internal services.', fix: 'Allowlist hosts and block private address ranges.' }),
  build({ id: 'AS-SEC-015', title: 'XML parser resolves external entities', severity: 'high', confidence: 'medium', exts: [...JS, '.py', '.php', '.java'],
    re: /\bresolve_entities\s*=\s*True|\bnoent\s*:\s*true|\bLIBXML_NOENT\b|external-(?:general|parameter)-entities["']\s*,\s*true/,
    impact: 'Local files and internal URLs can be read through crafted XML.', fix: 'Disable external entity and DTD processing.' }),
  build({ id: 'AS-SEC-016', title: 'Operating system command built from input', severity: 'high', confidence: 'medium', exts: ['.php', '.java', '.kt', '.go', '.rb'],
    re: /\b(?:system|exec|shell_exec|passthru|popen)\s*\([^)\n]*\$_(?:GET|POST|REQUEST|COOKIE)|getRuntime\(\)\.exec\s*\([^)\n]*\+|exec\.Command\s*\(\s*"(?:sh|bash|cmd)"\s*,\s*"(?:-c|\/c)"\s*,\s*(?!")[^)\n]|\b(?:system|exec|spawn)\s*\(?\s*"[^"\n]*#\{(?:params|request)/,
    impact: 'Input can run arbitrary commands.', fix: 'Pass arguments as a list without a shell; allowlist values.' }),
  build({ id: 'AS-SEC-017', title: 'Weak cipher mode or deprecated cipher call', severity: 'medium', confidence: 'medium', exts: [...JS, '.py', '.java', '.kt'],
    re: /\bMODE_ECB\b|["']aes-(?:128|192|256)-ecb["']|Cipher\.getInstance\(\s*"AES(?:\/ECB[^"]*)?"|\bcrypto\.createCipher\s*\(/,
    impact: 'Encrypted data leaks patterns or uses a weak key derivation.', fix: 'Use an authenticated mode such as AES-GCM with a random nonce (createCipheriv in Node).' }),
];

/** A query call whose SQL starts on a later line. */
export const SQL_OPENER = /\b(?:query|execute|executemany|executescript|raw|prepare)\s*\(\s*(?:[fF]?(?:"""|''')|`)?\s*$/;
export const SQL_BLOCK = /\(\s*(?:[fF](?:"""|''')[\s\S]*?\{|`[^`]*?\$\{|[fF]["'][^"'\n]*\{|["'][^"'\n]*["']\s*\+)/;
