import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';


Given('a contractor identifies a missing or incorrect submitted time record', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpContractorTimeEngagement();
  expect(await timekeepingScenario.submitContractorTime(timekeepingScenario.contractorTimeDates.incorrect, 420)).toEqual({ ok: true, value: true });
});

When('the contractor requests a correction under the engagement process', async ({ timekeepingScenario }) => {
  const { incorrect, missing } = timekeepingScenario.contractorTimeDates;
  expect(await timekeepingScenario.requestContractorTimeCorrection(incorrect, 450, 'Add the missed half hour', false)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.requestContractorTimeCorrection('2026-01-09', 60, 'Outside the engagement')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  const first = await timekeepingScenario.requestContractorTimeCorrection(incorrect, 450, 'Add the missed half hour');
  const second = await timekeepingScenario.requestContractorTimeCorrection(missing, 60, 'Add the missing work date');
  if (!first.ok || !second.ok) throw new Error('Expected both contractor time correction requests');
  expect(first.value.status).toBe('pending');
  expect(second.value.status).toBe('pending');
  timekeepingScenario.contractorTimeCorrectionIds = [first.value.correctionId, second.value.correctionId];
});

Then('the contractor can see whether the correction was accepted or needs more information', async ({ timekeepingScenario }) => {
  const [accepted, needsInformation] = timekeepingScenario.contractorTimeCorrectionIds ?? [];
  if (!accepted || !needsInformation) throw new Error('Expected both contractor time correction requests');
  expect(await timekeepingScenario.decideContractorTimeCorrection(accepted, 'accepted', 'Verified against the work log', false)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.decideContractorTimeCorrection(accepted, 'accepted', 'Verified against the work log')).toEqual({ ok: true, value: true });
  expect(await timekeepingScenario.decideContractorTimeCorrection(needsInformation, 'needs_more_information', 'Provide the work log for this date')).toEqual({ ok: true, value: true });
  expect(await timekeepingScenario.decideContractorTimeCorrection(accepted, 'needs_more_information', 'Retry cannot replace decision')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.readContractorTimeCorrection(accepted, false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await timekeepingScenario.readContractorTimeCorrection(accepted)).toMatchObject({
    ok: true, value: {
      correctionId: accepted, workDate: timekeepingScenario.contractorTimeDates.incorrect, minutes: 450,
      status: 'accepted', decisionReason: 'Verified against the work log',
    },
  });
  expect(await timekeepingScenario.readContractorTimeCorrection(needsInformation)).toMatchObject({
    ok: true, value: {
      correctionId: needsInformation, workDate: timekeepingScenario.contractorTimeDates.missing, minutes: 60,
      status: 'needs_more_information', decisionReason: 'Provide the work log for this date',
    },
  });
});

Given("the contractor's agreement requires time reporting", async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpContractorTimeEngagement();
});

When('the contractor submits time for the agreed period', async ({ timekeepingScenario }) => {
  const workDate = timekeepingScenario.contractorTimeDates.incorrect;
  expect(await timekeepingScenario.submitContractorTime('2026-01-09', 420)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await timekeepingScenario.submitContractorTime(workDate, 420, false)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await timekeepingScenario.submitContractorTime(workDate, 420)).toEqual({ ok: true, value: true });
  expect(await timekeepingScenario.submitContractorTime(workDate, 430)).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the contractor can see its review status, including any requested correction', async ({ timekeepingScenario }) => {
  const workDate = timekeepingScenario.contractorTimeDates.incorrect;
  const reason = 'Confirm the time spent on the afternoon work.';
  expect(await timekeepingScenario.readOwnContractorTimeRecord(workDate)).toEqual({
    ok: true, value: { engagementId: expect.any(String), workDate, minutes: 420, status: 'submitted' },
  });
  expect(await timekeepingScenario.reviewContractorTime(workDate, 'correction_requested', reason, false)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.reviewContractorTime(workDate, 'correction_requested', reason)).toEqual({
    ok: true, value: true,
  });
  expect(await timekeepingScenario.reviewContractorTime(workDate, 'approved', 'Repeated review')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.readOwnContractorTimeRecord(workDate, false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await timekeepingScenario.readOwnContractorTimeRecord(workDate)).toEqual({
    ok: true,
    value: { engagementId: expect.any(String), workDate, minutes: 420, status: 'correction_requested', reviewReason: reason },
  });
});

Given('a contractor has an agreed work schedule or availability window', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.publishAgreedContractorSchedule()).toMatchObject({
    ok: true, value: { publishedShiftCount: 4 },
  });
});

When('the contractor reviews the current schedule', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readAgreedContractorSchedule(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await timekeepingScenario.readAgreedContractorSchedule()).toMatchObject({ ok: true });
});

Then('the contractor can see the applicable dates, including assigned work periods', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readAgreedContractorSchedule()).toEqual({
    ok: true,
    value: {
      shifts: timekeepingScenario.contractorAssignedPeriods.map(period => ({ id: expect.any(String), ...period })),
    },
  });
});
