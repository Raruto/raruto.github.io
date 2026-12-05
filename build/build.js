const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const matter = require('gray-matter');
const MarkdownIt = require('markdown-it');
const hljs = require('highlight.js');

const ROOT = path.resolve(__dirname, '..');
const TITLE = 'Matteo Tosi';
// const TAGLINE = '👋 hello fellow humans';
const TAGLINE = '👋 I build stuff that doesn\'t stall.';
const HOME_TITLE = `${TITLE} | Software Engineer @ G3W-SUITE`;
const DESCRIPTION = 'Over a decade fighting enterprise maps. Callsign Raruto.';
const DEFAULT_OUTPUT = path.join(ROOT, 'static');

const rougeClasses = {
  attr: 'na',
  'built_in': 'nb',
  comment: 'c',
  function: 'nf',
  keyword: 'k',
  literal: 'kc',
  meta: 'cp',
  name: 'nt',
  number: 'mi',
  string: 's',
  tag: 'nt',
  title: 'nf',
  type: 'kt'
};

function mapHighlightClasses(html) {
  return html.replace(/class="hljs-([^"]+)"/g, (match, name) =>
    rougeClasses[name] ? `class="${rougeClasses[name]}"` : '');
}

const markdown = new MarkdownIt({
  html: true,
  highlight(code, language) {
    if (!language || !hljs.getLanguage(language)) return '';
    return mapHighlightClasses(hljs.highlight(code, { language }).value);
  }
});

function inlineText(inline) {
  return (inline.children || []).map(token =>
    ['text', 'code_inline', 'image'].includes(token.type) ? token.content :
      ['softbreak', 'hardbreak'].includes(token.type) ? ' ' : ''
  ).join('');
}

markdown.renderer.rules.heading_open = (tokens, index, options, env, renderer) => {
  const inline = tokens[index + 1];
  const text = inlineText(inline);
  const base = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-') || 'section';
  const ids = env.headingIds || (env.headingIds = new Map());
  const count = ids.get(base) || 0;
  ids.set(base, count + 1);
  tokens[index].attrSet('id', count ? `${base}-${count}` : base);
  return renderer.renderToken(tokens, index, options);
};

markdown.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index];
  const requestedLanguage = token.info.trim().split(/\s+/)[0];
  const language = /^[\w+-]+$/.test(requestedLanguage) ? requestedLanguage : '';
  if (language === 'mermaid') return `<pre class="mermaid">${token.content}</pre>\n`;
  const highlighted = language && hljs.getLanguage(language)
    ? mapHighlightClasses(hljs.highlight(token.content, { language }).value)
    : markdown.utils.escapeHtml(token.content);
  const languageClass = language ? `language-${language} ` : '';
  return `<div class="${languageClass}highlighter-rouge"><div class="highlight"><pre class="highlight"><code>${highlighted}</code></pre></div></div>\n`;
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function renderMarkdown(source) {
  if (/\{%|\{\{/.test(source)) throw new Error('Unsupported Liquid syntax in Markdown content');
  return markdown.render(source, { headingIds: new Map() });
}

function articleTitle(source, file) {
  const tokens = markdown.parse(source, { headingIds: new Map() });
  const index = tokens.findIndex(token => token.type === 'heading_open' && token.tag === 'h1');
  const title = index === -1 ? '' : inlineText(tokens[index + 1]).trim();
  if (!title) throw new Error(`Missing H1 in ${path.relative(ROOT, file)}`);
  return title;
}

function readBlogEntries() {
  const root = path.join(ROOT, 'src', 'blog');
  const files = [];
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile() && entry.name.endsWith('.md') && file !== path.join(root, 'index.md')) files.push(file);
    }
  }
  walk(root);
  return files.map(file => {
    const parsed = matter(fs.readFileSync(file, 'utf8'));
    const name = path.basename(file, '.md');
    return {
      name,
      filename: path.basename(file),
      title: articleTitle(parsed.content, file),
      category: typeof parsed.data.category === 'string' ? parsed.data.category : 'Devlog',
      content: parsed.content
    };
  }).sort((a, b) => b.filename.localeCompare(a.filename));
}

