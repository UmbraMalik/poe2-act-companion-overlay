const { version } = require('../package.json');
const tag = process.env.GITHUB_REF_NAME;
if (process.env.GITHUB_REF_TYPE !== 'tag' || tag !== version) {
  console.error(`Release requires tag ${version}; got ${tag ?? '(none)'}.`);
  process.exit(1);
}
console.log(`Release tag matches package.json: ${version}`);
