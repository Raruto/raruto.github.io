const assert = require('node:assert/strict');
const test = require('node:test');
const { airframeUrls, repoFor, hangarFacts } = require('./hangar');

test('maps hangar URLs to repos and builds facts from live metadata', () => {
  assert.deepEqual(airframeUrls([
    '<li><span class="airframes__tail">2019</span><a href="https://raruto.github.io/leaflet-kmz">leaflet-kmz</a><p>x</p></li>',
    '<li><span class="airframes__tail">SR-01</span><a href="https://github.com/g3w-suite/g3w-admin-plugins/">g3w-admin-plugins</a><p>y</p></li>',
    '<a href="https://github.com/Raruto">not an airframe</a>'
  ]), ['https://github.com/g3w-suite/g3w-admin-plugins', 'https://raruto.github.io/leaflet-kmz']);
  assert.equal(repoFor('https://raruto.github.io/leaflet-kmz'), 'Raruto/leaflet-kmz');
  assert.equal(repoFor('https://github.com/g3w-suite/g3w-admin'), 'g3w-suite/g3w-admin');
  assert.equal(repoFor('https://github.com/g3w-suite'), null);

  const facts = hangarFacts('https://raruto.github.io/leaflet-kmz', {
    repo: 'Raruto/leaflet-kmz', stars: 54, language: 'JavaScript', license: 'NOASSERTION', release: 'v1.1.2', npm: 'leaflet-kmz'
  });
  assert.deepEqual(facts.map(([label]) => label), ['Stars', 'Stack', 'Latest', 'Install', 'Demo', 'Repo']);
  assert.equal(facts[1][1], 'JavaScript');
  assert.deepEqual(hangarFacts('https://github.com/Raruto/cockpit-blog', { repo: 'Raruto/cockpit-blog', stars: 3 }).map(([label]) => label), ['Repo']);
});