function rootPageEntries() {
  const source = path.join(ROOT, 'src');
  return fs.readdirSync(source, { withFileTypes: true }).flatMap(entry => {
    if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'index.md') {
      return [[entry.name, entry.name === 'thank-you.md' ? 'thank-you.html' : `${entry.name.slice(0, -3)}/index.html`]];
    }
    if (entry.isDirectory() && entry.name !== 'blog' && fs.existsSync(path.join(source, entry.name, 'index.md'))) {
      return [[path.join(entry.name, 'index.md'), `${entry.name}/index.html`]];
    }
    return [];
  });
}

function renderArchive(entries) {
  const years = [...new Set(entries.map(entry => entry.name.slice(0, 4)))];
  const yearLinks = years.map(year => `<a href="#year-${escapeHtml(year)}">${escapeHtml(year)}</a>`).join('\n        ');
  const sections = years.map(year => {
    const posts = entries.filter(entry => entry.name.startsWith(year)).map(entry => {
      const month = entry.name.slice(0, 7);
      return `          <li><span class="airframes__tail"><time datetime="${escapeHtml(month)}">${escapeHtml(month)}</time></span><a href="/blog/${escapeHtml(entry.name)}/">${escapeHtml(entry.title)}</a></li>`;
    }).join('\n');
    return `  <section aria-labelledby="year-${escapeHtml(year)}">
    <h2 id="year-${escapeHtml(year)}">${escapeHtml(year)}</h2>
    <ul class="airframes airframes--compact airframes--log">
${posts}
    </ul>
  </section>`;
  }).join('\n');
  return `  <nav class="hangar__bays" aria-label="Browse by year">
        ${yearLinks}
  </nav>
${sections}`;
}

function breadcrumbs(title, isArchive) {
  return `<style>
  .breadcrumbs { margin-bottom: 1.5rem; font-size: .9em; }
  .breadcrumbs ol { display: flex; flex-wrap: wrap; gap: .25rem .5rem; list-style: none; margin: 0; padding: 0; }
  .breadcrumbs li { overflow-wrap: anywhere; }
  .breadcrumbs li + li::before { content: "/"; margin-right: .5rem; color: #8d939c; }
  .breadcrumbs [aria-current] { color: #8d939c; }
</style>
<nav class="breadcrumbs" aria-label="Breadcrumb">
  <ol>
    <li><a href="/">Home</a></li>
    ${isArchive ? '' : '<li><a href="/blog/">Blog</a></li>'}
    <li aria-current="page">${escapeHtml(title)}</li>
  </ol>
</nav>`;
}

