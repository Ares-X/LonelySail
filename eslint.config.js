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
    'no-import-assign': 'error',
    'no-global-assign': 'error'
  }
}];
