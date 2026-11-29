import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EarlyWarning } from '../metrics/early-warning.service';
import {
    assessCardiovascular,
    assessEarlyDetection,
    assessFitness,
    assessLongTerm,
    CardiovascularInput,
    directionOf,
    estimateVo2max,
    FitnessInput,
    LabInput,
    minimumVo2maxForAge,
} from './health-status.rules';

const average = (systolic: number, diastolic: number) => ({
    systolic,
    diastolic,
    pulse: 60,
    readingCount: 4,
    dayCount: 2,
    excludedDay: null,
    skippedCount: 0,
    isElevated: systolic >= 135 || diastolic >= 85,
});

const cardio = (overrides: Partial<CardiovascularInput>): CardiovascularInput => ({
    bloodPressure: average(118, 76),
    measuringDays: 7,
    restingHeartRate: { recentMean: 55, normalRange: { low: 50, center: 55, high: 60 } },
    rhythm: { prematureShare: 0.005, day: '2026-11-28' },
    bodyWeight: null,
    lab: null,
    ...overrides,
});

test('cardio: normal values give a good answer', () => {
    const answer = assessCardiovascular(cardio({}));
    assert.equal(answer.level, 'good');
    assert.equal(answer.summaryKey, 'status.cardio.normal');
});

test('cardio: an elevated home average outranks everything else', () => {
    const answer = assessCardiovascular(cardio({ bloodPressure: average(140, 88), rhythm: { prematureShare: 0.05, day: 'x' } }));
    assert.equal(answer.level, 'attention');
    assert.equal(answer.summaryKey, 'status.cardio.bloodPressureElevated');
});

test('cardio: a single measuring day is only a first impression', () => {
    const answer = assessCardiovascular(cardio({ measuringDays: 1 }));
    assert.equal(answer.summaryKey, 'status.cardio.normalSoFar');
    assert.equal(answer.params.missingDays, 6);
});

test('cardio: resting heart rate 5 bpm above normal means watch', () => {
    const answer = assessCardiovascular(cardio({ restingHeartRate: { recentMean: 61, normalRange: { low: 50, center: 55, high: 60 } } }));
    assert.equal(answer.level, 'watch');
    assert.equal(answer.params.difference, 6);
});

test('cardio: no blood pressure yet is unknown, not good', () => {
    assert.equal(assessCardiovascular(cardio({ bloodPressure: null, measuringDays: 0 })).level, 'unknown');
});

test('fitness: Uth estimate and Kodama minimum', () => {
    assert.equal(estimateVo2max(192, 55), 53.4);
    assert.equal(minimumVo2maxForAge(36), 32.9);
    assert.equal(minimumVo2maxForAge(40), 31.5);
});

const fitness = (overrides: Partial<FitnessInput>): FitnessInput => ({
    vo2max: { current: 52, previous: 51, measuredOn: null },
    minimumVo2max: 32.9,
    activeMinutes: 160,
    loadTrend: 'steady',
    recovery: { drop: 30, day: '2026-11-20' },
    ...overrides,
});

test('fitness: good when above the minimum and active enough', () => {
    assert.equal(assessFitness(fitness({})).summaryKey, 'status.fitness.goodAboveMinimum');
});

test('fitness: too little cardio this week means watch', () => {
    const answer = assessFitness(fitness({ activeMinutes: 31 }));
    assert.equal(answer.level, 'watch');
    assert.equal(answer.summaryKey, 'status.fitness.littleCardio');
});

test('fitness: slow heart rate recovery is attention', () => {
    assert.equal(assessFitness(fitness({ recovery: { drop: 11, day: 'x' } })).level, 'attention');
});

const warning = (overrides: Partial<EarlyWarning>): EarlyWarning => ({
    latest: { day: '2026-11-29', level: 'normal', signals: [] },
    recentNights: [
        { day: '2026-11-26', level: 'attention' },
        { day: '2026-11-27', level: 'normal' },
        { day: '2026-11-28', level: 'normal' },
        { day: '2026-11-29', level: 'normal' },
    ],
    nightsWithoutData: 0,
    isDataGap: false,
    ...overrides,
});

test('early: counts the calm nights since the last unusual one', () => {
    const answer = assessEarlyDetection(warning({}), [], null);
    assert.equal(answer.level, 'good');
    assert.equal(answer.params.nights, 3);
});

test('early: a data gap makes the answer unknown', () => {
    assert.equal(assessEarlyDetection(warning({ isDataGap: true, nightsWithoutData: 3 }), [], null).summaryKey, 'status.early.dataGap');
});

test('early: a warning night names the signals that moved', () => {
    const answer = assessEarlyDetection(
        warning({
            latest: {
                day: '2026-11-29',
                level: 'warning',
                signals: [
                    { type: 'respiratory-rate', value: 17, usual: 14, unfavourableZ: 2.5 },
                    { type: 'resting-heart-rate', value: 56, usual: 55, unfavourableZ: 0.3 },
                ],
            },
        }),
        [],
        null
    );
    assert.equal(answer.level, 'attention');
    assert.equal(answer.params.signalTypes, 'respiratory-rate');
});

test('long term: changes within the thresholds are stable', () => {
    assert.equal(directionOf({ signal: 'systolic-blood-pressure', months: 3, now: 124, before: 121 }), 'stable');
    assert.equal(directionOf({ signal: 'heart-rate-variability', months: 3, now: 40, before: 50 }), 'worse');
    assert.equal(directionOf({ signal: 'body-weight', months: 6, now: 78, before: 82 }), 'better');
});