// Header/footer click-to-open cards. Copy is trusted static HTML.
const AIRFRAMES = (fs.readFileSync(path.join(ROOT, 'src', 'projects.md'), 'utf8').match(/class="airframes__tail"/g) || []).length;
const CARDS = [
  { id: 'pilot', tag: 'Pilot ID &middot; SWE', title: 'Software Engineer @ g3w-suite',
    body: 'Over a decade fighting enterprise maps. Day job: getting QGIS projects to fly on the web.',
    facts: [['Station', '<a href="https://github.com/g3w-suite">g3w-suite</a> &middot; client, server, Docker, plugins'], ['On board since', '2012'], ['Side missions', 'Leaflet plugins, brownfield code'], ['Motto', 'Peace, love, and lean code.']] },
  { id: 'callsign', tag: 'Callsign &middot; Raruto', title: 'This is Raruto.',
    body: 'Just another human in the loop. The helmet does most of the work.',
    facts: [['Callsign', 'Raruto'], ['Name', 'Matteo Tosi'], ['Home base', '<a href="https://github.com/Raruto">github.com/Raruto</a>'], ['Flight log', '<a href="/blog/">Debriefs &rarr;</a>']] },
  { id: 'no-step', tag: 'Stencil &middot; 01', title: 'No step',
    body: 'On a real airframe it marks the panels your boot would punch through. Here it marks the parts held together with duct tape. Tread lightly.' },
  { id: 'mach-3', tag: 'Stencil &middot; 02', title: 'Mach 3+ inside',
    body: '<a href="/sr-71/">SR-71</a> cruise speed. This site gets close by shipping almost nothing: plain HTML, one stylesheet, no framework.',
    facts: [['Mach 3', 'Not included.']] },
  { id: 'open-hatch', tag: 'Stencil &middot; 04', title: 'Open hatch',
    body: 'Most of my open-source mileage is Leaflet plugins. Maps that rotate, draw elevation profiles, and lately go 3D.',
    facts: [['Hangar', `<a href="/projects/">${AIRFRAMES} airframes &rarr;</a>`]] },
  { id: 'rust-free', tag: 'Stencil &middot; 03', title: 'Rust free',
    body: 'No theme, no page builder. Markdown in, HTML out, one small Node script in between. Hand-rolled HTML, like it\'s 1999.',
    facts: [['Source', '<a href="https://github.com/Raruto/raruto.github.io">Raruto/raruto.github.io</a>']] },
  { id: 'best-viewed', tag: 'Stencil &middot; 05', title: 'Best viewed @ 85,000 ft',
    body: 'Roughly where the <a href="/sr-71/">SR-71</a> cruised. Down here, any browser from this decade will do.' }
];
const BADGES = [['no-step', 'No<br>step'], ['mach-3', 'Mach 3+<br>inside'], ['rust-free', 'Rust<br>free'], ['open-hatch', 'Open<br>hatch'], ['best-viewed', 'Best viewed<br>@ 85,000 ft']];
const BRIEFS = require('./briefs.json');
const HANGAR = require('./hangar.json');
CARDS.push({ id: 'ground-crew', ...BRIEFS['https://pages.github.com'] });
const openCard = id => `commandfor="${id}" command="show-modal"`;

// Nightly live facts (build/hangar.json) win by label; build/briefs.json sets order, fallbacks and the hand-written extras.
function briefFor(key) {
  const auto = HANGAR[key];
  const manual = BRIEFS[key];
  if (!auto) return manual;
  const live = new Map(auto.facts);
  const manualFacts = (manual?.facts || []).map(([label, value]) => [label, live.get(label) ?? value]);
  const labels = new Set(manualFacts.map(([label]) => label));
  return { ...manual, facts: [...auto.facts.filter(([label]) => !labels.has(label)), ...manualFacts] };
}

function renderCard({ id, tag, title, body, facts = [] }) {
  const list = facts.length ? `<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
  return `<dialog id="${id}" class="card" aria-labelledby="${id}-title" closedby="any"><form method="dialog"><button aria-label="Close card">&times; eject</button></form><p class="card__tag">${tag}</p><h2 id="${id}-title">${title}</h2><p>${body}</p>${list}</dialog>`;
}

const SITE_ORIGIN = 'https://raruto.github.io';
const briefKey = href => href.replace(/&amp;/g, '&').replace(/\/$/, '');

// Site rule: external links live only inside cards. On the page, each one becomes a button opening its brief.
function briefExternalLinks(html) {
  const cards = new Map();
  const open = (href, context = {}) => {
    const key = briefKey(href);
    const data = briefFor(key);
    if (!data && !context.body) throw new Error(`No brief for external link ${href}: add it to build/briefs.json`);
    const id = `${context.tag ? 'airframe' : 'brief'}-${key.replace(/^https?:\/\/(www\.)?/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()}`;
    if (!cards.has(id)) {
      const facts = [...(data?.facts || [])];
      if (!facts.some(([, value]) => value.includes(`href="${key}`))) facts.push(['Link', `<a href="${href}">${key.replace(/^https?:\/\/(www\.)?/, '')}</a>`]);
      cards.set(id, renderCard({ id, tag: context.tag || data?.tag || 'Comms', title: data?.title || context.title, body: data?.body || context.body, facts }));
    }
    return id;
  };
  const isOffsite = href => {
    const url = new URL(href.replace(/&amp;/g, '&'));
    return !(url.origin === SITE_ORIGIN && isGeneratedPath(url.pathname));
  };
  const page = html.split(/(<dialog[\s\S]*?<\/dialog>|<!--[\s\S]*?-->)/).map((part, index) => index % 2 ? part : part
    .replace(/<li><span class="airframes__tail">([\s\S]*?)<\/span><a href="(https?:[^"]+)">([\s\S]*?)<\/a><p>([\s\S]*?)<\/p><\/li>/g, (match, tail, href, name, description) =>
      `<li><span class="airframes__tail">${tail}</span><button type="button" class="link" ${openCard(open(href, { tag: tail, title: name, body: description }))}>${name}</button><p>${description}</p></li>`)
    .replace(/<a href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (match, href, label) =>
      isOffsite(href) ? `<button type="button" class="link" ${openCard(open(href, { title: label.replace(/<[^>]+>/g, '').trim() }))}>${label}</button>` : match)
  ).join('');
  return page + [...cards.values()].join('\n');
}

