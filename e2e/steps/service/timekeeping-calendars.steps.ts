import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';


Given('an employee needs to plan work or time away around a public holiday', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpHolidayCalendar();
});

When('the employee reviews the applicable holiday calendar', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readHolidayCalendar(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  await timekeepingScenario.readHolidayCalendar();
});

Then("the employee can see which dates are marked as holidays, including whether those dates affect the employee's schedule", async ({ timekeepingScenario }) => {
  const holidays = timekeepingScenario.holidayCalendarEntries.slice(0, 3).map(({ date, label }, index) => ({
    date,
    label,
    affectsSchedule: index === 0,
  }));
  expect(timekeepingScenario.holidayCalendarReview).toEqual({
    ok: true,
    value: { ...timekeepingScenario.holidayCalendarRange, holidays },
  });
  expect(await timekeepingScenario.readHolidayCalendar(true, false)).toEqual({
    ok: true,
    value: {
      ...timekeepingScenario.holidayCalendarRange,
      holidays: holidays.map(holiday => ({ ...holiday, affectsSchedule: false })),
    },
  });
});

Given('an employee records a shift near a time-zone or daylight-saving transition', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpShiftTimeReview();
});

When('the employee reviews the recorded shift', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readShiftTimes(false)).toEqual([
    { ok: false, error: { code: 'not_found' } },
    { ok: false, error: { code: 'not_found' } },
  ]);
  await timekeepingScenario.readShiftTimes();
});

Then('the displayed times, elapsed hours follow the confirmed organization policy', async ({ timekeepingScenario }) => {
  const display = { timeZone: 'America/New_York', elapsedMinutes: 60, unpaidBreakMinutes: 0 };
  expect(timekeepingScenario.shiftTimeReviews).toEqual([
    {
      ok: true,
      value: {
        ...display, workedShiftId: expect.any(String),
        start: { localDateTime: '2026-03-08T01:30:00.000', utcOffset: '-05:00' },
        end: { localDateTime: '2026-03-08T03:30:00.000', utcOffset: '-04:00' },
      },
    },
    {
      ok: true,
      value: {
        ...display, workedShiftId: expect.any(String),
        start: { localDateTime: '2026-11-01T01:30:00.000', utcOffset: '-04:00' },
        end: { localDateTime: '2026-11-01T01:30:00.000', utcOffset: '-05:00' },
      },
    },
  ]);
});

Given('approved time records are prepared for a pay period', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpPayrollReconciliation();
});

When('payroll staff compare the prepared pay inputs with the approved records', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.reconcilePayrollTime(false, false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await timekeepingScenario.reconcilePayrollTime(false)).toMatchObject({
    ok: true,
    value: {
      status: 'needs_documentation',
      differences: [
        { approvedMilliseconds: 28_800_000, preparedMilliseconds: 30_600_000 },
        { approvedMilliseconds: null, preparedMilliseconds: 28_800_000 },
      ],
    },
  });
  expect(await timekeepingScenario.readPayrollReconciliation()).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await timekeepingScenario.reconcilePayrollTime(true)).toMatchObject({ ok: true });
});

Then('each difference is resolved or documented before payroll is finalized', async ({ timekeepingScenario }) => {
  const input = timekeepingScenario.payrollReconciliationInput;
  if (!input || !input.prepared[0] || !input.prepared[1]) throw new Error('Expected both prepared shifts');
  const [approved, returned] = input.prepared;
  expect(await timekeepingScenario.readPayrollReconciliation()).toEqual({
    ok: true,
    value: {
      ...input,
      status: 'documented',
      approved: [{ workedShiftId: approved.workedShiftId, workedMilliseconds: 28_800_000 }],
      differences: [
        {
          workedShiftId: approved.workedShiftId, approvedMilliseconds: 28_800_000,
          preparedMilliseconds: approved.workedMilliseconds, note: input.notes[0]?.note,
        },
        {
          workedShiftId: returned.workedShiftId, approvedMilliseconds: null,
          preparedMilliseconds: returned.workedMilliseconds, note: input.notes[1]?.note,
        },
      ],
    },
  });
  expect(await timekeepingScenario.reconcilePayrollTime(true)).toEqual({ ok: false, error: { code: 'conflict' } });
});
