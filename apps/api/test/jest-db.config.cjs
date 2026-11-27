module.exports = {
  ...require('../jest.config.cjs'),
  rootDir: '..',
  testMatch: ['<rootDir>/test/**/*.db-spec.ts'],
  testTimeout: 15000,
};