function renderLayout(content, pageTitle, pageUrl, siteUrl, cssHash, isHome = false, description = DESCRIPTION) {
  const canonical = new URL(pageUrl, `${siteUrl.replace(/\/+$/, '')}/`).href;
  const fullTitle = isHome ? HOME_TITLE : `${pageTitle} | ${TITLE}`;
  const seoTitle = isHome ? TITLE : pageTitle;
  const hasMermaid = content.includes('class="mermaid"');
  const hasMermaidLoader = content.includes("import mermaid from 'https://unpkg.com/mermaid@11.17.2/dist/mermaid.esm.min.mjs'")
    && content.includes('mermaid.initialize(');
  const mermaidScript = hasMermaid && !hasMermaidLoader
    ? `<script type="module">
import mermaid from 'https://unpkg.com/mermaid@11.17.2/dist/mermaid.esm.min.mjs';
mermaid.initialize({ startOnLoad: true, securityLevel: 'strict' });
</script>`
    : '';
  const schema = {
    '@context': 'https://schema.org',
    '@type': isHome ? 'WebSite' : 'WebPage',
    description,
    headline: seoTitle,
    ...(isHome ? { name: TITLE } : {}),
    url: canonical
  };
  return `<!DOCTYPE html>
<html lang="en-US">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width,maximum-scale=2">
    <link rel="stylesheet" type="text/css" href="/assets/css/style.css?v=${cssHash}">
    <title>${escapeHtml(fullTitle)}</title>
    <meta name="generator" content="Node.js static build">
    <meta property="og:title" content="${escapeHtml(seoTitle)}">
    <meta property="og:locale" content="en_US">
    <meta name="description" content="${escapeHtml(description)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <link rel="canonical" href="${escapeHtml(canonical)}">
    <meta property="og:url" content="${escapeHtml(canonical)}">
    <meta property="og:site_name" content="${escapeHtml(TITLE)}">
    <meta property="og:type" content="website">
    <meta name="twitter:card" content="summary">
    <meta property="twitter:title" content="${escapeHtml(seoTitle)}">
    <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
  </head>
  <body>
    <div id="header_wrap" class="outer">
      <header class="inner">
        <h1 id="project_title"><a href="/" aria-label="${escapeHtml(TITLE)} home">${escapeHtml(TITLE)}</a><button class="swe" type="button" aria-haspopup="dialog" aria-label="SWE: open pilot card" ${openCard('pilot')}>SWE</button></h1>
        <h2 id="project_tagline">${escapeHtml(TAGLINE)}</h2>
        <button class="profile-avatar" type="button" aria-haspopup="dialog" aria-label="Matteo Tosi: open callsign card" ${openCard('callsign')}>
          <img src="https://avatars.githubusercontent.com/u/9614886?s=400" alt="Raruto" width="150" height="150">
        </button>
      </header>
    </div>
    <div id="main_content_wrap" class="outer">
      <section id="main_content" class="inner">
        ${content}
      </section>
    </div>
    <div id="footer_wrap" class="outer">
      <div class="space-traffic">
        <a href="/sr-71/" class="space-traveller space-traveller--satellite" aria-label="Explore the SR-71 Blackbird"></a>
      </div>
      <footer class="inner">
        <p class="ticker"><span>&#9733; under construction since 2016 &#9733; hand-rolled, like it's 1999 &#9733;</span></p>
        <p class="badges">${BADGES.map(([id, label]) => `<button type="button" aria-haspopup="dialog" ${openCard(id)}>${label}</button>`).join('')}</p>
        <p>Mach 3 not included. Served by <button type="button" class="link" ${openCard('ground-crew')}>GitHub Pages</button>.</p>
      </footer>
    </div>
    ${CARDS.map(renderCard).join('\n    ')}
    <dialog id="pinball" aria-label="3D Pinball: Space Cadet" onclose="this.querySelector('iframe').src='about:blank'">
      <form method="dialog"><button aria-label="Close pinball">&times; eject</button></form>
      <iframe title="3D Pinball: Space Cadet" src="about:blank" onload="this.focus()"></iframe>
    </dialog>
    ${mermaidScript}
  </body>
</html>
`;
}

