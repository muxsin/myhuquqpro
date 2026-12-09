import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import boundaries from 'eslint-plugin-boundaries';

const HEX_COLOR_PATTERN =
  /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?:$|[^0-9a-fA-F\w-])/;

const HEX_COLOR_RESTRICTIONS = [
  {
    selector: `Literal[value=${HEX_COLOR_PATTERN}]`,
    message: 'Raw hex colors are forbidden outside src/app/styles/globals.css. Use design tokens.',
  },
  {
    selector: `TemplateElement[value.raw=${HEX_COLOR_PATTERN}]`,
    message: 'Raw hex colors are forbidden outside src/app/styles/globals.css. Use design tokens.',
  },
];

const config = [
  {
    ignores: [
      '.next/**',
      'out/**',
      'build/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    files: ['**/*.{js,jsx,mjs,ts,tsx}'],
    plugins: {
      boundaries,
    },
    settings: {
      'boundaries/include': ['app/**/*', 'src/**/*'],
      'boundaries/elements': [
        { type: 'routes', pattern: 'app', partialMatch: false },
        { type: 'app', pattern: 'src/app', partialMatch: false },
        { type: 'views', pattern: 'src/views/*', capture: ['slice'], partialMatch: false },
        { type: 'widgets', pattern: 'src/widgets/*', capture: ['slice'], partialMatch: false },
        { type: 'features', pattern: 'src/features/*', capture: ['slice'], partialMatch: false },
        { type: 'entities', pattern: 'src/entities/*', capture: ['slice'], partialMatch: false },
        { type: 'shared', pattern: 'src/shared', partialMatch: false },
      ],
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json',
        },
      },
    },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-restricted-syntax': [
        'error',
        ...HEX_COLOR_RESTRICTIONS,
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message:
            'dangerouslySetInnerHTML is forbidden outside src/widgets/article-body/ui/article-body.tsx.',
        },
      ],
      'boundaries/no-unknown-files': 'error',
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            {
              from: { element: { type: 'routes' } },
              allow: {
                to: {
                  element: {
                    types: ['app', 'views', 'widgets', 'features', 'entities', 'shared'],
                  },
                },
              },
            },
            {
              from: { element: { type: 'app' } },
              allow: {
                to: {
                  element: {
                    types: ['views', 'widgets', 'features', 'entities', 'shared'],
                  },
                },
              },
            },
            {
              from: { element: { type: 'views' } },
              allow: {
                to: {
                  element: {
                    types: ['widgets', 'features', 'entities', 'shared'],
                  },
                },
              },
            },
            {
              from: { element: { type: 'widgets' } },
              allow: {
                to: {
                  element: {
                    types: ['features', 'entities', 'shared'],
                  },
                },
              },
            },
            {
              from: { element: { type: 'features' } },
              allow: {
                to: {
                  element: {
                    types: ['entities', 'shared'],
                  },
                },
              },
            },
            {
              from: { element: { type: 'entities' } },
              allow: {
                to: {
                  element: {
                    types: ['shared'],
                  },
                },
              },
            },
            {
              disallow: {
                to: {
                  element: {
                    types: ['views', 'widgets', 'features', 'entities'],
                    fileInternalPath: '!index.{ts,tsx}',
                  },
                },
              },
              message: 'Import slices only through their public index.ts entry point.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },
  {
    files: ['src/widgets/article-body/ui/article-body.tsx'],
    rules: {
      'no-restricted-syntax': ['error', ...HEX_COLOR_RESTRICTIONS],
    },
  },
  {
    files: ['app/manifest.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message:
            'dangerouslySetInnerHTML is forbidden outside src/widgets/article-body/ui/article-body.tsx.',
        },
      ],
    },
  },
];

export default config;
