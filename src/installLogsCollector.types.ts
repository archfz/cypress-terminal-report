import type {CommandTimings, Log, LogType, TestData} from './types';

export interface SupportOptions {
  /**
   * What types of logs to collect and print.
   * By default all types are enabled.
   * The 'cy:command' is the general type that contain all types of commands that are not specially treated.
   * @default ['cons:log', 'cons:info', 'cons:warn', 'cons:error', 'cy:log', 'cy:xhr', 'cy:fetch', 'cy:request', 'cy:intercept', 'cy:command']
   */
  collectTypes?: LogType[];

  /**
   * Callback to filter logs manually. The type is from the same list as for the collectTypes option.
   * Severity can be of ['', 'error', 'warning'].
   * @default undefined
   */
  filterLog?: null | ((args: Log) => boolean);

  /**
   * Callback to process logs manually. The type is from the same list as for the collectTypes option.
   * Severity can be of ['', 'error', 'warning'].
   * @default undefined
   */
  processLog?: null | ((args: Log) => Log);

  /**
   * Callback to collect each test case's logs after its run.
   * @default undefined
   */
  collectTestLogs?: (context: TestData, messages: Log[]) => void;

  xhr?: {
    /**
     * Whether to print body for XHR requests. Controls request body printing as well when request data logging is
     * enabled.
     * @default true
     */
    printBody?: boolean;

    /**
     * Whether to print header data for XHR requests.
     * @default false
     */
    printHeaderData?: boolean;

    /**
     * Whether to print request data for XHR requests besides response data.
     * @default false
     */
    printRequestData?: boolean;
  };

  /**
   * Enables extended log collection: including after all and before all hooks.
   * @unstable
   * @default false
   */
  enableExtendedCollector?: boolean;

  /**
   * Enables continuous logging of logs to terminal one by one, as they get registerd or modified.
   * @unstable
   * @default false
   */
  enableContinuousLogging?: boolean;

  /**
   * Adds time information to logs. A formatter receives the time each log was collected.
   * @default null
   */
  commandTimings?: null | CommandTimings | ((date: Date) => string);

  /**
   * Maximum length of a single collected log message. Messages longer than this will be trimmed at collection time,
   * and a short suffix will be appended to indicate trimming.
   * @default 15000
   */
  maxLogLength?: number;

  /**
   * How long to wait, in milliseconds, for the printer to receive a test's logs. When it takes
   * longer, the test continues without them and a warning is printed.
   * @default 5000
   */
  logDeliveryTimeout?: number;

  /**
   * Enabled debug logging.
   * @default false
   */
  debug?: boolean;
}

export interface ExtendedSupportOptions extends SupportOptions {
  collectTypes: LogType[];
  collectBody?: boolean;
  collectRequestData?: boolean;
  collectHeaderData?: boolean;
  maxLogLength: number;
  logDeliveryTimeout: number;
}