function replaceMarker(source, marker, content) {
  const first = source.indexOf(marker);
  if (first < 0 || source.indexOf(marker, first + marker.length) >= 0) {
    throw new Error(`Expected exactly one ${marker} marker`);
  }
  return `${source.slice(0, first)}${content}${source.slice(first + marker.length)}`;
}

function renderHomepage(entries, siteUrl, cssHash) {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const contactsHeading = '## Contacts';
  const contactsIndex = readme.indexOf(contactsHeading);
  if (contactsIndex < 0) throw new Error('README.md is missing the Contacts section');
  const homepage = fs.readFileSync(path.join(ROOT, 'src', 'index.md'), 'utf8');
  const latestEntries = entries.slice(0, 5);
  const latest = latestEntries.map(entry =>
    `<li><a href="/blog/${escapeHtml(entry.name)}/">${escapeHtml(entry.title)} <span aria-hidden="true">&rarr;</span></a></li>`
  ).join('\n  ');
  const intro = replaceMarker(renderMarkdown(readme.slice(0, contactsIndex)), '<a href="https://raruto.github.io/blog/2026-08/">workflows</a>',
    `<button type="button" class="link" ${openCard('workflows')}>workflows</button>`);
  let content = replaceMarker(homepage, '<!-- homepage:readme-intro -->', intro);
  content = replaceMarker(content, '<!-- homepage:latest-posts -->', `<ul class="latest-posts__list">\n  ${latest}\n</ul>`);
  content = replaceMarker(content, '<!-- archive:count -->', String(entries.length - latestEntries.length));
  content = replaceMarker(content, '<!-- homepage:readme-contacts -->', renderMarkdown(readme.slice(contactsIndex + contactsHeading.length)));
  content = replaceMarker(content, '<!-- hangar:count -->', String(AIRFRAMES - 4));
  const workflows = renderCard({
    id: 'workflows', tag: 'Platform &middot; Workflows', title: 'Boring by design.',
    body: 'Multi-container GIS stacks, reproducible dev environments, and CI/CD pipelines that turn a <code>git push</code> into tested packages and live deployments, without anyone babysitting the process.',
    facts: [
      ['Containers', 'Docker &middot; Docker Compose &middot; Multi-stage builds'],
      ['CI/CD', 'GitHub Actions &middot; BDD &amp; unit suites &middot; Automated releases'],
      ['Glue', 'GNU Make &middot; Git hooks &middot; Shell scripts'],
      ['Targets', 'npm &middot; PyPI &middot; Packagist &middot; Docker Hub &middot; GitHub Pages'],
      ['Debrief', '<a href="/blog/2026-08/">Docker Compose, meet GNU Make (1976) &rarr;</a>']
    ]
  });
  return renderLayout(briefExternalLinks(content) + workflows, TITLE, '/', siteUrl, cssHash, true);
}

