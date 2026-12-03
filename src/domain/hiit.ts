import type { HiitBlock } from '../db/repo/hiit';
import { formatDuration } from './dates';
import type { Segment } from '../timer/store';

/** "30s on · 1:30 off × 8" / "20:00 steady" */
export function describeBlock(b: Pick<HiitBlock, 'kind' | 'workSeconds' | 'restSeconds' | 'rounds'>): string {
  if (b.kind === 'steady') return `${formatDuration(b.workSeconds)} steady`;
  const rest = b.restSeconds > 0 ? ` · ${formatDuration(b.restSeconds)} off` : '';
  return `${formatDuration(b.workSeconds)} on${rest} × ${b.rounds}`;
}

/** Segments left to run for a block, resuming after the rounds already completed. */
export function segmentsFor(b: HiitBlock): (Segment & { round: number })[] {
  if (b.kind === 'steady') return [{ label: 'Go', seconds: b.workSeconds, kind: 'work', round: 1 }];
  const segs: (Segment & { round: number })[] = [];
  for (let r = b.roundsDone + 1; r <= b.rounds; r++) {
    segs.push({ label: `Go · ${r}/${b.rounds}`, seconds: b.workSeconds, kind: 'work', round: r });
    if (r < b.rounds && b.restSeconds > 0) segs.push({ label: `Rest · ${r}/${b.rounds}`, seconds: b.restSeconds, kind: 'rest', round: r });
  }
  return segs;
}
