import {
  ICONS,
  runTest,
  commandBase,
  logLastRun,
  clean,
  runTestContinuous,
  outputCleanUpAndInitialization,
  expectOutputFilesToBeCorrect,
} from '../utils';
import {expect} from 'chai';

const expectLaterTestsToRunAndPrintInOrder = (stdout: string) => {
  expect(stdout).to.contain('3 passing');
  expect(stdout).to.not.contain('failing');
  expect(stdout).to.not.contain('pending');
  expect(stdout).to.not.contain('"after each" hook');

  // Each test's logs print after the previous test's result and before its own,
  // the same position they have when delivery works.
  const firstResult = stdout.search(/[✓√] first test/);
  const secondLog = stdout.indexOf('log of second test');
  const secondResult = stdout.search(/[✓√] second test/);
  const thirdLog = stdout.indexOf('log of third test');
  const thirdResult = stdout.search(/[✓√] third test/);
  expect(firstResult).to.be.greaterThan(-1);
  expect(secondLog).to.be.greaterThan(firstResult);
  expect(secondResult).to.be.greaterThan(secondLog);
  expect(thirdLog).to.be.greaterThan(secondResult);
  expect(thirdResult).to.be.greaterThan(thirdLog);

  expect(stdout).to.not.contain('log of first test');
};

