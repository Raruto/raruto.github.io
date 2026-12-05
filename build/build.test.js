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
    const wingmen = read('people/index.html');
    const archive = read('blog/index.html');
    const devlog = read('blog/2026-11/index.html');
    const codeSample = read('blog/2026-08/index.html');

    for (const page of [home, archive, devlog]) {
      assert.match(page, /id="footer_wrap"[^>]*>\s*<div class="space-traffic">\s*<a href="\/sr-71\/" class="space-traveller space-traveller--satellite" aria-label="Explore the SR-71 Blackbird"><\/a>/);
      assert.doesNotMatch(page, /space-traveller--ufo/);
    }
    assert.ok(result.articles > 100);
    assert.match(home, /href="https:\/\/example\.test\/"/);
    assert.match(home, /<h1 id="project_title"><a href="\/" aria-label="Matteo Tosi home">Matteo Tosi<\/a><button class="swe"[^>]*commandfor="pilot" command="show-modal">SWE<\/button><\/h1>/);
    assert.match(home, /<dialog id="pilot" class="card"[^>]*closedby="any"[\s\S]*Software Engineer @ g3w-suite[\s\S]*<\/dialog>/);
    assert.match(home, /<div class="intro">[\s\S]*This is Raruto\.[\s\S]*<\/div>/);
    assert.match(home, /<h2>Hangar<\/h2>[\s\S]*<h2>Wingmen<\/h2>[\s\S]*<h2>Comms<\/h2>/);
    assert.match(home, /<a href="\/people\/">Meet the crew &rarr;<\/a>/);
    assert.doesNotMatch(home, /airframe-github-com-(?:tomjn|tmcw|afragen|zornade|andersnoren|mourner|ivansanchez)/);
    assert.match(wingmen, /<h1 id="people">People<\/h1>/);
    assert.match(wingmen, /href="https:\/\/example\.test\/people\/"/);
    const peopleSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'people.md'), 'utf8');
    for (const [profile, name] of [
      ['tomjn', 'Tom J Nowell'],
      ['tmcw', 'Tom MacWright'],
      ['afragen', 'Andy Fragen'],
      ['zornade', 'Enrico Pascatti'],
      ['andersnoren', 'Anders Norén'],
      ['mourner', 'Volodymyr Agafonkin'],
      ['IvanSanchez', 'Iván Sánchez'],
      ['MrMufflon', 'Felix Bache'],
      ['lonvia', 'Sarah Hoffmann'],
      ['aheinze', 'Arthur Heinze'],
      ['ghtmtt', 'Matteo Ghetta'],
      ['mbanzi', 'Massimo Banzi'],
      ['volterra79', 'Francesco Boccacci']
    ]) {
      const id = profile.toLowerCase();
      assert.match(peopleSource, new RegExp(`<dialog id="airframe-github-com-${id}" class="card"`));
      assert.match(wingmen, new RegExp(`<button type="button" class="link" commandfor="airframe-github-com-${id}" command="show-modal">${name}</button>`));
      assert.match(wingmen, new RegExp(`<li>(?:(?!</li>)[\\s\\S])*?<img class="airframes__avatar" src="https://github\\.com/${profile}\\.png\\?size=160" alt=""(?:(?!</li>)[\\s\\S])*?commandfor="airframe-github-com-${id}"`));
      assert.match(wingmen, new RegExp(`<dialog id="airframe-github-com-${id}" class="card"[^>]*closedby="any">(?:(?!</dialog>)[\\s\\S])*?<a href="https://github\\.com/${profile}">`));
      assert.match(wingmen, new RegExp(`<dialog id="airframe-github-com-${id}"[^>]*>(?:(?!</dialog>)[\\s\\S])*?<img class="card__avatar" src="https://github\\.com/${profile}\\.png\\?size=160" alt=""`));
    }
    assert.match(wingmen, /<figcaption>Zornade's GitHub avatar<\/figcaption>/);
    assert.match(wingmen, /<dialog id="airframe-github-com-tmcw"[^>]*>(?:(?!<\/dialog>)[\s\S])*?<a href="https:\/\/github\.com\/placemark\/togeojson">togeojson<\/a>/);
    assert.match(wingmen, /<dialog id="airframe-github-com-ivansanchez"[^>]*>(?:(?!<\/dialog>)[\s\S])*?<a href="https:\/\/github\.com\/IvanSanchez\/Leaflet\.gl">Leaflet\.gl<\/a>/);
    assert.match(wingmen, /<dialog id="airframe-github-com-ghtmtt"[^>]*>(?:(?!<\/dialog>)[\s\S])*?<a href="https:\/\/github\.com\/faunalia\/trackprofile2web">trackprofile2web<\/a>/);
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8'), /\[workflows\]\(https:\/\/raruto\.github\.io\/blog\/2026-08\/\)/);
    assert.match(home, /<button type="button" class="link" commandfor="workflows" command="show-modal">workflows<\/button>/);
    assert.match(home, /<dialog id="workflows" class="card" aria-labelledby="workflows-title" closedby="any">[\s\S]*?<h2 id="workflows-title">Boring by design\.<\/h2>[\s\S]*?<a href="\/blog\/2026-08\/">Docker Compose, meet GNU Make \(1976\) &rarr;<\/a>[\s\S]*?<\/dialog>/);
    for (const id of ['callsign', 'no-step', 'mach-3', 'rust-free', 'open-hatch', 'best-viewed', 'ground-crew']) {
      assert.match(home, new RegExp(`commandfor="${id}" command="show-modal"`));
      assert.match(home, new RegExp(`<dialog id="${id}" class="card"`));
    }
    // External links on pages other than About live inside cards.
    const projects = read('projects/index.html');
    const blackbird = read('sr-71/index.html');
    assert.match(projects, /<h1 id="projects">Projects<\/h1>/);
    if (fs.existsSync(path.join(__dirname, '..', 'src', 'about', 'index.md'))) {
      const about = read('about/index.html');
      assert.match(about, /<title>About \| Matteo Tosi<\/title>/);
      assert.match(about, /Software &amp; Platform Engineer/);
      assert.match(about, /<a href="https:\/\/github\.com\/Raruto">github<\/a>/);
      assert.match(about, /<a href="https:\/\/gis3w\.it">gis3w\.it<\/a>/);
      assert.doesNotMatch(about, /commandfor="brief-(?:github-com-raruto|gis3w-it)"/);
    }
    assert.match(archive, /<h1 id="blog">Blog<\/h1>/);
    for (const page of [home, projects, wingmen, archive, read('thank-you.html'), blackbird]) {
      const outsideCards = page.replace(/<dialog[\s\S]*?<\/dialog>|<!--[\s\S]*?-->/g, '');
      assert.doesNotMatch(outsideCards, /<a href="https?:\/\/(?!(?:example\.test|raruto\.github\.io)(?:\/|"))[^"]*"/);
      assert.doesNotMatch(page, /onclick=/);
    }
    assert.match(projects, /<button type="button" class="link" commandfor="airframe-raruto-github-io-leaflet-kmz" command="show-modal">leaflet-kmz<\/button>/);
    assert.match(blackbird, /<h1 id="sr-71-blackbird">SR-71 Blackbird<\/h1>/);
    assert.match(blackbird, /href="https:\/\/example\.test\/sr-71\/"/);
    assert.match(blackbird, /<meta name="description" content="The Lockheed SR-71 Blackbird/);
    assert.match(blackbird, /commandfor="sr-71-source" command="show-modal"/);
    assert.match(blackbird, /<dialog id="sr-71-source"[\s\S]*?href="https:\/\/airandspace\.si\.edu\/collection-objects\/lockheed-sr-71-blackbird\/nasm_A19920072000"/);
    for (const id of ['mission', 'crew', 'airframe', 'engines', 'cruise', 'altitude']) {
      assert.match(blackbird, new RegExp(`class="airframe-trigger"[^>]*commandfor="sr71-${id}" command="show-modal"`));
      assert.match(blackbird, new RegExp(`<dialog id="sr71-${id}" class="card"[^>]*closedby="any"`));
    }
    for (const id of ['mission', 'engines', 'book', 'shul']) {
      assert.match(blackbird, new RegExp(`class="link"[^>]*commandfor="sr71-${id}" command="show-modal"`));
    }
    assert.match(blackbird, /<dialog id="sr71-book" class="card"[\s\S]*?href="https:\/\/newatlas\.com\/brian-shul-interview-sr-71-blackbird-pilot\/46821\/"/);
    assert.match(blackbird, /<dialog id="sr71-shul" class="card"[\s\S]*?href="https:\/\/newatlas\.com\/brian-shul-interview-sr-71-blackbird-pilot\/46821\/"/);
    assert.match(blackbird, /<dialog id="sr71-mission"[\s\S]*?Built for Cold War reconnaissance/);
    for (const page of [home, projects, archive, devlog]) {
      assert.equal((page.match(/<a href="\/sr-71\/">SR-71<\/a>/g) || []).length, 2);
    }
    assert.match(projects, /<dialog id="airframe-raruto-github-io-leaflet-kmz"[\s\S]*?href="https:\/\/github\.com\/Raruto\/leaflet-kmz"/);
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
    assert.match(home, /38 more inside/);
    assert.match(home, new RegExp(`${result.articles - 5} more inside`));
    assert.doesNotMatch(home, /hangar:count/);
    assert.doesNotMatch(home, /archive:count/);
    assert.match(home, /href="\/projects\/"/);
    assert.match(home, /<ul class="comms__links">[\s\S]*<button type="button" class="link" commandfor="brief-linkedin-com-in-raruto" command="show-modal"><span>LinkedIn<\/span>[\s\S]*<\/ul>\s*<p align="right" class="comms__role">Software Engineer @ <button type="button" class="link" commandfor="brief-github-com-g3w-suite" command="show-modal">g3w-suite<\/button>/);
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
    assert.ok(!fs.existsSync(path.join(output, 'index', 'index.html')));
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
