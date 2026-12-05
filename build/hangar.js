const fs = require('node:fs');
const path = require('node:path');
const { resolveTokens } = require('./devlog');

const ROOT = path.join(__dirname, '..');
const OUTPUT = path.join(__dirname, 'hangar.json');
const SOURCES = [path.join('src', 'projects.md'), path.join('src', 'index.md')];

function airframeUrls(sources = SOURCES.map(file => fs.readFileSync(path.join(ROOT, file), 'utf8'))) {
  const urls = new Set();
  for (const source of sources) {
    for (const [, href] of source.matchAll(/<span class="airframes__tail">[\s\S]*?<\/span><a href="(https?:[^"]+)">/g)) {
      urls.add(href.replace(/\/$/, ''));
    }
  }
  return [...urls].sort();
}

function repoFor(url) {
  const match = url.match(/^https:\/\/raruto\.github\.io\/([^/]+)$/) || url.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)$/);
  if (!match) return null;
  return match[1].includes('/') ? match[1] : `Raruto/${match[1]}`;
}

const link = (href, text) => `<a href="${href}">${text}</a>`;

function hangarFacts(url, { repo, stars, language, license, release, npm, pypi, packagist }) {
  const facts = [];
  if (stars >= 5) facts.push(['Stars', String(stars)]);
  const stack = [language, license && license !== 'NOASSERTION' ? license : null].filter(Boolean).join(' &middot; ');
  if (stack) facts.push(['Stack', stack]);
  if (release) facts.push(['Latest', release]);
  if (npm) facts.push(['Install', link(`https://www.npmjs.com/package/${npm}`, `npm i ${npm}`)]);
  if (pypi) facts.push(['Install', link(`https://pypi.org/project/${pypi}/`, `pip install ${pypi}`)]);
  if (packagist) facts.push(['Install', link(`https://packagist.org/packages/${packagist}`, `composer require ${packagist}`)]);
  if (url.startsWith('https://raruto.github.io/')) facts.push(['Demo', link(url, url.replace('https://', ''))]);
  facts.push(['Repo', link(`https://github.com/${repo}`, repo)]);
  return facts;
}

async function json(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'User-Agent': 'raruto.github.io', ...options.headers } });
  return response.ok ? response.json() : null;
}

// PyPI has no JSON endpoint for "packages by user"; XML-RPC user_packages returns [role, name] pairs.
async function pypiPackages(user) {
  const body = `<?xml version="1.0"?><methodCall><methodName>user_packages</methodName><params><param><value><string>${user}</string></value></param></params></methodCall>`;
  const response = await fetch('https://pypi.org/pypi', { method: 'POST', body, headers: { 'Content-Type': 'text/xml', 'User-Agent': 'raruto.github.io' } });
  if (!response.ok) throw new Error(`PyPI user_packages: ${response.status}`);
  const strings = [...(await response.text()).matchAll(/<string>([^<]*)<\/string>/g)].map(([, value]) => value);
  return new Set(strings.filter((value, index) => index % 2 === 1));
}

// Live numbers for the homepage comms cards. Labels match build/briefs.json, where the hand-written values are fallbacks.
async function commsFacts(github) {
  const user = await github('users/Raruto');
  const repos = (await github('users/Raruto/repos?per_page=100&type=owner')).filter(repo => !repo.fork)
    .sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 2);
  const commits = await github('search/commits?q=author:Raruto+org:g3w-suite&per_page=1');
  const npm = await json('https://registry.npmjs.org/-/v1/search?text=maintainer:raruto&size=1');
  const packagist = await json('https://packagist.org/packages/list.json?vendor=raruto');
  const pypi = await pypiPackages('Raruto');
  const count = value => Number(value).toLocaleString('en-US');
  return {
    'https://github.com/Raruto': { facts: [['Public repos', count(user.public_repos)], ['Most starred', repos.map(repo => link(repo.html_url, repo.name)).join(', ')]] },
    'https://github.com/Raruto?tab=repositories': { facts: [['Public repos', count(user.public_repos)]] },
    'https://github.com/g3w-suite': { facts: [['My commits', count(commits.total_count)]] },
    'https://www.npmjs.com/~raruto': { facts: [['Packages', count(npm.total)]] },
    'https://packagist.org/packages/raruto': { facts: [['Packages', count(packagist.packageNames.length)]] },
    'https://pypi.org/user/Raruto': { facts: [['Packages', count(pypi.size)]] }
  };
}

// Registry names can collide with other authors' packages: only count the ones that are provably ours.
const ownsNpm = async name => (await json(`https://registry.npmjs.org/${name.replace('/', '%2F')}`))?.maintainers?.some(m => m.name === 'raruto');
// ponytail: PyPI's JSON API hides maintainers, so trust the g3w- namespace or metadata pointing at raruto/g3w-suite.
const ownsPypi = async name => {
  const info = (await json(`https://pypi.org/pypi/${name}/json`))?.info;
  return Boolean(info) && (name.startsWith('g3w-') || /github\.com\/(raruto|g3w-suite)\//i.test(JSON.stringify(info)));
};
const ownsPackagist = async name => Boolean(await json(`https://repo.packagist.org/p2/${name}.json`));

async function first(candidates, check) {
  for (const candidate of candidates) if (await check(candidate)) return candidate;
  return null;
}

async function refresh({ token = resolveTokens().github, log = console.log } = {}) {
  const github = async endpoint => {
    const response = await fetch(`https://api.github.com/${endpoint}`, {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'raruto.github.io' }
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub ${endpoint}: ${response.status}`);
    return response.json();
  };
  const hangar = {};
  for (const url of airframeUrls()) {
    const repo = repoFor(url);
    if (!repo) continue;
    const meta = await github(`repos/${repo}`);
    if (!meta) throw new Error(`Hangar repo not found: ${repo}`);
    const name = meta.name.toLowerCase();
    const release = await github(`repos/${repo}/releases/latest`);
    hangar[url] = {
      facts: hangarFacts(url, {
        repo: meta.full_name,
        stars: meta.stargazers_count,
        language: meta.language,
        license: meta.license?.spdx_id,
        release: release?.tag_name,
        npm: await first([`@raruto/${name}`, name], ownsNpm),
        pypi: await first([name], ownsPypi),
        packagist: await first([`raruto/${name}`], ownsPackagist)
      })
    };
    log(`${url}: ${hangar[url].facts.length} facts`);
  }
  const airframes = Object.keys(hangar).length;
  Object.assign(hangar, await commsFacts(github));
  const output = `${JSON.stringify(hangar, null, 2)}\n`;
  const changed = !fs.existsSync(OUTPUT) || fs.readFileSync(OUTPUT, 'utf8') !== output;
  if (changed) fs.writeFileSync(OUTPUT, output);
  return { airframes, changed };
}

if (require.main === module) {
  refresh().then(
    ({ airframes, changed }) => console.log(`${airframes} airframes, ${changed ? 'updated' : 'unchanged'} ${path.relative(ROOT, OUTPUT)}`),
    error => { console.error(error); process.exitCode = 1; }
  );
}

module.exports = { airframeUrls, repoFor, hangarFacts, refresh };
