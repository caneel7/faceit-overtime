import { Region } from '@overtime/shared';

export function toRegion(faceitRegion: string | null): Region | null {
  const parsed = Region.safeParse(faceitRegion);
  return parsed.success ? parsed.data : null;
}
