import globals from 'globals';

export default [{
  files: ['src/**/*.js'],
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    globals: globals.browser
  },
  rules: {
    'no-undef': ['error', {typeof: true}],
    'no-unused-vars': ['error', {ignoreRestSiblings: true, caughtErrors: 'none'}],
    'no-import-assign': 'error',
    'no-global-assign': 'error'
  }
}];
