import {
  isTestFlaky,
  formatAsPercentage,
  formatInsightsMetricAsPercentage,
  calculateInsightFlakyRateCurrent,
  calculateFailRateInsight,
  calculateSkippedRateInsight,
  calculateAverageTestDurationInsight,
  calculateAverageRunDurationInsight,
  calculateRunInsights,
  addTestInsightsToCurrentReport,
  calculateReportInsightsBaseline,
  getTestsRemovedSinceBaseline,
  getTestsAddedSinceBaseline,
  setTestsRemovedToInsights,
  setTestsAddedToInsights
} from '../methods/run-insights';
import { CtrfReport, CtrfTest, InsightsMetric, Insights } from '../../types/ctrf';

// Mock data helpers
const createMockTest = (overrides: Partial<CtrfTest> = {}): CtrfTest => ({
  name: 'test-name',
  status: 'passed',
  duration: 100,
  ...overrides
});

const createMockReport = (tests: CtrfTest[] = [], overrides: Partial<CtrfReport> = {}): CtrfReport => ({
  results: {
    tool: { name: 'jest' },
    summary: {
      tests: tests.length,
      passed: tests.filter(t => t.status === 'passed').length,
      failed: tests.filter(t => t.status === 'failed').length,
      skipped: tests.filter(t => t.status === 'skipped').length,
      pending: tests.filter(t => t.status === 'pending').length,
      other: tests.filter(t => t.status === 'other').length,
      start: Date.now(),
      stop: Date.now() + 1000
    },
    tests
  },
  ...overrides
});

describe('run-insights utility functions', () => {
  describe('isTestFlaky', () => {
    it('should return true for explicitly flaky tests', () => {
      const test = createMockTest({ flaky: true });
      expect(isTestFlaky(test)).toBe(true);
    });

    it('should return true for passed tests with retries', () => {
      const test = createMockTest({ 
        status: 'passed', 
        retries: 2 
      });
      expect(isTestFlaky(test)).toBe(true);
    });

    it('should return false for failed tests with retries', () => {
      const test = createMockTest({ 
        status: 'failed', 
        retries: 2 
      });
      expect(isTestFlaky(test)).toBe(false);
    });

    it('should return false for passed tests without retries', () => {
      const test = createMockTest({ 
        status: 'passed', 
        retries: 0 
      });
      expect(isTestFlaky(test)).toBe(false);
    });

    it('should return false for passed tests without retries property', () => {
      const test = createMockTest({ status: 'passed' });
      expect(isTestFlaky(test)).toBe(false);
    });
  });

  describe('formatAsPercentage', () => {
    it('should format ratio as percentage with default 2 decimals', () => {
      expect(formatAsPercentage(0.25)).toBe('25.00%');
      expect(formatAsPercentage(0.5)).toBe('50.00%');
      expect(formatAsPercentage(0.75)).toBe('75.00%');
      expect(formatAsPercentage(1)).toBe('100.00%');
    });

    it('should format ratio as percentage with custom decimals', () => {
      expect(formatAsPercentage(0.25, 1)).toBe('25.0%');
      expect(formatAsPercentage(0.25, 0)).toBe('25%');
      expect(formatAsPercentage(0.25, 3)).toBe('25.000%');
    });

    it('should handle edge cases', () => {
      expect(formatAsPercentage(0)).toBe('0.00%');
      expect(formatAsPercentage(0.00001)).toBe('0.00%');
      expect(formatAsPercentage(0.999)).toBe('99.90%');
    });
  });

  describe('formatInsightsMetricAsPercentage', () => {
    it('should format all metric values as percentages', () => {
      const metric: InsightsMetric = {
        current: 0.25,
        previous: 0.2,
        change: 0.05
      };

      const result = formatInsightsMetricAsPercentage(metric);

      expect(result).toEqual({
        current: '25.00%',
        previous: '20.00%',
        change: '+5.00%'
      });
    });

    it('should handle negative change values', () => {
      const metric: InsightsMetric = {
        current: 0.15,
        previous: 0.2,
        change: -0.05
      };

      const result = formatInsightsMetricAsPercentage(metric);

      expect(result).toEqual({
        current: '15.00%',
        previous: '20.00%',
        change: '-5.00%'
      });
    });

    it('should handle zero change values', () => {
      const metric: InsightsMetric = {
        current: 0.2,
        previous: 0.2,
        change: 0
      };

      const result = formatInsightsMetricAsPercentage(metric);

      expect(result).toEqual({
        current: '20.00%',
        previous: '20.00%',
        change: '+0.00%'
      });
    });
  });
});