test('long term: two signals worse together is attention', () => {
    const answer = assessLongTerm(
        [
            { signal: 'vo2max', months: 6, now: 46, before: 50 },
            { signal: 'systolic-blood-pressure', months: 6, now: 131, before: 124 },
            { signal: 'body-weight', months: 6, now: 80, before: 79.5 },
        ],
        []
    );
    assert.equal(answer.level, 'attention');
    assert.equal(answer.params.signalTypes, 'vo2max,systolic-blood-pressure');
    assert.equal(answer.facts[2].level, 'good');
});

test('long term: without history it says from when it can compare', () => {
    const answer = assessLongTerm([], [
        { signal: 'systolic-blood-pressure', fromDay: '2027-03-14' },
        { signal: 'body-weight', fromDay: '2027-02-27' },
    ]);
    assert.equal(answer.level, 'unknown');
    assert.equal(answer.summaryKey, 'status.longTerm.notYetFrom');
    assert.equal(answer.params.day, '2027-02-27');
});

test('early: a week 45 min below usual sleep is watch, even with calm nights', () => {
    const answer = assessEarlyDetection(warning({}), [], { lastNightMinutes: 392, weekMeanMinutes: 400, usualMinutes: 455, bedtimeVariabilityMinutes: 40 });
    assert.equal(answer.level, 'watch');
    assert.equal(answer.summaryKey, 'status.early.sleepBelowUsual');
    assert.equal(answer.params.deficit, 55);
});

test('early: a usual week below 7 hours is watch against the recommendation', () => {
    const answer = assessEarlyDetection(warning({}), [], { lastNightMinutes: 400, weekMeanMinutes: 405, usualMinutes: 410, bedtimeVariabilityMinutes: 40 });
    assert.equal(answer.summaryKey, 'status.early.sleepBelowRecommendation');
});

test('early: enough sleep keeps the calm answer', () => {
    const answer = assessEarlyDetection(warning({}), [], { lastNightMinutes: 450, weekMeanMinutes: 445, usualMinutes: 450, bedtimeVariabilityMinutes: 40 });
    assert.equal(answer.level, 'good');
    assert.ok(answer.facts.some((fact) => fact.key === 'status.fact.sleep'));
});

test('long term: half an hour less sleep on average is worse', () => {
    assert.equal(directionOf({ signal: 'sleep-duration', months: 3, now: 6.6, before: 7.2 }), 'worse');
});

test('early: a bedtime varying by more than 90 min is watch with the MESA reason', () => {
    const answer = assessEarlyDetection(warning({}), [], {
        lastNightMinutes: 450,
        weekMeanMinutes: 450,
        usualMinutes: 450,
        bedtimeVariabilityMinutes: 95,
    });
    assert.equal(answer.level, 'watch');
    assert.equal(answer.summaryKey, 'status.early.bedtimeVeryIrregular');
    assert.equal(answer.facts.at(-1)?.level, 'attention');
});

test('long term: bedtime variability 30 min wider is worse', () => {
    assert.equal(directionOf({ signal: 'bedtime-variability', months: 3, now: 80, before: 48 }), 'worse');
    assert.equal(directionOf({ signal: 'bedtime-variability', months: 3, now: 60, before: 48 }), 'stable');
});

test('long term: a stable but wide bedtime spread is still marked', () => {
    const answer = assessLongTerm([{ signal: 'bedtime-variability', months: 3, now: 75, before: 51 }], []);
    assert.equal(answer.level, 'watch');
    assert.equal(answer.summaryKey, 'status.longTerm.stableAboveLimit');
    assert.equal(answer.facts[0].level, 'watch');
});

const lab = (overrides: Partial<LabInput>): LabInput => ({
    takenOn: '2025-08-01',
    ageDays: 485,
    ldl: 98,
    hdl: 83,
    totalCholesterol: 189,
    triglycerides: 80,
    fastingGlucose: 78,
    hba1c: null,
    ...overrides,
});

test('cardio: good lipids keep the answer good and flag a report older than a year', () => {
    const answer = assessCardiovascular(cardio({ lab: lab({}) }));
    assert.equal(answer.level, 'good');
    assert.equal(answer.facts.find((fact) => fact.key === 'status.fact.lipids')?.params.nonHdl, 106);
    assert.equal(answer.facts.find((fact) => fact.key === 'status.fact.labDue')?.level, 'watch');
});

test('cardio: non-HDL from 160 or HbA1c from 6.5 is attention', () => {
    assert.equal(assessCardiovascular(cardio({ lab: lab({ totalCholesterol: 250, hdl: 50 }) })).summaryKey, 'status.cardio.labHigh');
    assert.equal(assessCardiovascular(cardio({ lab: lab({ hba1c: 6.6 }) })).level, 'attention');
});

test('cardio: prediabetic fasting glucose is watch', () => {
    assert.equal(assessCardiovascular(cardio({ lab: lab({ fastingGlucose: 108 }) })).summaryKey, 'status.cardio.labElevated');
});

test('fitness: an estimated VO2max sends no day param', () => {
    const answer = assessFitness(fitness({}));
    assert.equal(answer.facts[0].params.day, undefined);
});
