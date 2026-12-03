import { existsSync } from 'node:fs';
import path from 'node:path';

const PROJECTS = ['front', 'backend'];

const inProject = (project, files) => {
  const root = path.resolve(project) + path.sep;
  return files.filter((f) => f.startsWith(root)).map((f) => f.slice(root.length));
};

const eslintFor = (files) =>
  PROJECTS.filter((p) => existsSync(`${p}/package.json`))
    .map((p) => [p, inProject(p, files)])
    .filter(([, list]) => list.length > 0)
    .map(([p, list]) => `npm run --silent --prefix ${p} lint:files -- ${list.join(' ')}`);

export default {
  '*': ['secretlint --maskSecrets'],
  '*.{ts,tsx,js,jsx,mjs,cjs}': (files) => [
    `prettier --write ${files.join(' ')}`,
    ...eslintFor(files),
  ],
  '*.{json,css,yml,yaml}': ['prettier --write'],
};