describe('run-insights calculation functions', () => {
  describe('calculateInsightFlakyRateCurrent', () => {
    it('should calculate flaky rate correctly with flaky tests', () => {
      const tests = [
        createMockTest({ name: 'test1', flaky: true }),
        createMockTest({ name: 'test2', status: 'passed', retries: 1 }),
        createMockTest({ name: 'test3', status: 'passed' })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateInsightFlakyRateCurrent(currentReport, []);
      
      expect(result.current).toBe(0.5);
      expect(result.previous).toBe(0);
      expect(result.change).toBe(0);
    });

    it('should return 0 for no flaky tests', () => {
      const tests = [
        createMockTest({ name: 'test1', status: 'passed' }),
        createMockTest({ name: 'test2', status: 'failed' }),
        createMockTest({ name: 'test3', status: 'skipped' })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateInsightFlakyRateCurrent(currentReport, []);
      
      expect(result.current).toBe(0);
    });

    it('should handle empty reports', () => {
      const currentReport = createMockReport([]);
      
      const result = calculateInsightFlakyRateCurrent(currentReport, []);
      
      expect(result.current).toBe(0);
    });
  });

  describe('calculateFailRateInsight', () => {
    it('should calculate fail rate correctly', () => {
      const tests = [
        createMockTest({ name: 'test1', status: 'passed' }),
        createMockTest({ name: 'test2', status: 'failed' }),
        createMockTest({ name: 'test3', status: 'failed' }),
        createMockTest({ name: 'test4', status: 'skipped' })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateFailRateInsight(currentReport, []);
      
      expect(result.current).toBe(0.5); // 2 failed out of 4 tests
    });

    it('should return 0 for no failed tests', () => {
      const tests = [
        createMockTest({ name: 'test1', status: 'passed' }),
        createMockTest({ name: 'test2', status: 'passed' })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateFailRateInsight(currentReport, []);
      
      expect(result.current).toBe(0);
    });

    it('should ignore retries', () => {
      const tests = [
        createMockTest({ name: 'test1', status: 'passed' }),
        createMockTest({ name: 'test2', status: 'failed', retries: 1 }),
        createMockTest({ name: 'test3', status: 'failed', retries: 5 }),
        createMockTest({ name: 'test4', status: 'skipped' })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateFailRateInsight(currentReport, []);
      
      expect(result.current).toBe(0.5);
    });

    it('should handle empty reports', () => {
      const currentReport = createMockReport([]);
      
      const result = calculateFailRateInsight(currentReport, []);
      
      expect(result.current).toBe(0);
    });
  });

  describe('calculateSkippedRateInsight', () => {
    it('should calculate skipped rate correctly', () => {
      const tests = [
        createMockTest({ name: 'test1', status: 'passed' }),
        createMockTest({ name: 'test2', status: 'skipped' }),
        createMockTest({ name: 'test3', status: 'pending' }),
        createMockTest({ name: 'test4', status: 'other' })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateSkippedRateInsight(currentReport, []);
      
      expect(result.current).toBe(0.75); // 3 skipped/pending/other out of 4 tests
    });
  });

  describe('calculateAverageTestDurationInsight', () => {
    it('should calculate average test duration correctly', () => {
      const tests = [
        createMockTest({ name: 'test1', duration: 100 }),
        createMockTest({ name: 'test2', duration: 200 }),
        createMockTest({ name: 'test3', duration: 300 })
      ];
      const currentReport = createMockReport(tests);
      
      const result = calculateAverageTestDurationInsight(currentReport, []);
      
      expect(result.current).toBe(200); // (100 + 200 + 300) / 3
    });

         it('should handle tests with no duration', () => {
       const tests = [
         createMockTest({ name: 'test1', duration: 0 }),
         createMockTest({ name: 'test2', duration: 0 }) // explicitly set to 0
       ];
       const currentReport = createMockReport(tests);
       
       const result = calculateAverageTestDurationInsight(currentReport, []);
       
       expect(result.current).toBe(0);
     });
  });
});

describe('run-insights advanced functions', () => {
  describe('calculateRunInsights', () => {
    it('should calculate insights for multiple reports', () => {
      const report1 = createMockReport([
        createMockTest({ name: 'test1', status: 'passed', duration: 100 }),
        createMockTest({ name: 'test2', status: 'failed', duration: 200 })
      ]);
      
      const report2 = createMockReport([
        createMockTest({ name: 'test1', status: 'passed', duration: 150 }),
        createMockTest({ name: 'test2', status: 'passed', duration: 250 })
      ]);

      const report3 = createMockReport([
      createMockTest({ name: 'test1', status: 'passed', duration: 150 }),
      createMockTest({ name: 'test2', status: 'passed', duration: 250 })
      ]);
      
      const reports = [report1, report2, report3]; // newest first
      const result = calculateRunInsights(reports);
      
      expect(result).toHaveLength(3);
      expect(result[0].insights).toBeDefined();
      expect(result[1].insights).toBeDefined();
      expect(result[2].insights).toBeDefined();
      
      // First report should have insights based on itself + all previous reports
      expect(result[0].insights!.reportsAnalyzed).toBe(3);
      
      // Second report should have insights based on itself only (it's the last chronologically)
      expect(result[1].insights!.reportsAnalyzed).toBe(2);

      // Third report should have insights based on itself only (it's the last chronologically)
      expect(result[2].insights!.reportsAnalyzed).toBe(1);
    });

    it('should handle empty reports array', () => {
      const result = calculateRunInsights([]);
      expect(result).toEqual([]);
    });
  });

  describe('addTestInsightsToCurrentReport', () => {
    it('should add insights to each test in the current report', () => {
      const tests = [
        createMockTest({ name: 'test1', status: 'passed', duration: 100 }),
        createMockTest({ name: 'test2', status: 'failed', duration: 200 })
      ];
      const currentReport = createMockReport(tests);
      
      const result = addTestInsightsToCurrentReport(currentReport, []);
      
      expect(result.results.tests[0].insights).toBeDefined();
      expect(result.results.tests[1].insights).toBeDefined();
      
      // Check that test insights have the expected structure
      const testInsights = result.results.tests[0].insights!;
      expect(testInsights.flakyRate).toBeDefined();
      expect(testInsights.failRate).toBeDefined();
      expect(testInsights.skippedRate).toBeDefined();
      expect(testInsights.averageTestDuration).toBeDefined();
      expect(testInsights.p95Duration).toBeDefined();
      expect(testInsights.appearsInRuns).toBeDefined();
    });

    it('should not mutate the original report', () => {
      const tests = [createMockTest({ name: 'test1' })];
      const currentReport = createMockReport(tests);
      const originalTestsLength = currentReport.results.tests.length;
      
      const result = addTestInsightsToCurrentReport(currentReport, []);
      
      // Original report should be unchanged
      expect(currentReport.results.tests[0].insights).toBeUndefined();
      expect(currentReport.results.tests).toHaveLength(originalTestsLength);
      
      // Result should have insights
      expect(result.results.tests[0].insights).toBeDefined();
    });
  });

  describe('calculateReportInsightsBaseline', () => {
    it('should calculate baseline insights correctly', () => {
      const currentReport = createMockReport([]);
      currentReport.insights = {
        flakyRate: { current: 0.2, previous: 0, change: 0 },
        failRate: { current: 0.3, previous: 0, change: 0 },
        skippedRate: { current: 0.1, previous: 0, change: 0 },
        averageTestDuration: { current: 150, previous: 0, change: 0 },
        averageRunDuration: { current: 300, previous: 0, change: 0 },
        reportsAnalyzed: 2,
        extra: {}
      };
      
      const previousReport = createMockReport([]);
      previousReport.insights = {
        flakyRate: { current: 0.15, previous: 0, change: 0 },
        failRate: { current: 0.25, previous: 0, change: 0 },
        skippedRate: { current: 0.05, previous: 0, change: 0 },
        averageTestDuration: { current: 120, previous: 0, change: 0 },
        averageRunDuration: { current: 250, previous: 0, change: 0 },
        reportsAnalyzed: 1,
        extra: {}
      };
      
      const result = calculateReportInsightsBaseline(currentReport, previousReport);
      
      expect(result.flakyRate.current).toBe(0.2);
      expect(result.flakyRate.previous).toBe(0.15);
      expect(result.flakyRate.change).toBe(0.05);
      
      expect(result.failRate.current).toBe(0.3);
      expect(result.failRate.previous).toBe(0.25);
      expect(result.failRate.change).toBe(0.05);
      
      expect(result.averageTestDuration.current).toBe(150);
      expect(result.averageTestDuration.previous).toBe(120);
      expect(result.averageTestDuration.change).toBe(30);
    });
  });

  describe('getTestsRemovedSinceBaseline', () => {
    it('should identify tests that were removed', () => {
      const currentTests = [
        createMockTest({ name: 'test1', suite: 'suite1' }),
        createMockTest({ name: 'test2', suite: 'suite1' })
      ];
      const currentReport = createMockReport(currentTests);
      
      const baselineTests = [
        createMockTest({ name: 'test1', suite: 'suite1' }),
        createMockTest({ name: 'test2', suite: 'suite1' }),
        createMockTest({ name: 'test3', suite: 'suite2', filePath: 'test3.spec.js' })
      ];
      const baselineReport = createMockReport(baselineTests);
      
      const result = getTestsRemovedSinceBaseline(currentReport, baselineReport);
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('test3');
      expect(result[0].suite).toBe('suite2');
      expect(result[0].filePath).toBe('test3.spec.js');
    });

    it('should return empty array when no tests removed', () => {
      const tests = [createMockTest({ name: 'test1' })];
      const currentReport = createMockReport(tests);
      const baselineReport = createMockReport(tests);
      
      const result = getTestsRemovedSinceBaseline(currentReport, baselineReport);
      
      expect(result).toEqual([]);
    });
  });

  describe('getTestsAddedSinceBaseline', () => {
    it('should identify tests that were added', () => {
      const currentTests = [
        createMockTest({ name: 'test1', suite: 'suite1' }),
        createMockTest({ name: 'test2', suite: 'suite1' }),
        createMockTest({ name: 'test3', suite: 'suite2', filePath: 'test3.spec.js' })
      ];
      const currentReport = createMockReport(currentTests);
      
      const baselineTests = [
        createMockTest({ name: 'test1', suite: 'suite1' }),
        createMockTest({ name: 'test2', suite: 'suite1' })
      ];
      const baselineReport = createMockReport(baselineTests);
      
      const result = getTestsAddedSinceBaseline(currentReport, baselineReport);
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('test3');
      expect(result[0].suite).toBe('suite2');
      expect(result[0].filePath).toBe('test3.spec.js');
    });

    it('should return empty array when no tests added', () => {
      const tests = [createMockTest({ name: 'test1' })];
      const currentReport = createMockReport(tests);
      const baselineReport = createMockReport(tests);
      
      const result = getTestsAddedSinceBaseline(currentReport, baselineReport);
      
      expect(result).toEqual([]);
    });
  });

  describe('setTestsRemovedToInsights', () => {
    it('should add removed tests to insights extra data', () => {
      const insights: Insights = {
        flakyRate: { current: 0.1, previous: 0.05, change: 0.05 },
        failRate: { current: 0.2, previous: 0.15, change: 0.05 },
        skippedRate: { current: 0.05, previous: 0.1, change: -0.05 },
        averageTestDuration: { current: 100, previous: 90, change: 10 },
        averageRunDuration: { current: 200, previous: 180, change: 20 },
        reportsAnalyzed: 2,
        extra: { someExistingData: 'value' }
      };
      
      const currentReport = createMockReport([
        createMockTest({ name: 'test1' })
      ]);
      
      const baselineReport = createMockReport([
        createMockTest({ name: 'test1' }),
        createMockTest({ name: 'test2', suite: 'suite1' })
      ]);
      
      const result = setTestsRemovedToInsights(insights, currentReport, baselineReport);
      
             expect(result.extra?.testsRemoved).toBeDefined();
       expect(Array.isArray(result.extra?.testsRemoved)).toBe(true);
       expect((result.extra?.testsRemoved as any[]).length).toBe(1);
       expect((result.extra?.testsRemoved as any[])[0].name).toBe('test2');
      expect(result.extra?.someExistingData).toBe('value'); // existing data preserved
    });
  });

  describe('setTestsAddedToInsights', () => {
    it('should add added tests to insights extra data', () => {
      const insights: Insights = {
        flakyRate: { current: 0.1, previous: 0.05, change: 0.05 },
        failRate: { current: 0.2, previous: 0.15, change: 0.05 },
        skippedRate: { current: 0.05, previous: 0.1, change: -0.05 },
        averageTestDuration: { current: 100, previous: 90, change: 10 },
        averageRunDuration: { current: 200, previous: 180, change: 20 },
        reportsAnalyzed: 2,
        extra: { someExistingData: 'value' }
      };
      
      const currentReport = createMockReport([
        createMockTest({ name: 'test1' }),
        createMockTest({ name: 'test2', suite: 'suite1' })
      ]);
      
      const baselineReport = createMockReport([
        createMockTest({ name: 'test1' })
      ]);
      
      const result = setTestsAddedToInsights(insights, currentReport, baselineReport);
      
             expect(result.extra?.testsAdded).toBeDefined();
       expect(Array.isArray(result.extra?.testsAdded)).toBe(true);
       expect((result.extra?.testsAdded as any[]).length).toBe(1);
       expect((result.extra?.testsAdded as any[])[0].name).toBe('test2');
      expect(result.extra?.someExistingData).toBe('value'); // existing data preserved
    });
  });
}); 