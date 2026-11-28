const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { buildSite, validateLocalLinks } = require('./build');

test('builds the Slate site with working homepage, archive, and extensionless article routes', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'raruto-site-'));
  const output = path.join(temporary, 'site');
  try {
    for (const directory of ['examples', 'img']) {
      fs.mkdirSync(path.join(output, directory), { recursive: true });
      fs.writeFileSync(path.join(output, directory, 'preserved.txt'), directory);
    }
    const sharedImages = path.join(__dirname, '..', 'static', 'img');
    for (const image of fs.readdirSync(sharedImages)) {
      fs.copyFileSync(path.join(sharedImages, image), path.join(output, 'img', image));
    }
    const result = buildSite({ outputDir: output, siteUrl: 'https://example.test' });
    const read = file => fs.readFileSync(path.join(output, file), 'utf8');
    const home = read('index.html');
    const archive = read('blog/index.html');
    const devlog = read('blog/2026-11/index.html');
    const codeSample = read('blog/2026-08/index.html');

    for (const page of [home, archive, devlog]) {
      assert.match(page, /id="footer_wrap"[^>]*>\s*<div class="space-traffic" aria-hidden="true">\s*<span class="space-traveller space-traveller--satellite"><\/span>/);
      assert.doesNotMatch(page, /space-traveller--ufo/);
    }
    assert.ok(result.articles > 100);
    assert.match(home, /href="https:\/\/example\.test\/"/);
    assert.match(home, /<h1 id="project_title"><a href="\/" aria-label="Matteo Tosi home">Matteo Tosi<\/a><button class="swe"[^>]*onclick="document\.getElementById\('pilot'\)\.showModal\(\)">SWE<\/button><\/h1>/);
    assert.match(home, /<dialog id="pilot" class="card"[\s\S]*Software Engineer @ g3w-suite[\s\S]*<\/dialog>/);
    assert.match(home, /<div class="intro">[\s\S]*This is Raruto\.[\s\S]*<\/div>/);
    assert.match(home, /<dialog id="brief" class="card"[\s\S]*id="brief-facts"/);
    assert.match(home, /closest\('a\[href\^="http"\]'\)/);
    for (const id of ['callsign', 'no-step', 'mach-3', 'leaflet', 'hand-coded', 'best-viewed']) {
      assert.match(home, new RegExp(`onclick="document\\.getElementById\\('${id}'\\)\\.showModal\\(\\)"`));
      assert.match(home, new RegExp(`<dialog id="${id}" class="card"`));
    }
    assert.match(home, /id="header_wrap"/);
    assert.match(home, /leaflet-city-mapper/);
    assert.equal((home.match(/class="latest-posts__list"/g) || []).length, 1);
    assert.ok(home.indexOf('href="/blog/2026-11/"') < home.indexOf('href="/blog/2026-10/"'));
    assert.doesNotMatch(home, /href="\/blog\/\d{4}-\d{2}\.html"/);
    assert.match(archive, /href="#year-2026"/);
    assert.match(archive, /<time datetime="2026-11">2026-11<\/time><\/span><a href="\/blog\/2026-11\/">/);
    assert.ok(archive.indexOf('href="/blog/2026-11/"') < archive.indexOf('href="/blog/2026-10/"'));
    assert.match(archive, /href="\/blog\/2026-11\/"/);
    assert.doesNotMatch(archive, /href="\/blog\/\d{4}-\d{2}\.html"/);
    assert.match(devlog, /aria-label="Breadcrumb"/);
    assert.match(devlog, /Devlog: 2026-11/);
    assert.match(devlog, /href="https:\/\/example\.test\/blog\/2026-11\/"/);
    assert.match(devlog, /src="\/img\/leaflet-city-mapper\.png"/);
    assert.match(read('blog/2017-05/index.html'), /href="https:\/\/github\.com\/Raruto\/IlMagnifico"/);
    assert.match(read('blog/2018-04/index.html'), /src="\/img\/wordpress-git-composer\.jpg"/);
    assert.match(codeSample, /class="language-html highlighter-rouge"/);
    assert.match(codeSample, /class="nt"/);
    assert.match(read('thank-you.html'), /Message delivered!/);
    assert.match(read('projects/index.html'), /aria-label="Breadcrumb"[\s\S]*leaflet-kmz/);
    assert.match(home, /href="\/projects\/"/);
    assert.match(home, /<ul class="comms__links">[\s\S]*<a href="https:\/\/www\.linkedin\.com\/in\/raruto"><span>LinkedIn<\/span>[\s\S]*<\/ul>\s*<p align="right" class="comms__role">Software Engineer @ <a href="https:\/\/github\.com\/g3w-suite">g3w-suite<\/a>/);
    assert.ok(fs.existsSync(path.join(output, 'assets', 'css', 'style.css')));
    assert.ok(fs.existsSync(path.join(output, '.nojekyll')));
    for (const directory of ['examples', 'img']) {
      assert.equal(fs.readFileSync(path.join(output, directory, 'preserved.txt'), 'utf8'), directory);
    }
    const blogEntries = fs.readdirSync(path.join(output, 'blog'), { withFileTypes: true });
    const articleDirectories = blogEntries.filter(entry => entry.isDirectory());
    assert.equal(articleDirectories.length, result.articles);
    assert.ok(articleDirectories.every(entry => fs.existsSync(path.join(output, 'blog', entry.name, 'index.html'))));
    assert.ok(!fs.existsSync(path.join(output, '_drafts')));
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

test('reports broken local URLs and ignores external project URLs', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'raruto-links-'));
  const output = path.join(temporary, 'site');
  try {
    fs.mkdirSync(path.join(output, 'blog'), { recursive: true });
    fs.mkdirSync(path.join(output, 'img'), { recursive: true });
    fs.writeFileSync(path.join(output, 'index.html'), '<a href="/blog/">Archive</a><a href="https://raruto.github.io/leaflet-project/">Demo</a><a href="https://raruto.github.io/missing.html">Missing</a>');
    fs.writeFileSync(path.join(output, 'blog', 'index.html'), '<a href="./missing.html">Missing</a><img src="../img/present.png">');
    fs.writeFileSync(path.join(output, 'img', 'present.png'), '');

    assert.throws(
      () => validateLocalLinks(output, ['index.html', 'blog/index.html'], 'https://raruto.github.io'),
      error => {
        assert.match(error.message, /index\.html: "https:\/\/raruto\.github\.io\/missing\.html" resolves to missing "\/missing\.html"/);
        assert.match(error.message, /blog\/index\.html: "\.\/missing\.html" resolves to missing "\/blog\/missing\.html"/);
        return true;
      }
    );
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});