describe('Misc.', () => {
  afterEach(function () {
    if (this.currentTest?.state == 'failed') {
      logLastRun();
    }
  });

  it('Should not break normal execution.', async () => {
    await runTest(commandBase([], ['successful.spec.js']), (error, stdout, stderr) => {
      expect(stdout).to.not.contain(`error`);
      expect(stdout).to.not.contain(`CypressError`);
      expect(stdout).to.contain(`1 passing`);
    });
  }).timeout(60000);

  it('Should properly set the breaking command in logs.', async () => {
    await runTest(commandBase([], [`waitFail.spec.js`]), (error, stdout, stderr) => {
      expect(stdout).to.contain(`cy:command ${ICONS.error}  get\t.breaking-wait`);
      expect(stdout).to
        .contain(`cy:xhr ${ICONS.route}  (getComment) GET https://jsonplaceholder.cypress.io/comments/1
                    Status: 200`);
    });
  }).timeout(60000);

  it('Should be able to disable verbose.', async () => {
    await runTest(
      commandBase(['generateNestedOutput=1', 'disableVerbose=1'], ['multiple.dots.in.spec.js']),
      (error, stdout) => {
        expect(stdout).to.not.contain(`cypress-terminal-report: Wrote custom logs to txt.`);
        expect(stdout).to.not.contain(`cypress-terminal-report: Wrote custom logs to json.`);
        expect(stdout).to.not.contain(`cypress-terminal-report: Wrote custom logs to html.`);
        expect(stdout).to.not.contain(`cypress-terminal-report: Wrote custom logs to custom.`);
      }
    );
  }).timeout(60000);

  it('Should display correctly in console with multiple contexts.', async () => {
    await runTest(commandBase([], ['mochaContexts.spec.js']), (error, stdout, stderr) => {
      expect(stdout).to.contain(`\n      cy:command ${ICONS.error}  get\t.breaking-get 1\n`);
      expect(stdout).to.contain(`\n        cy:command ${ICONS.error}  get\t.breaking-get 2\n`);
      expect(stdout).to.contain(`\n          cy:command ${ICONS.error}  get\t.breaking-get 3\n`);
    });
  }).timeout(60000);

  it('Should filter and process late update logs correctly. [backward-compatibility-skip]', async function () {
    this.retries(2);
    await runTest(
      commandBase(
        ['filterKeepOnlyWarningAndError=1,processAllLogs=1'],
        ['lateCommandUpdate.spec.js']
      ),
      (error, stdout, stderr) => {
        expect(stdout).to.contain(`cy:command ${ICONS.error}  | get\t.breaking-get`);
        expect(stdout).to
          .contain(`cy:xhr ${ICONS.warning}  | (putComment) STUBBED PUT https://example.cypress.io/comments/10
                    Status: 404
                    Response body: {
                      "error": "Test message."
                    }`);
      }
    );
  }).timeout(30000);

  it('Should not send logs outside of tests and it should not break cypress errors.', async () => {
    await runTest(commandBase([], ['errorsOutside.spec.js']), (error, stdout, stderr) => {
      expect(stdout).to.contain(`Cannot call \`cy.log()\` outside a running test.`);
      expect(stdout).to.not.contain(`TypeError: Cannot read property 'relativeFile' of undefined`);
    });
  }).timeout(30000);

  it('Should not overlap error throw outside of spec.', async () => {
    await runTest(commandBase([], ['errorsOutside2.spec.js']), (error, stdout, stderr) => {
      expect(stdout).to.contain(`> Error thrown outside of describe.`);
      expect(stdout).to.not.contain(
        `TypeError: Cannot read properties of undefined (reading 'replace')`
      );
    });
  }).timeout(30000);

  it('Should print logs for all cypress retries.', async () => {
    const {outRoot, outFiles} = outputCleanUpAndInitialization();

    await runTest(
      commandBase(['breaking=1', 'generateOutput=1'], ['retries.spec.js']),
      (error, stdout, stderr) => {
        expect(stdout).to.contain(`
  Retries
    (Attempt 1 of 3) fails
      cy:command ${ICONS.error}  get\tbreaking


    (Attempt 2 of 3) fails
      cy:command ${ICONS.error}  get\tbreaking`);

        expect(stdout).to.contain(`
  (Attempt 1 of 3) fail but win
          cy:log ${ICONS.info}  Hello. currentRetry: 0
      cy:command ${ICONS.error}  contains\tFoobar


  (Attempt 2 of 3) fail but win
          cy:log ${ICONS.info}  Hello. currentRetry: 1
      cy:command ${ICONS.error}  contains\tFoobar


  ✓ fail but win`);

        expectOutputFilesToBeCorrect(outFiles, outRoot, 'retries');
      }
    );
  }).timeout(30000);

  it('Should work correctly with skipped tests.', async function () {
    await runTest(commandBase([''], ['skipTest.spec.js']), (error, stdout, stderr) => {
      expect(clean(stdout, true)).to.contain(`  Describe 1
    - Skipped test 1
    ✓ Test 2

  Describe 2
    - Skipped test 2
    - Skipped test 3
    ✓ Test 3
    ✓ Test 4`);
    });
  }).timeout(60000);

  it('Should continuously log.', async function () {
    let checksMade = 0;
    await runTestContinuous(
      commandBase(['enableContinuousLogging=1'], ['continuousLogging.spec.js']),
      'continuous logging',
      (data, elapsedTime) => {
        if (elapsedTime > 0.5 && elapsedTime <= 1) {
          ++checksMade;
          expect(clean(data)).to.contain(`cy:log ${ICONS.info}  log 1`);
          expect(clean(data)).to.contain(`cy:log ${ICONS.info}  log 2`);
          expect(clean(data)).to.not.contain(`cy:log ${ICONS.info}  log 3`);
        }
        if (elapsedTime > 2.6 && elapsedTime <= 3) {
          ++checksMade;
          expect(clean(data)).to.contain(`cy:log ${ICONS.info}  log again 1`);
          expect(clean(data)).to.not.contain(`cy:log ${ICONS.info}  log again 2`);
        }
      }
    );

    expect(
      checksMade,
      'No checks where made. The process might have ended too early.'
    ).to.be.greaterThan(0);
  }).timeout(60000);

  it('Should log command times in timestamp.', async function () {
    await runTest(
      commandBase(['commandTimings=timestamp'], ['happyFlow.spec.js']),
      (error, stdout, stderr) => {
        expect(clean(stdout, true)).to.match(/Time: \d+\n      cy:command/);
      }
    );
  }).timeout(60000);

  it('Should format command times with a custom function.', async function () {
    await runTest(
      commandBase(['commandTimings=custom'], ['happyFlow.spec.js']),
      (error, stdout, stderr) => {
        expect(clean(stdout, true)).to.match(
          /Time: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\n      cy:command/
        );
      }
    );
  }).timeout(60000);

  it('Should log command times in seconds.', async function () {
    await runTest(
      commandBase(['commandTimings=seconds'], ['happyFlow.spec.js']),
      (error, stdout, stderr) => {
        expect(clean(stdout, true)).to.match(/Time: \d+\.\d{2,3}s\n      cy:command/);
      }
    );
  }).timeout(60000);

  it('Should log command times in seconds with extended collector and before hooks.', async function () {
    await runTest(
      commandBase(['commandTimings=seconds', 'enableExtendedCollector=1'], ['beforeLogs.spec.js']),
      (error, stdout, stderr) => {
        expect(clean(stdout, true)).to.match(/Time: \d+\.\d{3}s\n      cy:command/);
      }
    );
  }).timeout(60000);

  it('Should trim very long cy.log at collection time and show suffix in console', async () => {
    await runTest(commandBase(['maxLogLength=300'], ['maxLogLength.spec.js']), (error, stdout) => {
      expect(stdout).to.contain(`cy:log ${ICONS.info}  `);
      expect(stdout).to.match(/\[\d+ chars trimmed\]/);
      expect(stdout).to.contain(`cy:command ${ICONS.error}  get\t.this-element-does-not-exist`);
    });
  }).timeout(60000);

  it('Should output debug logs when enabled.', async () => {
    await runTest(
      commandBase(
        ['debug=1', 'outputCompactLogs=1', 'generateSimpleOutput=1', 'collectTestLogsPlugin=1'],
        ['happyFlow.spec.js']
      ),
      (error, stdout, stderr) => {
        expect(stdout).to.contain(
          `[cypress-terminal-report:debug] ctrLogMessages: Received 42 messages, for cypress/integration/happyFlow.spec.js:Happy flow. -> Happy flow, with state failed.`
        );
        expect(stdout).to.contain(`[cypress-terminal-report:debug] Compacting 42 logs.`);
        expect(stdout).to.contain(
          `[cypress-terminal-report:debug] Logging to console 13 messages, for cypress/integration/happyFlow.spec.js:Happy flow. -> Happy flow.`
        );
        expect(stdout).to.contain(
          `[cypress-terminal-report:debug] Running \`collectTestLogs\` on 13 messages, for cypress/integration/happyFlow.spec.js:Happy flow. -> Happy flow.`
        );
        expect(stdout).to.contain(`[cypress-terminal-report:debug] ctrLogFiles: Triggered.`);
      }
    );
  }).timeout(60000);

  it('Should attach passing test logs to the test title below them.', async () => {
    await runTest(
      commandBase(['printLogsToConsoleAlways=1'], ['allHooks.spec.js']),
      (error, stdout) => {
        // The separator moves above the log block, so the last log is directly
        // followed by the result title instead of a blank line.
        expect(stdout).to.match(/from afterEach\n {4}[✓√+] passed it/);
        expect(stdout).to.not.contain(`from afterEach\n\n`);
      }
    );
  }).timeout(60000);

  it('Should not fail or skip tests when the printer task throws.', async () => {
    await runTest(
      commandBase(
        ['ctrLogDeliveryFailure=throw', 'printLogsToConsoleAlways=1'],
        ['logDeliveryFailure.spec.js']
      ),
      (error, stdout) => {
        expectLaterTestsToRunAndPrintInOrder(stdout);
        expect(stdout).to.contain(
          'cypress-terminal-report: Failed to receive logs for cypress/integration/logDeliveryFailure.spec.js:Log delivery failure. -> first test [ctr-delivery-fails]: Error: Simulated printer failure.'
        );
        expect(stdout.match(/Failed to receive logs/g)).to.have.length(1);
      }
    );
  }).timeout(60000);

  it('Should not fail or skip tests when the printer task never responds.', async () => {
    await runTest(
      commandBase(
        ['ctrLogDeliveryFailure=hang', 'printLogsToConsoleAlways=1', 'logDeliveryTimeout=2000'],
        ['logDeliveryFailure.spec.js']
      ),
      (error, stdout) => {
        expectLaterTestsToRunAndPrintInOrder(stdout);
        expect(stdout).to.contain(
          'cypress-terminal-report: Failed to receive logs for cypress/integration/logDeliveryFailure.spec.js:Log delivery failure. -> first test [ctr-delivery-fails]: timed out after 2000ms'
        );
      }
    );
  }).timeout(60000);
});