function copyStaticFiles(outputDir) {
  const assets = path.join(ROOT, 'static', 'assets');
  const destinationAssets = path.join(outputDir, 'assets');
  if (path.resolve(assets) !== path.resolve(destinationAssets)) {
    fs.cpSync(assets, destinationAssets, { recursive: true });
  }
  const cdn = path.join(ROOT, 'cdn');
  // ponytail: cdn/ is append-only, so copy only new files (Windows rm/unlink of locked files breaks rebuilds); edits or deletions in cdn/ need a clean static/cdn.
  if (fs.existsSync(cdn)) fs.cpSync(cdn, path.join(outputDir, 'cdn'), { recursive: true, force: false });
  fs.copyFileSync(path.join(ROOT, 'README.md'), path.join(outputDir, 'README.md'));
}

function clearGeneratedFiles(outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  for (const entry of fs.readdirSync(outputDir, { withFileTypes: true })) {
    if (entry.isDirectory() && ['assets', 'cdn', 'examples', 'img'].includes(entry.name)) continue;
    fs.rmSync(path.join(outputDir, entry.name), { recursive: true, force: true });
  }
}

function isGeneratedPath(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const rootPageRoutes = rootPageEntries().map(([, output]) => `/${output.replace(/index\.html$/, '')}`);
  return pathname === '/' || pathname === '/README.md' || pathname === '/thank-you.html' ||
    (segments.length === 1 && Boolean(path.extname(pathname))) ||
    rootPageRoutes.some(route => pathname === route || pathname === route.replace(/\/$/, '')) ||
    ['/assets', '/blog', '/cdn', '/examples', '/img'].some(root =>
      pathname === root || pathname.startsWith(`${root}/`));
}

function validateLocalLinks(outputDir, pages, siteUrl) {
  const site = new URL(siteUrl);
  const issues = [];

  for (const page of pages) {
    const source = path.join(outputDir, page);
    const pageUrl = new URL(`/${page.split(path.sep).join('/')}`, site.origin);
    const html = fs.readFileSync(source, 'utf8');
    const attributes = html.matchAll(/\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi);

    for (const match of attributes) {
      const link = (match[1] || match[2] || match[3]).replace(/&amp;/g, '&');
      if (!link) continue;

      let url;
      try {
        url = new URL(link, pageUrl);
      } catch {
        issues.push(`${page}: invalid URL "${link}"`);
        continue;
      }

      if (!['http:', 'https:'].includes(url.protocol) || url.host !== site.host) continue;
      const absolute = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(link);
      if (absolute && !isGeneratedPath(url.pathname)) continue;

      let target;
      try {
        target = path.resolve(outputDir, `.${decodeURIComponent(url.pathname).replace(/\//g, path.sep)}`);
      } catch {
        issues.push(`${page}: invalid URL path "${link}"`);
        continue;
      }
      const relativeTarget = path.relative(outputDir, target);
      if (relativeTarget === '..' || relativeTarget.startsWith(`..${path.sep}`) || path.isAbsolute(relativeTarget)) {
        issues.push(`${page}: URL escapes the build output "${link}"`);
        continue;
      }

      const candidates = [target, path.join(target, 'index.html')];
      if (!candidates.some(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile())) {
        issues.push(`${page}: "${link}" resolves to missing "${url.pathname}"`);
      }
    }
  }

  if (issues.length) throw new Error(`Broken local URLs:\n- ${issues.join('\n- ')}`);
}

