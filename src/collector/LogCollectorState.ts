import CONSTANTS from '../constants';
import type {ExtendedSupportOptions} from '../installLogsCollector.types';
import type {Log, Severity} from '../types';

type LogArray = [Log['type'], Log['message'], Log['severity']];

interface StackLog extends Log {
  timeString?: string;
  chainId?: string;
}

export type StackLogArray = StackLog[] & {_ctr_before_each?: number};

export default class LogCollectorState extends EventTarget {
  afterHookIndexes: number[];
  beforeHookIndexes: number[];
  currentTest: Mocha.Runnable;
  isStrict: boolean;
  listeners: Record<string, CallableFunction[]>;
  logStacks: Array<StackLogArray | null>;
  suiteStartTime: Date | null;
  logProcessors: Array<(log: StackLog) => void> = [];

  constructor(protected config: ExtendedSupportOptions) {
    super();

    this.listeners = {};
    // @ts-ignore gets initialized to the correct state anyways
    this.currentTest = null;
    this.logStacks = [];
    this.beforeHookIndexes = [];
    this.afterHookIndexes = [];
    this.isStrict = false;
    this.suiteStartTime = null;

    const {commandTimings} = this.config;
    if (typeof commandTimings === 'function') {
      this.logProcessors.push((log) => {
        log.timeString = commandTimings(new Date(Date.now()));
      });
    } else if (commandTimings == 'timestamp') {
      this.logProcessors.push((log) => {
        log.timeString = Date.now() + '';
      });
    } else if (commandTimings == 'seconds') {
      this.logProcessors.push((log) => {
        log.timeString = (Date.now() - (this.suiteStartTime?.getTime() || 0)) / 1000 + 's';
      });
    }

    if (Cypress.config('isInteractive')) {
      Cypress.mocha.getRunner().on('suite end', () => {
        const currentLength = this.logStacks.length;
        setTimeout(() => {
          this.cleanup(currentLength);
        }, 10000);
      });
    }
  }

  setStrict() {
    this.isStrict = true;
  }

  addNewLogStack() {
    if (this.config.debug) {
      console.log(
        CONSTANTS.DEBUG_LOG_PREFIX + 'adding new log stack, new size ' + (this.logStacks.length + 1)
      );
    }
    this.logStacks.push([]);
  }

  ensureLogStack() {
    if (!this.hasLogsInCurrentStack()) {
      this.addNewLogStack();
    }
  }

  getCurrentLogStackIndex() {
    return this.logStacks.length - 1;
  }

  getCurrentLogStack() {
    return this.logStacks[this.getCurrentLogStackIndex()];
  }

  consumeLogStacks(index: number) {
    if (this.config.debug) {
      console.log(CONSTANTS.DEBUG_LOG_PREFIX + 'consuming log stack at ' + index);
    }
    const stack = this.logStacks[index];

    stack?.forEach((log) => {
      delete log.chainId;
    });

    this.logStacks[index] = null;
    return stack;
  }

  hasLogsInCurrentStack() {
    return this.getCurrentLogStack() && !!this.getCurrentLogStack()?.length;
  }

  getCurrentTest() {
    // @TODO: The alternative is to prevent issues with multi domain tests.
    // This is probably not a final and proof solution. All context is lost as cypress
    // reloads the whole window and all state data is lost.
    return this.currentTest || Cypress.mocha.getRunner().currentRunnable;
  }

  private trimMessage(msg: string): string {
    const maxLen = this.config.maxLogLength ?? 15000;
    if (typeof msg !== 'string') return msg as any;
    if (maxLen > 0 && msg.length > maxLen) {
      const trimmedCount = msg.length - maxLen;
      const suffix = ` ... [${trimmedCount} chars trimmed]`;
      const sliceLen = Math.max(0, maxLen - suffix.length);
      return msg.substring(0, sliceLen) + suffix;
    }
    return msg;
  }

  addLog(entry: LogArray, chainId?: string) {
    const currentStack = this.getCurrentLogStack();

    if (!currentStack) {
      if (this.isStrict) {
        console.warn(
          'cypress-terminal-report: Attempted to collect logs while no stack was defined.'
        );
      }
      return;
    }

    const structuredEntry: StackLog = {
      type: entry[0],
      message: this.trimMessage(entry[1]),
      severity: entry[2] || CONSTANTS.SEVERITY.SUCCESS,
      chainId,
    };

    this.logProcessors.forEach((processor) => processor(structuredEntry));
    currentStack.push(structuredEntry);

    this.dispatchEvent(new Event('log'));
  }

  updateLog(log: string, severity: Severity, id: string) {
    const entry = this.findReversed(id);
    if (entry) {
      entry.message = this.trimMessage(log);
      entry.severity = severity;
    }
    this.dispatchEvent(new Event('log'));
  }

  updateLogStatus(id: string, state: Severity = CONSTANTS.SEVERITY.ERROR) {
    const entry = this.findReversed(id);
    if (entry) {
      entry.severity = state;
    }
  }

  findReversed(id: string): StackLog | null {
    if (!id) {
      return null;
    }

    for (let i = this.logStacks.length - 1; i >= 0; i--) {
      const logStack = this.logStacks[i];
      if (logStack) {
        for (let j = logStack.length - 1; j >= 0; j--) {
          if (logStack[j].chainId === id) {
            return logStack[j];
          }
        }
      }
    }
    return null;
  }

  markCurrentStackFromBeforeEach() {
    if (this.config.debug) {
      console.log(
        CONSTANTS.DEBUG_LOG_PREFIX +
          'current log stack is before each at ' +
          this.getCurrentLogStackIndex()
      );
    }
    let stack = this.getCurrentLogStack();
    if (stack) {
      stack._ctr_before_each = 1;
    }
  }

  incrementBeforeHookIndex() {
    ++this.beforeHookIndexes[0];
  }

  incrementAfterHookIndex() {
    ++this.afterHookIndexes[0];
  }

  getBeforeHookTestTile() {
    return CONSTANTS.HOOK_TITLES.BEFORE.replace('{index}', `#${this.beforeHookIndexes[0]}`);
  }

  getAfterHookTestTile() {
    return CONSTANTS.HOOK_TITLES.AFTER.replace('{index}', `#${this.afterHookIndexes[0]}`);
  }

  startSuite() {
    if (this.config.debug) {
      console.log(CONSTANTS.DEBUG_LOG_PREFIX + 'starting suite');
    }
    this.suiteStartTime = new Date();
    this.beforeHookIndexes.unshift(0);
    this.afterHookIndexes.unshift(0);
  }

  endSuite() {
    if (this.config.debug) {
      console.log(CONSTANTS.DEBUG_LOG_PREFIX + 'ending suite');
    }
    this.beforeHookIndexes.shift();
    this.afterHookIndexes.shift();
  }

  startTest(test: Mocha.Test) {
    if (this.config.debug) {
      console.log(CONSTANTS.DEBUG_LOG_PREFIX + 'starting test: ' + test.title);
    }

    this.currentTest = test;
    this.addNewLogStack();

    const currentIndex = this.getCurrentLogStackIndex();
    const previousIndex = currentIndex - 1;

    // Merge together before each log.
    if (this.logStacks[currentIndex]?._ctr_before_each && this.logStacks[previousIndex]) {
      this.logStacks[currentIndex] = this.logStacks[previousIndex].concat(
        this.logStacks[currentIndex]
      );
    }
  }

  cleanup(beforeIndex: number) {
    for (let i = 0; i < beforeIndex && i < this.logStacks.length; i++) {
      this.logStacks[i] = null;
    }
  }
}
