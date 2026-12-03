const FORBIDDEN = /^(co-authored-by|signed-off-by|generated with|🤖)/im;

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'no-attribution': ({ raw }) => [
          !FORBIDDEN.test(raw ?? ''),
          'remove attribution and trailer lines (Co-Authored-By, Signed-off-by, "Generated with ...")',
        ],
      },
    },
  ],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'refactor',
        'test',
        'docs',
        'style',
        'perf',
        'chore',
        'ci',
        'build',
        'revert',
      ],
    ],
    'scope-empty': [2, 'always'],
    'subject-case': [2, 'always', 'lower-case'],
    'subject-full-stop': [2, 'never', '.'],
    'header-max-length': [2, 'always', 72],
    'no-attribution': [2, 'always'],
  },
};