function buildSite({ outputDir = DEFAULT_OUTPUT, siteUrl = process.env.SITE_URL || 'https://raruto.github.io' } = {}) {
  const destination = path.resolve(outputDir);
  if (destination === ROOT || destination === path.parse(destination).root) {
    throw new Error('Refusing to use a filesystem root as the build destination');
  }
  if (destination.startsWith(`${ROOT}${path.sep}`) && destination !== DEFAULT_OUTPUT) {
    throw new Error('Build output inside the repository must use static/');
  }
  clearGeneratedFiles(destination);
  copyStaticFiles(destination);
  fs.writeFileSync(path.join(destination, '.nojekyll'), '');

  const css = fs.readFileSync(path.join(destination, 'assets', 'css', 'style.css'));
  const cssHash = createHash('sha1').update(css).digest('hex').slice(0, 12);
  const entries = readBlogEntries();
  fs.writeFileSync(path.join(destination, 'index.html'), renderHomepage(entries, siteUrl, cssHash));
  const generatedPages = ['index.html'];

  const archiveSource = matter(fs.readFileSync(path.join(ROOT, 'src', 'blog', 'index.md'), 'utf8'));
  const archiveMarker = '<!-- blog:archive -->';
  const archiveContent = replaceMarker(archiveSource.content, archiveMarker, renderArchive(entries));
  const archiveUrl = archiveSource.data.permalink || '/blog/';
  const archive = briefExternalLinks(`${breadcrumbs(archiveSource.data.title || 'Blog', true)}${renderMarkdown(archiveContent)}`);
  const archiveFile = path.join(destination, 'blog', 'index.html');
  fs.mkdirSync(path.dirname(archiveFile), { recursive: true });
  fs.writeFileSync(archiveFile, renderLayout(archive, archiveSource.data.title || 'Blog', archiveUrl, siteUrl, cssHash));
  generatedPages.push('blog/index.html');

  for (const entry of entries) {
    const content = renderMarkdown(entry.content).replace(/\b(src|href)="\.\.\/img\//g, '$1="/img/');
    const article = `${breadcrumbs(entry.title, false)}${content}`;
    const articleFile = path.join(destination, 'blog', entry.name, 'index.html');
    fs.mkdirSync(path.dirname(articleFile), { recursive: true });
    fs.writeFileSync(articleFile, renderLayout(article, entry.title, `/blog/${entry.name}/`, siteUrl, cssHash));
    generatedPages.push(`blog/${entry.name}/index.html`);
  }

  const rootPages = rootPageEntries();
  for (const [rootPage, output] of rootPages) {
    if (generatedPages.includes(output)) throw new Error(`Root page ${rootPage} conflicts with generated output ${output}`);
    const source = path.join(ROOT, 'src', rootPage);
    const sourceCopy = path.join(destination, rootPage);
    fs.mkdirSync(path.dirname(sourceCopy), { recursive: true });
    fs.copyFileSync(source, sourceCopy);
    const page = matter(fs.readFileSync(source, 'utf8'));
    const slug = path.basename(rootPage) === 'index.md' ? path.basename(path.dirname(rootPage)) : path.basename(rootPage, '.md');
    const title = page.data.title || slug.charAt(0).toUpperCase() + slug.slice(1);
    const rendered = `${page.data.title ? breadcrumbs(title, true) : ''}${renderMarkdown(page.content)}`;
    const content = output === 'about/index.html' ? rendered : briefExternalLinks(rendered);
    fs.mkdirSync(path.dirname(path.join(destination, output)), { recursive: true });
    fs.writeFileSync(path.join(destination, output), renderLayout(content, title, `/${output.replace(/index\.html$/, '')}`, siteUrl, cssHash, false, page.data.description || DESCRIPTION));
    generatedPages.push(output);
  }
  validateLocalLinks(destination, generatedPages, siteUrl);

  return { articles: entries.length, rootPages: rootPages.length, outputDir: destination };
}

if (require.main === module) {
  try {
    const result = buildSite();
    console.log(`Built ${result.articles} articles and ${result.rootPages + 2} pages in ${result.outputDir}`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

module.exports = { buildSite, readBlogEntries, renderArchive, renderMarkdown, renderLayout, validateLocalLinks };
