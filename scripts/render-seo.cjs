#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const siteBaseUrl = process.env.SITE_BASE_URL;
if (!siteBaseUrl || !/^https:\/\//i.test(siteBaseUrl) || !siteBaseUrl.endsWith('/')) {
  throw new Error('SITE_BASE_URL must be an HTTPS base address ending in /.');
}

const files = [
  'index.html',
  '2d/index.html',
  '3d/index.html',
  'metromind-2d.html',
  'metromind-3d.html',
  'MetroMind AI 3D.html',
  'MetroMind_AI_v11.html',
  'robots.txt',
  'sitemap.xml'
];

for (const relativePath of files) {
  const filePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(filePath, 'utf8');
  const rendered = source.replaceAll('{{SITE_BASE_URL}}', siteBaseUrl);
  if (rendered.includes('{{SITE_BASE_URL}}')) {
    throw new Error(`Could not render every site address in ${relativePath}.`);
  }
  fs.writeFileSync(filePath, rendered);
}
