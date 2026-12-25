import { assertAmmoraV4Config, type AmmoraV4Config, type AmmoraV4Segment } from "@ammora-protocol/sdk";

/** Pass segments so the SDK also checks net buyer output and gross LP inventory. */
export function assertLaunchCapacity(config: AmmoraV4Config, segments: readonly AmmoraV4Segment[]) {
  assertAmmoraV4Config(config, segments);
}
