import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateHeartRateRecovery, sessionInputSchema, summarizeSession } from './polar-sessions.service';

test('a contact dropout (0 bpm) neither rejects the recording nor skews the summary', () => {
    const input = sessionInputSchema.parse({
        type: 'resting',
        startedAt: '2026-11-29T00:19:00.000Z',
        endedAt: '2026-11-29T00:24:00.000Z',
        rrIntervalsMs: Array.from({ length: 40 }, (_, index) => (index % 2 === 0 ? 1180 : 1220)),
        heartRateSamples: [
            { offsetMs: 1000, bpm: 50 },
            { offsetMs: 2000, bpm: 0 },
            { offsetMs: 3000, bpm: 52 }
        ]
    });
    const summary = summarizeSession(input);
    assert.equal(summary.minHeartRate, 50);
    assert.equal(summary.meanHeartRate, 51);
    assert.equal(summary.rmssdMs, 40);
});

test('HRR60 is the drop from the end of exertion to 60 s later', () => {
    const samples = [
        { offsetMs: 600_000, bpm: 172 },
        { offsetMs: 630_000, bpm: 158 },
        { offsetMs: 660_500, bpm: 141 }
    ];
    assert.deepEqual(calculateHeartRateRecovery(samples, 600_000), {
        heartRateAtEnd: 172,
        heartRateAfter60s: 141,
        drop: 31
    });
});

test('no HRR60 when the recording stopped too early', () => {
    assert.equal(calculateHeartRateRecovery([{ offsetMs: 600_000, bpm: 172 }, { offsetMs: 630_000, bpm: 158 }], 600_000), null);
});
